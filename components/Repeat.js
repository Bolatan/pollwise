import { parseEntry, formatEntry } from '../lib/repeat';

export default function Repeat({ fields, value, onChange }) {
  const list = Array.isArray(value) ? value : [];
  const set = (n, i, text) => onChange(list.map((entry, k) => k !== n ? entry : formatEntry(fields, parseEntry(fields, entry).map((v, j) => j === i ? text : v))));
  return <div>
    {list.map((entry, n) => <fieldset key={n}>
      <legend>Entry {n + 1}</legend>
      {parseEntry(fields, entry).map((v, i) => <label className="field" key={i}><span className="field-label">{fields[i]}</span>
        <input className="tf-input" maxLength="300" value={v} onChange={e => set(n, i, e.target.value)} /></label>)}
      <button type="button" className="tf-link" onClick={() => onChange(list.filter((_, k) => k !== n))}>Remove entry {n + 1}</button>
    </fieldset>)}
    {list.length < 30 && <button type="button" className="btn btn-outline btn-sm" onClick={() => onChange([...list, formatEntry(fields, [])])}>Add entry</button>}
  </div>;
}
