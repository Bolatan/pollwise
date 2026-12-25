export const SUPER_ADMIN_EMAIL = 'bolatan@gmail.com';

export const ROLE_LABELS = {
  'super-admin': 'Super admin',
  admin: 'Admin',
  'field-agent': 'Field agent',
  client: 'Corporate client'
};

export const ASSIGNABLE_ROLES = ['admin', 'field-agent', 'client'];

export const isSuperAdmin = user => Boolean(user) && user.role === 'super-admin' && String(user.email || '').toLowerCase() === SUPER_ADMIN_EMAIL;

export const isAdmin = user => Boolean(user) && (user.role === 'admin' || isSuperAdmin(user));

export const isFieldAgent = user => Boolean(user) && user.role === 'field-agent';

export const isClient = user => Boolean(user) && user.role === 'client';

export const canInterview = user => isAdmin(user) || isFieldAgent(user);

export const roleLabel = role => ROLE_LABELS[role] || 'No role';

export const clientLabel = user => user?.name || user?.email || '';

export const roleOf = (survey, user) => {
  if (!survey || !user) return undefined;
  if (isAdmin(user)) return 'owner';
  const uid = String(user.id || user._id || '');
  // clients see only surveys allocated to their company; agents never see reports
  if (isClient(user)) return user.company && (survey.companies || []).some(c => String(c._id || c) === String(user.company)) ? 'client' : undefined;
  if (isFieldAgent(user)) return undefined;
  if (uid && String(survey.owner) === uid) return 'owner';
  if (user.verified === true && Array.isArray(survey.members)) return survey.members.find(m => m.email === user.email)?.role;
  return undefined;
};

export const isAssigned = (user, survey) => isAdmin(user) || (isFieldAgent(user) && (survey.agents || []).some(a => String(a) === String(user._id)));
