import {sensitiveQuestion} from './structured-fields';
import {Survey,Answer,User,BackCheck,SavedView,Audit,Project} from './db';
import {isAdmin,isAssigned,isFieldAgent} from './roles';
import {approvedFilter} from './research-policy';
import {checkAnswers,MEDIA} from './public-survey';
import {validGps} from './gps';
import {correction,advisoryFlags,discrepancies} from './quality';
const valid=id=>typeof id==='string'&&/^[a-f0-9]{24}$/i.test(id);
const qa=u=>isAdmin(u)||u?.role==='qa-officer';
const analytics=u=>isAdmin(u)||['research-manager','data-analyst'].includes(u?.role);
const clean=(x,n=100)=>typeof x==='string'?x.trim().slice(0,n):'';
const same=(a,b)=>String(a)===String(b);
export default function advancedResearch(app,{wrap,auth,fail}){
 const route=(method,path,allowed,handler)=>app[method]('/api/research/'+path,auth,wrap(async(req,res)=>allowed(req.user)?handler(req,res):fail(res,403,'Permission denied')));
 route('put','qa/:id/correction',qa,async(req,res)=>{
  if(!valid(req.params.id))return fail(res,404,'Response not found');
  const a=await Answer.findOne({_id:req.params.id,qaStatus:{$in:['pending','returned']},agent:{$ne:req.uid}});
  if(!a)return fail(res,404,'Response not available for correction');
  const s=await Survey.findById(a.survey),reason=clean(req.body.reason,1000),rev=a.qaRevision||0;
  if(!s||!reason||req.body.revision!==rev||rev>=20)return fail(res,409,'Refresh response, add a reason, or return it to the collector');
  if((a.questionnaireVersion||1)!==(s.questionnaireVersion||1))return fail(res,409,'Questionnaire version changed');
  const checked=correction(s.questions,a.values,req.body.values);if(checked.error)return fail(res,400,checked.error);
  const r=await Answer.findOneAndUpdate({_id:a._id,qaStatus:{$in:['pending','returned']},...(rev?{qaRevision:rev}:{$or:[{qaRevision:0},{qaRevision:null}]})},{$set:{values:checked.values,qaRevision:rev+1,qaFlags:[...(a.qaFlags||[]).filter(f=>!f.includes('expected range')),...advisoryFlags(s.questions,checked.values)]},$push:{corrections:{revision:rev+1,reason,reviewer:req.uid,at:new Date(),changes:checked.changes}}},{new:true});
  if(!r)return fail(res,409,'Response changed; refresh');
  await Audit.create({user:req.user.email,action:'Corrected QA response '+a.id,survey:s._id});res.json({ok:true});
 });
 route('get','backchecks',u=>qa(u)||isFieldAgent(u),async(req,res)=>{
  const admin=qa(req.user),allowed=admin?null:await Survey.find({agents:req.uid,suspended:{$ne:true},archived:{$ne:true}}).distinct('_id'),items=await BackCheck.find(admin?{}:{agent:req.uid,survey:{$in:allowed}}).sort('-createdAt').limit(250).populate('survey','title questions questionnaireVersion').lean();
  if(!admin)return res.json({items:items.filter(x=>x.survey).map(({_id,survey,reference,status,version})=>({_id,survey,reference,status,version}))});
  res.json({items,agents:await User.find({role:'field-agent',verified:{$ne:false}}).select('name email'),surveys:(await Survey.find({suspended:{$ne:true},archived:{$ne:true},'questions.type':{$nin:MEDIA}}).select('title questions')).filter(s=>!s.questions.some(sensitiveQuestion)).map(s=>({_id:s._id,title:s.title}))});
 });
 route('get','backchecks/candidates',qa,async(req,res)=>{
  if(!valid(req.query.survey))return fail(res,400,'Select survey');
  const used=await BackCheck.find({survey:req.query.survey}).distinct('answer');
  const rows=await Answer.find({survey:req.query.survey,...approvedFilter,consent:true,_id:{$nin:used}}).select('createdAt agent caseId').sort('-createdAt').limit(100);
  res.json(rows);
 });
 route('post','backchecks',qa,async(req,res)=>{
  const {answer,agent}=req.body,reference=clean(req.body.reference);
  if(!valid(answer)||!valid(agent)||!reference)return fail(res,400,'Select response and agent; enter neutral follow-up reference');
  const a=await Answer.findOne({_id:answer,...approvedFilter,consent:true}),u=await User.findOne({_id:agent,role:'field-agent',verified:{$ne:false}});
  const s=a&&await Survey.findById(a.survey);
  if(!s||!u||s.questions.some(sensitiveQuestion)||!isAssigned(u,s)||same(a.agent,agent)||s.suspended||s.archived)return fail(res,400,'Choose a different assigned agent and a non-media survey');
  try{const item=await BackCheck.create({survey:s._id,answer:a._id,agent,reference,createdBy:req.uid,version:s.questionnaireVersion||1});await Audit.create({user:req.user.email,action:'Assigned back-check '+item.id,survey:s._id});res.json({ok:true});}catch(e){if(e.code===11000)return fail(res,409,'A back-check already exists');throw e;}
 });
 route('post','backchecks/:id',isFieldAgent,async(req,res)=>{
  if(!valid(req.params.id)||req.body.consent!==true)return fail(res,400,'Consent required');
  const b=await BackCheck.findOne({_id:req.params.id,agent:req.uid,status:'assigned'});if(!b)return fail(res,404,'Assignment unavailable');
  const s=await Survey.findById(b.survey),a=await Answer.findById(b.answer);
  if(!s||!a||!isAssigned(req.user,s)||s.archived||s.suspended||s.questions.some(sensitiveQuestion)||b.version!==(s.questionnaireVersion||1)||req.body.version!==b.version)return fail(res,409,'Assignment no longer valid');
  if(s.project&&await Project.exists({name:s.project,company:{$ne:null},status:{$nin:['pilot','active','review']}}))return fail(res,409,'Project unavailable for follow-up');
  const checked=checkAnswers(s.questions,req.body.values);if(checked.error)return fail(res,400,checked.error);
  const updated=await BackCheck.findOneAndUpdate({_id:b._id,status:'assigned',agent:req.uid},{$set:{values:checked.values,differences:discrepancies(a.values,checked.values,s.questions),status:'completed',consent:true,consentAt:new Date(),completedAt:new Date()}});
  if(!updated)return fail(res,409,'Already completed');
  res.json({ok:true});
 });
 route('patch','backchecks/:id',qa,async(req,res)=>{if(!valid(req.params.id)||!await BackCheck.findOneAndUpdate({_id:req.params.id,status:'assigned'},{$set:{status:'cancelled'}}))return fail(res,409,'Assignment unavailable');res.json({ok:true});});
 route('get','analytics/geojson',analytics,async(req,res)=>{
  if(!valid(req.query.survey))return fail(res,400,'Select a survey');
  const filter={survey:req.query.survey,...approvedFilter,consent:true,gpsConsent:true};
  for(const k of ['from','to'])if(req.query[k]){const d=new Date(req.query[k]);if(!/^\d{4}-\d{2}-\d{2}$/.test(req.query[k])||!Number.isFinite(+d))return fail(res,400,'Invalid date');filter.createdAt=filter.createdAt||{};if(k==='from')filter.createdAt.$gte=d;else{d.setUTCDate(d.getUTCDate()+1);filter.createdAt.$lt=d;}}
  const rows=await Answer.find(filter).select('gps state lga -_id').sort('createdAt').limit(10001).lean();
  if(rows.length>10000)return fail(res,400,'Narrow your date range to 10,000 records or fewer');
  await Audit.create({user:req.user.email,action:'Exported consented survey GPS',survey:req.query.survey});
  res.set('Content-Disposition','attachment; filename="fieldsense-gps.geojson"').type('application/geo+json').json({type:'FeatureCollection',features:rows.filter(r=>validGps(r.gps)).map(r=>({type:'Feature',geometry:{type:'Point',coordinates:[r.gps.lon,r.gps.lat]},properties:{accuracy:r.gps.accuracy,state:r.state,lga:r.lga}}))});
 });
 route('get','saved-views',analytics,async(req,res)=>res.json(await SavedView.find({user:req.uid}).sort('-createdAt').limit(100)));
 route('post','saved-views',analytics,async(req,res)=>{
  const name=clean(req.body.name),survey=req.body.survey;if(!name||!valid(survey)||!await Survey.exists({_id:survey}))return fail(res,400,'Enter a name and select a survey');
  if(await SavedView.countDocuments({user:req.uid})>=100)return fail(res,400,'Delete an existing saved view first');
  const filters={};for(const key of ['from','to']){const v=clean(req.body[key],10);if(v){if(!/^\d{4}-\d{2}-\d{2}$/.test(v)||!Number.isFinite(Date.parse(v)))return fail(res,400,'Invalid date');filters[key]=v;}}
  for(const key of ['a','b']){if(req.body[key]!==''&&req.body[key]!=null){const n=Number(req.body[key]);if(!Number.isInteger(n)||n<0||n>=50)return fail(res,400,'Invalid question index');filters[key]=String(n);}}
  res.json(await SavedView.create({user:req.uid,name,survey,filters}));
 });
 route('delete','saved-views/:id',analytics,async(req,res)=>{if(!valid(req.params.id)||!await SavedView.findOneAndDelete({_id:req.params.id,user:req.uid}))return fail(res,404,'View not found');res.json({ok:true});});
}
