import express from 'express';
import {webRtcConfigured,voiceIdentity,voiceToken,grantHash,newGrant,validVoiceWebhook,browserDialXml,HANGUP,incomingAllowed,incomingToken,incomingAgent,incomingXml,checkVoiceProvider} from './browser-voice';
import {callSid} from './provider-native';
import {twilioConfigured,agentNumber,startCall,readCall} from './provider-native';
import {Survey,Answer,User,ResearchCase,Project,TelephoneTask,StoredFile,Audit} from './db';
import {isAdmin,isFieldAgent,isAssigned,canInterview} from './roles';
import {resolveInterviewCase} from './collection';
import {approvedFilter} from './research-policy';
import {validatePrefill,prefillValues,offlinePrefillValues,OFFLINE_PREFILL_TTL,CALL_DISPOSITIONS,validPhone} from './followup';
import {encryptMedia,decryptMedia} from './media-crypto';
const id=x=>typeof x==='string'&&/^[a-f0-9]{24}$/i.test(x);
const active=['open','callback'];
export async function assignedCall(req,s,taskId){
 if(!id(taskId))throw Error('Call task unavailable');
 const task=await TelephoneTask.findOne({_id:taskId,survey:s._id,agent:req.uid,status:{$in:active}});
 if(!task||!isAssigned(req.user,s)||s.archived||s.suspended)throw Error('Call task unavailable');return task;
}
export default function followupRoutes(app,{auth,wrap,fail}){
 const route=(method,path,allowed,fn)=>app[method]('/api/'+path,auth,wrap(async(req,res)=>{res.set('Cache-Control','private, no-store');return allowed(req.user)?fn(req,res):fail(res,403,'Permission denied');}));
 const qa=u=>isAdmin(u)||u?.role==='qa-officer';
 route('get','research/followup-settings',isAdmin,async(req,res)=>res.json(await Survey.find().select('title project companies questions.text questions.type auditRate auditSeconds auditNavigation prefill questionnaireVersion qaRequired').limit(500)));
 route('put','research/followup-settings/:id',isAdmin,async(req,res)=>{
  if(!id(req.params.id))return fail(res,400,'Invalid survey');const target=await Survey.findById(req.params.id);if(!target)return fail(res,404,'Survey unavailable');
  const rate=Number(req.body.auditRate??0);if(!Number.isInteger(rate)||rate<0||rate>100)return fail(res,400,'Audit sample must be 0–100 percent');
  if(rate>0&&(!target.qaRequired||!process.env.MEDIA_ENCRYPTION_KEY))return fail(res,400,'Enable QA and configure MEDIA_ENCRYPTION_KEY before audio audits');
  const seconds=Number(req.body.auditSeconds??20);if(!Number.isInteger(seconds)||seconds<5||seconds>60)return fail(res,400,'Audit duration must be 5–60 seconds');const update={auditRate:rate,auditSeconds:seconds,auditNavigation:req.body.auditNavigation===true,prefill:null};
  if(req.body.source){if(!id(req.body.source))return fail(res,400,'Invalid source survey');const source=await Survey.findById(req.body.source);try{update.prefill={source:String(source?._id),sourceVersion:source?.questionnaireVersion||1,targetVersion:target.questionnaireVersion||1,mappings:validatePrefill(source,target,req.body.mappings)};}catch(e){return fail(res,400,e.message);}}
  await Survey.updateOne({_id:target._id},{$set:update});await Audit.create({user:req.user.email,action:'Updated follow-up settings',survey:target._id});res.json({ok:true});
 });
 route('post','interview/:id/prefill',canInterview,async(req,res)=>{
  if((req.body.offlineSnapshot===true?req.body.prepareAuthorized!==true:req.body.consent!==true)||!id(req.params.id)||!id(req.body.caseId))return fail(res,400,'Fresh respondent consent and case required');
  const target=await Survey.findById(req.params.id);if(!target||!target.prefill||!isAssigned(req.user,target)||target.archived||target.suspended)return fail(res,404,'Prefill unavailable');
  let linked;try{linked=await resolveInterviewCase(req,target,req.body.caseId);}catch(e){return fail(res,404,e.message);}
  const source=await Survey.findById(target.prefill.source),c=await ResearchCase.findById(linked._id),p=c&&await Project.findById(c.project);
  if(!source||!c||!p||!c.surveys.some(x=>String(x)===String(source._id))||!source.companies.some(x=>String(x)===String(p.company))||!isAssigned(req.user,source)||source.suspended||source.archived)return fail(res,404,'Source case or assignment unavailable');
  const previous=await Answer.findOne({survey:source._id,caseId:c._id,...approvedFilter,consent:true}).sort('-createdAt').lean();
  const offline=req.body.offlineSnapshot===true;let values;try{values=offline?offlinePrefillValues(source,target,previous,target.prefill):prefillValues(source,target,previous,target.prefill);}catch(e){return fail(res,409,e.message);}
  await Audit.create({user:req.user.email,action:offline?'Prepared consented offline case snapshot':'Consent-based case prefill accessed',survey:target._id});res.json({values,...(offline?{caseId:linked._id,version:target.questionnaireVersion||1,expiresAt:Date.now()+OFFLINE_PREFILL_TTL}:{})});
 });
 route('get','telephone',canInterview,async(req,res)=>{
  const admin=isAdmin(req.user),tasks=await TelephoneTask.find(admin?{}:{agent:req.uid}).select('-phone').populate('survey','title agents archived suspended').populate('agent','name email').sort('dueAt').limit(300).lean();
  const visible=tasks.filter(t=>t.survey&&(admin||isAssigned(req.user,t.survey)&&!t.survey.suspended&&!t.survey.archived));
  if(!admin){for(const t of visible){if(!active.includes(t.status))continue;const stored=await TelephoneTask.findById(t._id).select('phone');if(stored?.phone?.data)t.phone=decryptMedia(stored.phone).toString('utf8');}}
  res.json({incomingAvailable:!admin&&incomingAllowed(process.env,req.uid),webRtcAvailable:!admin&&webRtcConfigured(process.env),voipAvailable:!admin&&twilioConfigured(process.env)&&Boolean(agentNumber(req.user.email)),tasks:visible,surveys:admin?await Survey.find({archived:{$ne:true},suspended:{$ne:true}}).select('title agents'):[],agents:admin?await User.find({role:'field-agent',verified:{$ne:false}}).select('name email'):[]});
 });
 route('get','telephone/incoming/token',isFieldAgent,async(req,res)=>{
  if(!incomingAllowed(process.env,req.uid))return fail(res,403,'This account is not configured to receive calls');
  res.json({token:incomingToken(process.env,req.uid)});
 });
 route('post','telephone/provider-check',isAdmin,async(req,res)=>{
  try{res.json(await checkVoiceProvider(process.env));}catch{return fail(res,502,'Provider check unsuccessful. Verify Twilio credentials and configuration.');}
 });
 app.post('/api/telephone/webrtc/inbound',express.urlencoded({extended:false,limit:'16kb',parameterLimit:60}),wrap(async(req,res)=>{
  res.set('Cache-Control','no-store');const agent=incomingAgent(process.env,req.body,req.get('X-Twilio-Signature'));
  if(!agent)return res.status(403).type('text/xml').send(HANGUP);
  const user=await User.findById(agent);if(!user||user.verified===false||!isFieldAgent(user))return res.type('text/xml').send(HANGUP);
  // No caller number or call contents stored. Inbound calls are not linked to a case automatically.
  res.type('text/xml').send(incomingXml(process.env,agent));
 }));
 route('post','telephone/:id/webrtc',isFieldAgent,async(req,res)=>{
  if(!id(req.params.id)||req.body.authorizedContact!==true)return fail(res,400,'Confirm permission to contact the respondent');
  const t=await TelephoneTask.findOne({_id:req.params.id,agent:req.uid,status:{$in:active}}),s=t&&await Survey.findById(t.survey);
  if(!t||!s||!isAssigned(req.user,s)||s.archived||s.suspended||!webRtcConfigured(process.env)||!t.phone?.data||!/^\+[1-9]\d{7,14}$/.test(decryptMedia(t.phone).toString('utf8')))return fail(res,404,'Browser calling unavailable; use an assigned E.164 number');
  if(t.voipSid&&['queued','ringing','in-progress','unknown'].includes(t.voipStatus))return fail(res,409,'Refresh the existing call status in the telephone workspace before retrying');
  const grant=newGrant(),token=voiceToken(process.env,voiceIdentity(req.uid)),now=new Date();
  const claim=await TelephoneTask.findOneAndUpdate({_id:t._id,agent:req.uid,status:{$in:active},$or:[{voipRequestedAt:null},{voipRequestedAt:{$lt:new Date(Date.now()-120000)}}]},{$set:{browserGrantHash:grantHash(grant),browserGrantExpiry:new Date(Date.now()+90000),voipRequestedAt:now,voipStatus:'unknown'},$unset:{voipSid:1}});
  if(!claim)return fail(res,409,'Wait two minutes between call requests');
  await Audit.create({user:req.user.email,action:'Issued consent-confirmed browser call grant',survey:s._id});
  res.json({token,grant});
 });
 // This endpoint is provider-authenticated, not cookie-authenticated. A grant
 // cannot specify a number; the destination is resolved from the assigned task.
 app.post('/api/telephone/webrtc/twiml',express.urlencoded({extended:false,limit:'16kb',parameterLimit:60}),wrap(async(req,res)=>{
  res.set('Cache-Control','no-store');const hangup=()=>res.type('text/xml').send(HANGUP);
  if(!validVoiceWebhook(process.env,req.body,req.get('X-Twilio-Signature')))return res.status(403).type('text/xml').send(HANGUP);
  const {grant,CallSid,From}=req.body;
  if(typeof grant!=='string'||! /^[a-f0-9]{64}$/.test(grant)||!callSid(CallSid)||typeof From!=='string'||!/^client:agent_[a-f0-9]{24}$/.test(From))return hangup();
  const agent=From.slice('client:agent_'.length),hash=grantHash(grant);
  const t=await TelephoneTask.findOne({agent,status:{$in:active},browserGrantHash:hash,browserGrantExpiry:{$gt:new Date()}}),s=t&&await Survey.findById(t.survey),u=t&&await User.findById(agent);
  if(!t||!s||!u||u.verified===false||!isFieldAgent(u)||!isAssigned(u,s)||s.archived||s.suspended||!t.phone?.data)return hangup();
  const xml=browserDialXml(process.env,decryptMedia(t.phone).toString('utf8'));if(xml===HANGUP)return hangup();
  const consumed=await TelephoneTask.findOneAndUpdate({_id:t._id,agent,status:{$in:active},browserGrantHash:hash,browserGrantExpiry:{$gt:new Date()}},{$unset:{browserGrantHash:1,browserGrantExpiry:1},$set:{voipSid:CallSid,voipStatus:'in-progress'}});
  if(!consumed)return hangup();
  await Audit.create({user:u.email,action:'Connected assigned browser VoIP call',survey:s._id});
  res.type('text/xml').send(xml);
 }));
 route('post','telephone/:id/voip',canInterview,async(req,res)=>{
  if(!id(req.params.id)||req.body.authorizedContact!==true)return fail(res,400,'Confirm permission to contact this respondent');
  const t=await TelephoneTask.findOne({_id:req.params.id,agent:req.uid,status:{$in:active}}),s=t&&await Survey.findById(t.survey);
  const from=agentNumber(req.user.email);if(!t||!s||!isAssigned(req.user,s)||s.suspended||s.archived||!twilioConfigured(process.env)||!from||!t.phone?.data)return fail(res,404,'VoIP task unavailable');
  if(t.voipSid&&['queued','ringing','in-progress','unknown'].includes(t.voipStatus))return fail(res,409,'Refresh existing call status before starting another call');
  const claimed=await TelephoneTask.findOneAndUpdate({_id:t._id,status:{$in:active},$or:[{voipRequestedAt:null},{voipRequestedAt:{$lt:new Date(Date.now()-120000)}}]},{$set:{voipRequestedAt:new Date(),voipStatus:'unknown'},$unset:{voipSid:1,browserGrantHash:1,browserGrantExpiry:1}});if(!claimed)return fail(res,409,'Wait at least two minutes between requests');
  try{const result=await startCall(process.env,from,decryptMedia(t.phone).toString('utf8'));await TelephoneTask.updateOne({_id:t._id},{$set:{voipSid:result.sid,voipStatus:result.status}});await Audit.create({user:req.user.email,action:'Started assigned VoIP call',survey:s._id});res.json({status:result.status});}catch{return fail(res,502,'Call outcome unknown or rejected. Check your phone/provider console before retrying.');}
 });
 route('get','telephone/:id/voip',canInterview,async(req,res)=>{
  const t=id(req.params.id)&&await TelephoneTask.findOne({_id:req.params.id,agent:req.uid}),s=t&&await Survey.findById(t.survey);if(!t?.voipSid||!s||!isAssigned(req.user,s))return fail(res,404,'Call unavailable');
  try{const status=await readCall(process.env,t.voipSid);await TelephoneTask.updateOne({_id:t._id,voipSid:t.voipSid},{$set:{voipStatus:status}});res.json({status});}catch{return fail(res,502,'Provider status unavailable');}
 });
 route('post','telephone',isAdmin,async(req,res)=>{
  const {survey,agent,phone}=req.body,reference=String(req.body.reference||'').trim();
  if(!id(survey)||!id(agent)||!validPhone(phone)||!reference||reference.length>80)return fail(res,400,'Select survey and agent; add a reference and valid number');
  if(!process.env.MEDIA_ENCRYPTION_KEY)return fail(res,400,'Configure MEDIA_ENCRYPTION_KEY to encrypt telephone contact numbers');
  const s=await Survey.findById(survey),u=await User.findOne({_id:agent,role:'field-agent',verified:{$ne:false}});
  if(!s||!u||!isAssigned(u,s)||s.suspended||s.archived)return fail(res,400,'Assign the agent to this survey first');
  let dueAt;if(req.body.dueAt){dueAt=new Date(req.body.dueAt);if(!Number.isFinite(+dueAt))return fail(res,400,'Invalid callback date');}
  await TelephoneTask.create({survey,agent,phone:encryptMedia(Buffer.from(phone)),reference,dueAt});await Audit.create({user:req.user.email,action:'Assigned telephone interview',survey});res.json({ok:true});
 });
 route('patch','telephone/:id',canInterview,async(req,res)=>{
  if(!id(req.params.id))return fail(res,400,'Invalid task');const task=await TelephoneTask.findOne({_id:req.params.id,...(isAdmin(req.user)?{}:{agent:req.uid})});if(!task||!active.includes(task.status))return fail(res,404,'Task unavailable');
  const s=await Survey.findById(task.survey);if(!s||!isAssigned(req.user,s))return fail(res,404,'Survey unavailable');
  if(req.body.disposition==='cancelled'&&isAdmin(req.user)){await TelephoneTask.updateOne({_id:task._id,status:{$in:active}},{$set:{status:'cancelled'},$unset:{phone:1}});return res.json({ok:true});}
  if(!CALL_DISPOSITIONS.includes(req.body.disposition)||task.attempts.length>=100)return fail(res,400,'Choose a valid disposition; maximum 100 attempts');
  const disposition=req.body.disposition,status=['refused','wrong-number'].includes(disposition)?disposition:disposition==='callback'?'callback':'open';
  let dueAt;if(disposition==='callback'){dueAt=new Date(req.body.dueAt);if(!Number.isFinite(+dueAt)||dueAt<=new Date())return fail(res,400,'Set a future callback date');}
  await TelephoneTask.updateOne({_id:task._id,status:{$in:active}},{$set:{status,...(dueAt?{dueAt}:{})},$push:{attempts:{disposition,at:new Date(),agent:req.uid}},...(['refused','wrong-number'].includes(status)?{$unset:{phone:1}}:{})});res.json({ok:true});
 });
 route('get','research/audio-audit/:id',qa,async(req,res)=>{
  if(!id(req.params.id))return fail(res,404,'Recording unavailable');
  const answer=await Answer.findOne({_id:req.params.id,audioAuditConsent:true,audioAuditFile:{$ne:null},...(isAdmin(req.user)?{}:{agent:{$ne:req.uid}})}).select('survey audioAuditFile');
  const file=answer&&await StoredFile.findOne({_id:answer.audioAuditFile,survey:answer.survey});if(!file||!/^audio\//.test(file.type))return fail(res,404,'Recording unavailable');
  await Audit.create({user:req.user.email,action:'Accessed consent-based audio audit',survey:answer.survey});res.set({'Content-Type':file.type,'X-Content-Type-Options':'nosniff'}).send(decryptMedia(file));
 });
}
