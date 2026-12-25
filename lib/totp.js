import crypto from 'crypto';
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
export const newSecret = () => [...crypto.randomBytes(32)].map(b => ABC[b % 32]).join('');
function code(secret, step) {
  const bits = [...secret].map(c => ABC.indexOf(c).toString(2).padStart(5, '0')).join('');
  const key = Buffer.from(bits.match(/.{8}/g).map(b => parseInt(b, 2)));
  const msg = Buffer.alloc(8); msg.writeBigUInt64BE(BigInt(step));
  const h = crypto.createHmac('sha1', key).update(msg).digest();
  return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1e6).padStart(6, '0');
}
// returns the matching time step, so that a used code can be refused later
export function match(secret, input, now = Date.now()) {
  const step = Math.floor(now / 30000);
  return [step - 1, step, step + 1].find(s => code(secret, s) === String(input));
}
