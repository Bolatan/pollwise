import { User, Survey, Company, Audit } from './db';

const ids = v => (Array.isArray(v) ? v : []).filter(x => /^[0-9a-f]{24}$/i.test(x));

export default function assign(app, { wrap, auth, fail, staff }) {
  const admin = [auth, staff];
  app.get('/api/assignments', ...admin, wrap(async (req, res) => {
    const [companies, clients, agents, surveys] = await Promise.all([
      Company.find().sort('name').lean(),
      User.find({ role: 'client' }).sort('email').select('email name company').lean(),
      User.find({ role: 'field-agent' }).sort('email').select('email name').lean(),
      Survey.find().sort('-createdAt').select('title companies agents').lean()]);
    res.json({ companies, clients, agents, surveys });
  }));
  app.post('/api/companies', ...admin, wrap(async (req, res) => {
    const name = String(req.body.name || '').trim().slice(0, 120);
    if (!name || await Company.exists({ name })) return fail(res, 400, 'Enter a new company name');
    await Company.create({ name });
    res.json({ ok: true });
  }));
  app.patch('/api/clients/:id/company', ...admin, wrap(async (req, res) => {
    const company = req.body.company ? await Company.findById(req.body.company) : null;
    const user = await User.findOneAndUpdate({ _id: req.params.id, role: 'client' }, { company: company?._id || null });
    if (!user) return fail(res, 404, 'Client not found');
    await Audit.create({ user: req.user.email, action: `set company: ${user.email} → ${company?.name || 'none'}` });
    res.json({ ok: true });
  }));
  app.patch('/api/assignments/:id', ...admin, wrap(async (req, res) => {
    const companies = await Company.find({ _id: { $in: ids(req.body.companies) } }).distinct('_id');
    const agents = await User.find({ _id: { $in: ids(req.body.agents) }, role: 'field-agent' }).distinct('_id');
    const s = await Survey.findByIdAndUpdate(req.params.id, { companies, agents });
    if (!s) return fail(res, 404, 'Survey not found');
    await Audit.create({ user: req.user.email, action: 'assign survey', survey: s._id });
    res.json({ ok: true });
  }));
}
