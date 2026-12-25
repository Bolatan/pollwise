import mongoose from 'mongoose';
import { User, Survey, Answer, Team, Setting, ErrorLog, Audit } from './db';
import { roleOf } from './roles';
import { sendLink } from './mail';

export default function plus(app, { wrap, auth, fail, staff }) {
  const admin = [auth, staff];
  app.get('/api/ops', ...admin, wrap(async (req, res) => {
    const start = Date.now(), stats = await mongoose.connection.db.stats();
    res.json({
      users: await User.find().select('email username role').sort('email'),
      teams: await Team.find().sort('name'),
      surveys: await Survey.find().select('title'),
      health: { 'Database response (ms)': Date.now() - start, 'Database size (MB)': ((stats.dataSize + stats.indexSize) / 1048576).toFixed(1),
        'Responses in last 24 hours': await Answer.countDocuments({ createdAt: { $gt: new Date(Date.now() - 864e5) } }),
        'Instance memory (MB)': Math.round(process.memoryUsage().rss / 1048576), 'Instance uptime (minutes)': Math.round(process.uptime() / 60) },
      errors: await ErrorLog.find().sort('-createdAt').limit(20)
    });
  }));
  app.patch('/api/ops/username', ...admin, wrap(async (req, res) => {
    const username = String(req.body.username || '').trim().toLowerCase(), target = await User.findById(req.body.user);
    // no "@", so a username can never be mistaken for someone's email
    if (!/^[a-z0-9._-]{3,30}$/.test(username)) return fail(res, 400, 'Use 3 to 30 letters, numbers, dots, dashes or underscores');
    if (!target || (['admin', 'super-admin'].includes(target.role) && req.user.role !== 'super-admin' && target.id !== req.user.id)) return fail(res, 403, 'You cannot change that account');
    if (await User.exists({ username, _id: { $ne: target._id } })) return fail(res, 400, 'That username is taken');
    await target.set({ username }).save();
    res.json({ ok: true });
  }));
  app.post('/api/teams-field', ...admin, wrap(async (req, res) => {
    const members = await User.find({ _id: { $in: [].concat(req.body.members || []) }, role: 'field-agent' }).distinct('_id');
    const name = String(req.body.name || '').trim().slice(0, 100);
    if (!name || !members.length) return fail(res, 400, 'Name the team and tick at least one agent');
    await Team.findOneAndUpdate({ name }, { members }, { upsert: true });
    res.json({ ok: true });
  }));
  app.post('/api/teams-field/:id/assign', ...admin, wrap(async (req, res) => {
    const team = await Team.findById(req.params.id);
    const members = team && await User.find({ _id: { $in: team.members }, role: 'field-agent' }).distinct('_id');
    if (!members || !(await Survey.findByIdAndUpdate(req.body.survey, { $addToSet: { agents: { $each: members } } }))) return fail(res, 404, 'Not found');
    res.json({ ok: true });
  }));
  app.patch('/api/ops/agency-logo', ...admin, wrap(async (req, res) => {
    const logo = String(req.body.logo || '');
    if (!/^data:image\/(png|jpeg);base64,/.test(logo) || logo.length > 500000) return fail(res, 400, 'Use a PNG or JPEG under 350 KB');
    await Setting.findByIdAndUpdate('agency', { value: logo }, { upsert: true });
    res.json({ ok: true });
  }));
  // Reports are shared only with accounts that are already allowed to see them
  app.post('/api/share-report/:id', auth, wrap(async (req, res) => {
    const s = await Survey.findById(req.params.id);
    if (!s || !roleOf(s, req.user)) return fail(res, 404, 'Not found');
    const to = await User.findOne({ email: String(req.body.email || '').trim().toLowerCase() });
    if (!to || !roleOf(s, to)) return fail(res, 400, 'That person does not have access to this report');
    await sendLink(to.email, `${req.user.name || req.user.email} shared a report: ${s.title}`, `/s/${s._id}?results=1`);
    await Audit.create({ user: req.user.email, action: 'share report with ' + to.email, survey: s._id });
    res.json({ message: 'Report link sent' });
  }));
}
