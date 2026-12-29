export const TYPES = { text: 'Short text', long: 'Long text', single: 'Single choice', multi: 'Multiple choice', dropdown: 'Dropdown', rating: 'Rating 1–5', nps: 'Net Promoter Score 0–10', date: 'Date', matrix: 'Likert matrix', ranking: 'Ranking' };
export const hasOptions = t => ['single', 'multi', 'dropdown', 'matrix', 'ranking'].includes(t);
Object.assign(TYPES, { email: 'Email', number: 'Number', yesno: 'Yes / No', photo: 'Photo', audio: 'Audio recording', video: 'Video recording', file: 'File upload' });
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
export function visible(questions, values) {
  const shown = questions.map(() => false);
  for (let i = 0; i < questions.length;) {
    const q = questions[i];
    if(!matchesRelevance(q,shown,values)){i++;continue;}
    shown[i] = true;
    if (q.skipIf && q.skipTo != null && String(values[i] ?? '') === q.skipIf) i = q.skipTo === 0 ? questions.length : Math.max(q.skipTo - 1, i + 1);
    else i++;
  }
  return shown;
}
