import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { TabProps } from '../App';
import { api, ignore } from '../api';
import { MIN_PASSWORD } from '../components/ChangePassword';
import { CredentialsModal, NewUsernameModal } from '../components/Credentials';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { FARMS, isRealEmail, PERMISSIONS } from '../constants';
import { dateTime } from '../format';
import { useLatest } from '../hooks';
import type { Account, AccountPatch, Credentials, Permission, Role, Worker } from '../types';

type View = 'people' | 'roles';

const resetOpen = (a: Account) => Boolean(a.reset_allowed_until && new Date(a.reset_allowed_until).getTime() > Date.now());

/** Admin roles first, then by name. */
const sortRoles = (roles: Role[]) =>
  [...roles].sort((a, b) => Number(b.is_admin) - Number(a.is_admin) || a.name.localeCompare(b.name));

/** Admin roles get every farm, so only other roles can be limited to farms. */
const farmLimited = (r: Role | undefined) => Boolean(r && !r.is_admin && r.farm_limited);
/** Whether accounts with this role can be linked to a worker (to see their own work). */
const hasOwnWork = (r: Role | undefined) => Boolean(r && !r.is_admin && r.permissions.includes('own_work'));

const displayName = (a: Account) => a.name || a.username || (isRealEmail(a.email) ? a.email : 'Account');

export function Accounts({ reloadKey, onLoaded, me }: TabProps) {
  const toast = useToast();
  const begin = useLatest();
  const [view, setView] = useState<View>('people');
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [roles, setRoles] = useState<Role[]>([]);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [editing, setEditing] = useState<Account | null>(null);
  const [resetting, setResetting] = useState<Account | null>(null);
  const [created, setCreated] = useState<{ name: string; login: Credentials } | null>(null);
  const [renamed, setRenamed] = useState<{ name: string; username: string } | null>(null);
  const [editingRole, setEditingRole] = useState<Role | null>(null);

  const load = useCallback(() => {
    const isCurrent = begin();
    Promise.all([api.accounts(), api.workers(), api.roles()])
      .then(([a, w, r]) => {
        if (!isCurrent()) return;
        setAccounts(a);
        setWorkers(w);
        setRoles(sortRoles(r));
        onLoaded();
      })
      .catch(ignore);
  }, [begin, onLoaded]);

  useEffect(load, [load, reloadKey]);

  const workerName = (id: string | null) => (id ? workers.find((w) => w.id === id)?.name ?? 'Unknown worker' : null);

  const patch = (a: Account, change: AccountPatch, done: string) =>
    api.updateAccount(a.id, change)
      .then(() => {
        toast(done);
        load();
      })
      .catch(ignore);

  const toggleActive = (a: Account) => {
    const verb = a.active ? 'Disable' : 'Enable';
    const note = a.active ? ' They will not be able to log in.' : '';
    if (!confirm(`${verb} ${displayName(a)}?${note}`)) return;
    patch(a, { active: !a.active }, a.active ? 'Account disabled' : 'Account enabled');
  };

  const removeAccount = (a: Account) => {
    const keeps = a.worker_id ? ' Their worker record, attendance and wages are kept.' : '';
    if (!confirm(`Delete ${displayName(a)}'s account? They will no longer be able to log in. This cannot be undone.${keeps}`)) return;
    api.removeAccount(a.id)
      .then(() => {
        toast('Account deleted');
        load();
      })
      .catch(ignore);
  };

  const createLogin = (w: Worker) => {
    api.createEmployeeLogin(w.id)
      .then((login) => {
        setCreated({ name: w.name, login });
        load();
      })
      .catch(ignore);
  };

  const removeRole = (r: Role) => {
    if (!confirm(`Delete the role "${r.name}"?`)) return;
    api.removeRole(r.id)
      .then(() => {
        toast('Role deleted');
        load();
      })
      .catch(ignore);
  };

  const linked = new Set((accounts ?? []).map((a) => a.worker_id).filter(Boolean));
  const withoutLogin = workers.filter((w) => w.active && !linked.has(w.id));
  const linkable = (current: string | null) => workers.filter((w) => w.active && (!linked.has(w.id) || w.id === current));
  const workerRole = roles.find((r) => r.worker_default);

  // One group per role (Admin first), plus any accounts whose role is not in the list.
  const groups: { key: string; title: string; rows: Account[] }[] = [];
  if (accounts) {
    const byName = (a: Account, b: Account) => displayName(a).localeCompare(displayName(b));
    for (const r of roles) {
      const rows = accounts.filter((a) => a.role_id === r.id).sort(byName);
      if (rows.length) groups.push({ key: r.id, title: r.name, rows });
    }
    const known = new Set(roles.map((r) => r.id));
    const others = accounts.filter((a) => !known.has(a.role_id));
    for (const title of [...new Set(others.map((a) => a.role_name || 'No role'))].sort()) {
      groups.push({
        key: `other-${title}`,
        title,
        rows: others.filter((a) => (a.role_name || 'No role') === title).sort(byName),
      });
    }
  }

  return (
    <>
      <div className="row">
        <div className="seg teal full" role="tablist">
          <button role="tab" aria-selected={view === 'people'} className={view === 'people' ? 'active' : ''}
            onClick={() => setView('people')}>
            People
          </button>
          <button role="tab" aria-selected={view === 'roles'} className={view === 'roles' ? 'active' : ''}
            onClick={() => setView('roles')}>
            Roles
          </button>
        </div>
      </div>

      {view === 'people' && (
        <>
          <AddAccountForm
            roles={roles}
            workers={linkable(null)}
            onAdded={(name, login) => {
              if (login) setCreated({ name, login });
              load();
            }}
          />

          {accounts && accounts.length === 0 && <div className="empty">No accounts yet.</div>}

          {groups.map((g) => (
            <div key={g.key}>
              <h3>{g.title}</h3>
              {g.rows.map((a) => (
                <AccountCard
                  key={a.id}
                  account={a}
                  role={roles.find((r) => r.id === a.role_id)}
                  isSelf={a.id === me.id}
                  workerName={workerName(a.worker_id)}
                  onEdit={() => setEditing(a)}
                  onResetPassword={() => setResetting(a)}
                  onToggleActive={() => toggleActive(a)}
                  onDelete={() => removeAccount(a)}
                  onAllowReset={(allow) =>
                    patch(a, { allow_reset: allow }, allow ? 'Password reset allowed' : 'Password reset cancelled')}
                />
              ))}
            </div>
          ))}

          {accounts && withoutLogin.length > 0 && (
            <>
              <h3>Workers without a login</h3>
              <div className="card teal">
                {workerRole && (
                  <p className="muted small-note">New logins get the “{workerRole.name}” role.</p>
                )}
                {withoutLogin.map((w) => (
                  <div className="exp-item" key={w.id}>
                    <div>{w.name}</div>
                    <button className="btn small teal" onClick={() => createLogin(w)}>Create login</button>
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}

      {view === 'roles' && (
        <>
          <AddRoleForm onAdded={load} />
          {roles.map((r) => (
            <RoleCard
              key={r.id}
              role={r}
              members={(accounts ?? []).filter((a) => a.role_id === r.id).map(displayName).sort()}
              onEdit={() => setEditingRole(r)}
              onDelete={() => removeRole(r)}
            />
          ))}
        </>
      )}

      {editing && (
        <EditAccountModal
          account={editing}
          roles={roles}
          isSelf={editing.id === me.id}
          workers={linkable(editing.worker_id)}
          onClose={() => setEditing(null)}
          onSaved={(newUsername) => {
            if (newUsername) setRenamed({ name: displayName(editing), username: newUsername });
            setEditing(null);
            load();
          }}
        />
      )}
      {editingRole && (
        <EditRoleModal
          role={editingRole}
          onClose={() => setEditingRole(null)}
          onSaved={() => {
            setEditingRole(null);
            load();
          }}
        />
      )}
      {resetting && <ResetPasswordModal account={resetting} onClose={() => setResetting(null)} />}
      {created && <CredentialsModal name={created.name} login={created.login} onClose={() => setCreated(null)} />}
      {renamed && <NewUsernameModal name={renamed.name} username={renamed.username} onClose={() => setRenamed(null)} />}
    </>
  );
}

function FarmChecks({ value, onChange }: { value: string[]; onChange: (farms: string[]) => void }) {
  const toggle = (f: string, on: boolean) =>
    onChange(on ? FARMS.filter((x) => x === f || value.includes(x)) : value.filter((x) => x !== f));
  return (
    <fieldset className="checks">
      <legend>Their farms</legend>
      {FARMS.map((f) => (
        <label key={f} className="check">
          <input type="checkbox" checked={value.includes(f)} onChange={(e) => toggle(f, e.target.checked)} />
          {f}
        </label>
      ))}
    </fieldset>
  );
}

function WorkerSelect({ value, onChange, workers, current }: {
  value: string;
  onChange: (id: string) => void;
  workers: Worker[];
  /** The currently linked worker id (kept as an option even if it is no longer listed). */
  current?: string | null;
}) {
  return (
    <label>
      Linked worker (optional)
      <select value={value} onChange={(e) => onChange(e.target.value)}>
        <option value="">Not linked</option>
        {workers.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
        {current && !workers.some((w) => w.id === current) && <option value={current}>Current worker</option>}
      </select>
    </label>
  );
}

interface AddAccountProps {
  roles: Role[];
  /** Workers not linked to any login yet. */
  workers: Worker[];
  onAdded: (name: string, login: Credentials | null) => void;
}

function AddAccountForm({ roles, workers, onAdded }: AddAccountProps) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [roleId, setRoleId] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [farms, setFarms] = useState<string[]>([]);
  const [workerId, setWorkerId] = useState('');
  const [busy, setBusy] = useState(false);

  // Until a role is picked, default to the first non-admin role.
  const role = roles.find((r) => r.id === roleId) ?? roles.find((r) => !r.is_admin) ?? roles[0];
  const isAdmin = Boolean(role?.is_admin);
  const needsFarms = farmLimited(role);
  const canLink = hasOwnWork(role);

  const add = (e: FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return toast('Enter a name', true);
    if (!role) return toast('Pick a role', true);
    if (isAdmin) {
      if (!email.trim() || !email.includes('@')) return toast('Enter a valid email', true);
      if (password.length < MIN_PASSWORD) return toast(`Password needs at least ${MIN_PASSWORD} characters`, true);
    } else if (needsFarms && farms.length === 0) {
      return toast('Pick at least one farm', true);
    }
    setBusy(true);
    // Admins log in with their email; everyone else gets a generated username + password.
    api.addAccount(
      isAdmin
        ? { name: n, role_id: role.id, email: email.trim(), password }
        : {
            name: n,
            role_id: role.id,
            ...(needsFarms ? { farms } : {}),
            ...(canLink && workerId ? { worker_id: workerId } : {}),
          },
    )
      .then(({ login }) => {
        toast(isAdmin ? 'Admin added' : `Account added for ${n}`);
        setName('');
        setEmail('');
        setPassword('');
        setFarms([]);
        setWorkerId('');
        onAdded(n, login);
      })
      .catch(ignore)
      .finally(() => setBusy(false));
  };

  return (
    <form className="card teal" onSubmit={add}>
      <h2>Add account</h2>
      <p className="muted small-note" style={{ marginBottom: 10 }}>
        Admins log in with their email. Everyone else gets a generated username and password.
      </p>
      <div className="grid">
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Role
          <select value={role?.id ?? ''} onChange={(e) => setRoleId(e.target.value)} disabled={roles.length === 0}>
            {roles.length === 0 && <option value="">Loading…</option>}
            {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </label>
        {isAdmin && (
          <>
            <label>
              Email
              <input type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
            </label>
            <label>
              Temporary password
              <input
                type="text"
                autoComplete="off"
                placeholder={`Min ${MIN_PASSWORD} characters`}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
          </>
        )}
        {canLink && <WorkerSelect value={workerId} onChange={setWorkerId} workers={workers} />}
      </div>
      {needsFarms && <FarmChecks value={farms} onChange={setFarms} />}
      <button className="btn teal" disabled={busy || !role}>Add account</button>
    </form>
  );
}

interface CardProps {
  account: Account;
  role: Role | undefined;
  isSelf: boolean;
  workerName: string | null;
  onEdit: () => void;
  onResetPassword: () => void;
  onToggleActive: () => void;
  onDelete: () => void;
  onAllowReset: (allow: boolean) => void;
}

function AccountCard({ account: a, role, isSelf, workerName, onEdit, onResetPassword, onToggleActive, onDelete, onAllowReset }: CardProps) {
  // Only admins log in with an email; everyone else uses a username.
  const usesUsername = !a.is_admin;
  return (
    <div className={`card teal${a.active ? '' : ' inactive'}`}>
      <div className="worker-head">
        <strong>{displayName(a)}{isSelf ? ' (you)' : ''}</strong>
        <span className="badges">
          {!a.active && <span className="badge red">Disabled</span>}
          {a.must_change_password && <span className="badge amber">Must set password</span>}
        </span>
      </div>
      <div className="acct-lines">
        <div>
          {usesUsername ? (
            <>Username: <b className="wrap">{a.username ?? '–'}</b></>
          ) : (
            <span className="wrap">{isRealEmail(a.email) ? a.email : 'No email'}</span>
          )}{' '}
          <span className="muted">· {a.role_name || role?.name || 'No role'}</span>
        </div>
        {farmLimited(role) && (
          <div className="muted">Farms: {a.farms.length ? a.farms.join(', ') : 'none'}</div>
        )}
        {(hasOwnWork(role) || a.worker_id) && <div className="muted">Worker: {workerName ?? 'Not linked'}</div>}
        <div className="muted">Last login: {a.last_sign_in_at ? dateTime(a.last_sign_in_at) : 'Never'}</div>
        {usesUsername && resetOpen(a) && (
          <div className="ok">Reset allowed until {dateTime(a.reset_allowed_until!)}</div>
        )}
      </div>
      <div className="row end">
        <button className="btn small" onClick={onEdit}>Edit</button>
        {usesUsername ? (
          resetOpen(a) ? (
            <button className="btn small" onClick={() => onAllowReset(false)}>Cancel reset</button>
          ) : (
            <button className="btn small" onClick={() => onAllowReset(true)}>Allow password reset</button>
          )
        ) : (
          <button className="btn small" onClick={onResetPassword}>Reset password</button>
        )}
        {!isSelf && (
          <button className={`btn small${a.active ? ' danger' : ''}`} onClick={onToggleActive}>
            {a.active ? 'Disable' : 'Enable'}
          </button>
        )}
        {!isSelf && <button className="btn small danger" onClick={onDelete}>Delete</button>}
      </div>
    </div>
  );
}

interface EditProps {
  account: Account;
  roles: Role[];
  /** You can't change your own role. */
  isSelf: boolean;
  /** Workers this account may be linked to. */
  workers: Worker[];
  onClose: () => void;
  /** `newUsername` is set when a role change generated a new username. */
  onSaved: (newUsername: string | null) => void;
}

const sameFarms = (a: string[], b: string[]) => [...a].sort().join('|') === [...b].sort().join('|');

function EditAccountModal({ account: a, roles, isSelf, workers, onClose, onSaved }: EditProps) {
  const toast = useToast();
  const [name, setName] = useState(a.name);
  const [roleId, setRoleId] = useState(a.role_id);
  const [email, setEmail] = useState('');
  const [farms, setFarms] = useState<string[]>(a.farms);
  const [workerId, setWorkerId] = useState(a.worker_id ?? '');
  const [busy, setBusy] = useState(false);

  const role = roles.find((r) => r.id === roleId);
  const roleChanged = roleId !== a.role_id;
  // Switching to an admin role needs a real email to log in with.
  const needsEmail = roleChanged && Boolean(role?.is_admin) && !isRealEmail(a.email);
  const needsFarms = farmLimited(role);
  const canLink = hasOwnWork(role);

  const save = () => {
    if (busy) return;
    if (!name.trim()) return toast('Enter a name', true);
    if (needsEmail && (!email.trim() || !email.includes('@'))) return toast('Enter a valid email', true);
    if (needsFarms && farms.length === 0) return toast('Pick at least one farm', true);
    // Send only what changed.
    const change: AccountPatch = {};
    if (name.trim() !== a.name) change.name = name.trim();
    if (roleChanged) change.role_id = roleId;
    if (needsEmail) change.email = email.trim();
    if (needsFarms && (roleChanged || !sameFarms(farms, a.farms))) change.farms = farms;
    if (canLink && (workerId || null) !== a.worker_id) change.worker_id = workerId || null;
    if (Object.keys(change).length === 0) return onClose();
    setBusy(true);
    api.updateAccount(a.id, change)
      .then(({ newUsername }) => {
        if (!newUsername) toast('Account saved');
        onSaved(newUsername);
      })
      .catch(ignore)
      .finally(() => setBusy(false));
  };

  return (
    <Modal title={`Edit ${displayName(a)}`} onClose={onClose}>
      <div className="modal-form">
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        {isSelf ? (
          <label>
            Role
            <span className="fixed">{a.role_name || role?.name}</span>
          </label>
        ) : (
          <div>
            <label>
              Role
              <select value={roleId} onChange={(e) => setRoleId(e.target.value)}>
                {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                {!roles.some((r) => r.id === a.role_id) && <option value={a.role_id}>{a.role_name || 'Current role'}</option>}
              </select>
            </label>
            <p className={roleChanged ? 'notice' : 'muted small-note'} style={{ marginTop: 6 }}>
              {roleChanged && role?.is_admin
                ? 'They will log in with their email from now on. Their password stays the same.'
                : 'Changing role gives them a new username. Their password stays the same.'}
            </p>
          </div>
        )}
        {needsEmail && (
          <label>
            Email (to log in as admin)
            <input type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
        )}
        {canLink && <WorkerSelect value={workerId} onChange={setWorkerId} workers={workers} current={a.worker_id} />}
        {needsFarms && <FarmChecks value={farms} onChange={setFarms} />}
      </div>
      <div className="row end">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" onClick={save} disabled={busy}>Save</button>
      </div>
    </Modal>
  );
}

function ResetPasswordModal({ account: a, onClose }: { account: Account; onClose: () => void }) {
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  const save = () => {
    if (busy) return;
    if (password.length < MIN_PASSWORD) return toast(`Use at least ${MIN_PASSWORD} characters`, true);
    setBusy(true);
    api.updateAccount(a.id, { password })
      .then(() => {
        toast('Password reset');
        onClose();
      })
      .catch(ignore)
      .finally(() => setBusy(false));
  };

  return (
    <Modal title="Reset password" onClose={onClose}>
      <p className="muted">New password for {displayName(a)} (at least {MIN_PASSWORD} characters). Tell them the new password.</p>
      <input
        type="text"
        autoComplete="off"
        autoFocus
        placeholder="New password"
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            save();
          }
        }}
      />
      <div className="row end">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" onClick={save} disabled={busy || !password}>Reset password</button>
      </div>
    </Modal>
  );
}

/* ---------- Roles ---------- */

function PermissionChecks({ value, onChange }: { value: Permission[]; onChange: (p: Permission[]) => void }) {
  const toggle = (key: Permission, on: boolean) =>
    onChange(PERMISSIONS.map((p) => p.key).filter((k) => (k === key ? on : value.includes(k))));
  return (
    <fieldset className="checks column">
      <legend>What they can do</legend>
      {PERMISSIONS.map((p) => (
        <label key={p.key} className="check">
          <input type="checkbox" checked={value.includes(p.key)} onChange={(e) => toggle(p.key, e.target.checked)} />
          {p.label}
        </label>
      ))}
    </fieldset>
  );
}

function FarmLimitedCheck({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="check">
      <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} />
      Only their assigned farms
    </label>
  );
}

function AddRoleForm({ onAdded }: { onAdded: () => void }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [limited, setLimited] = useState(false);
  const [busy, setBusy] = useState(false);

  const add = (e: FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return toast('Enter a role name', true);
    setBusy(true);
    api.addRole({ name: n, permissions, farm_limited: limited })
      .then(() => {
        toast(`Role "${n}" added`);
        setName('');
        setPermissions([]);
        setLimited(false);
        onAdded();
      })
      .catch(ignore)
      .finally(() => setBusy(false));
  };

  return (
    <form className="card teal" onSubmit={add}>
      <h2>Add role</h2>
      <label style={{ marginBottom: 12 }}>
        Role name
        <input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <PermissionChecks value={permissions} onChange={setPermissions} />
      <div style={{ marginBottom: 12 }}>
        <FarmLimitedCheck value={limited} onChange={setLimited} />
      </div>
      <button className="btn teal" disabled={busy}>Add role</button>
    </form>
  );
}

interface RoleCardProps {
  role: Role;
  /** Names of the people who have this role. */
  members: string[];
  onEdit: () => void;
  onDelete: () => void;
}

function RoleCard({ role: r, members, onEdit, onDelete }: RoleCardProps) {
  const perms = PERMISSIONS.filter((p) => r.permissions.includes(p.key));
  return (
    <div className="card teal">
      <div className="worker-head">
        <strong>{r.name}</strong>
        <span className="badges">
          {!r.is_admin && r.farm_limited && <span className="badge amber">Only assigned farms</span>}
          {r.worker_default && <span className="badge teal">New workers get this role</span>}
        </span>
      </div>
      <div className="perm-chips">
        {r.is_admin ? (
          <span className="perm">Everything</span>
        ) : perms.length > 0 ? (
          perms.map((p) => <span key={p.key} className="perm">{p.label}</span>)
        ) : (
          <span className="muted">No permissions</span>
        )}
      </div>
      <div className="muted">
        {r.member_count} {r.member_count === 1 ? 'person' : 'people'}
        {members.length > 0 && <>: <span className="wrap">{members.join(', ')}</span></>}
      </div>
      {r.is_admin ? (
        <p className="muted small-note" style={{ marginTop: 6 }}>The Admin role can't be changed or deleted.</p>
      ) : (
        <div className="row end">
          <button className="btn small" onClick={onEdit}>Edit</button>
          <button className="btn small danger" onClick={onDelete}>Delete</button>
        </div>
      )}
    </div>
  );
}

const samePerms = (a: Permission[], b: Permission[]) => [...a].sort().join('|') === [...b].sort().join('|');

function EditRoleModal({ role: r, onClose, onSaved }: { role: Role; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(r.name);
  const [permissions, setPermissions] = useState<Permission[]>(r.permissions);
  const [limited, setLimited] = useState(r.farm_limited);
  const [workerDefault, setWorkerDefault] = useState(r.worker_default);
  const [busy, setBusy] = useState(false);

  const save = () => {
    if (busy) return;
    const n = name.trim();
    if (!n) return toast('Enter a role name', true);
    const change: Parameters<typeof api.updateRole>[1] = {};
    if (n !== r.name) change.name = n;
    if (!samePerms(permissions, r.permissions)) change.permissions = permissions;
    if (limited !== r.farm_limited) change.farm_limited = limited;
    if (workerDefault && !r.worker_default) change.worker_default = true;
    if (Object.keys(change).length === 0) return onClose();
    setBusy(true);
    api.updateRole(r.id, change)
      .then(() => {
        toast('Role saved');
        onSaved();
      })
      .catch(ignore)
      .finally(() => setBusy(false));
  };

  return (
    <Modal title={`Edit role ${r.name}`} onClose={onClose}>
      <div className="modal-form">
        <label>
          Role name
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <PermissionChecks value={permissions} onChange={setPermissions} />
        <FarmLimitedCheck value={limited} onChange={setLimited} />
        <label className="check">
          <input
            type="checkbox"
            checked={workerDefault}
            // Another role can be made the default instead, but the default can't just be switched off.
            disabled={r.worker_default}
            onChange={(e) => setWorkerDefault(e.target.checked)}
          />
          Use this role for new workers
        </label>
        {r.member_count > 0 && (
          <p className="muted small-note">Changes apply to the {r.member_count} {r.member_count === 1 ? 'person' : 'people'} with this role.</p>
        )}
      </div>
      <div className="row end">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" onClick={save} disabled={busy}>Save</button>
      </div>
    </Modal>
  );
}
