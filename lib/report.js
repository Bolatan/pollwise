import {sensitiveQuestion} from './structured-fields';
import { approvedFilter } from './research-policy';
import ExcelJS from 'exceljs';
import { Company, Setting, Answer } from './db';

export async function logos(companyId) {
  const company = companyId && (await Company.findById(companyId))?.logo, agency = (await Setting.findById('agency'))?.value;
  return [company, agency].filter(Boolean);
}
export async function workbook(table, companyId) {
  const book = new ExcelJS.Workbook(), sheet = book.addWorksheet('Results'), images = await logos(companyId);
  if (images.length) { sheet.addRows([[], [], [], []]); images.forEach((base64, i) => sheet.addImage(book.addImage({ base64, extension: base64.startsWith('data:image/png') ? 'png' : 'jpeg' }), { tl: { col: i * 3, row: 0 }, ext: { width: 140, height: 70 } })); }
  sheet.addRows(table);
  return Buffer.from(await book.xlsx.writeBuffer());
}
// the client version: no respondent names and no media
export async function clientWorkbook(survey, companyId) {
  const rows = await Answer.find({ survey: survey._id, ...approvedFilter }).sort('createdAt').lean();
  const qs = survey.questions, media = ['photo', 'audio', 'video', 'file', 'signature'];
  return workbook([['Date', ...qs.map(q => q.text)], ...rows.map(r => [r.createdAt.toISOString(), ...qs.map((q, i) =>
    sensitiveQuestion(q) ? '' : q.type === 'matrix' ? q.rows.map((row, n) => `${row}: ${r.values[i]?.[n] || ''}`).join('; ') : q.type==='xlsform'?JSON.stringify(r.values[i]??{}):[].concat(r.values[i] ?? '').join('; '))])], companyId);
}
