import { Company } from './db';
import { User, Survey, Audit } from './db';
import { sendLink } from './mail';
import { issueToken } from './tokens';
import { SUPER_ADMIN_EMAIL, ASSIGNABLE_ROLES, isSuperAdmin } from './roles';

const validEmail = e => /^\S+@\S+\.\S+$/.test(e);
const clean = v => String(v || '').trim().slice(0, 120);

// The reserved address always exists and always holds the super admin role.
export async function ensureSuperAdmin() {
  const existing = await User.findOneAndUpdate({ email: SUPER_ADMIN_EMAIL }, { $set: { role: 'super-admin', verified: true } }, { new: true });
  if (existing) return existing;
  try {
    return await User.create({ email: SUPER_ADMIN_EMAIL, role: 'super-admin', verified: true });
  } catch (e) {
    return User.findOne({ email: SUPER_ADMIN_EMAIL });
  }
}

export async function resolveClient(value) {
  if (value === null || value === undefined || value === '') return { client: null };
  if (!/^[0-9a-f]{24}$/i.test(String(value))) return { error: 'Choose a corporate client account' };
  const client = await User.findOne({ _id: value, role: 'client' }).select('_id');
  return client ? { client: client._id } : { error: 'Choose a corporate client account' };
}

async function sendAccess(user) {
  const needsSetup = !user.hash || user.hash === '!' || user.verified === false;
  const kind = needsSetup ? 'invite' : 'reset';
  const token = await issueToken(user, kind, needsSetup ? 72 : 1);
  const path = `/account?${kind}=${token}`;
  try {
    await sendLink(user.email, needsSetup ? 'Set up your FieldPulse account' : 'Reset your FieldPulse password', path);
    return { message: `A secure link was emailed to ${user.email}.`, link: null };
  } catch (e) {
    console.error('Access email failed', e.message);
    return { message: `The email could not be sent. Share this one-time link with ${user.email} instead.`, link: path };
  }
}

export default function team(app, { wrap, auth, fail, staff }) {
  const admin = [auth, staff];
  const protectedReason = (actor, target) => {
    if (isSuperAdmin(target) || target.email === SUPER_ADMIN_EMAIL) return 'The reserved super admin account cannot be changed here';
    if (String(target._id) === String(actor.id)) return 'You cannot change your own account here';
    if (target.role === 'admin' && !isSuperAdmin(actor)) return 'Only the super admin can manage admin accounts';
    return null;
  };

  app.get('/api/clients', ...admin, wrap(async (req, res) => {
    res.json(await User.find({ role: 'client' }).sort('email').select('email name').lean());
  }));

  app.get('/api/admin/users', ...admin, wrap(async (req, res) => {
    const users = await User.find({}).sort('email').select('email name role verified kind createdAt').lean();
    res.json(users.map(u => ({
      _id: u._id, email: u.email, name: u.name || '', role: u.role || null,
      pending: u.kind === 'invite' || u.verified !== true, createdAt: u.createdAt
    })));
  }));

  app.post('/api/admin/users', ...admin, wrap(async (req, res) => {
    const email = String(req.body.email || '').trim().toLowerCase();
    const role = String(req.body.role || '');
    const name = clean(req.body.name);
    if (!validEmail(email)) return fail(res, 400, 'Enter a valid email address');
    if (!ASSIGNABLE_ROLES.includes(role)) return fail(res, 400, 'Choose a valid role');
    if (email === SUPER_ADMIN_EMAIL) return fail(res, 400, 'This address is reserved for the platform super admin');
    if (role === 'admin' && !isSuperAdmin(req.user)) return fail(res, 403, 'Only the super admin can create admin accounts');
    const company = role === 'client' && /^[0-9a-f]{24}$/i.test(req.body.company) ? await Company.findById(req.body.company) : null;
    if (role === 'client' && !company) return fail(res, 400, 'Choose the company this client works for');
    let user = await User.findOne({ email });
    if (user) {
      if (user.verified === true) return fail(res, 409, 'An account with that email already exists. Change its role in the list below.');
      await user.set({ role, name: name || user.name, verified: true }).save();
    } else {
      user = await User.create({ email, role, name, verified: true });
    }
    await user.set({ company: company?._id || null }).save();
    const sent = await sendAccess(user);
    await Audit.create({ user: req.user.email, action: `create ${role} account: ${email}` });
    res.json({ ok: true, ...sent, user: { _id: user._id, email: user.email, name: user.name || '', role: user.role } });
  }));

  app.post('/api/admin/users/:id/invite', ...admin, wrap(async (req, res) => {
    const target = await User.findById(req.params.id);
    if (!target) return fail(res, 404, 'Account not found');
    if (isSuperAdmin(target) || target.email === SUPER_ADMIN_EMAIL) return fail(res, 400, 'Use the password reset link on the sign-in page for the super admin account');
    if (target.role === 'admin' && !isSuperAdmin(req.user)) return fail(res, 403, 'Only the super admin can manage admin accounts');
    const sent = await sendAccess(target);
    await Audit.create({ user: req.user.email, action: `send access link: ${target.email}` });
    res.json({ ok: true, ...sent });
  }));

  app.patch('/api/admin/users/:id', ...admin, wrap(async (req, res) => {
    const target = await User.findById(req.params.id);
    if (!target) return fail(res, 404, 'Account not found');
    const blocked = protectedReason(req.user, target);
    if (blocked) return fail(res, 403, blocked);
    const { role, name } = req.body;
    if (role === 'client' && !target.company) return fail(res, 400, 'A client needs a company: remove this account and create it again as a client');
    const update = {};
    if (name !== undefined) update.name = clean(name);
    if (role !== undefined && role !== target.role) {
      if (!ASSIGNABLE_ROLES.includes(role)) return fail(res, 400, 'Choose a valid role');
      if (role === 'admin' && !isSuperAdmin(req.user)) return fail(res, 403, 'Only the super admin can grant admin access');
      update.role = role;
      update.pv = (target.pv || 0) + 1;
      update.apiKey = null;
    }
    if (!Object.keys(update).length) return res.json({ ok: true });
    await target.set(update).save();
    await Audit.create({ user: req.user.email, action: `update account: ${target.email}${update.role ? ` → ${update.role}` : ''}` });
    res.json({ ok: true });
  }));

  app.delete('/api/admin/users/:id', ...admin, wrap(async (req, res) => {
    const target = await User.findById(req.params.id);
    if (!target) return fail(res, 404, 'Account not found');
    const blocked = protectedReason(req.user, target);
    if (blocked) return fail(res, 403, blocked);
    await Survey.updateMany({ client: target._id }, { $unset: { client: 1 } });
    await Survey.updateMany({ 'members.email': target.email }, { $pull: { members: { email: target.email } } });
    await target.deleteOne();
    await Audit.create({ user: req.user.email, action: `remove account: ${target.email}` });
    res.json({ ok: true });
  }));
}
