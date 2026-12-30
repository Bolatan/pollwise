import {compileStructuredForm,checkStructured} from './structured-form.js';
import {compileFormula} from './calculation.js';
import {normalizeTranslations} from './translations.js';
// Declarative constraints are shared by the builder, collection UI and API.
// No runtime expression evaluation, remote code or unbounded regular expressions.
export const constraintTypes = {number:['min','max'],text:['minLength','maxLength'],long:['minLength','maxLength'],multi:['minChoices','maxChoices']};
const opt = v => v == null || v === '' ? undefined : Number(v);
export function normalizeRules(question) {
 const keys=constraintTypes[question.type]||[], result={};
 if(question.type==='number'&&question.integerOnly===true)result.integerOnly=true;
 for(const k of keys){const n=opt(question[k]);if(n===undefined)continue;if(!Number.isFinite(n)||Math.abs(n)>1e12||(k.includes('Length')&&(!Number.isInteger(n)||n<0||n>2000))||(k.includes('Choices')&&(!Number.isInteger(n)||n<0||n>30)))throw new Error('Invalid '+k);result[k]=n;}
 if(keys.length===2&&result[keys[0]]!==undefined&&result[keys[1]]!==undefined&&result[keys[0]]>result[keys[1]])throw new Error('Minimum must not exceed maximum');
 const seconds=opt(question.minSeconds);if(seconds!==undefined){if(!Number.isInteger(seconds)||seconds<0||seconds>3600)throw new Error('Minimum time must be 0–3600 seconds');result.minSeconds=seconds;}
 const hint=String(question.hint||'').trim();if(hint.length>500)throw new Error('Hint must be no more than 500 characters');if(hint)result.hint=hint;
 return result;
}
export function answerConstraint(q,value){
 if(q.type==='xlsform')return checkStructured(q.xls,value,{allowSensitive:true}).error||'';
 if(value==null||value===''||(Array.isArray(value)&&!value.length))return '';
 if(q.type==='number'){const n=Number(value);if(!Number.isFinite(n))return 'Enter a valid number.';if(q.integerOnly&&!Number.isInteger(n))return 'Enter a whole number.';if(q.min!=null&&n<q.min)return `Enter a number of at least ${q.min}.`;if(q.max!=null&&n>q.max)return `Enter a number no greater than ${q.max}.`;}
 if(['text','long'].includes(q.type)){const n=String(value).length;if(q.minLength!=null&&n<q.minLength)return `Enter at least ${q.minLength} characters.`;if(q.maxLength!=null&&n>q.maxLength)return `Enter no more than ${q.maxLength} characters.`;}
 if(q.type==='multi'){const n=Array.isArray(value)?value.length:0;if(q.minChoices!=null&&n<q.minChoices)return `Select at least ${q.minChoices} options.`;if(q.maxChoices!=null&&n>q.maxChoices)return `Select no more than ${q.maxChoices} options.`;}
 return '';
}
export function questionAudit(questions,shown,raw){
 const entries=[];const flags=[];
 questions.forEach((q,i)=>{if(!shown[i]||!(q.minSeconds>0))return;const elapsed=Array.isArray(raw)?raw[i]:undefined;const seconds=typeof elapsed==='number'&&Number.isFinite(elapsed)&&elapsed>=0&&elapsed<=86400?Math.round(elapsed*10)/10:null;
 entries.push({question:i,seconds});if(seconds===null)flags.push(`Question ${i+1}: timing unavailable`);else if(seconds<q.minSeconds)flags.push(`Question ${i+1}: completed faster than ${q.minSeconds}s`);});return {entries,flags};
}
export function normalizeQuestionRules(questions){return questions.map((q,i)=>{
 const {integerOnly,min,max,minLength,maxLength,minChoices,maxChoices,minSeconds,hint,qaMin,qaMax,relevanceSource,relevanceOp,relevanceValue,formula,translations,xls,...base}=q;
 const result={...base,...normalizeRules(q)};
 if(q.type==='xlsform'){result.xls=compileStructuredForm(xls).source;result.required=true;}
 if(q.type==='calculate'){compileFormula(formula,i);result.formula=formula;result.required=false;}
 if(['number','calculate','rating','nps'].includes(q.type)){for(const k of ['qaMin','qaMax']){const v=opt(q[k]);if(v!==undefined){if(!Number.isFinite(v)||Math.abs(v)>1e12)throw Error('Invalid advisory threshold');result[k]=v;}}if(result.qaMin!=null&&result.qaMax!=null&&result.qaMin>result.qaMax)throw Error('Expected minimum must not exceed maximum');}
 const labels=normalizeTranslations(q);if(labels?.length)result.translations=labels;
 if(relevanceSource==null||relevanceSource==='')return result;
 const index=Number(relevanceSource),source=questions[index],value=String(relevanceValue??'').trim();
 if(!Number.isInteger(index)||index<0||index>=i||!value||value.length>200)throw Error('Conditional display must reference an earlier question and a comparison value');
 const numeric=['number','rating','nps','calculate'].includes(source.type),scalar=['text','long','single','dropdown','yesno','date','email','number','rating','nps','calculate','barcode'].includes(source.type);
 if(!(['eq','ne'].includes(relevanceOp)&&scalar||relevanceOp==='contains'&&source.type==='multi'||['gte','lte'].includes(relevanceOp)&&numeric&&Number.isFinite(Number(value))))throw Error('Conditional display operator does not match the earlier answer type');
 return {...result,relevanceSource:index,relevanceOp,relevanceValue:value};
 });}
