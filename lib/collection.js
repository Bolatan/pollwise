import { ResearchCase, ResearchDataset, Project, Survey, User, Answer, Audit } from './db';
import {isAdmin,isFieldAgent,isAssigned} from './roles';
import {parseDataset,datasetCsv} from './dataset';
const validId=id=>typeof id==='string'&&/^[a-f0-9]{24}$/i.test(id);
const manage=u=>isAdmin(u)||u?.role==='research-manager';
const same=(a,b)=>String(a)===String(b);
const projectMatches=(p,s)=>Boolean(p?.company&&s&&p.name===s.project&&s.companies.some(c=>same(c,p.company)));
export async function resolveInterviewCase(req,s,id){
 if(id===undefined||id==='')return undefined;
 if(!validId(id))throw Error('Case unavailable');
 const c=await ResearchCase.findById(id);
 if(!c||c.status!=='open'||!c.surveys.some(x=>same(x,s._id))||(!isAdmin(req.user)&&!same(c.agent,req.uid)))throw Error('Case unavailable');
 if(!projectMatches(await Project.findById(c.project),s)||!isAssigned(req.user,s))throw Error('Case unavailable');
 return {_id:c.id,reference:c.reference,label:c.label};
}
export default function collection(app,{wrap,auth,fail}){
 const route=(method,path,check,fn)=>app[method]('/api/research/'+path,auth,wrap(async(req,res)=>{if(!check(req.user))return fail(res,403,'Not permitted');return fn(req,res);}));
 const readCases=u=>manage(u)||isFieldAgent(u);
 const visibleCase=async(req)=>validId(req.params.id)?ResearchCase.findOne({_id:req.params.id,...(manage(req.user)?{}:{agent:req.uid})}):null;
 const metadata=()=>Project.find({company:{$ne:null}}).select('name company').sort('name');
 route('get','cases',readCases,async(req,res)=>{
   const canManage=manage(req.user);
   const projects=await metadata(), filters=canManage?{}:{agent:req.uid,status:'open'};
   const cases=await ResearchCase.find(filters).sort('-updatedAt').limit(500).lean();
   const surveys=await Survey.find({project:{$in:projects.map(p=>p.name)},...(canManage?{}:{agents:req.uid,suspended:{$ne:true},archived:{$ne:true}})}).select('title project companies agents suspended archived').lean();
   const filtered=cases.map(c=>({...c,surveys:c.surveys.filter(id=>surveys.some(s=>same(s._id,id)&&projectMatches(projects.find(p=>same(p._id,c.project)),s)))})).filter(c=>canManage||c.surveys.length);
   const ids=filtered.map(c=>c._id);
   const totals=await Answer.aggregate([{$match:{caseId:{$in:ids}}},{$group:{_id:'$caseId',total:{$sum:1},approved:{$sum:{$cond:[{$in:[{$ifNull:['$qaStatus','approved']},['approved']]},1,0]}}}}]);
   res.json({canManage,cases:filtered.map(c=>({...c,...(totals.find(t=>same(t._id,c._id))?{total:totals.find(t=>same(t._id,c._id)).total,approved:totals.find(t=>same(t._id,c._id)).approved}:{total:0,approved:0})})),projects:canManage?projects:projects.filter(p=>filtered.some(c=>same(c.project,p._id))),surveys:surveys.map(({_id,title,project})=>({_id,title,project})),agents:canManage?await User.find({role:'field-agent'}).select('name email'):[]});
 });
 route('post','cases',manage,async(req,res)=>{
   const {project,agent,surveys}=req.body;
   const reference=String(req.body.reference||'').trim(),label=String(req.body.label||'').trim().slice(0,100);
   if(!validId(project)||!validId(agent)||!Array.isArray(surveys)||!surveys.length||surveys.length>30||!surveys.every(validId)||!/^[A-Za-z0-9_-]{1,80}$/.test(reference))return fail(res,400,'Select a project, assigned agent, surveys and a pseudonymous reference');
   const p=await Project.findById(project),u=await User.findOne({_id:agent,role:'field-agent'}),ids=[...new Set(surveys)];
   const forms=await Survey.find({_id:{$in:ids}});
   if(!p||!u||forms.length!==ids.length||forms.some(s=>!projectMatches(p,s)||!isAssigned(u,s)||s.archived||s.suspended))return fail(res,400,'Each survey must belong to this project and be assigned to this agent');
   try{const created=await ResearchCase.create({project,agent,surveys:ids,reference,label,createdBy:req.uid});await Audit.create({user:req.user.email,action:'Created case '+created.id});res.status(201).json(created);}catch(e){if(e.code===11000)return fail(res,409,'Reference already exists in this project');throw e;}
 });
 route('patch','cases/:id',manage,async(req,res)=>{
   const c=await visibleCase(req);if(!c)return fail(res,404,'Case not found');
   if(req.body.status!==undefined){if(!['open','closed'].includes(req.body.status))return fail(res,400,'Invalid case status');c.status=req.body.status;}
   if(req.body.agent!==undefined){if(!validId(req.body.agent))return fail(res,400,'Invalid agent');const u=await User.findOne({_id:req.body.agent,role:'field-agent',verified:{$ne:false}}),p=await Project.findById(c.project),forms=await Survey.find({_id:{$in:c.surveys}});if(!u||!forms.length||forms.length!==c.surveys.length||forms.some(s=>!projectMatches(p,s)||!isAssigned(u,s)||s.archived||s.suspended))return fail(res,400,'Assign the agent to every active case survey first');c.agent=u._id;}
   if(req.body.dueAt!==undefined){const raw=req.body.dueAt;if(raw!==''&&(!/^\d{4}-\d{2}-\d{2}$/.test(raw)||!Number.isFinite(Date.parse(raw))))return fail(res,400,'Invalid due date');c.dueAt=raw?new Date(raw):null;}
   await c.save();await Audit.create({user:req.user.email,action:'Updated case '+c.id+' '+c.status});res.json({ok:true});
 });
 route('delete','cases/:id',manage,async(req,res)=>{const c=await visibleCase(req);if(!c)return fail(res,404,'Case not found');if(c.status!=='closed'||await Answer.exists({caseId:c._id}))return fail(res,409,'Close the case and retain it while it has collected responses');await c.deleteOne();await Audit.create({user:req.user.email,action:'Deleted empty case '+c.id});res.json({ok:true});});
 route('get','cases/:id/history',manage,async(req,res)=>{
   const c=await visibleCase(req);if(!c)return fail(res,404,'Case not found');
   res.json(await Answer.find({caseId:c._id}).select('survey qaStatus createdAt questionnaireVersion').populate('survey','title').sort('-createdAt').limit(500));
 });
 route('get','datasets',manage,async(req,res)=>res.json({projects:await metadata(),datasets:await ResearchDataset.find().select('name project columns updatedAt').sort('name').limit(500)}));
 route('post','datasets',manage,async(req,res)=>{
   const {project}=req.body,name=String(req.body.name||'').trim();if(!validId(project)||!name||name.length>100||!await Project.exists({_id:project,company:{$ne:null}}))return fail(res,400,'Select a project and enter a dataset name');
   let data;try{data=parseDataset(req.body.columns,req.body.rows);}catch(e){return fail(res,400,e.message);}
   try{res.status(201).json(await ResearchDataset.create({project,name,...data,createdBy:req.uid}));}catch(e){if(e.code===11000)return fail(res,409,'A dataset with this name already exists');throw e;}
 });
 route('get','datasets/:id',manage,async(req,res)=>{
   const d=validId(req.params.id)?await ResearchDataset.findById(req.params.id):null;if(!d)return fail(res,404,'Dataset not found');
   if(req.query.format==='csv'){res.setHeader('Content-Type','text/csv; charset=utf-8');res.setHeader('Content-Disposition','attachment; filename="dataset.csv"');return res.send(datasetCsv(d.columns,d.rows));}res.json(d);
 });
 route('put','datasets/:id',manage,async(req,res)=>{
   if(!validId(req.params.id))return fail(res,404,'Dataset not found');
   let data;try{data=parseDataset(req.body.columns,req.body.rows);}catch(e){return fail(res,400,e.message);}
   const d=await ResearchDataset.findByIdAndUpdate(req.params.id,data,{new:true});if(!d)return fail(res,404,'Dataset not found');res.json(d);
 });
 route('delete','datasets/:id',manage,async(req,res)=>{
   if(!validId(req.params.id)||!await ResearchDataset.findByIdAndDelete(req.params.id))return fail(res,404,'Dataset not found');res.json({ok:true});
 });
}
