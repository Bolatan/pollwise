import {useRef,useState} from 'react';
export default function Signature({value,onChange}){
 const ref=useRef(null),drawing=useRef(false),[agreed,setAgreed]=useState(false),[dirty,setDirty]=useState(false);
 function point(e){const c=ref.current,r=c.getBoundingClientRect();return [(e.clientX-r.left)*c.width/r.width,(e.clientY-r.top)*c.height/r.height];}
 const clear=()=>{const c=ref.current;if(c)c.getContext('2d').clearRect(0,0,c.width,c.height);setDirty(false);onChange('');};
 const down=e=>{if(!agreed)return;e.currentTarget.setPointerCapture(e.pointerId);const c=ref.current,ctx=c.getContext('2d');ctx.beginPath();ctx.moveTo(...point(e));ctx.lineWidth=3;ctx.lineCap='round';ctx.strokeStyle='#111';drawing.current=true;};
 const move=e=>{if(!drawing.current)return;const ctx=ref.current.getContext('2d');ctx.lineTo(...point(e));ctx.stroke();setDirty(true);};
 const finish=()=>{drawing.current=false;};
 const save=()=>{const c=ref.current,out=document.createElement('canvas');out.width=c.width;out.height=c.height;const ctx=out.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,out.width,out.height);ctx.drawImage(c,0,0);onChange(out.toDataURL('image/jpeg',.85));};
 return <div className="form-stack"><p>Drawn signature image; not a cryptographic digital signature.</p>{value?<><img src={value} alt="Captured signature" style={{maxWidth:'100%'}}/><button type="button" className="btn btn-outline" onClick={clear}>Remove signature</button></>:<><label className="check"><input type="checkbox" checked={agreed} onChange={e=>{setAgreed(e.target.checked);if(!e.target.checked)clear();}}/>Respondent agrees to capture and store their drawn signature.</label><canvas ref={ref} width={640} height={240} style={{width:'100%',background:'#fff',border:'1px solid #888',touchAction:'none',opacity:agreed?1:.5}} onPointerDown={down} onPointerMove={move} onPointerUp={finish} onPointerCancel={finish} aria-label="Draw signature"/><div className="form-row"><button type="button" className="btn" disabled={!agreed||!dirty} onClick={save}>Save signature</button><button type="button" className="btn btn-outline" onClick={clear}>Clear</button></div></>}</div>;
}
