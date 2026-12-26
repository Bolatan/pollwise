import crypto from 'crypto';
// Store binary payloads in the existing MongoDB StoredFile collection.
// Optional application-layer encryption; older plaintext records remain readable.
function key() {
  const raw=process.env.MEDIA_ENCRYPTION_KEY;
  if(!raw)return null;
  const k=Buffer.from(raw,'base64');
  if(k.length!==32)throw new Error('MEDIA_ENCRYPTION_KEY must be 32 bytes in base64');
  return k;
}
export function encryptMedia(data){
  const k=key();if(!k)return {data};
  const iv=crypto.randomBytes(12),cipher=crypto.createCipheriv('aes-256-gcm',k,iv);
  return {data:Buffer.concat([cipher.update(data),cipher.final()]),iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64')};
}
export function decryptMedia(file){
  if(!file.iv&&!file.tag)return Buffer.from(file.data);
  const k=key();if(!k)throw new Error('Encrypted media requires MEDIA_ENCRYPTION_KEY');
  const cipher=crypto.createDecipheriv('aes-256-gcm',k,Buffer.from(file.iv,'base64'));
  cipher.setAuthTag(Buffer.from(file.tag,'base64'));
  return Buffer.concat([cipher.update(file.data),cipher.final()]);
}
