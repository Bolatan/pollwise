import {runMonitorSchedules} from './monitor-routes';
import { decryptMedia } from './media-crypto';
import { sendReport } from './send';
import { Survey, Company, Audit, User, StoredFile } from './db';
import { sendLink } from './mail';

export default function rounds(app, { wrap, auth, fail, staff }) {
  const admin = [auth, staff];
  app.get('/api/files/:id', ...admin, wrap(async (req, res) => {
    const f = await StoredFile.findById(req.params.id);
    if (!f) return fail(res, 404, 'Not found');
    res.set({ 'Content-Type': f.type, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store', ...(/^(image\/(png|jpeg)|audio|video)/.test(f.type) ? {} : { 'Content-Disposition': `attachment; filename="upload.${f.type.includes('pdf') ? 'pdf' : f.type.includes('sheet') ? 'xlsx' : f.type.includes('word') ? 'docx' : f.type.includes('csv') ? 'csv' : 'bin'}"` }) }).send(decryptMedia(f));
  }));
  app.get('/api/tools', ...admin, wrap(async (req, res) => res.json({
    surveys: await Survey.find().select('title project schedule').sort('-createdAt'),
    companies: await Company.find().select('name').sort('name'),
    audit: await Audit.find().sort('-createdAt').limit(100) })));
  app.patch('/api/tools/survey/:id', ...admin, wrap(async (req, res) => {
    const schedule = ['daily', 'weekly', 'monthly'].includes(req.body.schedule) ? req.body.schedule : '';
    await Survey.updateOne({ _id: req.params.id }, { project: String(req.body.project || '').slice(0, 100), schedule });
    res.json({ ok: true });
  }));
  app.patch('/api/tools/company/:id', ...admin, wrap(async (req, res) => {
    const logo = String(req.body.logo || '');
    if (!/^data:image\/(png|jpeg);base64,/.test(logo) || logo.length > 500000) return fail(res, 400, 'Use a PNG or JPEG under 350 KB');
    await Company.updateOne({ _id: req.params.id }, { logo });
    res.json({ ok: true });
  }));
  // Vercel Cron calls this daily with CRON_SECRET
  app.get('/api/cron', wrap(async (req, res) => {
    if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) return fail(res, 401, 'Not allowed');
    const now = new Date(), due = ['daily', ...(now.getUTCDay() === 1 ? ['weekly'] : []), ...(now.getUTCDate() === 1 ? ['monthly'] : [])];
    let sent = 0;
    for (const s of await Survey.find({ schedule: { $in: due } })) {
      sent += await sendReport(s);
    }
    res.json({ sent,qualityReports:await runMonitorSchedules(now) });
  }));
}

