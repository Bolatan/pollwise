import bcrypt from 'bcryptjs';
import { ResearchCase, ResearchDataset, User, Survey, Team, Setting, Project, Company, Audit } from './db';
import { sendReport } from './send';
import { logos } from './report';
import { roleOf } from './roles';

const brandName=value=>/^(pollwise|fieldpulse)$/i.test(String(value||'').trim())?'FieldSense':String(value||'').trim().slice(0,40);

export default function suite(app, { wrap, auth, staff }) {
  const admin = [auth, staff], fail = (res, m, code = 400) => res.status(code).json({ error: m });
  app.get('/api/brand', wrap(async (req, res) => res.json({ name: brandName((await Setting.findById('siteName'))?.value) })));
  app.patch('/api/brand', ...admin, wrap(async (req, res) => {
    await Setting.findByIdAndUpdate('siteName', { value: brandName(req.body.name) }, { upsert: true });
    res.json({ ok: true });
  }));
  app.get('/api/projects', ...admin, wrap(async (req, res) => res.json(await Project.find().sort('name'))));
  app.post('/api/projects', ...admin, wrap(async (req, res) => {
    const name = String(req.body.name || '').trim().slice(0, 100);
    if (!name || await Project.exists({ name })) return fail(res, 'Enter a new project name');
    await Project.create({ name, description: String(req.body.description || '').slice(0, 500) });
    res.json({ ok: true });
  }));
  app.delete('/api/projects/:id', ...admin, wrap(async (req, res) => {
    if(await ResearchCase.exists({project:req.params.id})||await ResearchDataset.exists({project:req.params.id}))return fail(res,'Project contains cases or datasets',409);
    const p = await Project.findByIdAndDelete(req.params.id);
    if (p) await Survey.updateMany({ project: p.name }, { project: '' });
    res.json({ ok: true });
  }));
  app.get('/api/profile', auth, wrap(async (req, res) => {
    const u = req.user, mine = await Team.find({ $or: [{ members: u._id }, { invited: u._id }] });
    const teams = await Promise.all(mine.map(async t => ({ _id: t._id, name: t.name,
      invited: t.invited.some(id => String(id) === u.id), lead: t.leads.some(id => String(id) === u.id),
      members: t.members.some(id => String(id) === u.id) ? (await User.find({ _id: { $in: t.members } }).select('email')).map(m => m.email) : [] })));
    res.json({ email: u.email, name: u.name || '', username: u.username || '', role: u.role, company: u.company ? (await Company.findById(u.company))?.name : '', teams });
  }));
  app.patch('/api/profile', auth, wrap(async (req, res) => {
    await req.user.set({ name: String(req.body.name || '').trim().slice(0, 120) }).save();
    res.json({ ok: true });
  }));
  app.post('/api/profile/password', auth, wrap(async (req, res) => {
    const { current, password } = req.body;
    if (String(password || '').length < 8 || !(await bcrypt.compare(String(current || ''), req.user.hash || '!'))) return fail(res, 'Check your current password; the new one needs 8+ characters');
    await req.user.set({ hash: await bcrypt.hash(String(password), 12), pv: (req.user.pv || 0) + 1 }).save();
    res.clearCookie('token').json({ ok: true });
  }));
  // admins and team leads invite; only the invited agent can accept
  app.post('/api/invite-team/:id', auth, wrap(async (req, res) => {
    const t = await Team.findById(req.params.id), boss = ['admin', 'super-admin'].includes(req.user.role);
    if (!t || !(boss || t.leads.some(id => String(id) === req.user.id))) return fail(res, 'Not allowed', 403);
    const u = await User.findOne({ email: String(req.body.email || '').trim().toLowerCase(), role: 'field-agent' });
    if (!u) return fail(res, 'No field agent has that email');
    const lead = boss && req.body.lead === 'on';
    await Team.updateOne({ _id: t._id }, { $addToSet: { invited: u._id, ...(lead ? { leads: u._id } : {}) } });
    await Audit.create({ user: req.user.email, action: `invite ${u.email} to team ${t.name}` });
    res.json({ ok: true });
  }));
  app.post('/api/answer-invite/:id', auth, wrap(async (req, res) => {
    const u = req.user._id;
    const update = req.body.accept === true ? { $pull: { invited: u }, $addToSet: { members: u } } : { $pull: { invited: u, leads: u } };
    await Team.updateOne({ _id: req.params.id, invited: u }, update);
    res.json({ ok: true });
  }));
  app.post('/api/send-report/:id', ...admin, wrap(async (req, res) => {
    const s = await Survey.findById(req.params.id);
    if (!s) return fail(res, 'Not found', 404);
    const sent = await sendReport(s);
    await Audit.create({ user: req.user.email, action: `send report to ${sent} client(s)`, survey: s._id });
    res.json({ sent });
  }));
  app.get('/api/report-logos/:id', auth, wrap(async (req, res) => {
    const s = await Survey.findById(req.params.id);
    if (!s || !roleOf(s, req.user)) return fail(res, 'Not found', 404);
    res.json(await logos(req.user.company || s.companies?.[0]));
  }));
}
