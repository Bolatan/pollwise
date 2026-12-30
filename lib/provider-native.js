import crypto from 'node:crypto';
const e164=x=>typeof x==='string'&&/^\+[1-9]\d{7,14}$/.test(x);
export const twilioConfigured=env=>/^AC[a-f0-9]{32}$/i.test(env.TWILIO_ACCOUNT_SID||'')&&Boolean(env.TWILIO_AUTH_TOKEN)&&e164(env.TWILIO_FROM_NUMBER);
export function agentNumber(email,env=process.env){try{const mapping=JSON.parse(env.TWILIO_AGENT_NUMBERS||'{}'),number=Object.hasOwn(mapping,email)?mapping[email]:null;return e164(number)?number:null;}catch{return null;}}
export function twilioRequest(env,agent,respondent){
 if(!twilioConfigured(env)||!e164(agent)||!e164(respondent)||agent===respondent)throw Error('VoIP numbers or configuration unavailable');
 return {url:'https://api.twilio.com/2010-04-01/Accounts/'+env.TWILIO_ACCOUNT_SID+'/Calls.json',headers:{Authorization:'Basic '+Buffer.from(env.TWILIO_ACCOUNT_SID+':'+env.TWILIO_AUTH_TOKEN).toString('base64'),'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({To:agent,From:env.TWILIO_FROM_NUMBER,Twiml:'<Response><Dial timeout="25" timeLimit="1800"><Number>'+respondent+'</Number></Dial></Response>',Timeout:'25'})};
}
export const callSid=s=>typeof s==='string'&&/^CA[a-f0-9]{32}$/i.test(s);
export const callStatus=s=>['queued','ringing','in-progress','completed','busy','failed','no-answer','canceled'].includes(s)?s:'unknown';
export async function startCall(env,agent,recipient,fetcher=fetch){const {url,headers,body}=twilioRequest(env,agent,recipient);const res=await fetcher(url,{method:'POST',headers,body,signal:AbortSignal.timeout(12000)});if(!res.ok)throw Error('VoIP provider rejected the request');const d=await res.json();if(!callSid(d.sid))throw Error('VoIP provider returned no valid call reference');return {sid:d.sid,status:callStatus(d.status)};}
export async function readCall(env,sid,fetcher=fetch){if(!twilioConfigured(env)||!callSid(sid))throw Error('Call unavailable');const res=await fetcher('https://api.twilio.com/2010-04-01/Accounts/'+env.TWILIO_ACCOUNT_SID+'/Calls/'+sid+'.json',{headers:{Authorization:'Basic '+Buffer.from(env.TWILIO_ACCOUNT_SID+':'+env.TWILIO_AUTH_TOKEN).toString('base64')},signal:AbortSignal.timeout(10000)});if(!res.ok)throw Error('Call status unavailable');return callStatus((await res.json()).status);}
export const sheetsConfigured=env=>Boolean(env.GOOGLE_SHEETS_CLIENT_EMAIL&&env.GOOGLE_SHEETS_PRIVATE_KEY&&/^[A-Za-z0-9_-]{20,120}$/.test(env.GOOGLE_SHEETS_SPREADSHEET_ID||''));
export function googleAssertion(env,now=Date.now()){
 if(!sheetsConfigured(env))throw Error('Google Sheets is not configured');const iat=Math.floor(now/1000),encode=x=>Buffer.from(JSON.stringify(x)).toString('base64url');
 const body=encode({alg:'RS256',typ:'JWT'})+'.'+encode({iss:env.GOOGLE_SHEETS_CLIENT_EMAIL,scope:'https://www.googleapis.com/auth/spreadsheets',aud:'https://oauth2.googleapis.com/token',iat,exp:iat+300});
 return body+'.'+crypto.sign('RSA-SHA256',Buffer.from(body),env.GOOGLE_SHEETS_PRIVATE_KEY.replace(/\\n/g,'\n')).toString('base64url');
}
export async function publishSheet(env,dataset,fetcher=fetch){
 const jwt=googleAssertion(env),tokenResponse=await fetcher('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:jwt}),signal:AbortSignal.timeout(10000)});
 if(!tokenResponse.ok)throw Error('Google authentication failed');const token=(await tokenResponse.json()).access_token;if(typeof token!=='string'||!token)throw Error('Google authentication failed');
 const headers={Authorization:'Bearer '+token,'Content-Type':'application/json'},base='https://sheets.googleapis.com/v4/spreadsheets/'+env.GOOGLE_SHEETS_SPREADSHEET_ID;
 const title='FieldSense_'+new Date().toISOString().replace(/[^0-9]/g,'')+'_'+crypto.randomBytes(3).toString('hex');
 const values=[dataset.columns.map(c=>c.name),...dataset.rows.map(r=>r.map(v=>v??''))];
 if(values.length>10001||values.some(r=>r.some(v=>typeof v==='string'&&v.length>49000))||Buffer.byteLength(JSON.stringify(values))>3e6)throw Error('Dataset exceeds provider limits; narrow date range');
 const created=await fetcher(base+':batchUpdate',{method:'POST',headers,body:JSON.stringify({requests:[{addSheet:{properties:{title,gridProperties:{rowCount:Math.max(100,values.length),columnCount:Math.max(10,values[0].length)}}}}]}),signal:AbortSignal.timeout(12000)});
 if(!created.ok)throw Error('Google could not create a new worksheet');const sheetId=(await created.json()).replies?.[0]?.addSheet?.properties?.sheetId;
 const updated=await fetcher(base+'/values/'+encodeURIComponent("'"+title+"'!A1")+'?valueInputOption=RAW',{method:'PUT',headers,body:JSON.stringify({majorDimension:'ROWS',values}),signal:AbortSignal.timeout(12000)});
 if(!updated.ok)throw Error('Google could not write the worksheet; a blank tab may remain');
 return {title,rows:dataset.rows.length,url:'https://docs.google.com/spreadsheets/d/'+env.GOOGLE_SHEETS_SPREADSHEET_ID+'/edit'+(Number.isInteger(sheetId)?'#gid='+sheetId:'')};
}
const uuid=x=>typeof x==='string'&&/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(x);
export const powerBiConfigured=env=>[env.POWERBI_TENANT_ID,env.POWERBI_CLIENT_ID,env.POWERBI_WORKSPACE_ID,env.POWERBI_DATASET_ID].every(uuid)&&Boolean(env.POWERBI_CLIENT_SECRET);
export async function refreshPowerBi(env,fetcher=fetch){
 if(!powerBiConfigured(env))throw Error('Power BI is not configured');
 const res=await fetcher('https://login.microsoftonline.com/'+env.POWERBI_TENANT_ID+'/oauth2/v2.0/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'client_credentials',client_id:env.POWERBI_CLIENT_ID,client_secret:env.POWERBI_CLIENT_SECRET,scope:'https://analysis.windows.net/powerbi/api/.default'}),signal:AbortSignal.timeout(10000)});
 if(!res.ok)throw Error('Power BI authentication failed');const token=(await res.json()).access_token;if(!token)throw Error('Power BI authentication failed');
 const response=await fetcher('https://api.powerbi.com/v1.0/myorg/groups/'+env.POWERBI_WORKSPACE_ID+'/datasets/'+env.POWERBI_DATASET_ID+'/refreshes',{method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({notifyOption:'NoNotification'}),signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error('Power BI refresh request rejected');return {accepted:true};
}
export function zapierConfigured(env){try{const u=new URL(env.ZAPIER_WEBHOOK_URL);return u.origin==='https://hooks.zapier.com'&&!u.username&&!u.password&&!u.search&&!u.hash&&/^\/hooks\/catch\/\d+\/[A-Za-z0-9_-]+\/?$/.test(u.pathname);}catch{return false;}}
export async function pushZapier(env,dataset,fetcher=fetch){
 if(!zapierConfigured(env))throw Error('Zapier is not configured');const body=JSON.stringify(dataset);if(Buffer.byteLength(body)>1e6)throw Error('Narrow date range for Zapier');
 const result=await fetcher(env.ZAPIER_WEBHOOK_URL,{method:'POST',headers:{'Content-Type':'application/json'},body,redirect:'error',signal:AbortSignal.timeout(12000)});if(!result.ok)throw Error('Zapier request rejected');return {accepted:true,rows:dataset.rows.length};
}
