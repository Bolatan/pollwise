import express from 'express';
import cookies from 'cookie-parser';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { sendLink } from '../../lib/mail';
import { connect, User, Survey, Answer, Invite, Audit } from '../../lib/db';
import billing, { limiter, isPro, FREE } from '../../lib/billing';
import more from '../../lib/more';
import ExcelJS from 'exceljs';
import final, { notify } from '../../lib/final';
import account, { checkCode } from '../../lib/account';
import extra, { roleOf } from '../../lib/extra';
import { hasOptions, choices, visible } from '../../lib/logic';

const isClosed = s => s.archived || (s.opensAt && s.opensAt > new Date()) || (s.closesAt && s.closesAt <= new Date()) || (s.limit && s.count >= s.limit);

export const config = { api: { bodyParser: false, externalResolver: true } };
const app = express();
app.use(express.json({ limit: '100kb', verify: (req, res, buf) => { req.raw = buf; } }), cookies());
const wrap = fn => (req, res, next) => fn(req, res, next).catch(next);
app.use(wrap2, limiter);
function wrap2(req, res, next) {
  if (!process.env.JWT_SECRET) return next(new Error('JWT_SECRET missing'));
  connect().then(() => next(), next);
}
const fail = (res, code, error) => res.status(code).json({ error });
const auth = wrap(async (req, res, next) => {
  let t;
  try { t = jwt.verify(req.cookies.token, process.env.JWT_SECRET); } catch { return fail(res, 401, 'Please sign in'); }
  const user = await User.findById(t.id);
  if (!user || (user.pv || 0) !== t.pv) return fail(res, 401, 'Please sign in');
  req.uid = t.id; req.user = user; next();
});
const setSession = (res, user) => res.cookie('token', jwt.sign({ id: user.id, pv: user.pv || 0 }, process.env.JWT_SECRET, { expiresIn: '7d' }),
  { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 6048e5 });
const login = (res, user) => setSession(res, user).json({ ok: true });

const sha = t => crypto.createHash('sha256').update(String(t)).digest('hex');
const emailOf = req => String(req.body.email || '').trim().toLowerCase();
async function issue(user, kind, hours, subject) {
  const life = hours * 36e5;
  // at most one email a minute per account
  if (user.kind === kind && user.tokenExp - Date.now() > life - 6e4) return;
  const token = crypto.randomBytes(32).toString('hex');
  await sendLink(user.email, subject, `/account?${kind}=${token}`);
  await user.set({ kind, token: sha(token), tokenExp: Date.now() + life }).save();
}
const byToken = (token, kind) => User.findOne({ token: sha(token), kind, tokenExp: { $gt: new Date() } });
const clear = { kind: null, token: null, tokenExp: null };
const badLink = 'This link is invalid or has expired. Request a new one.';

app.post('/api/register', wrap(async (req, res) => {
  const email = emailOf(req), password = String(req.body.password || '');
  if (!/^\S+@\S+\.\S+$/.test(email) || password.length < 8) return fail(res, 400, 'Enter a valid email and a password of 8+ characters');
  const hash = await bcrypt.hash(password, 12);
  let user = await User.findOne({ email });
  if (!user) user = await User.create({ email, hash, verified: false });
  else if (user.verified === false) await user.set({ hash }).save();
  if (user.verified === false) await issue(user, 'verify', 24, 'Verify your Pollwise email');
  res.json({ message: 'Check your email for the next step. If you already have an account, sign in or reset your password.' });
}));
app.post('/api/verify', wrap(async (req, res) => {
  const user = await byToken(req.body.token, 'verify');
  if (!user) return fail(res, 400, badLink);
  if (!(await bcrypt.compare(String(req.body.password || ''), user.hash))) return fail(res, 400, 'Wrong password. You can reset it from the sign-in page.');
  await user.set({ verified: true, ...clear }).save();
  res.json({ message: 'Email verified. You can sign in now.' });
}));
app.post('/api/forgot', wrap(async (req, res) => {
  const user = await User.findOne({ email: emailOf(req) });
  if (user) await issue(user, 'reset', 1, 'Reset your Pollwise password').catch(e => console.error(e));
  res.json({ message: 'If that email has an account, a reset link is on its way.' });
}));
app.post('/api/reset', wrap(async (req, res) => {
  const password = String(req.body.password || '');
  if (password.length < 8) return fail(res, 400, 'Use 8 or more characters');
  const user = await byToken(req.body.token, 'reset');
  if (!user) return fail(res, 400, badLink);
  await user.set({ hash: await bcrypt.hash(password, 12), verified: true, msSub: null, apiKey: null, pv: (user.pv || 0) + 1, ...clear }).save();
  res.json({ message: 'Password changed. Sign in with your new password.' });
}));
app.post('/api/login', wrap(async (req, res) => {
  const user = await User.findOne({ email: emailOf(req) });
  if (!user || !(await bcrypt.compare(String(req.body.password || ''), user.hash))) return fail(res, 401, 'Wrong email or password');
  if (user.verified === false) return fail(res, 403, 'Verify your email first. Select Create account again for a new link.');
  if (user.mfa && !(await checkCode(user, req.body.code))) return fail(res, 401, 'Enter a current authenticator code');
  await Audit.create({ user: user.email, action: 'sign in' });
  login(res, user);
}));
app.get('/api/health', (req, res) => res.json({ ok: true }));
app.delete('/api/me', auth, wrap(async (req, res) => {
  if (String(req.body.email || '').trim().toLowerCase() !== req.user.email) return fail(res, 400, 'Type your account email to confirm');
  const ids = await Survey.find({ owner: req.uid }).distinct('_id');
  await Answer.deleteMany({ survey: { $in: ids } });
  await Invite.deleteMany({ survey: { $in: ids } });
  await Survey.deleteMany({ _id: { $in: ids } });
  await Survey.updateMany({ 'members.email': req.user.email }, { $pull: { members: { email: req.user.email } } });
  await req.user.deleteOne();
  res.clearCookie('token').json({ ok: true });
}));
app.post('/api/logout', (req, res) => res.clearCookie('token').json({ ok: true }));

app.get('/api/surveys', auth, wrap(async (req, res) => {
  const mine = [{ owner: req.uid }, ...(req.user.verified === true ? [{ 'members.email': req.user.email }] : [])];
  const list = await Survey.find({ $or: mine }).sort('-createdAt');
  res.json(list.map(s => ({ _id: s._id, archived: s.archived, title: s.title, role: roleOf(s, req.user) })));
}));
app.post('/api/surveys', auth, wrap(async (req, res) => {
  const { title, questions, closesAt, limit } = req.body;
  if (!title || !Array.isArray(questions) || !questions.length || questions.length > 50) return fail(res, 400, 'Add a title and 1 to 50 questions');
  if (questions.some(q => !q.text || (q.type === 'matrix' && !q.rows?.length) || (hasOptions(q.type) && !(q.options?.length > 1)))) return fail(res, 400, 'Each question needs text; choice questions need 2+ options');
  if (!isPro(req.user) && await Survey.countDocuments({ owner: req.uid }) >= FREE.surveys) return fail(res, 402, 'The Free plan allows 3 surveys. Upgrade to add more.');
  res.json(await Survey.create({ owner: req.uid, title, questions, closesAt: closesAt || undefined, limit: limit || undefined }));
}));
app.delete('/api/surveys/:id', auth, wrap(async (req, res) => {
  const s = await Survey.findOneAndDelete({ _id: req.params.id, owner: req.uid });
  if (!s) return fail(res, 404, 'Not found');
  await Audit.create({ user: req.user.email, action: 'delete survey', survey: s._id });
  await Answer.deleteMany({ survey: s._id });
  await Invite.deleteMany({ survey: s._id });
  res.json({ ok: true });
}));

app.get('/api/public/:id', wrap(async (req, res) => {
  const s = await Survey.findById(req.params.id);
  if (s?.suspended) return fail(res, 403, 'This survey is unavailable');
  s ? res.json({ title: s.title, questions: s.questions, color: s.color, logo: s.logo, thanks: s.thanks, once: s.once, identified: s.identified, closed: Boolean(isClosed(s)) }) : fail(res, 404, 'Survey not found');
}));
app.post('/api/public/:id', wrap(async (req, res) => {
  const s = await Survey.findById(req.params.id);
  if (!s) return fail(res, 404, 'Survey not found');
  if (s.suspended) return fail(res, 403, 'This survey is unavailable');
  if (isClosed(s)) return fail(res, 403, 'This survey is closed');
  const input = Array.isArray(req.body.values) ? req.body.values : [];
  const values = s.questions.map((q, i) => {
    const v = input[i];
    if (q.type === 'matrix') return q.rows.map((_, r) => q.options.includes(v?.[r]) ? v[r] : '');
    if (q.type === 'ranking') { const r = Array.isArray(v) ? [...new Set(v)].filter(x => q.options.includes(x)) : []; return r.length === q.options.length ? r : []; }
    if (q.type === 'multi') return Array.isArray(v) ? [...new Set(v)].filter(x => q.options.includes(x)) : [];
    if (['single', 'dropdown', 'rating', 'nps'].includes(q.type)) return choices(q).includes(v) ? v : '';
    if (q.type === 'date') return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
    return String(v || '').slice(0, 2000);
  });
  const shown = visible(s.questions, values);
  for (const [i, q] of s.questions.entries()) {
    if (!shown[i]) values[i] = '';
    else if (q.required && (values[i] === '' || values[i].length === 0 || (q.type === 'matrix' && values[i].some(x => !x)))) return fail(res, 400, `Please answer: ${q.text}`);
  }
  const who = s.identified ? String(req.body.who || '').trim().slice(0, 200) : undefined;
  if (s.identified && !who) return fail(res, 400, 'Enter your name or email');
  if (req.body.invite && !(await Invite.findOneAndUpdate({ token: String(req.body.invite), survey: s._id, responded: false }, { responded: true })))
    return fail(res, 403, 'This invitation link has already been used');
  // one atomic update, so simultaneous submissions cannot pass the limit
  const cap = isPro(await User.findById(s.owner)) ? {} : { count: { $not: { $gte: FREE.responses } } };
  const open = await Survey.findOneAndUpdate(
    { _id: s._id, ...cap, $or: [{ limit: null }, { $expr: { $lt: ['$count', '$limit'] } }] }, { $inc: { count: 1 } });
  if (!open) return fail(res, 403, 'This survey is closed');
  await Answer.create({ survey: s._id, values, who });
  await notify(s, values);
  res.json({ ok: true });
}));

const owned = async req => {
  const s = await Survey.findById(req.params.id);
  return s && roleOf(s, req.user) && { s, rows: await Answer.find({ survey: s._id }).sort('createdAt').lean() };
};
app.get('/api/results/:id', auth, wrap(async (req, res) => {
  const d = await owned(req);
  d ? res.json({ survey: d.s, rows: d.rows }) : fail(res, 404, 'Not found');
}));
app.get('/api/export/:id', auth, wrap(async (req, res) => {
  const d = await owned(req);
  if (!d) return fail(res, 404, 'Not found');
  const table = [['Respondent', ...d.s.questions.map(q => q.text)], ...d.rows.map(r => [r.who || 'Anonymous', ...d.s.questions.map((q, i) =>
    q.type === 'matrix' ? q.rows.map((row, n) => `${row}: ${r.values[i]?.[n] || ''}`).join('; ') : [].concat(r.values[i] ?? '').join('; '))])];
  await Audit.create({ user: req.user.email, action: 'export', survey: d.s._id });
  if (req.query.format === 'xlsx') {
    const book = new ExcelJS.Workbook();
    book.addWorksheet('Results').addRows(table);
    return res.attachment('results.xlsx').send(Buffer.from(await book.xlsx.writeBuffer()));
  }
  const cell = t => { if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
  res.attachment('results.csv').send('\ufeff' + table.map(r => r.map(cell).join(',')).join('\r\n'));
}));
extra(app, { wrap, auth, fail });
billing(app, { wrap, auth, fail });
more(app, { wrap, auth, fail });
final(app, { wrap, auth, fail });
account(app, { wrap, auth, fail, setSession });
app.use((req, res) => fail(res, 404, 'Not found'));
app.use((err, req, res, next) => { console.error(err); err.name === 'CastError' ? fail(res, 404, 'Not found') : fail(res, 500, 'Something went wrong'); });
export default app;
