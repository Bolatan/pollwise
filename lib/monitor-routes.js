import {normalizeComparison,comparisonMetric,comparable} from './analytics-workbook';
import {parseSpatialQuery,spatialSummary,parseBoundaryLayer,boundaryJoin} from './spatial-analysis';
import {integrationDateFilter} from './integration-data';
import {Survey,Answer,User,MonitorSchedule,AnalyticsWorkbook} from './db';
import {isAdmin} from './roles';
import {qualityMonitor,scheduleDue} from './quality-monitor';
import {sendFile} from './mail';
const valid=x=>typeof x==='string'&&/^[a-f0-9]{24}$/i.test(x);
const canRead=u=>isAdmin(u)||['qa-officer','research-manager','data-analyst'].includes(u?.role);
async function monitor(s){
 const cursor=Answer.find({survey:s._id,consent:true}).select('agent values duration qaFlags qaStatus questionnaireVersion gpsConsent gps').sort('-createdAt').limit(1001).lean().cursor();
 const rows=[];let size=0,sampleLimited=false;try{for await(const row of cursor){size+=Buffer.byteLength(JSON.stringify(row));if(rows.length>=1000||size>3.5e6){sampleLimited=true;break;}rows.push(row);}}finally{await cursor.close();}
 return {...qualityMonitor(s,rows),sampleLimited};
}
export default function monitorRoutes(app,{auth,wrap,fail}){
 const route=(method,path,check,handler)=>app[method]('/api/research/monitor'+path,auth,wrap(async(req,res)=>{res.set('Cache-Control','private, no-store');return check(req.user)?handler(req,res):fail(res,403,'Permission denied');}));
 route('get','',canRead,async(req,res)=>res.json(await Survey.find({archived:{$ne:true},suspended:{$ne:true}}).select('title').sort('title').limit(500)));
 route('get','/schedules',isAdmin,async(req,res)=>res.json(await MonitorSchedule.find({user:req.uid}).select('survey frequency lastSent lastAttempt lastError').limit(100)));
 route('post','/schedules',isAdmin,async(req,res)=>{
  const {survey,frequency}=req.body;if(!valid(survey)||!['daily','weekly','monthly'].includes(frequency)||!await Survey.exists({_id:survey,archived:{$ne:true},suspended:{$ne:true}}))return fail(res,400,'Select an active survey and frequency');
  if(await MonitorSchedule.countDocuments({user:req.uid})>=100&&!await MonitorSchedule.exists({user:req.uid,survey}))return fail(res,400,'Remove an existing schedule first');
  await MonitorSchedule.findOneAndUpdate({user:req.uid,survey},{$set:{frequency}},{upsert:true});res.json({ok:true});
 });
 route('delete','/schedules/:id',isAdmin,async(req,res)=>{if(!valid(req.params.id)||!await MonitorSchedule.findOneAndDelete({_id:req.params.id,user:req.uid}))return fail(res,404,'Schedule unavailable');res.json({ok:true});});
 route('post','/:id/spatial',canRead,async(req,res)=>{
  const s=valid(req.params.id)&&await Survey.findOne({_id:req.params.id,archived:{$ne:true},suspended:{$ne:true}}).select('_id');if(!s)return fail(res,404,'Survey unavailable');
  let query,dates;try{query=parseSpatialQuery(req.body);dates=integrationDateFilter(req.body.from,req.body.to);}catch(e){return fail(res,400,e.message);}
  const rows=await Answer.find({survey:s._id,consent:true,gpsConsent:true,$or:[{qaStatus:'approved'},{qaStatus:{$exists:false}}],...(Object.keys(dates).length?{createdAt:dates}:{})}).select('consent gpsConsent gps qaStatus').sort('-createdAt').limit(10001).lean();
  if(rows.length>10000)return fail(res,400,'Narrow date range to at most 10,000 GPS responses');
  res.json(spatialSummary(rows,query));
 });
 route('post','/:id/boundaries',canRead,async(req,res)=>{
  const s=valid(req.params.id)&&await Survey.findOne({_id:req.params.id,archived:{$ne:true},suspended:{$ne:true}}).select('_id');if(!s)return fail(res,404,'Survey unavailable');
  let layer,dates;try{layer=parseBoundaryLayer(req.body.layer);dates=integrationDateFilter(req.body.from,req.body.to);}catch(e){return fail(res,400,e.message);}
  const rows=await Answer.find({survey:s._id,consent:true,gpsConsent:true,$or:[{qaStatus:'approved'},{qaStatus:{$exists:false}}],...(Object.keys(dates).length?{createdAt:dates}:{})}).select('consent gpsConsent gps qaStatus').limit(10001).lean();
  if(rows.length>10000)return fail(res,400,'Narrow date range to at most 10,000 GPS responses');res.json(boundaryJoin(rows,layer));
 });
 route('get','/workbooks/catalog',canRead,async(req,res)=>{
  const surveys=await Survey.find({archived:{$ne:true},suspended:{$ne:true}}).select('title questions.text questions.type questionnaireVersion').limit(500).lean();
  res.json(surveys.map(s=>({id:String(s._id),title:s.title,version:s.questionnaireVersion||1,questions:s.questions.map((q,index)=>({index,text:q.text,kind:comparable(q)})).filter(q=>q.kind)})));
 });
 const resolveComparison=async input=>{
  const q=normalizeComparison(input),dates=integrationDateFilter(q.from,q.to),surveys=await Survey.find({_id:{$in:q.selections.map(s=>s.survey)},archived:{$ne:true},suspended:{$ne:true}}).lean();
  if(q.selections.some(r=>{const s=surveys.find(s=>String(s._id)===r.survey);return !s||r.version!==(s.questionnaireVersion||1)||!comparable(s.questions[r.question]);}))throw Error('Survey or questionnaire version changed; refresh the selection');
  return {q,dates,surveys};
 };
 route('post','/workbooks/run',canRead,async(req,res)=>{
  let parsed;try{parsed=await resolveComparison(req.body);}catch(e){return fail(res,400,e.message);}
  const {q,dates,surveys}=parsed,out=[];
  for(const r of q.selections){
   const s=surveys.find(s=>String(s._id)===r.survey);
   const cursor=Answer.find({survey:s._id,consent:true,$or:[{qaStatus:'approved'},{qaStatus:{$exists:false}}],...(Object.keys(dates).length?{createdAt:dates}:{})}).select('consent qaStatus questionnaireVersion values').sort('-createdAt').limit(2001).lean().cursor();
   let bytes=0;const rows=[];try{for await(const row of cursor){bytes+=Buffer.byteLength(JSON.stringify(row));if(rows.length>=2000||bytes>3e6)return fail(res,400,'Narrow date range: maximum 2,000 responses and 3 MB per metric');rows.push(row);}}finally{await cursor.close();}
   out.push({survey:s.title,question:s.questions[r.question].text,version:r.version,...comparisonMetric(s,r.question,rows)});
  }
  res.json(out);
 });
 route('get','/workbooks/list',canRead,async(req,res)=>res.json(await AnalyticsWorkbook.find({user:req.uid}).select('name query').sort('-updatedAt').limit(30).lean()));
 route('post','/workbooks/save',canRead,async(req,res)=>{
  const name=String(req.body.name||'').trim();if(!name||name.length>80)return fail(res,400,'Enter a workbook name');
  let parsed;try{parsed=await resolveComparison(req.body.query);}catch(e){return fail(res,400,e.message);}
  if(await AnalyticsWorkbook.countDocuments({user:req.uid})>=30)return fail(res,400,'Delete a saved workbook first');
  const saved=await AnalyticsWorkbook.create({user:req.uid,name,query:parsed.q});res.json({id:saved.id});
 });
 route('delete','/workbooks/:id',canRead,async(req,res)=>{if(!valid(req.params.id)||!await AnalyticsWorkbook.findOneAndDelete({_id:req.params.id,user:req.uid}))return fail(res,404,'Workbook unavailable');res.json({ok:true});});
 route('get','/:id',canRead,async(req,res)=>{
  const s=valid(req.params.id)&&await Survey.findOne({_id:req.params.id,archived:{$ne:true},suspended:{$ne:true}});if(!s)return fail(res,404,'Survey unavailable');
  const report=await monitor(s),users=await User.find({_id:{$in:report.agents.map(a=>a.agent).filter(valid)}}).select('name').lean();
  res.json({...report,agents:report.agents.map(a=>({...a,agent:users.find(u=>String(u._id)===a.agent)?.name||a.agent}))});
 });
}
export async function runMonitorSchedules(now=new Date()){
 const day=now.toISOString().slice(0,10);let sent=0;
 for(const task of await MonitorSchedule.find({lastAttempt:{$ne:day},frequency:{$in:['daily','weekly','monthly'].filter(f=>scheduleDue(f,now))}}).sort('lastAttempt').limit(100)){
  if(!scheduleDue(task.frequency,now))continue;
  const claimed=await MonitorSchedule.findOneAndUpdate({_id:task._id,lastAttempt:{$ne:day}},{$set:{lastAttempt:day}});if(!claimed)continue;
  try{
   const u=await User.findById(task.user),s=await Survey.findOne({_id:task.survey,archived:{$ne:true},suspended:{$ne:true}});
   if(!isAdmin(u)||u.verified===false||!s)throw Error('Recipient or survey unavailable');
   const m=await monitor(s),csv=['Metric,Value','Current version responses,'+m.total,'Median duration seconds,'+(m.medianSeconds??''),'Short interview flags,'+m.short,'Missing required answers,'+m.missing,'Potential duplicate responses,'+m.duplicateResponses,'Sample limited,'+m.sampleLimited].join('\n');
   await sendFile(u.email,'FieldSense quality summary','quality-summary.csv',Buffer.from(csv));await MonitorSchedule.updateOne({_id:task._id},{$set:{lastSent:now,lastError:''}});sent++;
  }catch(e){await MonitorSchedule.updateOne({_id:task._id},{$set:{lastError:'Delivery failed or recipient/survey unavailable'}});}
 }
 return sent;
}
