import {validGps} from './gps.js';
import {resolveAnswers} from './logic.js';
const excluded=new Set(['photo','audio','video','file','signature','xlsform','calculate']);
const median=xs=>{const a=[...xs].sort((x,y)=>x-y);return a.length?(a[Math.floor((a.length-1)/2)]+a[Math.ceil((a.length-1)/2)])/2:null;};
const present=v=>v!==null&&v!==undefined&&v!==''&&(!Array.isArray(v)||v.length>0);
export function qualityMonitor(survey,rows){
 const active=rows.filter(r=>r.consent===true&&(r.questionnaireVersion||1)===(survey.questionnaireVersion||1));
 const durations=active.map(r=>r.duration).filter(x=>Number.isFinite(x)&&x>=0);
 const center=median(durations),mad=center===null?null:median(durations.map(x=>Math.abs(x-center)));
 const cutoff=durations.length>=10?Math.max(5,center-3*Math.max(1,1.4826*mad)):null;
 const duplicates=new Map(),agents=new Map(),cells=new Map();
 let short=0,missing=0;
 for(const r of active){
  const key=String(r.agent||'Self-service'),a=agents.get(key)||{agent:key,interviews:0,short:0,missing:0,flagged:0};a.interviews++;
  if(cutoff!==null&&Number.isFinite(r.duration)&&r.duration<cutoff){short++;a.short++;}
  const resolved=resolveAnswers(survey.questions,r.values||[]);
  const fields=survey.questions.flatMap((q,i)=>resolved.shown[i]&&!excluded.has(q.type)?[[i,present(resolved.values[i])?(q.type==='multi'?[...resolved.values[i]].sort():resolved.values[i]):null]]:[]);
  if(fields.some(([i,v])=>survey.questions[i].required&&!present(v))){missing++;a.missing++;}
  if(r.qaFlags?.length)a.flagged++;
  if(fields.filter(([,v])=>present(v)).length>=3){const signature=JSON.stringify(fields);duplicates.set(signature,(duplicates.get(signature)||0)+1);}
  agents.set(key,a);
  if((!r.qaStatus||r.qaStatus==='approved')&&r.gpsConsent===true&&validGps(r.gps)){
   const lat=Math.floor(r.gps.lat*4)/4+.125,lon=Math.floor(r.gps.lon*4)/4+.125,k=lat+','+lon;
   const cell=cells.get(k)||{lat,lon,count:0};cell.count++;cells.set(k,cell);
  }
 }
 return {total:active.length,excluded:rows.length-active.length,medianSeconds:center,shortThreshold:cutoff,short,missing,duplicateResponses:[...duplicates.values()].filter(x=>x>1).reduce((a,b)=>a+b,0),agents:[...agents.values()],cells:[...cells.values()]};
}
export function scheduleDue(frequency,date){return frequency==='daily'||frequency==='weekly'&&date.getUTCDay()===1||frequency==='monthly'&&date.getUTCDate()===1;}
