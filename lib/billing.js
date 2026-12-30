import crypto from 'crypto';
import mongoose from 'mongoose';
import { User } from './db';

const { Schema, model, models } = mongoose;
const Payment = models.Payment || model('Payment', new Schema({ user: Schema.Types.ObjectId, reference: { type: String, unique: true }, amount: Number, paid: { type: Boolean, default: false } }, { timestamps: true }));
const Hit = models.Hit || model('Hit', new Schema({ _id: String, n: Number, expireAt: { type: Date, expires: 0 } }));
export const FREE = { surveys: 3, responses: 100 };
export const isPro = u => Boolean(u?.proUntil > new Date());

// Counts are kept in MongoDB because serverless instances do not share memory
export const limiter = async (req, res, next) => {
  const auth = /^\/api\/(login|register|forgot|reset|verify|activate|report)/.test(req.path);
  const publicPost = /^\/api\/public\/(?:[a-f0-9]{24}|[a-f0-9]{48})$/i.test(req.path);
  if (req.method !== 'POST' || (!auth&&!publicPost)) return next();
  try {
    const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress).split(',')[0];
    const slot = Math.floor(Date.now() / 9e5);
    const key=publicPost?crypto.createHmac('sha256',process.env.JWT_SECRET).update(ip+':'+req.path).digest('hex')+':public:'+slot:`${ip}:auth:${slot}`;
    const hit = await Hit.findByIdAndUpdate(key,
      { $inc: { n: 1 }, $setOnInsert: { expireAt: new Date((slot + 1) * 9e5) } }, { upsert: true, new: true });
    if (hit.n > (publicPost?60:10)) return res.status(429).json({ error: 'Too many attempts. Try again in 15 minutes.' });
    next();
  } catch (e) { next(e); }
};

async function paystack(path, body) {
  const r = await fetch('https://api.paystack.co' + path, { method: body ? 'POST' : 'GET',
    headers: { Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) });
  const d = await r.json();
  if (!d.status) throw new Error(d.message);
  return d.data;
}
// Safe to call twice: only the first call for a payment extends the plan
async function activate(reference) {
  const payment = await Payment.findOne({ reference: String(reference) });
  if (!payment) return 'Payment not found';
  const t = await paystack('/transaction/verify/' + encodeURIComponent(payment.reference));
  if (t.status !== 'success' || t.amount < payment.amount || t.currency !== 'NGN') return `Payment not completed: ${t.gateway_response || t.status}`;
  if (await Payment.findOneAndUpdate({ _id: payment._id, paid: false }, { paid: true })) {
    const user = await User.findById(payment.user);
    await user.set({ proUntil: new Date(Math.max(Date.now(), user.proUntil || 0) + 30 * 864e5) }).save();
  }
}

export default function billing(app, { wrap, auth, fail, staff }) {
  app.get('/api/plan', auth, staff, wrap(async (req, res) => res.json({ pro: isPro(req.user), until: req.user.proUntil,
    payments: await Payment.find({ user: req.uid, paid: true }).select('reference amount createdAt') })));
  app.post('/api/upgrade', auth, staff, wrap(async (req, res) => {
    const amount = Number(process.env.PRO_PRICE_KOBO);
    if (!amount || !process.env.PAYSTACK_SECRET_KEY) return fail(res, 503, 'Payments are not set up yet');
    const reference = 'pw_' + crypto.randomBytes(12).toString('hex');
    await Payment.create({ user: req.uid, reference, amount });
    const d = await paystack('/transaction/initialize', { email: req.user.email, amount, reference, currency: 'NGN', callback_url: process.env.APP_URL.replace(/\/$/, '') + '/billing' });
    res.json({ url: d.authorization_url });
  }));
  app.post('/api/confirm', auth, staff, wrap(async (req, res) => {
    const error = await activate(req.body.reference);
    error ? fail(res, 402, error) : res.json({ message: 'Your Pro plan is active.' });
  }));
  app.post('/api/paystack', wrap(async (req, res) => {
    const sign = crypto.createHmac('sha512', process.env.PAYSTACK_SECRET_KEY || '').update(req.raw || '').digest('hex');
    if (!process.env.PAYSTACK_SECRET_KEY || sign !== req.headers['x-paystack-signature']) return fail(res, 401, 'Bad signature');
    if (req.body.event === 'charge.success') await activate(req.body.data.reference);
    res.json({ ok: true });
  }));
}
