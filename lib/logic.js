export const TYPES = { text: 'Short text', long: 'Long text', single: 'Single choice', multi: 'Multiple choice', dropdown: 'Dropdown', rating: 'Rating 1–5', nps: 'Net Promoter Score 0–10', date: 'Date', matrix: 'Likert matrix', ranking: 'Ranking' };
export const hasOptions = t => ['single', 'multi', 'dropdown', 'matrix', 'ranking'].includes(t);
Object.assign(TYPES, { email: 'Email', number: 'Number', yesno: 'Yes / No', photo: 'Photo', audio: 'Audio recording', video: 'Video recording', file: 'File upload' });
export const canSkip = t => ['yesno', 'single', 'dropdown', 'rating', 'nps'].includes(t);
export const choices = q => q.type === 'yesno' ? ['Yes', 'No'] : q.type === 'rating' ? [1, 2, 3, 4, 5] : q.type === 'nps' ? [...Array(11).keys()] : [...q.options];
// skipTo is a question number; 0 ends the survey
export function visible(questions, values) {
  const shown = questions.map(() => false);
  for (let i = 0; i < questions.length;) {
    shown[i] = true;
    const q = questions[i];
    if (q.skipIf && q.skipTo != null && String(values[i] ?? '') === q.skipIf) i = q.skipTo === 0 ? questions.length : Math.max(q.skipTo - 1, i + 1);
    else i++;
  }
  return shown;
}
