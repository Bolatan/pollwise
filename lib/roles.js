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
  if (uid && String(survey.owner) === uid) return 'owner';
  if (isClient(user) && survey.client && String(survey.client) === uid) return 'client';
  if (user.verified === true && Array.isArray(survey.members)) return survey.members.find(m => m.email === user.email)?.role;
  return undefined;
};
