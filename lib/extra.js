import crypto from 'crypto';
import { Survey, Invite, Audit } from './db';
import { sendLink } from './mail';

export const roleOf = (s, user) => String(s.owner) === user.id ? 'owner' : user.verified === true ? s.members.find(m => m.email === user.email)?.role : undefined;
const isAdmin = u => u.verified === true && (process.env.ADMIN_EMAILS || '').toLowerCase().split(',').map(e => e.trim()).includes(u.email);
const validEmail = e => /^\S+@\S+\.\S+$/.test(e);

export default function extra(app, { wrap, auth, fail }) {
  const access = roles => wrap(async (req, res, next) => {
    req.survey = await Survey.findById(req.params.id);
    req.role = req.survey && roleOf(req.survey, req.user);
    if (!req.role) return fail(res, 404, 'Not found');
    if (!roles.includes(req.role)) return fail(res, 403, 'You do not have permission to do that');
    next();
  });
  const editors = [auth, access(['owner', 'editor'])];
  const send = async (s, inv) => {
    await sendLink(inv.email, `You are invited to answer: ${s.title}`, `/s/${s._id}?i=${inv.token}`, `/unsubscribe?t=${inv.token}`);
    await inv.set({ sentAt: new Date() }).save();
  };

  app.get('/api/manage/:id', auth, access(['owner', 'editor']), wrap(async (req, res) => {
    const invites = await Invite.find({ survey: req.params.id }).select('email responded unsubscribed sentAt');
    res.json({ survey: req.survey, role: req.role, invites });
  }));
  app.patch('/api/surveys/:id', ...editors, wrap(async (req, res) => {
    const { title, closesAt, limit } = req.body;
    await req.survey.set({ title, closesAt: closesAt || null, limit: limit || null }).save();
    res.json({ ok: true });
  }));
  app.post('/api/share/:id', auth, access(['owner']), wrap(async (req, res) => {
    const email = String(req.body.email || '').trim().toLowerCase(), { role } = req.body;
    if (!validEmail(email)) return fail(res, 400, 'Enter a valid email');
    req.survey.members = req.survey.members.filter(m => m.email !== email);
    if (['viewer', 'editor'].includes(role)) req.survey.members.push({ email, role });
    await req.survey.save();
    await Audit.create({ user: req.user.email, action: `share ${role}: ${email}`, survey: req.survey._id });
    res.json({ ok: true });
  }));
  // Small batches keep each request within serverless time limits
  app.post('/api/invite/:id', ...editors, wrap(async (req, res) => {
    const emails = [...new Set(String(req.body.emails || '').toLowerCase().split(/[\s,;]+/).filter(validEmail))];
    if (!emails.length || emails.length > 20) return fail(res, 400, 'Enter 1 to 20 email addresses');
    if (await Invite.countDocuments({ survey: req.survey._id }) + emails.length > 200) return fail(res, 400, 'Limit of 200 invitees per survey');
    let sent = 0;
    for (const email of emails) {
      if (await Invite.exists({ email, $or: [{ survey: req.survey._id }, { unsubscribed: true }] })) continue;
      const inv = await Invite.create({ survey: req.survey._id, email, token: crypto.randomBytes(24).toString('hex') });
      try { await send(req.survey, inv); sent++; } catch (e) { await inv.deleteOne(); throw e; }
    }
    res.json({ message: `${sent} invitations sent` });
  }));
  app.post('/api/remind/:id', ...editors, wrap(async (req, res) => {
    const optedOut = await Invite.distinct('email', { unsubscribed: true });
    const due = await Invite.find({ survey: req.survey._id, responded: false, email: { $nin: optedOut }, sentAt: { $lt: new Date(Date.now() - 36e5) } }).limit(20);
    for (const inv of due) await send(req.survey, inv);
    res.json({ message: `${due.length} reminders sent` });
  }));
  app.post('/api/unsubscribe', wrap(async (req, res) => {
    await Invite.updateOne({ token: String(req.body.token) }, { unsubscribed: true });
    res.json({ message: 'You will not receive more invitations.' });
  }));
  app.post('/api/report/:id', wrap(async (req, res) => {
    await Survey.updateOne({ _id: req.params.id }, { $inc: { reports: 1 } });
    res.json({ message: 'Thank you. The report was recorded.' });
  }));
  const admin = [auth, (req, res, next) => isAdmin(req.user) ? next() : fail(res, 403, 'Admins only')];
  app.get('/api/admin', ...admin, wrap(async (req, res) => res.json(await Survey.find({ $or: [{ reports: { $gt: 0 } }, { suspended: true }] }).sort('-reports').limit(100))));
  app.post('/api/admin/:id', ...admin, wrap(async (req, res) => {
    const suspended = req.body.suspended === true;
    await Survey.updateOne({ _id: req.params.id }, { suspended });
    await Audit.create({ user: req.user.email, action: suspended ? 'suspend' : 'restore', survey: req.params.id });
    res.json({ ok: true });
  }));
}
