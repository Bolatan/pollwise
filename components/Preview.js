import { useState } from 'react';
import Question from './Question';
import { resolveAnswers } from '../lib/logic';

export default function Preview({ title, questions }) {
  const [values, setValues] = useState([]), [width, setWidth] = useState('100%');
  const resolved=resolveAnswers(questions,values),shown=resolved.shown;
  return <section className="preview-panel" aria-label="Survey preview">
    <div className="preview-toolbar">
      <span className="field-label">Live preview</span>
      <div className="segmented" role="group" aria-label="Preview width">
        <button type="button" className={width === '100%' ? 'is-active' : ''} aria-pressed={width === '100%'} onClick={() => setWidth('100%')}>Desktop</button>
        <button type="button" className={width === '360px' ? 'is-active' : ''} aria-pressed={width === '360px'} onClick={() => setWidth('360px')}>Mobile</button>
      </div>
    </div>
    <div className="preview-frame" style={{ maxWidth: width }}>
      <h3>{title || 'Untitled survey'}</h3>
      {questions.map((q, i) => shown[i] && <Question key={i} q={{ ...q, required: false }} name={'preview' + i} value={resolved.values[i]}
        onChange={v => setValues(old => { const next = [...old]; next[i] = v; return next; })} />)}
    </div>
  </section>;
}
