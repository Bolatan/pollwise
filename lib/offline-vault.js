// A passphrase-protected vault, never caches authenticated API responses in the service worker.
const encode = new TextEncoder(), decode = new TextDecoder();
const b64=bytes=>{let s='';for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);};
const unb64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
async function key(pass,salt){
 const material=await crypto.subtle.importKey('raw',encode.encode(pass),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations:310000,hash:'SHA-256'},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function sealVault(data,pass){
 if(typeof pass!=='string'||pass.length<12)throw Error('Use a passphrase of at least 12 characters');
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encode.encode('FieldSense offline vault v1')},await key(pass,salt),encode.encode(JSON.stringify(data)));
 return {format:'fieldsense-vault-v1',salt:b64(salt),iv:b64(iv),data:b64(new Uint8Array(encrypted))};
}
export async function openVault(container,pass){
 try{
  if(container?.format!=='fieldsense-vault-v1'||typeof container.data!=='string'||container.data.length>100e6)throw Error('Invalid format');
  const salt=unb64(container.salt),iv=unb64(container.iv);if(salt.length!==16||iv.length!==12)throw Error('Invalid format');
  const plain=await crypto.subtle.decrypt({name:'AES-GCM',iv,additionalData:encode.encode('FieldSense offline vault v1')},await key(pass,salt),unb64(container.data));
  const data=JSON.parse(decode.decode(plain));if(typeof data.owner!=='string'||!Array.isArray(data.forms)||!Array.isArray(data.queue)||data.forms.length>50||data.queue.length>500)throw Error('Invalid vault');
  return data;
 }catch{throw Error('Unable to unlock vault. Check the passphrase and file.');}
}
const db=()=>new Promise((resolve,reject)=>{const r=indexedDB.open('fieldsense-secure-collector',1);r.onupgradeneeded=()=>r.result.createObjectStore('vault');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
async function access(mode,fn){const d=await db();return new Promise((resolve,reject)=>{const tx=d.transaction('vault',mode),r=fn(tx.objectStore('vault'));tx.oncomplete=()=>{d.close();resolve(r.result);};tx.onabort=tx.onerror=()=>{d.close();reject(tx.error||Error('Vault storage failed'));};});}
export const storedVault=()=>access('readonly',s=>s.get('current'));
export const storeVault=container=>access('readwrite',s=>s.put(container,'current'));
export const clearVault=()=>access('readwrite',s=>s.delete('current'));
