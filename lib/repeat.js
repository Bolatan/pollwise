// A repeat answer is a list of readable strings ("Name: Ada; Age: 5"), so results and exports show it as is.
export const parseEntry = (fields, entry) => {
  const parts = String(entry || '').split('; ');
  return fields.map((f, i) => (parts[i] || '').slice(f.length + 2));
};
export const formatEntry = (fields, values) => fields.map((f, i) => `${f}: ${String(values[i] || '').replaceAll(';', ',')}`).join('; ');
export const cleanRepeat = (fields, value) => (Array.isArray(value) ? value : []).slice(0, 30).map(entry => {
  const values = parseEntry(fields, String(entry).slice(0, 2000)).map(v => v.trim());
  return values.some(Boolean) ? formatEntry(fields, values) : '';
}).filter(Boolean);
