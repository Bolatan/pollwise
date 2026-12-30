import { calculate } from './calculation.js';
export const TYPES = { text: 'Short text', long: 'Long text', single: 'Single choice', multi: 'Multiple choice', dropdown: 'Dropdown', rating: 'Rating 1–5', nps: 'Net Promoter Score 0–10', date: 'Date', matrix: 'Likert matrix', ranking: 'Ranking', repeat: 'Repeat group', calculate:'Calculated value', barcode:'Barcode / QR code',xlsform:'Structured XLSForm (import)' };
export const hasOptions = t => ['single', 'multi', 'dropdown', 'matrix', 'ranking', 'repeat'].includes(t);
Object.assign(TYPES, { email: 'Email', number: 'Number', yesno: 'Yes / No', photo: 'Photo', audio: 'Audio recording', video: 'Video recording', file: 'File upload', signature:'Drawn signature' });
export const canSkip = t => ['yesno', 'single', 'dropdown', 'rating', 'nps'].includes(t);
export const choices = q => q.type === 'yesno' ? ['Yes', 'No'] : q.type === 'rating' ? [1, 2, 3, 4, 5] : q.type === 'nps' ? [...Array(11).keys()] : [...q.options];
// Relevance references an earlier visible answer; hidden/unanswered sources never qualify.
export const relevanceOperators={eq:'Equals',ne:'Does not equal',contains:'Contains selected option',gte:'At least',lte:'At most'};
export function matchesRelevance(q,shown,values){
  if(q.relevanceSource==null||q.relevanceSource==='')return true;
  const source=Number(q.relevanceSource);
  if(!shown[source])return false;
  const v=values[source],target=q.relevanceValue;
  if(v==null||v===''||Array.isArray(v)&&!v.length)return false;
  switch(q.relevanceOp){
    case 'eq':return !Array.isArray(v)&&String(v)===target;
    case 'ne':return !Array.isArray(v)&&String(v)!==target;
    case 'contains':return Array.isArray(v)&&v.includes(target);
    case 'gte':case 'lte':return !Array.isArray(v)&&Number.isFinite(Number(v))&&(q.relevanceOp==='gte'?Number(v)>=Number(target):Number(v)<=Number(target));
    default:return false;
  }
}
// skipTo is a question number; 0 ends the survey
export function resolveAnswers(questions, input) {
  const values=questions.map((_,i)=>input[i]??'');
  const shown = questions.map(() => false);
  for (let i = 0; i < questions.length;) {
    const q = questions[i];
    if(!matchesRelevance(q,shown,values)){values[i]='';i++;continue;}
    if(q.type==='calculate')values[i]=calculate(q.formula,i,values.map((v,n)=>shown[n]?v:''));
    shown[i] = true;
    if (q.skipIf && q.skipTo != null && String(values[i] ?? '') === q.skipIf) i = q.skipTo === 0 ? questions.length : Math.max(q.skipTo - 1, i + 1);
    else i++;
  }
  return {shown,values:values.map((v,i)=>shown[i]?v:'')};
}
export const visible=(questions,values)=>resolveAnswers(questions,values).shown;

const orders = new WeakMap();
// Display order only: answers are stored by value. Cached so it stays put while answering.
export const displayOptions = q => {
  if (!q.shuffle || !['single', 'multi', 'dropdown'].includes(q.type)) return choices(q);
  if (!orders.has(q.options)) {
    const list = [...q.options];
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
    orders.set(q.options, list);
  }
  return orders.get(q.options);
};
