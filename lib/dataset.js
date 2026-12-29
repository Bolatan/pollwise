export function parseDataset(columns,rows){
 if(!Array.isArray(columns)||!columns.length||columns.length>30||!Array.isArray(rows)||rows.length>2000) throw Error('Use 1–30 columns and up to 2,000 rows');
 const names=columns.map(x=>String(x).trim());
 if(names.some(x=>!x||x.length>80)||new Set(names.map(x=>x.toLowerCase())).size!==names.length)throw Error('Column names must be unique and 1–80 characters');
 let size=0;
 const values=rows.map(r=>{if(!Array.isArray(r)||r.length!==names.length)throw Error('Every row must match the header');return r.map(x=>{if(x!=null&&!['string','number','boolean'].includes(typeof x))throw Error('Use plain text values');const v=String(x??'');size+=v.length;if(v.length>500||size>500000)throw Error('Dataset exceeds size limits');return v;});});
 return {columns:names,rows:values};
}
export function datasetCsv(columns,rows){
 const cell=v=>{let s=String(v??'');if(/^[\s]*[=+\-@]|^[\t\r\n]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
 return [columns,...rows].map(r=>r.map(cell).join(',')).join('\r\n');
}

export function datasetChoices(rows,index){
 if(!Number.isInteger(index)||index<0)throw Error('Select a column');
 const options=[...new Set(rows.map(r=>String(r[index]??'').trim()).filter(Boolean))];
 if(options.length<2||options.length>100||options.some(v=>v.length>200||v.includes(',')))throw Error('Select a column with 2–100 unique values, each under 201 characters and without commas');
 return options;
}
