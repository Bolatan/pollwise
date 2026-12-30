import {sensitiveQuestion} from './structured-fields';
import { approvedFilter } from './research-policy';
import crypto from 'crypto';
import { Survey, Answer } from './db';
import { roleOf } from './roles';

// An allow-list stops webhooks being used to reach private or arbitrary servers
const HOSTS = ['hooks.slack.com', 'script.google.com'];
const parse = u => { try { return new URL(u); } catch { return null; } };

export async function notify(survey, values) {
  if (!survey.webhook) return;
  await fetch(survey.webhook, { method: 'POST', redirect: 'manual', signal: AbortSignal.timeout(3000), headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: `New response: ${survey.title}`, surveyId: survey.id, values:values.map((v,i)=>sensitiveQuestion(survey.questions[i])?'':v) }) }).catch(e => console.error('Webhook failed', e.message));
}

export default function final(app, { wrap, auth, fail }) {
  const editor = wrap(async (req, res, next) => {
    req.survey = await Survey.findById(req.params.id);
    if (!req.survey || !['owner', 'editor'].includes(roleOf(req.survey, req.user))) return fail(res, 404, 'Not found');
    next();
  });
  app.post('/api/settings/:id', auth, editor, wrap(async (req, res) => {
    const { color = '', logo = '', thanks = '', webhook = '', once, identified, opensAt } = req.body;
    if (color && !/^#[0-9a-f]{6}$/i.test(color)) return fail(res, 400, 'Colour must look like #00695c');
    if (logo && !(/^data:image\/(png|jpeg);base64,/.test(logo) && logo.length < 500000) && parse(logo)?.protocol !== 'https:') return fail(res, 400, 'Use a PNG or JPEG under 350 KB');
    const hook = parse(webhook);
    if (webhook && (hook?.protocol !== 'https:' || !HOSTS.includes(hook.hostname))) return fail(res, 400, 'Use a Slack or Google Apps Script webhook address');
    await req.survey.set({ color, logo, thanks: String(thanks).slice(0, 500), webhook, once: once === 'on', identified: identified === 'on', opensAt: opensAt || null }).save();
    res.json({ ok: true });
  }));
  app.post('/api/sharelink/:id', auth, editor, wrap(async (req, res) => {
    const shareToken = req.survey.shareToken ? null : crypto.randomBytes(24).toString('hex');
    await req.survey.set({ shareToken }).save();
    res.json({ message: shareToken ? 'Report link created' : 'Report link removed' });
  }));
  // Shared reports leave out free text, which may identify people
  app.get('/api/view/:token', wrap(async (req, res) => {
    const s = await Survey.findOne({ shareToken: String(req.params.token), suspended: { $ne: true } });
    if (!s) return fail(res, 404, 'Report not found');
    const keep = s.questions.map((q, i) => ['text','long','email','photo','audio','video','file','signature','barcode','repeat','xlsform'].includes(q.type) ? -1 : i).filter(i => i >= 0);
    const rows = await Answer.find({ survey: s._id, ...approvedFilter }).lean();
    res.json({ survey: { title: s.title, questions: keep.map(i => s.questions[i]) }, rows: rows.map(r => ({ values: keep.map(i => r.values[i]) })) });
  }));
}
