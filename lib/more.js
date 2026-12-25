import { Survey } from './db';

export default function more(app, { wrap, auth, fail, staff }) {
  app.post('/api/duplicate/:id', auth, staff, wrap(async (req, res) => {
    const s = await Survey.findById(req.params.id);
    if (!s) return fail(res, 404, 'Not found');
    const copy = await Survey.create({ owner: req.uid, client: s.client || null, title: `${s.title} (copy)`.slice(0, 200), questions: s.toObject().questions });
    res.json({ ok: true, id: copy._id });
  }));
  app.post('/api/archive/:id', auth, staff, wrap(async (req, res) => {
    const s = await Survey.findById(req.params.id);
    if (!s) return fail(res, 404, 'Not found');
    await s.set({ archived: !s.archived }).save();
    res.json({ ok: true });
  }));
}
