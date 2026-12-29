import { cleanRepeat } from './repeat.js';
import { choices, visible } from './logic.js';
import { answerConstraint } from './field-rules.js';

export const MEDIA = ['photo', 'audio', 'video', 'file'];
export const publicBlock = s => s.questions.some(q => MEDIA.includes(q.type)) ? 'Public links do not support upload or recording questions.'
  : s.identified ? 'Public links do not support identified surveys.' : '';

function clean(q, v) {
  if (q.type === 'repeat') return cleanRepeat(q.options, v);
  if (q.type === 'matrix') return q.rows.map((_, r) => q.options.includes(v?.[r]) ? v[r] : '');
  if (q.type === 'multi' || q.type === 'ranking') {
    const list = Array.isArray(v) ? [...new Set(v)].filter(x => q.options.includes(x)) : [];
    return q.type === 'ranking' && list.length !== q.options.length ? [] : list;
  }
  if (['single', 'dropdown', 'rating', 'nps', 'yesno'].includes(q.type)) return choices(q).includes(v) ? v : '';
  if (q.type === 'date') return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
  if (q.type === 'number') return v !== '' && v != null && Number.isFinite(Number(v)) ? String(Number(v)) : '';
  if (q.type === 'email') return /^\S+@\S+\.\S+$/.test(v) ? String(v).slice(0, 200) : '';
  return String(v || '').slice(0, 2000);
}

export function checkAnswers(questions, input) {
  const raw = Array.isArray(input) ? input : [];
  const values = questions.map((q, i) => clean(q, raw[i]));
  const shown = visible(questions, values);
  for (const [i, q] of questions.entries()) {
    if (!shown[i]) { values[i] = ''; continue; }
    const v = values[i];
    const broken = answerConstraint(q, ['number', 'text', 'long'].includes(q.type) ? raw[i] : v);
    if (broken) return { error: `${q.text}: ${broken}` };
    if (q.required && (v === '' || v.length === 0 || (q.type === 'matrix' && v.some(x => !x)))) return { error: `Please answer: ${q.text}` };
  }
  return { values };
}
