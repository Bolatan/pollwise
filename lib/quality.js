import {sensitiveQuestion} from './structured-fields.js';
import {checkAnswers,MEDIA} from './public-survey.js';
export function advisoryFlags(questions,values){
 const flags=[];
 questions.forEach((q,i)=>{const v=values[i];if(v==null||v===''||!['number','calculate','rating','nps'].includes(q.type))return;const n=Number(v);if(!Number.isFinite(n))return;if(q.qaMin!=null&&n<q.qaMin)flags.push('Question '+(i+1)+': below expected range');if(q.qaMax!=null&&n>q.qaMax)flags.push('Question '+(i+1)+': above expected range');});
 return flags;
}
export function correction(questions,original,requested){
 if(!Array.isArray(requested)||requested.length!==questions.length)return {error:'Complete the correction form'};
 for(let i=0;i<questions.length;i++)if(sensitiveQuestion(questions[i])&&JSON.stringify(original[i]??'')!==JSON.stringify(requested[i]??''))return {error:'Attachment answers cannot be edited during review'};
 const checked=checkAnswers(questions,requested,{storedMedia:true});if(checked.error)return checked;
 const changes=[];
 for(let i=0;i<questions.length;i++){if(JSON.stringify(original[i]??'')===JSON.stringify(checked.values[i]??''))continue;if(sensitiveQuestion(questions[i]))return {error:'Correction would alter attachment visibility; return the interview instead'};changes.push({question:i,before:original[i]??'',after:checked.values[i]??''});}
 if(!changes.length)return {error:'No answer changes'};
 return {values:checked.values,changes};
}
export const discrepancies=(original,followup,questions=[])=>followup.map((value,i)=>JSON.stringify(questions[i]?.type==='multi'&&Array.isArray(value)?[...value].sort():value??'')===JSON.stringify(questions[i]?.type==='multi'&&Array.isArray(original[i])?[...original[i]].sort():original[i]??'')?null:i).filter(i=>i!==null);
