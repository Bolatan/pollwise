import {parseSpatialQuery,spatialSummary} from './spatial-analysis';
import {integrationDateFilter} from './integration-data';
import {Survey,Answer,User,MonitorSchedule} from './db';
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
