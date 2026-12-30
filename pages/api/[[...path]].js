import {signOfflineAuditSlot,verifyOfflineAuditSlot} from '../../lib/offline-audit';
import {webRtcConfigured} from '../../lib/browser-voice';
import {structuredSensitive,sensitiveQuestion,saveStructuredMedia} from '../../lib/structured-fields';
import {compileStructuredForm} from '../../lib/structured-form';
import {normalizeConsentTranslations,consentTranslations,localizedConsent} from '../../lib/public-survey';
import {navigationAudit} from '../../lib/navigation-audit';
import monitorRoutes from '../../lib/monitor-routes';
import integrationRoutes from '../../lib/integration-routes';
import followupRoutes,{assignedCall} from '../../lib/followup-routes';
import {auditSelected,auditData} from '../../lib/followup';
import {checkStructured} from '../../lib/structured-form';
import { interviewLocation } from '../../lib/nigeria-geography';
import { validGps } from '../../lib/gps';
import { encryptMedia } from '../../lib/media-crypto';
import advancedResearch from '../../lib/advanced-research';
import {advisoryFlags} from '../../lib/quality';
import research from '../../lib/research';
import collection from '../../lib/collection';
import { normalizeQuestionRules, answerConstraint, questionAudit } from '../../lib/field-rules';
import { resolveInterviewCase } from '../../lib/collection';
import { approvedFilter, interviewFlags } from '../../lib/research-policy';
import suite from '../../lib/suite';
import { workbook } from '../../lib/report';
import org from '../../lib/org';
import rounds from '../../lib/rounds';
import { deck } from '../../lib/deck';
import plus from '../../lib/plus';
import { ErrorLog } from '../../lib/db';
import { ResearchCase, StoredFile, BackCheck, SavedView, TelephoneTask, IntegrationKey, MonitorSchedule } from '../../lib/db';
import assign from '../../lib/assign';
import { isAssigned } from '../../lib/roles';
import express from 'express';
import cookies from 'cookie-parser';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import { sendLink } from '../../lib/mail';
import { connect, User, Survey, Answer, Invite, Audit, Project, Company } from '../../lib/db';
import { linkedSurveyFields } from '../../lib/project-survey';
import billing, { limiter } from '../../lib/billing';
import more from '../../lib/more';
import final, { notify } from '../../lib/final';
import account, { checkCode } from '../../lib/account';
import extra from '../../lib/extra';
import team, { ensureSuperAdmin, resolveClient } from '../../lib/team';
import { sha, byToken } from '../../lib/tokens';
import { roleOf, isAdmin, isSuperAdmin, canInterview, ROLE_LABELS } from '../../lib/roles';
import { hasOptions, choices, visible, resolveAnswers } from '../../lib/logic';
import { cleanRepeat } from '../../lib/repeat';
import { publicBlock, checkAnswers, publicLookup, publicPath, publicAvailability, reservationFilter, validSubmissionId, publicPayload, consentText, consentVersion } from '../../lib/public-survey';

const selectAudit=(s,uid,user)=>Boolean(s.qaRequired&&process.env.MEDIA_ENCRYPTION_KEY&&auditSelected(uid,s.auditRate||0,x=>crypto.createHash('sha256').update(s.id+':'+user+':'+x).digest().readUInt32BE(0)%100));
const isClosed = s => s.archived || (s.opensAt && s.opensAt > new Date()) || (s.closesAt && s.closesAt <= new Date()) || (s.limit && s.count >= s.limit);

export const config = { api: { bodyParser: false, externalResolver: true } };
const app = express();
app.use(express.json({ limit: '4mb', verify: (req, res, buf) => { req.raw = buf; } }), cookies());
const wrap = fn => (req, res, next) => fn(req, res, next).catch(next);
app.use(wrap2, limiter);
let superAdminReady;
function wrap2(req, res, next) {
  if (!process.env.JWT_SECRET) return next(new Error('JWT_SECRET missing'));
  connect()
    .then(() => (superAdminReady ||= ensureSuperAdmin().catch(e => { superAdminReady = null; throw e; })))
    .then(() => next(), next);
}
const fail = (res, code, error) => res.status(code).json({ error });
const auth = wrap(async (req, res, next) => {
  let t;
  try { t = jwt.verify(req.cookies.token, process.env.JWT_SECRET); } catch { return fail(res, 401, 'Please sign in'); }
  const user = await User.findById(t.id);
  if (!user || user.verified === false || (user.pv || 0) !== t.pv) return fail(res, 401, 'Please sign in');
  req.uid = t.id; req.user = user; next();
});
const staff = (req, res, next) => isAdmin(req.user) ? next() : fail(res, 403, 'Admins only');
const setSession = (res, user) => res.cookie('token', jwt.sign({ id: user.id, pv: user.pv || 0 }, process.env.JWT_SECRET, { expiresIn: '7d' }),
  { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 6048e5 });
const login = (res, user) => setSession(res, user).json({ ok: true });

const emailOf = req => String(req.body.email || '').trim().toLowerCase();
const checkPassword = (password, hash) => Boolean(hash) && hash !== '!' && bcrypt.compare(String(password || ''), hash).catch(() => false);
async function issue(user, kind, hours, subject) {
  const life = hours * 36e5;
  // at most one email a minute per account
  if (user.kind === kind && user.tokenExp - Date.now() > life - 6e4) return;
  const token = crypto.randomBytes(32).toString('hex');
  await sendLink(user.email, subject, `/account?${kind}=${token}`);
  await user.set({ kind, token: sha(token), tokenExp: Date.now() + life }).save();
}
const clear = { kind: null, token: null, tokenExp: null };
const badLink = 'This link is invalid or has expired. Request a new one.';

// Self sign-up is closed: every account is provisioned by an admin and given a role there.
app.post('/api/register', (req, res) => fail(res, 403, 'Self sign-up is closed. Accounts are created by your administrator.'));
app.post('/api/verify', wrap(async (req, res) => {
  const user = await byToken(req.body.token, 'verify');
  if (!user) return fail(res, 400, badLink);
  if (!(await checkPassword(req.body.password, user.hash))) return fail(res, 400, 'Wrong password. You can reset it from the sign-in page.');
  await user.set({ verified: true, ...clear }).save();
  res.json({ message: 'Email verified. You can sign in now.' });
}));
app.post('/api/activate', wrap(async (req, res) => {
  const password = String(req.body.password || '');
  if (password.length < 8) return fail(res, 400, 'Use 8 or more characters');
  const user = await byToken(req.body.token, 'invite');
  if (!user) return fail(res, 400, 'This invitation link is invalid or has expired. Ask your administrator for a new one.');
  if (!ROLE_LABELS[user.role]) return fail(res, 400, 'This account has not been assigned a role yet.');
  await user.set({ hash: await bcrypt.hash(password, 12), verified: true, ...clear, pv: (user.pv || 0) + 1 }).save();
  await Audit.create({ user: user.email, action: 'activate account' });
  res.json({ message: 'Your password is set. Sign in with your email and new password.' });
}));
app.post('/api/forgot', wrap(async (req, res) => {
  const user = await User.findOne({ email: emailOf(req) });
  if (user) await issue(user, 'reset', 1, 'Reset your FieldSense password').catch(e => console.error(e));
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
  const id = emailOf(req);
  const user = id ? await User.findOne(id.includes('@') ? { email: id } : { username: id }) : null;
  if (!user || !(await checkPassword(req.body.password, user.hash))) return fail(res, 401, 'Wrong email or password');
  if (user.verified === false) return fail(res, 403, 'This account is not active yet. Use the setup link from your administrator.');
  if (!ROLE_LABELS[user.role]) return fail(res, 403, 'This account has no role assigned. Contact your administrator.');
  if (user.mfa && !(await checkCode(user, req.body.code))) return fail(res, 401, 'Enter a current authenticator code');
  await Audit.create({ user: user.email, action: 'sign in' });
  login(res, user);
}));
app.get('/api/health', (req, res) => res.json({ ok: true }));
app.get('/api/me', auth, (req, res) => res.json({
  id: req.uid, email: req.user.email, name: req.user.name || '', role: req.user.role || null, isSuperAdmin: isSuperAdmin(req.user)
}));
app.delete('/api/me', auth, wrap(async (req, res) => {
  if (req.user.role !== 'client') return fail(res, 400, 'Staff and field accounts are removed by the super admin from the accounts console.');
  if (String(req.body.email || '').trim().toLowerCase() !== req.user.email) return fail(res, 400, 'Type your account email to confirm');
  const ids = await Survey.find({ owner: req.uid }).distinct('_id');
  await Answer.deleteMany({ survey: { $in: ids } });
  await Invite.deleteMany({ survey: { $in: ids } });
  await Survey.deleteMany({ _id: { $in: ids } });
  await Survey.updateMany({ client: req.uid }, { $unset: { client: 1 } });
  await Survey.updateMany({ 'members.email': req.user.email }, { $pull: { members: { email: req.user.email } } });
  await req.user.deleteOne();
  res.clearCookie('token').json({ ok: true });
}));
app.post('/api/logout', (req, res) => res.clearCookie('token').json({ ok: true }));

app.get('/api/surveys', auth, wrap(async (req, res) => {
  const u = req.user;
  if (isAdmin(u)) {
    const list = await Survey.find({}).populate('companies', 'name').sort('-createdAt').lean();
    return res.json(list.map(s => ({
      _id: s._id, title: s.title, archived: Boolean(s.archived), closed: Boolean(isClosed(s)), role: 'owner',
      count: s.count || 0, questions: s.questions.length,
      companies: (s.companies || []).map(c => c.name)
    })));
  }
  if (u.role === 'field-agent') {
    const now = new Date();
    const list = await Survey.find({
      agents: u._id, archived: { $ne: true }, suspended: { $ne: true },
      $and: [{ $or: [{ opensAt: null }, { opensAt: { $lte: now } }] }, { $or: [{ closesAt: null }, { closesAt: { $gt: now } }] }]
    }).sort('-createdAt').lean();
    return res.json(list.filter(s => !(s.limit && (s.count || 0) >= s.limit)).map(s => ({
      _id: s._id, title: s.title, count: s.count || 0, questions: s.questions.length, role: 'agent'
    })));
  }
  if (u.role === 'client') {
    const list = await Survey.find(u.company ? { companies: u.company, suspended: { $ne: true } } : { _id: null }).sort('-createdAt').lean();
    return res.json(await Promise.all(list.map(async s => ({
      _id: s._id, title: s.title, archived: Boolean(s.archived), closed: Boolean(isClosed(s)), role: 'client',
      count: await Answer.countDocuments({survey:s._id,...approvedFilter}), questions: s.questions.length
    }))));
  }
  if (['research-manager','field-supervisor','qa-officer','data-analyst','finance-officer'].includes(u.role)) return res.json([]);
  fail(res, 403, 'This account has no role assigned. Contact your administrator.');
}));
app.post('/api/surveys', auth, staff, wrap(async (req, res) => {
  let { title, questions, closesAt, limit, client } = req.body;
  if (!title || !Array.isArray(questions) || !questions.length || questions.length > 50) return fail(res, 400, 'Add a title and 1 to 50 questions');
  if (questions.some(q => !q.text || (q.type === 'matrix' && !q.rows?.length) || (hasOptions(q.type) && !(q.options?.length > 1)))) return fail(res, 400, 'Each question needs text; choice questions need 2+ options');
  try{questions=normalizeQuestionRules(questions);}catch(e){return fail(res,400,e.message);}
  let fields;
  if ('projectId' in req.body) {
    const linked=await linkedSurveyFields({Project,Company},req.body.projectId,req.body.qaRequired);
    if(linked.error)return fail(res,400,linked.error);
    fields=linked.fields;
  } else {
    const resolved = await resolveClient(client);
    if (resolved.error) return fail(res, 400, resolved.error);
    fields={client:resolved.client};
  }
  const created=await Survey.create({ owner:req.uid, title, questions, closesAt:closesAt||undefined, limit:limit||undefined, ...fields });
  if(fields.project)await Audit.create({user:req.user.email,action:'Create linked research survey',survey:created._id});
  res.json(created);
}));
app.delete('/api/surveys/:id', auth, staff, wrap(async (req, res) => {
  const s = await Survey.findOneAndDelete({ _id: req.params.id });
  if (!s) return fail(res, 404, 'Not found');
  await Audit.create({ user: req.user.email, action: 'delete survey', survey: s._id });
  await Answer.deleteMany({ survey: s._id });
  await MonitorSchedule.deleteMany({survey:s._id});await IntegrationKey.deleteMany({survey:s._id});await TelephoneTask.deleteMany({survey:s._id});await BackCheck.deleteMany({survey:s._id});await SavedView.deleteMany({survey:s._id});
  await ResearchCase.updateMany({surveys:s._id},{$pull:{surveys:s._id}});
  await StoredFile.deleteMany({ survey: s._id });
  await Invite.deleteMany({ survey: s._id });
  res.json({ ok: true });
}));

// Public self-response: administrators publish, respondents never authenticate.
const publicProjectOpen = async s => !s.project || !await Project.exists({name:s.project,company:{$ne:null},status:{$nin:['pilot','active']}});
const publicLinkDetails = async s => ({ enabled:Boolean(s.publicLink), path:publicPath(s), legacy:Boolean(s.publicLink&&!s.publicLinkToken), consentText:consentText(s), consentTranslations:consentTranslations(s), eligible:!publicBlock(s), blockedReason:publicBlock(s), available:publicAvailability(s)&&await publicProjectOpen(s) });
app.get('/api/public-link/:id', auth, staff, wrap(async (req, res) => {
  res.setHeader('Cache-Control','private, no-store');
  const s = await Survey.findById(req.params.id);
  if (!s) return fail(res, 404, 'Not found');
  res.json(await publicLinkDetails(s));
}));
app.put('/api/public-link/:id', auth, staff, wrap(async (req, res) => {
  const s = await Survey.findById(req.params.id);
  if (!s) return fail(res, 404, 'Not found');
  if(typeof req.body.enabled!=='boolean')return fail(res,400,'Choose whether to enable the link');
  const enabled=req.body.enabled, rotate=req.body.rotate===true;
  if(enabled&&publicBlock(s))return fail(res,400,publicBlock(s));
  const notice=!enabled||req.body.consentText===undefined?consentText(s):typeof req.body.consentText==='string'?req.body.consentText.trim():null;
  if(notice===null||notice.length>2000||!notice)return fail(res,400,'Enter a consent notice of 1–2,000 characters');
  let translations=consentTranslations(s);try{if(enabled&&req.body.consentTranslations!==undefined)translations=normalizeConsentTranslations(req.body.consentTranslations);}catch(e){return fail(res,400,e.message);}
  const updatingNotice=notice!==consentText(s)||JSON.stringify(translations)!==JSON.stringify(consentTranslations(s));
  const $set={publicLink:enabled,publicConsentText:notice,publicConsentTranslations:translations,publicConsentVersion:consentVersion(s)+(updatingNotice?1:0)};
  if(enabled&&(!s.publicLink||rotate))$set.publicLinkToken=crypto.randomBytes(24).toString('hex');
  // Disable revokes the current token; re-enabling creates a new one. Conditional update avoids stale admin writes.
  const current=await Survey.findOneAndUpdate({_id:s._id,publicLink:s.publicLink??null,publicLinkToken:s.publicLinkToken??null,publicConsentVersion:s.publicConsentVersion??null},{$set,...(!enabled?{$unset:{publicLinkToken:1}}:{})},{new:true});
  if(!current)return fail(res,409,'Sharing settings changed. Refresh and try again.');
  await Audit.create({user:req.user.email,action:!enabled?'disable public link':rotate?'rotate public link':'save public link settings',survey:s._id});
  res.json(await publicLinkDetails(current));
}));
const publicHeaders=(req,res,next)=>{res.setHeader('Cache-Control','no-store');res.setHeader('X-Robots-Tag','noindex, nofollow');res.setHeader('Referrer-Policy','no-referrer');next();};
const publicSurvey=async key=>{const filter=publicLookup(key);return filter?Survey.findOne(filter):null;};
app.get('/api/public/:id', publicHeaders, wrap(async (req,res)=>{
  const s=await publicSurvey(req.params.id);
  if(!publicAvailability(s)||!await publicProjectOpen(s))return fail(res,404,'This survey is not available');
  res.json(publicPayload(s));
}));
app.post('/api/public/:id', publicHeaders, wrap(async (req,res)=>{
  const s=await publicSurvey(req.params.id);
  if(!s)return fail(res,404,'This survey is not available');
  if(req.body.consent!==true)return fail(res,400,'Respondent consent is required');
  if(!validSubmissionId(req.body.submissionId))return fail(res,400,'Invalid submission reference. Reload the survey.');
  const uid=req.body.submissionId.toLowerCase();
  const answerId=crypto.createHash('sha256').update('public:'+s.id+':'+uid).digest('hex').slice(0,24);
  const already=()=>Answer.exists({_id:answerId,survey:s._id,source:'public'});
  // A retry of a saved response succeeds even when that response filled the last available slot.
  if(await already())return res.json({ok:true});
  if(!publicAvailability(s)||!await publicProjectOpen(s))return fail(res,404,'This survey is not available');
  if(req.body.version!==(s.questionnaireVersion||1)||req.body.consentVersion!==consentVersion(s))return fail(res,409,'This survey or consent notice changed. Reload the page.');
  const language=req.body.consentLanguage??'en',selectedNotice=localizedConsent(s,language);if(!selectedNotice)return fail(res,400,'Unsupported consent language');
  const {values,error}=checkAnswers(s.questions,req.body.values);
  if(error)return fail(res,400,error);
  const open=await Survey.findOneAndUpdate(reservationFilter(s),{$inc:{count:1}});
  if(!open){if(await already())return res.json({ok:true});return fail(res,409,'The survey changed or is no longer accepting responses. Reload the page.');}
  try{
    // No account, agent, location, or IP is attached to public answers.
    const duration=typeof req.body.duration==='number'&&Number.isFinite(req.body.duration)&&req.body.duration>=0&&req.body.duration<=86400?Math.round(req.body.duration):undefined;
    await Answer.create({_id:answerId,survey:s._id,source:'public',uid,values,consent:true,consentAt:new Date(),consentText:selectedNotice,consentLanguage:language,duration,questionnaireVersion:s.questionnaireVersion||1,...(s.qaRequired?{qaStatus:'pending',qaFlags:[...interviewFlags(duration,values),...advisoryFlags(s.questions,values)]}:{})});
  }catch(e){
    await Survey.updateOne({_id:s._id},{$inc:{count:-1}});
    if(e.code===11000&&await already())return res.json({ok:true});
    throw e;
  }
  if(!s.qaRequired)await notify(s,values);
  res.json({ok:true});
}));

// Interviews are conducted only by field agents and platform admins.
app.get('/api/interview/:id', auth, wrap(async (req, res) => {
  if (!canInterview(req.user)) return fail(res, 403, 'Only field agents and admins can conduct interviews');
  const s = await Survey.findById(req.params.id);
  if (!s || !isAssigned(req.user, s)) return fail(res, 404, 'Survey not found');
  if (s.suspended) return fail(res, 403, 'This survey is unavailable');
  let linkedCase; try{linkedCase=await resolveInterviewCase(req,s,req.query.caseId);}catch(e){return fail(res,404,e.message);}
  let call; if(req.query.callId){if(req.query.caseId)return fail(res,400,'Telephone tasks are not case-linked');try{call=await assignedCall(req,s,req.query.callId);}catch(e){return fail(res,404,e.message);}}
  const interviewUid=crypto.randomUUID();
  const offlineSlots=req.query.offlineSlots==='10'&&!call?Array.from({length:10},()=>{const selected=selectAudit(s,crypto.randomUUID(),req.uid);return {selected,proof:signOfflineAuditSlot(process.env.JWT_SECRET,{survey:s.id,agent:req.uid,version:s.questionnaireVersion||1,selected})};}):undefined;
  res.set('Cache-Control','private, no-store');
  res.json({ call:call?{id:call.id,reference:call.reference,webRtcAvailable:webRtcConfigured(process.env)}:null,interviewUid,offlineSlots,auditSelected:!call&&selectAudit(s,interviewUid,req.uid),auditSeconds:s.auditSeconds||20,auditNavigation:Boolean(s.auditNavigation),prefillAvailable:Boolean(linkedCase&&s.prefill),case:linkedCase, title: s.title, description: s.description, questions: s.questions, color: s.color, logo: s.logo, thanks: s.thanks, identified: Boolean(s.identified), closed: Boolean(isClosed(s)), interviewer: req.user.email, interviewerId:req.uid, consentRequired:Boolean(s.consentRequired), questionnaireVersion:s.questionnaireVersion||1 });
}));
app.post('/api/interview/:id', auth, wrap(async (req, res) => {
  if (!canInterview(req.user)) return fail(res, 403, 'Only field agents and admins can conduct interviews');
  const s = await Survey.findById(req.params.id);
  if (!s || !isAssigned(req.user, s)) return fail(res, 404, 'Survey not found');
  if (s.suspended) return fail(res, 403, 'This survey is unavailable');
  let call;let uid = req.body.uid ? String(req.body.uid).slice(0, 64) : undefined;
  if(req.body.callId){if(req.body.caseId)return fail(res,400,'Telephone tasks are not case-linked');if(typeof req.body.callId!=="string"||! /^[a-f0-9]{24}$/i.test(req.body.callId))return fail(res,400,"Invalid call task");if(await Answer.exists({survey:s._id,agent:req.uid,telephoneTask:req.body.callId})){await TelephoneTask.updateOne({_id:req.body.callId,agent:req.uid,survey:s._id},{$set:{status:'completed'},$unset:{phone:1}});return res.json({ok:true});}try{call=await assignedCall(req,s,req.body.callId);}catch(e){return fail(res,404,e.message);}uid='tel-'+call.id;}
  if (uid && await Answer.exists({ uid, survey: s._id, agent:req.uid })) return res.json({ ok: true });
  const offlineAudit=req.body.offlineAuditProof&&verifyOfflineAuditSlot(process.env.JWT_SECRET,req.body.offlineAuditProof,{survey:s.id,agent:req.uid,version:s.questionnaireVersion||1});
  const sampled=!call&&(offlineAudit?Boolean(offlineAudit.selected&&s.qaRequired&&process.env.MEDIA_ENCRYPTION_KEY):selectAudit(s,uid,req.uid));
  const recording=req.body.audioAudit;
  if(recording&&(!sampled||req.body.consent!==true||req.body.audioAuditConsent!==true||!auditData(recording)))return fail(res,400,'Audio audit requires a selected interview and explicit recording consent');
  if(call&&s.questions.some(q=>q.type==='xlsform'&&structuredSensitive(q.xls)))return fail(res,400,'Structured media and sensors require field collection');
  if(call&&req.body.consent!==true)return fail(res,400,'Telephone interview requires respondent consent');
  if (isClosed(s)) return fail(res,403,'This survey is closed');
  if(s.project && await Project.exists({name:s.project,company:{$ne:null},status:{$nin:['pilot','active']}}))return fail(res,409,'The research project is not open for fieldwork');
  if (req.body.interviewerId && req.body.interviewerId !== req.uid) return fail(res,403,'Interview belongs to another account');
  if ((s.consentRequired||s.questions.some(sensitiveQuestion)) && req.body.consent!==true) return fail(res,400,'Respondent consent required');
  if (req.body.questionnaireVersion && Number(req.body.questionnaireVersion)!==(s.questionnaireVersion||1)) return fail(res,409,'Questionnaire changed; contact your supervisor');
  let linkedCase;try{linkedCase=await resolveInterviewCase(req,s,req.body.caseId);}catch(e){return fail(res,404,e.message);}
  const input = Array.isArray(req.body.values) ? req.body.values : [];
  const cleaned = s.questions.map((q, i) => {
    const v = input[i];
    if(q.type==='calculate')return '';
    if(q.type==='xlsform')return v??{};
    if (q.type === 'matrix') return q.rows.map((_, r) => q.options.includes(v?.[r]) ? v[r] : '');
    if (q.type === 'ranking') { const r = Array.isArray(v) ? [...new Set(v)].filter(x => q.options.includes(x)) : []; return r.length === q.options.length ? r : []; }
    if (q.type === 'repeat') return cleanRepeat(q.options, v);
    if (q.type === 'multi') return Array.isArray(v) ? [...new Set(v)].filter(x => q.options.includes(x)) : [];
    if (['single', 'dropdown', 'rating', 'nps', 'yesno'].includes(q.type)) return choices(q).includes(v) ? v : '';
    if (q.type === 'date') return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '';
    if (q.type === 'number') return v !== '' && v != null && Number.isFinite(Number(v)) ? String(Number(v)) : '';
    if (q.type === 'email') return /^\S+@\S+\.\S+$/.test(v) ? String(v).slice(0, 200) : '';
    if (q.type === 'file') return typeof v === 'string' && v.length < 2.8e6 && /^data:(application\/(pdf|msword|vnd\.[\w.-]+)|text\/(csv|plain)|image\/(png|jpeg));base64,/.test(v) ? v : '';
    if (['photo', 'audio', 'video', 'file', 'signature'].includes(q.type)) return typeof v === 'string' && v.length < 3e6 && (['photo','signature'].includes(q.type) ? /^data:image\/jpeg;base64,/ : q.type === 'video' ? /^data:video\/(webm|mp4)(;codecs=[\w.,"-]+)?;base64,/ : /^data:audio\/[\w.+-]+(;codecs=[\w.,-]+)?;base64,/).test(v) ? v : '';
    return String(v || '').slice(0, 2000);
  });
  const {values,shown}=resolveAnswers(s.questions,cleaned);
  for (const [i, q] of s.questions.entries()) {
    if (!shown[i]) values[i] = '';
    else if(q.type==='xlsform'){const checked=checkStructured(q.xls,values[i],{allowSensitive:true});if(checked.error)return fail(res,400,checked.error);values[i]=checked.value;}
    else if(['number','text','long'].includes(q.type)&&answerConstraint(q,input[i]))return fail(res,400,`${q.text}: ${answerConstraint(q,input[i])}`);
    else if(answerConstraint(q,values[i]))return fail(res,400,`${q.text}: ${answerConstraint(q,values[i])}`);
    else if (q.required && (values[i] === '' || values[i].length === 0 || (q.type === 'matrix' && values[i].some(x => !x)))) return fail(res, 400, `Please answer: ${q.text}`);
  }
  const who = s.identified ? String(req.body.who || '').trim().slice(0, 200) : undefined;
  if (s.identified && !who) return fail(res, 400, 'Enter the respondent’s name or email');
  let location;
  try { location=interviewLocation(req.body); } catch(e) { return fail(res,400,e.message); }
  // one atomic update, so simultaneous submissions cannot pass the limit
  const open = await Survey.findOneAndUpdate(
    { _id:s._id, archived:{$ne:true}, suspended:{$ne:true}, $and:[{$or:[{opensAt:null},{opensAt:{$lte:new Date()}}]},{$or:[{closesAt:null},{closesAt:{$gt:new Date()}}]},{$or:[{limit:null},{$expr:{$lt:['$count','$limit']}}]},...((s.questionnaireVersion||1)===1?[{$or:[{questionnaireVersion:1},{questionnaireVersion:{$exists:false}}]}]:[{questionnaireVersion:s.questionnaireVersion}])] }, { $inc: { count: 1 } });
  if (!open) return fail(res, 403, 'This survey is closed');
  const createdFiles=[];
  try {
  for (const [i, q] of s.questions.entries()) {
    if(q.type==='xlsform'&&structuredSensitive(q.xls)&&values[i]){
      values[i]=await saveStructuredMedia(compileStructuredForm(q.xls).nodes,values[i],async data=>{
        const comma=data.indexOf(','),file=await StoredFile.create({survey:s._id,type:data.slice(5,data.indexOf(';')),...encryptMedia(Buffer.from(data.slice(comma+1),'base64'))});createdFiles.push(file._id);return file.id;
      });continue;
    }
    if (!['photo', 'audio', 'video', 'file', 'signature'].includes(q.type) || !values[i]) continue;
    const comma = values[i].indexOf(',');
    const file = await StoredFile.create({ survey: s._id, type: values[i].slice(5, values[i].indexOf(';')), ...encryptMedia(Buffer.from(values[i].slice(comma + 1), 'base64')) });
    createdFiles.push(file._id); values[i] = file.id;
  }
  let audioAuditFile;
  if(recording){const comma=recording.indexOf(",");const file=await StoredFile.create({survey:s._id,type:recording.slice(5,recording.indexOf(";")),...encryptMedia(Buffer.from(recording.slice(comma+1),"base64"))});createdFiles.push(file._id);audioAuditFile=file.id;}
  const duration=Number(req.body.duration);
  const gps=req.body.gps, storeGps=!call&&req.body.gpsConsent===true&&validGps(gps);
  const audit=req.body.consent===true?questionAudit(s.questions,shown,req.body.questionTimes):{entries:[],flags:[]};
  const answer=await Answer.create({ source:call?'telephone':'field',telephoneTask:call?._id,prefillConsent:Boolean(linkedCase&&req.body.consent===true&&req.body.prefillConsent===true),offlineReuseConsent:Boolean(linkedCase&&req.body.consent===true&&req.body.offlineReuseConsent===true),...(recording?{audioAuditConsent:true,audioAuditAt:new Date(),audioAuditFile}:{}),caseId:linkedCase?._id, questionAudit:audit.entries,...(s.auditNavigation&&req.body.consent===true&&req.body.navigationAuditConsent===true?{navigationAuditConsent:true,navigationAudit:navigationAudit(s.questions,req.body.navigationAudit)}:{}), ...(uid?{_id:crypto.createHash('sha256').update(s.id+':'+req.uid+':'+uid).digest('hex').slice(0,24)}:{}), survey: s._id, agent: req.uid, values, who, uid, duration:Number.isFinite(duration)&&duration>=0?duration:undefined, consent:req.body.consent===true,...(req.body.consent===true?{consentAt:new Date()}:{}), ...(storeGps?{gpsConsent:true,gps:{lat:gps.lat,lon:gps.lon,accuracy:gps.accuracy}}:{}), ...location, questionnaireVersion:s.questionnaireVersion||1, ...(s.qaRequired?{qaStatus:'pending',qaFlags:[...interviewFlags(duration,values),...audit.flags,...(sampled&&!recording?['Sampled audio audit unavailable or declined']:[]),...advisoryFlags(s.questions,values)]}:{}) });
  } catch(e) {
    await Survey.updateOne({_id:s._id},{$inc:{count:-1}});
    await StoredFile.deleteMany({_id:{$in:createdFiles}});
    if(e.code===11000&&uid&&await Answer.exists({survey:s._id,agent:req.uid,uid}))return res.json({ok:true});
    throw e;
  }
  if(call)await TelephoneTask.updateOne({_id:call._id,agent:req.uid},{$set:{status:'completed'},$unset:{phone:1}});
  if (!s.qaRequired) await notify(s, values);
  res.json({ ok: true });
}));

const owned = async req => {
  const s = await Survey.findById(req.params.id);
  const role = s && roleOf(s, req.user);
  if (!s || !role) return null;
  const rows = await Answer.find({ survey: s._id, ...(role==='client'?approvedFilter:{}) }).sort('createdAt').lean();
  // photos and recordings can identify people, so only admins receive them
  if (!isAdmin(req.user)) rows.forEach(r => s.questions.forEach((q, i) => { if (sensitiveQuestion(q)) r.values[i] = ''; }));
  return { s, role, rows };
};
app.get('/api/results/:id', auth, wrap(async (req, res) => {
  const d = await owned(req);
  d ? res.json({ survey: d.role === 'client' ? { title: d.s.title, questions: d.s.questions } : d.s, rows: d.role === 'client' ? d.rows.map(r => ({ _id: r._id, values: r.values, createdAt: r.createdAt })) : d.rows, role: d.role }) : fail(res, 404, 'Not found');
}));
app.get('/api/export/:id', auth, wrap(async (req, res) => {
  const d = await owned(req);
  if (!d) return fail(res, 404, 'Not found');
  if (d.role === 'client') d.rows.forEach(r => { r.who = undefined; });
  // custom report: chosen questions and date range
  const day = r => r.createdAt.toISOString().slice(0, 10), { from, to } = req.query;
  d.rows = d.rows.filter(r => (!from || day(r) >= from) && (!to || day(r) <= to));
  const picked = String(req.query.q || '').split(',').filter(Boolean).map(Number).filter(n => d.s.questions[n]).sort((x, y) => x - y);
  if (picked.length) {
    d.rows.forEach(r => { r.values = picked.map(n => r.values[n]); });
    d.s.questions = picked.map(n => d.s.questions[n].toObject());
  }
  const table = [['Respondent', ...d.s.questions.map(q => q.text)], ...d.rows.map(r => [r.who || 'Anonymous', ...d.s.questions.map((q, i) =>
    q.type === 'matrix' ? q.rows.map((row, n) => `${row}: ${r.values[i]?.[n] || ''}`).join('; ') : q.type==='xlsform'?JSON.stringify(r.values[i]??{}):[].concat(r.values[i] ?? '').join('; '))])];
  await Audit.create({ user: req.user.email, action: 'export', survey: d.s._id });
  if (req.query.format === 'pptx') return res.attachment('report.pptx').send(await deck(d.s, d.rows, req.user));
  if (req.query.format === 'xlsx') {
    return res.attachment('results.xlsx').send(await workbook(table, req.user.company || d.s.companies?.[0]));
  }
  const cell = t => { if (/^[=+\-@\t\r]/.test(t)) t = "'" + t; return `"${t.replace(/"/g, '""')}"`; };
  res.attachment('results.csv').send('\ufeff' + table.map(r => r.map(cell).join(',')).join('\r\n'));
}));
research(app,{wrap,auth,fail});
collection(app,{wrap,auth,fail,staff});
followupRoutes(app,{wrap,auth,fail});
integrationRoutes(app,{wrap,auth,fail});
monitorRoutes(app,{wrap,auth,fail});
advancedResearch(app,{wrap,auth,fail});
org(app, { wrap, auth, staff });
suite(app, { wrap, auth, staff });
team(app, { wrap, auth, fail, staff });
rounds(app, { wrap, auth, fail, staff });
plus(app, { wrap, auth, fail, staff });
assign(app, { wrap, auth, fail, staff });
extra(app, { wrap, auth, fail, staff });
billing(app, { wrap, auth, fail, staff });
more(app, { wrap, auth, fail, staff });
final(app, { wrap, auth, fail });
account(app, { wrap, auth, fail, setSession });
app.use((req, res) => fail(res, 404, 'Not found'));
app.use((err, req, res, next) => { if(req.path.startsWith('/api/public/'))console.error('Public survey request failed',err.name);else console.error(err); if (err.name !== 'CastError') ErrorLog.create({ path: req.path.replace(/^\/api\/public\/[^/]+$/,'/api/public/[redacted]'), message: req.path.startsWith('/api/public/') ? 'Public survey request failed: '+err.name : String(err.message).slice(0, 300) }).catch(() => {}); err.name === 'CastError' ? fail(res, 404, 'Not found') : fail(res, 500, 'Something went wrong'); });
export default app;
