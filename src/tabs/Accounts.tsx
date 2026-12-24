import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { TabProps } from '../App';
import { api, ignore } from '../api';
import { MIN_PASSWORD } from '../components/ChangePassword';
import { CredentialsModal } from '../components/Credentials';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { FARMS, ROLE_LABEL } from '../constants';
import { dateTime } from '../format';
import { useLatest } from '../hooks';
import type { Account, AccountPatch, Credentials, Role, Worker } from '../types';

/** Roles the admin can create or switch to here; employees are created from workers. */
type StaffRole = Exclude<Role, 'employee'>;

const GROUPS: { role: Role; title: string }[] = [
  { role: 'admin', title: 'Admins' },
  { role: 'manager', title: 'Managers' },
  { role: 'employee', title: 'Employees' },
];

const resetOpen = (a: Account) => Boolean(a.reset_allowed_until && new Date(a.reset_allowed_until).getTime() > Date.now());

export function Accounts({ reloadKey, onLoaded, me }: TabProps) {
  const toast = useToast();
  const begin = useLatest();
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [workers, setWorkers] = useState<Worker[]>([]);
  const [editing, setEditing] = useState<Account | null>(null);
  const [resetting, setResetting] = useState<Account | null>(null);
  const [created, setCreated] = useState<{ name: string; login: Credentials } | null>(null);

  const load = useCallback(() => {
    const isCurrent = begin();
    Promise.all([api.accounts(), api.workers()])
      .then(([a, w]) => {
        if (!isCurrent()) return;
        setAccounts(a);
        setWorkers(w);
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
    if (!confirm(`${verb} ${a.name || a.username || a.email}?${note}`)) return;
    patch(a, { active: !a.active }, a.active ? 'Account disabled' : 'Account enabled');
  };

  const createLogin = (w: Worker) => {
    api.createEmployeeLogin(w.id)
      .then((login) => {
        setCreated({ name: w.name, login });
        load();
      })
      .catch(ignore);
  };

  const linked = new Set((accounts ?? []).map((a) => a.worker_id).filter(Boolean));
  const withoutLogin = workers.filter((w) => w.active && !linked.has(w.id));

  return (
    <>
      <AddAccountForm
        onAdded={(name, login) => {
          if (login) setCreated({ name, login });
          load();
        }}
      />

      {accounts && accounts.length === 0 && <div className="empty">No accounts yet.</div>}

      {accounts && GROUPS.map((g) => {
        const rows = accounts
          .filter((a) => a.role === g.role)
          .sort((a, b) => (a.name || a.email).localeCompare(b.name || b.email));
        if (rows.length === 0) return null;
        return (
          <div key={g.role}>
            <h3>{g.title}</h3>
            {rows.map((a) => (
              <AccountCard
                key={a.id}
                account={a}
                isSelf={a.id === me.id}
                workerName={workerName(a.worker_id)}
                onEdit={() => setEditing(a)}
                onResetPassword={() => setResetting(a)}
                onToggleActive={() => toggleActive(a)}
                onAllowReset={(allow) =>
                  patch(a, { allow_reset: allow }, allow ? 'Password reset allowed' : 'Password reset cancelled')}
              />
            ))}
          </div>
        );
      })}

      {accounts && withoutLogin.length > 0 && (
        <>
          <h3>Workers without a login</h3>
          <div className="card teal">
            {withoutLogin.map((w) => (
              <div className="exp-item" key={w.id}>
                <div>{w.name}</div>
                <button className="btn small teal" onClick={() => createLogin(w)}>Create login</button>
              </div>
            ))}
          </div>
        </>
      )}

      {editing && (
        <EditAccountModal
          account={editing}
          workers={workers.filter((w) => w.active && (!linked.has(w.id) || w.id === editing.worker_id))}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
      {resetting && <ResetPasswordModal account={resetting} onClose={() => setResetting(null)} />}
      {created && <CredentialsModal name={created.name} login={created.login} onClose={() => setCreated(null)} />}
    </>
  );
}

function FarmChecks({ value, onChange }: { value: string[]; onChange: (farms: string[]) => void }) {
  const toggle = (f: string, on: boolean) =>
    onChange(on ? FARMS.filter((x) => x === f || value.includes(x)) : value.filter((x) => x !== f));
  return (
    <fieldset className="checks">
      <legend>Farms they manage</legend>
      {FARMS.map((f) => (
        <label key={f} className="check">
          <input type="checkbox" checked={value.includes(f)} onChange={(e) => toggle(f, e.target.checked)} />
          {f}
        </label>
      ))}
    </fieldset>
  );
}

function AddAccountForm({ onAdded }: { onAdded: (name: string, login: Credentials | null) => void }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<StaffRole>('manager');
  const [password, setPassword] = useState('');
  const [farms, setFarms] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const add = (e: FormEvent) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return toast('Enter a name', true);
    if (role === 'admin') {
      if (!email.trim() || !email.includes('@')) return toast('Enter a valid email', true);
      if (password.length < MIN_PASSWORD) return toast(`Password needs at least ${MIN_PASSWORD} characters`, true);
    } else if (farms.length === 0) {
      return toast('Pick at least one farm', true);
    }
    setBusy(true);
    // Managers get a generated username + password; admins log in with their email.
    api.addAccount(
      role === 'admin'
        ? { role, name: n, email: email.trim(), password }
        : { role, name: n, farms },
    )
      .then(({ login }) => {
        toast(`Account added for ${n}`);
        setName('');
        setEmail('');
        setPassword('');
        setFarms([]);
        onAdded(n, login);
      })
      .catch(ignore)
      .finally(() => setBusy(false));
  };

  return (
    <form className="card teal" onSubmit={add}>
      <h2>Add account</h2>
      <p className="muted small-note" style={{ marginBottom: 10 }}>
        Managers get a generated username and password. Employee logins are created from the Workers tab or below.
      </p>
      <div className="grid">
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Role
          <select value={role} onChange={(e) => setRole(e.target.value as StaffRole)}>
            <option value="manager">Manager</option>
            <option value="admin">Admin</option>
          </select>
        </label>
        {role === 'admin' && (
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
      </div>
      {role === 'manager' && <FarmChecks value={farms} onChange={setFarms} />}
      <button className="btn teal" disabled={busy}>Add account</button>
    </form>
  );
}

interface CardProps {
  account: Account;
  isSelf: boolean;
  workerName: string | null;
  onEdit: () => void;
  onResetPassword: () => void;
  onToggleActive: () => void;
  onAllowReset: (allow: boolean) => void;
}

function AccountCard({ account: a, isSelf, workerName, onEdit, onResetPassword, onToggleActive, onAllowReset }: CardProps) {
  const employee = a.role === 'employee';
  // Managers and employees log in with a username; only admins use email.
  const usesUsername = a.role !== 'admin';
  return (
    <div className={`card teal${a.active ? '' : ' inactive'}`}>
      <div className="worker-head">
        <strong>{a.name || a.username || a.email}{isSelf ? ' (you)' : ''}</strong>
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
            <span className="wrap">{a.email}</span>
          )}{' '}
          <span className="muted">· {ROLE_LABEL[a.role] ?? a.role}</span>
        </div>
        {a.role === 'manager' && (
          <div className="muted">Farms: {a.farms.length ? a.farms.join(', ') : 'none'}</div>
        )}
        {employee && <div className="muted">Worker: {workerName ?? 'Not linked'}</div>}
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
      </div>
    </div>
  );
}

interface EditProps {
  account: Account;
  /** Workers this account may be linked to. */
  workers: Worker[];
  onClose: () => void;
  onSaved: () => void;
}

const sameFarms = (a: string[], b: string[]) => [...a].sort().join('|') === [...b].sort().join('|');

function EditAccountModal({ account: a, workers, onClose, onSaved }: EditProps) {
  const toast = useToast();
  const [name, setName] = useState(a.name);
  const [farms, setFarms] = useState<string[]>(a.farms);
  const [workerId, setWorkerId] = useState(a.worker_id ?? '');
  const [busy, setBusy] = useState(false);

  const save = () => {
    if (busy) return;
    if (!name.trim()) return toast('Enter a name', true);
    if (a.role === 'manager' && farms.length === 0) return toast('Pick at least one farm', true);
    // Send only what changed. The role is fixed once an account exists.
    const change: AccountPatch = {};
    if (name.trim() !== a.name) change.name = name.trim();
    if (a.role === 'employee' && (workerId || null) !== a.worker_id) change.worker_id = workerId || null;
    if (a.role === 'manager' && !sameFarms(farms, a.farms)) change.farms = farms;
    if (Object.keys(change).length === 0) return onClose();
    setBusy(true);
    api.updateAccount(a.id, change)
      .then(() => {
        toast('Account saved');
        onSaved();
      })
      .catch(ignore)
      .finally(() => setBusy(false));
  };

  return (
    <Modal title={`Edit ${a.name || a.username || a.email}`} onClose={onClose}>
      <div className="modal-form">
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        {a.role === 'employee' && (
          <label>
            Linked worker
            <select value={workerId} onChange={(e) => setWorkerId(e.target.value)}>
              <option value="">Not linked</option>
              {workers.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
              {a.worker_id && !workers.some((w) => w.id === a.worker_id) && (
                <option value={a.worker_id}>Current worker</option>
              )}
            </select>
          </label>
        )}
        {a.role === 'manager' && <FarmChecks value={farms} onChange={setFarms} />}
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
      <p className="muted">New password for {a.name || a.email} (at least {MIN_PASSWORD} characters). Tell them the new password.</p>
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
