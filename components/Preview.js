import { useState } from 'react';
import Question from './Question';
import { visible } from '../lib/logic';

export default function Preview({ title, questions }) {
  const [values, setValues] = useState([]), [width, setWidth] = useState('100%');
  const shown = visible(questions, values);
  return <section>
    <button type="button" className="quiet" onClick={() => setWidth('100%')}>Desktop</button>{' '}
    <button type="button" className="quiet" onClick={() => setWidth('360px')}>Mobile</button>
    <div style={{ maxWidth: width, margin: 'auto' }}>
      <h2>{title || 'Untitled survey'}</h2>
      {questions.map((q, i) => shown[i] && <Question key={i} q={{ ...q, required: false }} name={'preview' + i} value={values[i]}
        onChange={v => setValues(old => { const next = [...old]; next[i] = v; return next; })} />)}
    </div>
  </section>;
}
