export const blank = () => ({ text: '', type: 'text', options: '', rows: '', required: false, skipIf: '', skipTo: '' });
export const noSkip = list => list.map(({relevanceSource,relevanceOp,relevanceValue,formula,...q}) => ({ ...q, skipIf: '', skipTo: '' }));
export const split = text => [...new Set((text || '').split(',').map(o => o.trim()).filter(Boolean))];
export const prepare = q => ({ ...q, skipTo: q.skipIf && q.skipTo !== '' ? Number(q.skipTo) : null, options: split(q.options), rows: split(q.rows) });
export const fromStored = q => ({ ...q, options: (q.options||[]).join(', '), rows: (q.rows || []).join(', '), skipIf: q.skipIf || '', skipTo: q.skipTo ?? '' });
