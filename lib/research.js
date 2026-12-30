import { ResearchCase, Project, Survey, User, Company, Answer, Assignment, Expense, Alert, QuestionBank, Attendance, QuestionnaireVersion, Audit } from './db';
import { isAdmin } from './roles';
import { permitted, transition, approvedFilter, moneyKobo, normalizeNigerianState, validResearchLocation } from './research-policy';
import { sendLink } from './mail';
import { normalizeLga } from './nigeria-geography';
import { generateQuestionnaire, questionnaireInput } from './questionnaire';

const clean=(v,n=200)=>String(v??'').trim().slice(0,n);
const id=v=>/^[a-f0-9]{24}$/i.test(String(v));
const positive=v=>Number.isSafeInteger(Number(v))&&Number(v)>0&&Number(v)<=10000000;
const can=(u,a)=>isAdmin(u)||(u.role!=='super-admin'&&permitted(u.role,a));
const actor=u=>String(u._id);
const items=(q)=>q.sort('-createdAt').limit(250).lean();
const locationFields=b=>({state:normalizeNigerianState(b.state),lga:normalizeLga(b.state,b.lga),ward:clean(b.ward),enumerationArea:clean(b.enumerationArea)});
const checkLocation=validResearchLocation;
export default function research(app,{wrap,auth,fail}){
 const guard=a=>[auth,(req,res,next)=>can(req.user,a)?next():fail(res,403,'Permission denied')];
 const log=(req,action,survey)=>Audit.create({user:req.user.email,action,survey});
 const route=(method,path,permission,fn)=>app[method]('/api/research/'+path,...guard(permission),wrap(fn));
 app.get('/api/research/alerts',auth,wrap(async(req,res)=>res.json(await items(Alert.find({user:req.uid})))));
 app.patch('/api/research/alerts',auth,wrap(async(req,res)=>{await Alert.updateMany({user:req.uid},{read:true});res.json({ok:true});}));
 // Internal staff only; clients and agents never get this directory.
 route('get','projects','projects',async(req,res)=>{
  const projects=await items(Project.find());
  const overview=await Promise.all(projects.map(async p=>{const surveys=await Survey.find({project:p.name}).distinct('_id');return {...p,submitted:await Answer.countDocuments({survey:{$in:surveys}}),approved:await Answer.countDocuments({survey:{$in:surveys},...approvedFilter}),pending:await Answer.countDocuments({survey:{$in:surveys},qaStatus:{$in:['pending','returned']}})};}));
  res.json({projects:overview,companies:await Company.find().select('name'),supervisors:await User.find({role:'field-supervisor'}).select('name email')});
 });
 route('post','projects','projects',async(req,res)=>{
  const b=req.body, name=clean(b.name,100);
  if(!name||!positive(b.target)||!id(b.company)||!await Company.exists({_id:b.company})||!checkLocation(b)||!b.deadline||!Number.isFinite(Date.parse(b.deadline)))return fail(res,400,'Name, company, target, valid location and deadline are required');
  if(b.supervisor&&(!id(b.supervisor)||!await User.exists({_id:b.supervisor,role:'field-supervisor'})))return fail(res,400,'Choose a field supervisor');
  let budgetKobo;try{budgetKobo=moneyKobo(b.budget);}catch{return fail(res,400,'Invalid budget');}
  if(await Project.exists({name}))return fail(res,409,'Project name already exists');
  const p=await Project.create({name,description:clean(b.description,1000),company:b.company,objective:clean(b.objective,2000),methodology:clean(b.methodology,1000),...locationFields(b),target:Number(b.target),budgetKobo,deadline:b.deadline,supervisor:b.supervisor||undefined,createdBy:req.uid,status:'draft'});
  await log(req,'Create research project '+p.id);res.json(p);
 });
 route('patch','projects/:id','projects',async(req,res)=>{
  const p=await Project.findById(req.params.id);if(!p)return fail(res,404,'Project not found');
  const status=p.status||'draft', next=clean(req.body.status);
  if(!transition(status,next))return fail(res,409,'Invalid project transition');
  if(next==='delivered'&&await Answer.exists({survey:{$in:await Survey.find({project:p.name}).distinct('_id')},qaStatus:{$in:['pending','returned']}}))return fail(res,409,'Resolve pending quality reviews first');
  const updated=await Project.findOneAndUpdate({_id:p._id,...(p.status?{status}:{status:{$exists:false}})},{status:next},{new:true});
  if(!updated)return fail(res,409,'Project changed; refresh');
  await log(req,'Project '+p.id+' → '+next);res.json(updated);
 });
 route('post','projects/:id/milestones','projects',async(req,res)=>{
  const title=clean(req.body.title),due=req.body.due;
  if(!title||!Number.isFinite(Date.parse(due)))return fail(res,400,'Enter a milestone and date');
  const p=await Project.findByIdAndUpdate(req.params.id,{$push:{milestones:{title,due,done:false}}},{new:true});
  if(!p)return fail(res,404,'Project not found');await log(req,'Add milestone '+p.id);res.json(p);
 });
 route('patch','projects/:id/milestones/:milestone','projects',async(req,res)=>{
  const p=await Project.findOneAndUpdate({_id:req.params.id,'milestones._id':req.params.milestone},{$set:{'milestones.$.done':req.body.done===true}},{new:true});
  if(!p)return fail(res,404,'Milestone not found');await log(req,'Update milestone '+p.id);res.json(p);
 });
 route('get','design','design',async(req,res)=>res.json({projects:await Project.find().select('name company status'),surveys:await Survey.find().select('title project qaRequired consentRequired questionnaireVersion count'),bank:await items(QuestionBank.find())}));
 route('patch','design/:id','design',async(req,res)=>{
  const p=await Project.findById(req.body.project),s=await Survey.findById(req.params.id);
  if(!p||!p.company||!s)return fail(res,404,'Project or survey not found');
  // Avoid changing the client scope of a survey with collected responses.
  if(s.count && !(s.companies||[]).some(c=>String(c)===String(p.company)))return fail(res,409,'Cannot reassign collected data to another company');
  if(s.project!==p.name&&await ResearchCase.exists({surveys:s._id}))return fail(res,409,'Cannot move a case-linked survey to another project');
  const changes={project:p.name,companies:[p.company],qaRequired:req.body.qaRequired===true,consentRequired:req.body.consentRequired===true};
  if(s.count&&s.qaRequired&&!changes.qaRequired)return fail(res,409,'Cannot disable QA after collection');
  await s.set(changes).save();await log(req,'Configure research survey',s._id);res.json({ok:true});
 });
 route('get','versions/:id','design',async(req,res)=>res.json(await QuestionnaireVersion.find({survey:req.params.id}).sort('-version').select('version createdAt questions').lean()));
 route('post','bank','design',async(req,res)=>{
  const text=clean(req.body.text,1000),type=clean(req.body.type),language=clean(req.body.language,30);
  if(!text||!['text','long','single','multi','yesno'].includes(type))return fail(res,400,'Invalid question');
  const options=Array.isArray(req.body.options)?req.body.options.map(v=>clean(v)).filter(Boolean).slice(0,30):[];
  if(['single','multi'].includes(type)&&options.length<2)return fail(res,400,'Enter at least two options');
  res.json(await QuestionBank.create({text,type,options,language,createdBy:req.uid}));
 });
 route('get','field','field',async(req,res)=>{
  const projects=await Project.find(isAdmin(req.user)?{}:{supervisor:req.uid}).select('name state lga status');
  const names=projects.map(p=>p.name);
  res.json({projects,surveys:await Survey.find({project:{$in:names}}).select('title project'),agents:await User.find({role:'field-agent'}).select('name email'),assignments:await Promise.all((await items(Assignment.find({project:{$in:projects.map(p=>p._id)}}))).map(async a=>({...a,submitted:await Answer.countDocuments({survey:a.survey,agent:a.agent}),approved:await Answer.countDocuments({survey:a.survey,agent:a.agent,...approvedFilter})})))});
 });
 route('post','field','field',async(req,res)=>{
  const b=req.body,p=await Project.findById(b.project),s=await Survey.findById(b.survey);
  if(!p||!s||s.project!==p.name||(!isAdmin(req.user)&&String(p.supervisor)!==req.uid)||!positive(b.quota)||!checkLocation(b)||!await User.exists({_id:b.agent,role:'field-agent'}))return fail(res,400,'Invalid assignment or location');
  let rateKobo;try{rateKobo=moneyKobo(b.rate||0);}catch{return fail(res,400,'Invalid rate');}
  const record=await Assignment.findOneAndUpdate({project:p._id,survey:s._id,agent:b.agent},{$set:{supervisor:p.supervisor,...locationFields(b),quota:Number(b.quota),rateKobo}},{upsert:true,new:true});
  await Survey.updateOne({_id:s._id},{$addToSet:{agents:b.agent}});
  await Alert.create({user:b.agent,text:'New assignment: '+s.title,read:false});
  const agent=await User.findById(b.agent).select('email');
  await sendLink(agent.email,'New FieldSense assignment: '+s.title,'/').catch(()=>{});
  await log(req,'Assign field agent',s._id);res.json(record);
 });
 route('get','agent','agent',async(req,res)=>res.json({assignments:await Promise.all((await items(Assignment.find({agent:req.uid}).populate('survey','title').populate('project','name'))).map(async a=>({...a,submitted:await Answer.countDocuments({survey:a.survey?._id,agent:req.uid}),approved:await Answer.countDocuments({survey:a.survey?._id,agent:req.uid,...approvedFilter})}))),attendance:await items(Attendance.find({agent:req.uid})),expenses:await items(Expense.find({user:req.uid}))}));
 route('post','attendance','agent',async(req,res)=>{
  const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  if(req.body.action==='in')await Attendance.updateOne({agent:req.uid,day},{$setOnInsert:{checkIn:new Date()}},{upsert:true});
  else if(req.body.action==='out'){const r=await Attendance.updateOne({agent:req.uid,day,checkOut:null},{$set:{checkOut:new Date()}});if(!r.matchedCount)return fail(res,409,'No open check-in');}
  else return fail(res,400,'Invalid attendance action');res.json({ok:true});
 });
 route('get','qa','qa',async(req,res)=>res.json(await items(Answer.find({qaStatus:{$in:['pending','returned']}}).select('survey agent values qaFlags qaStatus duration state lga ward createdAt gps questionAudit navigationAudit navigationAuditConsent reviewHistory caseId source consentAt consentText consentLanguage audioAuditConsent audioAuditFile audioAuditAt qaRevision corrections').populate('survey','title questions'))));
 route('patch','qa/:id','qa',async(req,res)=>{
  const status=clean(req.body.status),note=clean(req.body.note,1000);
  if(!['approved','rejected','returned'].includes(status)||!note)return fail(res,400,'Decision and reason are required');
  const a=await Answer.findOneAndUpdate({_id:req.params.id,qaStatus:{$in:['pending','returned']},...(isAdmin(req.user)?{}:{agent:{$ne:req.uid}})},{$set:{qaStatus:status,qaNote:note,reviewedBy:req.uid,reviewedAt:new Date()},$push:{reviewHistory:{status,note,reviewer:req.uid,at:new Date()}}},{new:true});
  if(!a)return fail(res,409,'Response is no longer available for review');
  if(a.agent)await Alert.create({user:a.agent,text:'Interview review: '+status+' — '+note,read:false});
  await log(req,'QA '+status+' '+a.id,a.survey);res.json({ok:true});
 });
 route('get','analytics','analytics',async(req,res)=>{
  const survey=await Survey.findById(req.query.survey);
  if(!survey)return res.json({surveys:await Survey.find().select('title project questions.text questions.type')});
  const criteria={survey:survey._id,...approvedFilter};
  if(req.query.from||req.query.to){criteria.createdAt={};if(req.query.from&&Number.isFinite(Date.parse(req.query.from)))criteria.createdAt.$gte=new Date(req.query.from);if(req.query.to&&Number.isFinite(Date.parse(req.query.to)))criteria.createdAt.$lt=new Date(Date.parse(req.query.to)+864e5);}
  const rows=await Answer.find(criteria).select('values agent state lga duration source').limit(10000).lean();
  for(const row of rows){row.location=[row.state,row.lga].filter(Boolean).join(' / ');row.channel=row.source==='public'?'Self-service':row.source==='telephone'?'Telephone':row.agent?'Field interview':'Unspecified';}
  const group=(key)=>Object.entries(rows.reduce((m,r)=>{const k=String(r[key]||'Unspecified');m[k]=(m[k]||0)+1;return m;},Object.create(null))).map(([name,count])=>({name,count}));
  const questions=survey.questions.map((q,i)=>({text:q.text,type:q.type,counts:['single','multi','dropdown','rating','nps','yesno'].includes(q.type)?Object.entries(rows.reduce((m,r)=>{for(const v of [].concat(r.values[i]??[]))if(v!==''){const k=String(v);m[k]=(m[k]||0)+1;}return m;},Object.create(null))):[]}));
  const nps=survey.questions.map((q,i)=>{if(q.type!=='nps')return null;const v=rows.map(r=>r.values[i]).filter(x=>x!==''&&x!=null&&Number.isFinite(Number(x))).map(Number);return {question:q.text,score:v.length?Math.round(100*(v.filter(x=>x>=9).length-v.filter(x=>x<=6).length)/v.length):null,n:v.length};}).filter(Boolean);
  const a=Number(req.query.a),b=Number(req.query.b);let cross=[];
  if(req.query.a!==''&&req.query.b!==''&&Number.isInteger(a)&&Number.isInteger(b)&&survey.questions[a]&&survey.questions[b]&&['single','dropdown','yesno','rating','nps'].includes(survey.questions[a].type)&&['single','dropdown','yesno','rating','nps'].includes(survey.questions[b].type)){
    const cells=new Map();for(const r of rows){const x=r.values[a],y=r.values[b];if(x==null||y==null||x===''||y==='')continue;const key=JSON.stringify([x,y]);cells.set(key,(cells.get(key)||0)+1);}cross=[...cells].map(([k,count])=>{const [row,column]=JSON.parse(k);return {row,column,count};});
  }
  const people=await User.find({_id:{$in:rows.map(r=>r.agent).filter(Boolean)}}).select('name email').lean();
  const agentName=key=>{if(key==='Unspecified')return 'No assigned agent';const u=people.find(p=>String(p._id)===key);return u?u.name||u.email:'Unknown or removed agent';};
  res.json({title:survey.title,total:rows.length,limit:10000,locations:group('location'),channels:group('channel'),agents:group('agent').map(g=>({...g,name:agentName(g.name)})),questions,nps,cross});
 });
 route('get','finance','finance',async(req,res)=>res.json({projects:await Project.find().select('name budgetKobo'),expenses:await items(Expense.find())}));
 app.post('/api/research/expenses',auth,wrap(async(req,res)=>{
  if(!can(req.user,'finance')&&!can(req.user,'agent'))return fail(res,403,'Permission denied');
  const b=req.body,p=await Project.findById(b.project);if(!p||(!can(req.user,'finance')&&!await Assignment.exists({project:p._id,agent:req.uid})))return fail(res,404,'Project not found');
  let amountKobo;try{amountKobo=moneyKobo(b.amount);}catch{return fail(res,400,'Invalid amount');}
  if(!amountKobo||!clean(b.description)||!['transport','expense','allowance','remuneration','invoice'].includes(b.category))return fail(res,400,'Enter category, amount and description');
  if(b.category==='invoice'&&!can(req.user,'finance'))return fail(res,403,'Finance only');
  res.json(await Expense.create({project:p._id,user:req.uid,description:clean(b.description,1000),amountKobo,category:b.category}));
 }));
 route('patch','expenses/:id','finance',async(req,res)=>{
  const status=clean(req.body.status),reference=clean(req.body.reference);
  const from=status==='paid'?'approved':'pending';
  if(!['approved','rejected','paid'].includes(status)||(status==='paid'&&!reference))return fail(res,400,'Invalid decision or missing payment reference');
  const e=await Expense.findOneAndUpdate({_id:req.params.id,status:from,...(isAdmin(req.user)?{}:{user:{$ne:req.uid}})},{$set:{status,reference,reviewedBy:req.uid}},{new:true});
  if(!e)return fail(res,409,'Expense unavailable or self-approval blocked');
  await log(req,'Finance '+status+' '+e.id);res.json(e);
 });
 route('post','ai','design',async(req,res)=>{
  // Only the explicitly entered objective is sent, never participant records.
  let input;
  try{input=questionnaireInput(req.body);}catch(e){return fail(res,400,e.message);}
  res.json(await generateQuestionnaire(input));
 });
}
