import { useId } from 'react';
import { nigerianStates, lgasForState, wardsForLga } from '../lib/nigeria-geography';

export default function LocationFields({ value, onChange, requiredState=false }) {
  const wardList = useId();
  const { state='', lga='', ward='' } = value;
  return <>
    <label className="field">
      <span className="field-label">State{requiredState ? '' : ' (optional)'}</span>
      <select name="state" value={state} required={requiredState} onChange={e=>onChange({state:e.target.value,lga:'',ward:''})}>
        <option value="">Select state…</option>
        {nigerianStates.map(s=><option key={s} value={s}>{s==='FCT'?'Federal Capital Territory (Abuja)':s}</option>)}
      </select>
    </label>
    <label className="field">
      <span className="field-label">LGA / area council (optional)</span>
      <select name="lga" value={lga} disabled={!state} onChange={e=>onChange({...value,lga:e.target.value,ward:''})}>
        <option value="">Select LGA…</option>
        {lgasForState(state).map(l=><option key={l} value={l}>{l}</option>)}
      </select>
    </label>
    <label className="field">
      <span className="field-label">Ward (optional)</span>
      <input name="ward" value={ward} disabled={!lga} list={wardList} maxLength={100} placeholder="Choose or enter ward" onChange={e=>onChange({...value,ward:e.target.value})}/>
      <datalist id={wardList}>{wardsForLga(state,lga).map(w=><option key={w} value={w}/>)}</datalist>
    </label>
  </>;
}
