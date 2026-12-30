import {useEffect,useRef,useState} from 'react';
import Capture from './Capture';
import Signature from './Signature';
import {MEDIA_FIELDS,validPoint} from '../lib/structured-fields';
export default function SensitiveField({kind,value,onChange}){
 const [agreed,setAgreed]=useState(Boolean(value?.consent)),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const generation=useRef(0),live=useRef(true),cleanup=useRef(null),latest=useRef(onChange);latest.current=onChange;
 useEffect(()=>{live.current=true;return()=>{live.current=false;generation.current++;cleanup.current?.();};},[]);
 const change=data=>{if(live.current&&agreed)latest.current(data===''?'':{consent:true,data});};
 const collect=async()=>{const g=++generation.current;setBusy(true);setError('');
  try{
   let data;
   if(['geopoint','geotrace','geoshape'].includes(kind)){
    if(!navigator.geolocation)throw Error('GPS unavailable');
    const p=await new Promise((ok,no)=>navigator.geolocation.getCurrentPosition(ok,no,{enableHighAccuracy:true,timeout:20000,maximumAge:0}));
    const point=[p.coords.latitude,p.coords.longitude,p.coords.altitude??0,p.coords.accuracy];if(!validPoint(point))throw Error('Invalid GPS point');
    data=kind==='geopoint'?point:[...(Array.isArray(value?.data)?value.data:[]),point];if(data.length>100)throw Error('Maximum 100 vertices');
   }else if(kind==='battery'){if(!navigator.getBattery)throw Error('Battery API unavailable on this browser');data=(await navigator.getBattery()).level;}
   else{
    const orientation=kind==='orientation',C=orientation?window.DeviceOrientationEvent:window.DeviceMotionEvent;
    if(!C)throw Error('Sensor API unavailable');if(typeof C.requestPermission==='function'&&await C.requestPermission()!=='granted')throw Error('Sensor permission denied');
    if(!live.current||g!==generation.current)return;
    data=await new Promise((ok,no)=>{const event=orientation?'deviceorientation':'devicemotion';let timer;
      const stop=()=>{clearTimeout(timer);window.removeEventListener(event,handler);cleanup.current=null;};
      const handler=e=>{const v=orientation?[e.alpha,e.beta,e.gamma]:[e.acceleration?.x,e.acceleration?.y,e.acceleration?.z];if(v.every(Number.isFinite)){stop();ok(v);}};
      cleanup.current=()=>{stop();no(Error('Capture cancelled'));};window.addEventListener(event,handler);timer=setTimeout(()=>{stop();no(Error('No sensor reading available'));},8000);
    });
   }
   if(live.current&&g===generation.current)change(data);
  }catch(e){if(live.current&&g===generation.current)setError(e.message||'Capture unavailable');}finally{if(live.current&&g===generation.current)setBusy(false);}
 };
 const clear=()=>{generation.current++;cleanup.current?.();setBusy(false);onChange('');};
 return <div className="form-stack"><label className="check"><input type="checkbox" checked={agreed} onChange={e=>{setAgreed(e.target.checked);if(!e.target.checked)clear();}}/>Respondent explicitly agrees to capture and store this {kind} reading or attachment.</label>{agreed&&<>{MEDIA_FIELDS.has(kind)?kind==='signature'?<Signature value={value?.data||''} onChange={change}/>:<Capture type={kind==='image'?'photo':kind} value={value?.data||''} onChange={change}/>:<><button type="button" className="btn btn-outline" disabled={busy||(['geotrace','geoshape'].includes(kind)&&value?.data?.length>=100)} onClick={collect}>{busy?'Capturing…':['geotrace','geoshape'].includes(kind)?'Add GPS vertex':'Capture '+kind}</button>{value?.data!==undefined&&<p>{['geotrace','geoshape'].includes(kind)?value.data.length+' vertices collected':JSON.stringify(value.data)}</p>}</>}{value&&<button type="button" className="btn btn-outline" onClick={clear}>Remove captured value</button>}</>}{error&&<p role="alert">{error}</p>}</div>;
}
