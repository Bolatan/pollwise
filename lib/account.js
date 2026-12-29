import { normalizeQuestionRules } from './field-rules';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import { User, Survey, Answer, Audit, QuestionnaireVersion, Project, Company } from './db';
import { linkedSurveyFields } from './project-survey';
import { newSecret, match } from './totp';
import { sha } from './tokens';
import { ROLE_LABELS, isAdmin } from './roles';
import { resolveClient } from './team';
import { importRequest, appendImportedQuestions } from './questionnaire-import';
import { reviseQuestionnaire } from './questionnaire-version';

export async function checkCode(user, input, secret = user.mfa) {
  const step = match(secret, input);
  if (step === undefined || step <= (user.mfaStep || 0)) return false;
  await user.set({ mfaStep: step }).save();
  return true;
}
const providers = {
  google: () => ({ id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET,
    auth: 'https://accounts.google.com/o/oauth2/v2/auth', token: 'https://oauth2.googleapis.com/token' }),
  microsoft: () => ({ id: process.env.MICROSOFT_CLIENT_ID, secret: process.env.MICROSOFT_CLIENT_SECRET,
    auth: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize', token: 'https://login.microsoftonline.com/common/oauth2/v2.0/token' })
};

export default function account(app, { wrap, auth, fail, setSession }) {
  const redirect = name => `${process.env.APP_URL.replace(/\/$/, '')}/api/oauth/${name}/callback`;
  app.get('/api/oauth/:name', wrap(async (req, res) => {
    const name = req.params.name, p = providers[name]?.();
    if (!p?.id) return fail(res, 404, 'This sign-in method is not set up');
    let link = null;
    if (req.query.link) try { link = jwt.verify(req.cookies.token, process.env.JWT_SECRET).id; } catch { return fail(res, 401, 'Sign in first'); }
    const state = crypto.randomBytes(16).toString('hex');
    res.cookie('oauth', jwt.sign({ state, name, link }, process.env.JWT_SECRET, { expiresIn: '10m' }), { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' });
    res.redirect(p.auth + '?' + new URLSearchParams({ client_id: p.id, redirect_uri: redirect(name), response_type: 'code', scope: 'openid email', state }));
  }));
  app.get('/api/oauth/:name/callback', wrap(async (req, res) => {
    let saved;
    try { saved = jwt.verify(req.cookies.oauth, process.env.JWT_SECRET); } catch { return fail(res, 400, 'Sign-in expired. Start again.'); }
    const name = req.params.name, p = providers[name]?.();
    if (!p || saved.name !== name || saved.state !== req.query.state) return fail(res, 400, 'Sign-in could not be verified');
    const r = await fetch(p.token, { method: 'POST', body: new URLSearchParams({ client_id: p.id, client_secret: p.secret, code: String(req.query.code), redirect_uri: redirect(name), grant_type: 'authorization_code' }) });
    const { id_token } = await r.json();
    // the token comes directly from the provider over TLS, in exchange for our secret
    const c = id_token && jwt.decode(id_token);
    if (!c || c.aud !== p.id) return fail(res, 401, 'Sign-in failed');
    res.clearCookie('oauth');
    let user;
    if (name === 'microsoft') {
      // Microsoft email claims can be unverified, so accounts are matched by subject id only
      if (saved.link) { user = await User.findById(saved.link); await user.set({ msSub: c.sub }).save(); }
      else user = await User.findOne({ msSub: c.sub });
      if (!user) return fail(res, 401, 'Sign in with your password, then connect Microsoft under Security');
    } else {
      const email = String(c.email || '').toLowerCase();
      if (!c.email_verified || !(email.endsWith('@gmail.com') || c.hd)) return fail(res, 401, 'Use a Gmail or Google Workspace account');
      // Accounts are provisioned by an admin, so single sign-on never creates one
      user = await User.findOne({ email });
      if (!user) return fail(res, 401, 'No FieldSense account is set up for this address. Ask your administrator for access.');
    }
    if (user.verified === false || !ROLE_LABELS[user.role]) return fail(res, 403, 'This account is not active. Contact your administrator.');
    if (user.mfa && !saved.link) return fail(res, 401, 'Two-step verification is on. Sign in with your password and code.');
    await Audit.create({ user: user.email, action: 'sign in: ' + name });
    setSession(res, user).redirect('/');
  }));
  app.post('/api/mfa/setup', auth, wrap(async (req, res) => {
    if (req.user.mfa) return fail(res, 400, 'Already on');
    const secret = newSecret();
    await req.user.set({ mfaPending: secret }).save();
    res.json({ secret, url: `otpauth://totp/FieldSense:${encodeURIComponent(req.user.email)}?secret=${secret}&issuer=FieldSense` });
  }));
  app.post('/api/mfa/confirm', auth, wrap(async (req, res) => {
    const u = req.user, secret = u.mfa || u.mfaPending;
    if (!secret || !(await checkCode(u, req.body.code, secret))) return fail(res, 400, 'Wrong code');
    const on = !u.mfa;
    await u.set({ mfa: on ? secret : null, mfaPending: null }).save();
    res.json({ message: on ? 'Two-step verification is on' : 'Two-step verification is off' });
  }));
  app.post('/api/apikey', auth, wrap(async (req, res) => {
    if(!isAdmin(req.user))return fail(res,403,'API keys are available to administrators only');
    const key = 'pwk_' + crypto.randomBytes(24).toString('hex');
    await req.user.set({ apiKey: sha(key) }).save();
    res.json({ key });
  }));
  const keyed = wrap(async (req, res, next) => {
    const key = String(req.headers.authorization || '').replace('Bearer ', '');
    req.user = key.startsWith('pwk_') && await User.findOne({ apiKey: sha(key) });
    req.user && req.user.verified!==false && isAdmin(req.user) ? next() : fail(res,401,'Invalid API key');
  });
  app.get('/api/v1/surveys', keyed, wrap(async (req, res) => res.json(await Survey.find({ owner: req.user.id }).select('title questions count'))));
  app.get('/api/v1/surveys/:id/responses', keyed, wrap(async (req, res) => {
    if (!(await Survey.exists({ _id: req.params.id, owner: req.user.id }))) return fail(res, 404, 'Not found');
    res.json(await Answer.find({ survey: req.params.id }).select('values createdAt').limit(1000));
  }));
  app.put('/api/questions/:id', auth, wrap(async (req, res) => {
    const s = await Survey.findById(req.params.id);
    if (!s || !isAdmin(req.user)) return fail(res, 404, 'Not found');
    let { title, questions } = req.body;
    if (!title || !Array.isArray(questions) || !questions.length || questions.length > 50) return fail(res, 400, 'Add a title and 1 to 50 questions');
    try{questions=normalizeQuestionRules(questions);}catch(e){return fail(res,400,e.message);}
    const update = { title, questions };
    if ('client' in req.body) {
      const resolved = await resolveClient(req.body.client);
      if (resolved.error) return fail(res, 400, resolved.error);
      update.client = resolved.client;
    }
    const expectedVersion=req.body.expectedVersion;
    if(expectedVersion!==undefined&&(!Number.isSafeInteger(expectedVersion)||expectedVersion<1))return fail(res,400,'Refresh survey version');
    const result=await reviseQuestionnaire({Survey,Answer,QuestionnaireVersion,Audit},{survey:s,update,uid:req.uid,email:req.user.email,expectedVersion});
    if(result.error)return fail(res,409,result.error);
    res.json({ ok: true });
  }));
  app.get('/api/research/questionnaire-import', auth, wrap(async(req,res)=>{
    if(!isAdmin(req.user))return fail(res,403,'Admins only');
    const surveys=await Survey.find().select('title count questions questionnaireVersion').sort('-createdAt').lean();
    res.json(surveys.map(s=>({_id:s._id,title:s.title,count:s.count||0,questions:s.questions.length,version:s.questionnaireVersion||1})));
  }));
  app.post('/api/research/questionnaire-import',auth,wrap(async(req,res)=>{
    if(!isAdmin(req.user))return fail(res,403,'Admins only');
    let input;
    try{input=importRequest(req.body);}catch(e){return fail(res,400,e.message);}
    if(input.destination==='new'){
      let fields={consentRequired:true};
      if('projectId' in req.body){const linked=await linkedSurveyFields({Project,Company},req.body.projectId,req.body.qaRequired);if(linked.error)return fail(res,400,linked.error);fields=linked.fields;}
      const survey=await Survey.create({owner:req.uid,title:input.title,questions:input.questions,...fields});
      await Audit.create({user:req.user.email,action:'Create survey from reviewed questionnaire',survey:survey._id});
      return res.json({_id:survey._id,title:survey.title,project:survey.project,version:survey.questionnaireVersion||1,imported:input.questions.length});
    }
    const survey=await Survey.findById(input.surveyId);
    if(!survey)return fail(res,404,'Survey not found');
    let questions;
    try{questions=appendImportedQuestions(survey.questions.map(q=>q.toObject()),input.questions);}catch(e){return fail(res,400,e.message);}
    const result=await reviseQuestionnaire({Survey,Answer,QuestionnaireVersion,Audit},{survey,update:{questions},uid:req.uid,email:req.user.email,expectedVersion:input.expectedVersion});
    if(result.error)return fail(res,409,result.error);
    res.json({_id:survey._id,title:survey.title,version:result.survey.questionnaireVersion,imported:input.questions.length});
  }));

}
