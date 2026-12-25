import { Survey } from './db';
import { isPro, FREE } from './billing';

export default function more(app, { wrap, auth, fail }) {
  const mine = req => Survey.findOne({ _id: req.params.id, owner: req.uid });
  app.post('/api/duplicate/:id', auth, wrap(async (req, res) => {
    const s = await mine(req);
    if (!s) return fail(res, 404, 'Not found');
    if (!isPro(req.user) && await Survey.countDocuments({ owner: req.uid }) >= FREE.surveys) return fail(res, 402, 'The Free plan allows 3 surveys.');
    await Survey.create({ owner: req.uid, title: `${s.title} (copy)`.slice(0, 200), questions: s.toObject().questions });
    res.json({ ok: true });
  }));
  app.post('/api/archive/:id', auth, wrap(async (req, res) => {
    const s = await mine(req);
    if (!s) return fail(res, 404, 'Not found');
    await s.set({ archived: !s.archived }).save();
    res.json({ ok: true });
  }));
}
