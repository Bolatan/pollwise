import { Company, Setting } from './db';
import { choices } from './logic';

export async function deck(survey, rows, user) {
  const Pptx = (await import('pptxgenjs')).default, p = new Pptx();
  const client = user.company && (await Company.findById(user.company))?.logo, agency = (await Setting.findById('agency'))?.value;
  const slide = title => {
    const s = p.addSlide(), img = (data, x) => data && s.addImage({ data, x, y: 0.15, w: 1.2, h: 0.6, sizing: { type: 'contain', w: 1.2, h: 0.6 } });
    img(client, 0.3); img(agency, 8.5);
    s.addText(title, { x: 0.4, y: 0.8, w: 9.2, h: 0.7, fontSize: 20, bold: true });
    return s;
  };
  const bars = (title, labels, series, opts = {}) => slide(title).addChart(p.ChartType.bar, series.map(x => ({ ...x, labels })), { x: 0.4, y: 1.6, w: 9.2, h: 3.8, showValue: true, showLegend: series.length > 1, ...opts });
  const table = (title, lines) => { for (let i = 0; i < lines.length; i += 10) slide(title).addTable(lines.slice(i, i + 10).map(l => l.map(text => ({ text: String(text).slice(0, 200) }))), { x: 0.4, y: 1.6, w: 9.2, fontSize: 11 }); };
  slide(survey.title).addText(`${survey.project || ''}\n${rows.length} responses`, { x: 0.4, y: 2, w: 9, h: 1.5 });
  survey.questions.forEach((q, i) => {
    const raw = rows.map(r => r.values[i]).filter(v => v !== '' && v != null && !(Array.isArray(v) && !v.length));
    const count = (list, k) => list.filter(v => String(v) === String(k)).length;
    if (!raw.length) return table(q.text, [['No answers']]);
    if (q.type === 'matrix') bars(q.text, q.rows, q.options.map(o => ({ name: o, values: q.rows.map((_, n) => count(raw.map(v => v[n]), o)) })));
    else if (q.type === 'ranking') bars(q.text + ' (average position, 1 is best)', q.options, [{ name: 'Average', values: q.options.map(o => +(raw.reduce((a, v) => a + v.indexOf(o) + 1, 0) / raw.length).toFixed(2)) }]);
    else if (['photo', 'audio', 'video', 'file', 'signature'].includes(q.type)) table(q.text, [[`${raw.length} ${q.type} files collected (viewable by admins in the app)`]]);
    else if (q.type === 'number') { const n = raw.map(Number); table(q.text, [['Answers', 'Average', 'Lowest', 'Highest'], [n.length, (n.reduce((a, b) => a + b) / n.length).toFixed(2), n.reduce((a, b) => Math.min(a, b)), n.reduce((a, b) => Math.max(a, b))]]); }
    else if(q.type==='xlsform')table(q.text,[[raw.length+' structured responses; use JSON/analytics export for nested details']]);
    else if (['text', 'long', 'email', 'date'].includes(q.type)) table(q.text, raw.map(v => [v]));
    else { const keys = choices(q); bars(q.text, keys.map(String), [{ name: 'Responses', values: keys.map(k => count(raw.flat(), k)) }]); }
  });
  return p.write({ outputType: 'nodebuffer' });
}
