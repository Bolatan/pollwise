// Built-in declarative field extensions. No downloaded executable plugins.
export const MEDIA_FIELDS=new Set(['image','audio','video','file','signature']);
export const SENSOR_FIELDS=new Set(['geopoint','geotrace','geoshape','orientation','motion','battery']);
export const SENSITIVE_FIELDS=new Set([...MEDIA_FIELDS,...SENSOR_FIELDS]);
export const structuredSensitive=source=>Boolean(source?.survey?.some(r=>SENSITIVE_FIELDS.has(String(r.type||'').trim())));
export const sensitiveQuestion=q=>['photo','audio','video','file','signature'].includes(q?.type)||q?.type==='xlsform'&&structuredSensitive(q.xls);
const finite=(x,min,max)=>typeof x==='number'&&Number.isFinite(x)&&x>=min&&x<=max;
export function validPoint(p){return Array.isArray(p)&&p.length===4&&finite(p[0],-90,90)&&finite(p[1],-180,180)&&finite(p[2],-12000,100000)&&finite(p[3],0,100000);}
export function mediaData(kind,value){
 if(typeof value!=='string'||value.length>2.8e6)return false;
 const m=value.match(/^data:([^;,]+(?:;codecs=[\w.,"-]+)?);base64,([A-Za-z0-9+/]+={0,2})$/);if(!m||m[2].length%4!==0)return false;
 const mime=m[1].split(';')[0];
 return kind==='image'||kind==='signature'?mime==='image/jpeg':kind==='audio'?/^audio\/(webm|ogg|mp4|wav|mpeg)$/.test(mime):kind==='video'?/^video\/(webm|mp4)$/.test(mime):/^(application\/(pdf|msword|vnd\.[\w.-]+)|text\/(csv|plain)|image\/(png|jpeg))$/.test(mime);
}
export function sensitiveValue(kind,v,{allowSensitive=false,stored=false,validate=true}={}){
 if(v==null||v==='')return '';
 if(!allowSensitive||typeof v!=='object'||Array.isArray(v)||v.consent!==true)return null;
 if(MEDIA_FIELDS.has(kind)){
  if(stored&&typeof v.file==='string'&&/^[a-f0-9]{24}$/i.test(v.file))return {consent:true,file:v.file};
  return mediaData(kind,v.data)?{consent:true,data:v.data}:null;
 }
 const data=v.data;
 if(kind==='geopoint')return validPoint(data)?{consent:true,data}:null;
 if(kind==='geotrace'||kind==='geoshape')return Array.isArray(data)&&data.length>=(validate?(kind==='geoshape'?3:2):1)&&data.length<=100&&data.every(validPoint)?{consent:true,data}:null;
 if(kind==='orientation')return Array.isArray(data)&&data.length===3&&finite(data[0],0,360)&&finite(data[1],-180,180)&&finite(data[2],-90,90)?{consent:true,data}:null;
 if(kind==='motion')return Array.isArray(data)&&data.length===3&&data.every(x=>finite(x,-1000,1000))?{consent:true,data}:null;
 if(kind==='battery')return finite(data,0,1)?{consent:true,data}:null;
 return null;
}
// Only traverse canonical fields after server-side validation. Replaces data URLs
// with MongoDB attachment IDs, retaining the consent and nested repeat structure.
export async function saveStructuredMedia(nodes,values,save){
 const out={...values};
 for(const n of nodes){const v=values?.[n.name];if(v==null||v==='')continue;
  if(n.kind==='begin_group')out[n.name]=await saveStructuredMedia(n.children,v,save);
  else if(n.kind==='begin_repeat'){out[n.name]=[];for(const row of v)out[n.name].push(await saveStructuredMedia(n.children,row,save));}
  else if(MEDIA_FIELDS.has(n.kind))out[n.name]={consent:true,file:await save(v.data)};
 }
 return out;
}

export const FIELD_PLUGINS=Object.freeze({'fs:barcode':{types:['text']},'fs:colour':{types:['text']},'fs:slider':{types:['range']},'fs:rating':{types:['range']}});
export function pluginSupports(appearance,type){return Object.hasOwn(FIELD_PLUGINS,appearance)&&FIELD_PLUGINS[appearance].types.includes(type);}
export function structuredAttachments(nodes,values,prefix=''){
 const out=[];for(const n of nodes){const v=values?.[n.name],path=prefix+n.name;if(!v)continue;if(n.kind==='begin_group')out.push(...structuredAttachments(n.children,v,path+'.'));else if(n.kind==='begin_repeat'&&Array.isArray(v))v.forEach((row,i)=>out.push(...structuredAttachments(n.children,row,path+'['+(i+1)+'].')));else if(MEDIA_FIELDS.has(n.kind)&&v.consent===true&&/^[a-f0-9]{24}$/i.test(v.file||''))out.push({path,file:v.file});}return out;
}
