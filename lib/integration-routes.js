import {sheetsConfigured,publishSheet,powerBiConfigured,refreshPowerBi,zapierConfigured,pushZapier} from './provider-native';
import crypto from 'crypto';
import {Survey,Answer,User,IntegrationKey,Audit} from './db';
import {isAdmin} from './roles';
import {approvedFilter} from './research-policy';
import {integrationDataset,integrationDateFilter} from './integration-data';
const id=x=>typeof x==='string'&&/^[a-f0-9]{24}$/i.test(x);
const hash=x=>crypto.createHash('sha256').update(x).digest('hex');
export default function integrationRoutes(app,{auth,wrap,fail}){
 const admin=(method,path,fn)=>app[method]('/api/integrations'+path,auth,wrap(async(req,res)=>{res.set('Cache-Control','private, no-store');return isAdmin(req.user)?fn(req,res):fail(res,403,'Administrator required');}));
 admin('get','',async(req,res)=>res.json({sheetsAvailable:sheetsConfigured(process.env),powerBiAvailable:powerBiConfigured(process.env),zapierAvailable:zapierConfigured(process.env),surveys:await Survey.find({archived:{$ne:true},suspended:{$ne:true}}).select('title').limit(500),keys:await IntegrationKey.find().select('survey expiresAt').lean()}));
 admin('post','/:id/key',async(req,res)=>{
  if(!id(req.params.id)||!await Survey.exists({_id:req.params.id,archived:{$ne:true},suspended:{$ne:true}}))return fail(res,404,'Survey unavailable');
  const key='fsbi_'+crypto.randomBytes(32).toString('hex'),expiresAt=new Date(Date.now()+90*864e5);
  await IntegrationKey.findOneAndUpdate({survey:req.params.id},{$set:{digest:hash(key),createdBy:req.uid,expiresAt}},{upsert:true});await Audit.create({user:req.user.email,action:'Rotated survey analytics integration key',survey:req.params.id});res.json({key,expiresAt});
 });
 admin('delete','/:id/key',async(req,res)=>{if(!id(req.params.id))return fail(res,400,'Invalid survey');await IntegrationKey.deleteOne({survey:req.params.id});await Audit.create({user:req.user.email,action:'Revoked survey analytics integration key',survey:req.params.id});res.json({ok:true});});
 admin('post','/:id/:provider(sheets|zapier)',async(req,res)=>{
  if(req.body.confirmExport!==true||!(req.params.provider==='sheets'?sheetsConfigured(process.env):zapierConfigured(process.env))||!id(req.params.id))return fail(res,400,'Confirm an authorised export and configure the provider');
  const survey=await Survey.findOne({_id:req.params.id,archived:{$ne:true},suspended:{$ne:true}});if(!survey)return fail(res,404,'Survey unavailable');
  let dates;try{dates=integrationDateFilter(req.body.from,req.body.to);}catch(e){return fail(res,400,e.message);}
  const cursor=Answer.find({survey:survey._id,...approvedFilter,consent:true,...(Object.keys(dates).length?{createdAt:dates}:{})}).select('values createdAt source').sort({createdAt:1,_id:1}).limit(10001).lean().cursor();
  const rows=[];let size=0;try{for await(const row of cursor){size+=Buffer.byteLength(JSON.stringify(row));if(rows.length>=10000||size>3e6)return fail(res,400,'Narrow date range before publishing');rows.push(row);}}finally{await cursor.close();}
  try{const dataset=integrationDataset(survey,rows,req.body.layout||'wide'),result=req.params.provider==='sheets'?await publishSheet(process.env,dataset):await pushZapier(process.env,dataset);await Audit.create({user:req.user.email,action:'Published consented approved dataset to configured '+req.params.provider,survey:survey._id});res.json(result);}catch{return fail(res,502,'Publication failed; check provider configuration and limits. A blank sheet tab may remain if using Google Sheets.');}
 });
 admin('post','/powerbi/refresh',async(req,res)=>{
  if(req.body.confirmRefresh!==true||!powerBiConfigured(process.env))return fail(res,400,'Confirm the configured Power BI dataset refresh');
  try{const result=await refreshPowerBi(process.env);await Audit.create({user:req.user.email,action:'Requested configured Power BI dataset refresh'});res.json(result);}catch{return fail(res,502,'Power BI refresh request failed; check service principal and workspace permissions');}
 });
 app.get('/api/integrations/:id/data',wrap(async(req,res)=>{
  res.set('Cache-Control','private, no-store');const token=String(req.headers.authorization||'').match(/^Bearer (fsbi_[a-f0-9]{64})$/);
  if(!token||!id(req.params.id))return fail(res,401,'Invalid integration key');
  const key=await IntegrationKey.findOne({survey:req.params.id,digest:hash(token[1]),expiresAt:{$gt:new Date()}});if(!key)return fail(res,401,'Invalid or expired integration key');
  const user=await User.findById(key.createdBy);if(!isAdmin(user)||user.verified===false)return fail(res,401,'Integration authorisation revoked');
  const survey=await Survey.findOne({_id:key.survey,archived:{$ne:true},suspended:{$ne:true}});if(!survey)return fail(res,404,'Survey unavailable');
  let dates;try{dates=integrationDateFilter(req.query.from,req.query.to);}catch(e){return fail(res,400,e.message);}
  const cursor=Answer.find({survey:survey._id,...approvedFilter,consent:true,...(Object.keys(dates).length?{createdAt:dates}:{})}).select('values createdAt source').sort({createdAt:1,_id:1}).limit(10001).lean().cursor();
  const rows=[];let size=0;try{for await(const row of cursor){size+=Buffer.byteLength(JSON.stringify(row));if(rows.length>=10000||size>3.5e6)return fail(res,400,'Narrow date range (maximum 10,000 responses / 3.5 MB)');rows.push(row);}}finally{await cursor.close();}
  let data;try{data=integrationDataset(survey,rows,req.query.layout||'wide');}catch(e){return fail(res,400,e.message);}
  const json=JSON.stringify(data);if(Buffer.byteLength(json)>3.5e6)return fail(res,400,'Narrow date range (response exceeds size limit)');
  await Audit.create({user:user.email,action:'Live analytics integration export',survey:survey._id});res.type('application/json').send(json);
 }));
}
