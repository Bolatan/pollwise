export const SUPER_ADMIN_EMAIL = 'bolatan@gmail.com';

export const ROLE_LABELS = {
  'super-admin': 'Super admin',
  admin: 'Admin',
  'field-agent': 'Field agent',
  client: 'Corporate client',
  'research-manager':'Research manager', 'field-supervisor':'Field supervisor', 'qa-officer':'Quality assurance officer', 'data-analyst':'Data analyst', 'finance-officer':'Finance officer'
};

export const ASSIGNABLE_ROLES = ['admin', 'field-agent', 'client', 'research-manager', 'field-supervisor', 'qa-officer', 'data-analyst', 'finance-officer'];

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
  if (isClient(user)) return !survey.suspended && user.company && (survey.companies || []).some(c => String(c._id || c) === String(user.company)) ? 'client' : undefined;
  if (isFieldAgent(user)) return undefined;
  if (['research-manager','field-supervisor','qa-officer','data-analyst','finance-officer'].includes(user.role)) return undefined;
  if (uid && String(survey.owner) === uid) return 'owner';
  if (user.verified === true && Array.isArray(survey.members)) return survey.members.find(m => m.email === user.email)?.role;
  return undefined;
};

export const isAssigned = (user, survey) => isAdmin(user) || (isFieldAgent(user) && (survey.agents || []).some(a => String(a) === String(user._id)));
