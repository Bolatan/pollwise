import crypto from 'crypto';
import { User } from './db';

export const sha = t => crypto.createHash('sha256').update(String(t)).digest('hex');

export async function issueToken(user, kind, hours) {
  const token = crypto.randomBytes(32).toString('hex');
  await user.set({ kind, token: sha(token), tokenExp: Date.now() + hours * 36e5 }).save();
  return token;
}

export const byToken = (token, kind) => User.findOne({ token: sha(token), kind, tokenExp: { $gt: new Date() } });
