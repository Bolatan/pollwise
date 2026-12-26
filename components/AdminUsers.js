import { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { ROLE_LABELS, SUPER_ADMIN_EMAIL } from '../lib/roles';

export default function AdminUsers({ actor }) {
  const [users, setUsers] = useState(null), [error, setError] = useState(''), [notice, setNotice] = useState(''), [link, setLink] = useState('');
  const [companies, setCompanies] = useState([]), [newRole, setNewRole] = useState('field-agent');
  useEffect(() => { api('companies').then(setCompanies).catch(e => setError(e.message)); }, []);
  const roles = actor.isSuperAdmin ? ['admin', 'field-agent', 'client'] : ['field-agent', 'client'];
  const load = () => api('admin/users').then(setUsers).catch(e => setError(e.message));
  useEffect(() => { load(); }, []);

  const act = async fn => { setError(''); setNotice(''); setLink(''); try { await fn(); await load(); } catch (x) { setError(x.message); } };

  const create = e => {
    e.preventDefault();
    const form = e.target, f = new FormData(form);
    act(async () => {
      const d = await api('admin/users', { email: f.get('email'), name: f.get('name'), role: f.get('role'), company: f.get('company') });
      setNotice(d.message);
      if (d.link) setLink(location.origin + d.link);
      form.reset();
    });
  };
  const changeRole = (u, role) => { if (role) act(async () => { await api('admin/users/' + u._id, { role }, 'PATCH'); setNotice(`${u.email} is now a ${ROLE_LABELS[role]}.`); }); };
  const invite = u => act(async () => {
    const d = await api(`admin/users/${u._id}/invite`, {});
    setNotice(d.message);
    if (d.link) setLink(location.origin + d.link);
  });
  const remove = u => {
    if (!confirm(`Remove ${u.email}? They will lose access immediately.`)) return;
    act(async () => { await api('admin/users/' + u._id, null, 'DELETE'); setNotice(`Removed ${u.email}.`); });
  };

  return <section aria-labelledby="accounts-title">
    <div className="section-head">
      <div>
        <p className="eyebrow">Accounts</p>
        <h2 id="accounts-title">Team &amp; clients</h2>
      </div>
      {users && <span className="count-pill">{users.length} accounts</span>}
    </div>

    <div className="card">
      <div className="card-head">
        <div>
          <h2>Create an account</h2>
          <p className="card-sub">Accounts are provisioned here — there is no self sign-up. We email a setup link so the person can choose a password.</p>
        </div>
      </div>
      <form onSubmit={create} className="form-stack">
        <div className="field-grid">
          <label className="field"><span className="field-label">Work email</span><input name="email" type="email" required placeholder="name@company.com" autoComplete="off" /></label>
          <label className="field"><span className="field-label">Name or organisation <span className="field-hint">(optional)</span></span><input name="name" maxLength={120} placeholder="Acme Ltd" autoComplete="off" /></label>
          <label className="field"><span className="field-label">Role</span>
            <select name="role" value={newRole} onChange={e => setNewRole(e.target.value)}>{roles.map(r => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select>
          </label>
          {newRole === 'client' && <label className="field"><span className="field-label">Company</span>
            <select name="company" required defaultValue=""><option value="" disabled>{companies.length ? 'Choose a company' : 'Add a company first'}</option>{companies.map(c => <option key={c._id} value={c._id}>{c.name}</option>)}</select></label>}
        </div>
        <div className="form-row"><button className="btn">Create account &amp; send setup link</button></div>
        <p className="field-hint">
          {actor.isSuperAdmin
            ? `As super admin you can create Admin, Field agent and Corporate client accounts. ${SUPER_ADMIN_EMAIL} stays reserved for the super admin.`
            : 'Admins can create Field agent and Corporate client accounts. Only the super admin can create admin accounts.'}
        </p>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      {notice && <p role="status" className="notice">{notice}</p>}
      {link && <p className="copy-box"><a href={link}>{link}</a></p>}
    </div>

    <div className="card">
      <div className="card-head">
        <div>
          <h2>All accounts</h2>
          <p className="card-sub">Change roles, resend access links or remove an account.</p>
        </div>
      </div>
      {!users ? <p className="result-empty">Loading accounts…</p> : <ul className="account-list">
        {users.map(u => {
          const reserved = u.role === 'super-admin' || u.email === SUPER_ADMIN_EMAIL;
          const locked = reserved || u._id === actor.id || (u.role === 'admin' && !actor.isSuperAdmin);
          return <li className="account-row" key={u._id}>
            <div className="account-who">
              <strong>{u.name || u.email}</strong>
              <span className="meta">{(u.name ? u.email : '') + (u.name ? ' · ' : '')}{u.pending ? 'setup pending' : 'active'}</span>
            </div>
            <div className="account-controls">
              {locked
                ? <span className="pill">{reserved ? 'Super admin · reserved' : u.role ? ROLE_LABELS[u.role] : 'No role'}</span>
                : <select className="account-role" aria-label={`Role for ${u.email}`} value={u.role || ''} onChange={e => changeRole(u, e.target.value)}>
                  {!u.role && <option value="" disabled>Choose a role</option>}
                  {roles.map(r => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
                </select>}
              {!locked && <div className="account-actions">
                <button type="button" className="btn btn-outline btn-xs" onClick={() => invite(u)}>{u.pending ? 'Resend setup link' : 'Send reset link'}</button>
                <button type="button" className="btn btn-ghost btn-xs btn-danger-text" onClick={() => remove(u)}>Remove</button>
              </div>}
            </div>
          </li>;
        })}
      </ul>}
    </div>
  </section>;
}
