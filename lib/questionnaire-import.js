import { TYPES, hasOptions } from './logic.js';

export const MAX_SURVEY_QUESTIONS = 50;

const typeAliases = {
  text:'text', 'short text':'text', long:'long', 'long text':'long', 'open-ended':'long',
  single:'single', 'single choice':'single', multi:'multi', 'multiple choice':'multi', dropdown:'dropdown',
  yesno:'yesno', 'yes/no':'yesno', 'yes / no':'yesno', rating:'rating', nps:'nps', date:'date', number:'number', email:'email'
};

const blank = text => ({text, type:'long', options:[], rows:[], required:false});
const strip = s => s.trim().replace(/^\*\*|\*\*$/g,'').trim();
const optionsFrom = s => s.split(/\s*\/\s*|\s*;\s*|\s*,\s*/).map(strip).filter(Boolean);

// Support the assistant's line format and legacy numbered/manual drafts.
export function questionsFromDraft(draft) {
  if (typeof draft !== 'string') return [];
  const blocks=[];
  let current;
  for (const raw of draft.split(/\r?\n/)) {
    const line=raw.trim().replace(/^\*\*(\d+[.)])\*\*/,'$1');
    const numbered=line.match(/^(?:\*\*)?(?:Q(?:uestion)?\s*)?\d+[.) :]\s*(.+)$/i);
    if (numbered) {
      current=strip(numbered[1]);
      blocks.push(current);
    } else if (/\?\s*$/.test(line) && !/^#/.test(line)) {
      current=strip(line.replace(/^[-*•]\s+/,''));
      blocks.push(current);
    } else if (current && /^[-*•]\s+/.test(line)) {
      current+=' / '+strip(line.replace(/^[-*•]\s+/,''));
      blocks[blocks.length-1]=current;
    }
  }
  return blocks.map(raw=>{
    raw=raw.replace(/\*\*/g,'');
    const parts=raw.split(/\s*\|\s*/);
    const question=blank(strip(parts[0]));
    if (parts.length>=2) {
      const name=parts[1].trim().toLowerCase();
      const type=Object.hasOwn(typeAliases,name)?typeAliases[name]:null;
      if(type) {
        question.type=type;
        if(hasOptions(type)) question.options=optionsFrom(parts.slice(2).join(' | '));
        return question;
      }
    }
    // Strip answer hints only where the question text ends before the hint.
    const m=raw.match(/^(.*?\?)\s*\(([^()]*)\)\s*\.?$/);
    if (m) {
      question.text=strip(m[1]);
      const hint=m[2].trim(), cleaned=hint.replace(/;\s*if\b.*$/i,'');
      if (/^yes\s*\/\s*no$/i.test(cleaned)) question.type='yesno';
      else if (/^(?:optional,\s*)?open[- ]ended/i.test(hint)) question.type='long';
      else if (/[\/;]/.test(cleaned)) {
        const options=optionsFrom(cleaned);
        if(options.length>=2){question.type='single';question.options=options;}
      }
    }
    return question;
  }).filter(q=>q.text);
}

const limitText=(v,n,label)=>{
  if(typeof v!=='string'||!v.trim()||v.trim().length>n)throw new Error(label+' is required (max '+n+' characters)');
  return v.trim();
};
const list=(v,label,min)=>{
  if(!Array.isArray(v)||v.length>30)throw new Error(label+' must contain at most 30 entries');
  const values=v.map(x=>limitText(x,200,label));
  if(values.length<min||new Set(values.map(x=>x.toLowerCase())).size!==values.length)throw new Error(label+' needs '+min+' or more distinct entries');
  return values;
};

// Never trust provider-supplied fields, IDs, or jump instructions.
export function validateImportedQuestions(input) {
  if(!Array.isArray(input)||input.length<1||input.length>MAX_SURVEY_QUESTIONS)throw new Error('Import 1 to 50 questions');
  return input.map((q,i)=>{
    const label='Question '+(i+1);
    if(!q||typeof q!=='object'||!Object.hasOwn(TYPES,q.type))throw new Error(label+': choose a valid answer type');
    const text=limitText(q.text,1000,label);
    const options=hasOptions(q.type)?list(q.options,label+' options',2):[];
    const rows=q.type==='matrix'?list(q.rows,label+' statements',1):[];
    return {text,type:q.type,options,rows,required:q.required===true,skipIf:'',skipTo:null};
  });
}

export function appendImportedQuestions(existing, imported) {
  if(!Array.isArray(existing)||existing.length+imported.length>MAX_SURVEY_QUESTIONS)throw new Error('A survey can have at most 50 questions in total');
  return [...existing,...imported];
}

export function importRequest(body) {
  const questions=validateImportedQuestions(body?.questions);
  if(body.destination==='new')return {destination:'new', title:limitText(body.title,200,'Survey title'), questions};
  if(body.destination!=='existing'||typeof body.surveyId!=='string'||! /^[a-f0-9]{24}$/i.test(body.surveyId))throw new Error('Select an existing survey');
  if(!Number.isSafeInteger(body.expectedVersion)||body.expectedVersion<1)throw new Error('Refresh the survey list before importing');
  return {destination:'existing',surveyId:body.surveyId,expectedVersion:body.expectedVersion,questions};
}
