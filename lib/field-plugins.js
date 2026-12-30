// Executable extensions are immutable questionnaire content, never loaded from URLs.
// Only text fields accept executable plugins; no media, sensor or other-answer access.
export function normalizePlugins(rows){
 if(!Array.isArray(rows)||rows.length>10)throw Error('At most ten field plugins per form');
 const names=new Set();
 return rows.map(row=>{
  if(!row||Object.keys(row).some(k=>!['id','version','code'].includes(k)&&String(row[k]??'').trim()))throw Error('Plugin columns: id, version, code');
  const {id,version,code}=row;
  if(typeof id!=='string'||!/^plugin:[a-z][a-z0-9-]{1,39}$/.test(id)||names.has(id)||typeof version!=='string'||!/^[0-9]+\.[0-9]+\.[0-9]+$/.test(version)||typeof code!=='string'||!code.trim()||code.length>8000)throw Error('Invalid plugin manifest');
  names.add(id);return {id,version,code};
 });
}
export function executablePlugin(plugins,appearance,kind){return kind==='text'?plugins.find(p=>p.id===appearance):undefined;}
export function pluginResult(value){if(typeof value!=='string'||value.length>2000)throw Error('Plugin must return text up to 2,000 characters');return value;}
