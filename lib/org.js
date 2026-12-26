import { User, Survey, Company } from './db';

export default function org(app, { wrap, auth, staff }) {
  const admin = [auth, staff], fail = (res, m) => res.status(400).json({ error: m });
  app.get('/api/companies', ...admin, wrap(async (req, res) => res.json(await Company.find().sort('name').select('name'))));
  app.patch('/api/companies/:id', ...admin, wrap(async (req, res) => {
    const name = String(req.body.name || '').trim().slice(0, 120);
    if (!name || await Company.exists({ name, _id: { $ne: req.params.id } })) return fail(res, 'Enter a unique company name');
    await Company.updateOne({ _id: req.params.id }, { name });
    res.json({ ok: true });
  }));
  app.delete('/api/companies/:id', ...admin, wrap(async (req, res) => {
    if (await User.exists({ role: 'client', company: req.params.id })) return fail(res, 'Move or remove this company’s client staff first');
    await Survey.updateMany({}, { $pull: { companies: req.params.id } });
    await Company.deleteOne({ _id: req.params.id });
    res.json({ ok: true });
  }));
  // extra survey fields, then the existing update handler runs
  app.patch('/api/surveys/:id', auth, wrap(async (req, res, next) => {
    const { companies, description } = req.body;
    if (companies === undefined && description === undefined) return next();
    const boss = ['admin', 'super-admin'].includes(req.user.role);
    if (boss) {
      const set = {};
      if (companies !== undefined) set.companies = await Company.find({ _id: { $in: [].concat(companies).filter(Boolean) } }).distinct('_id');
      if (description !== undefined) set.description = String(description).slice(0, 1000);
      await Survey.updateOne({ _id: req.params.id }, set);
    }
    next();
  }));
}
