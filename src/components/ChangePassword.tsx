import { useState, type KeyboardEvent } from 'react';
import { api, ApiError } from '../api';
import { Modal } from './Modal';
import { PasswordInput } from './PasswordInput';
import { useToast } from './Toast';

export const MIN_PASSWORD = 8;

/** Returns an error message, or '' when the new password is acceptable. */
export function checkPassword(password: string, confirm: string): string {
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters.`;
  if (password !== confirm) return "Passwords don't match.";
  return '';
}

interface FieldsProps {
  password: string;
  confirm: string;
  setPassword: (v: string) => void;
  setConfirm: (v: string) => void;
  onEnter: () => void;
}

/** New password + confirm inputs, shared by every password form. */
export function PasswordFields({ password, confirm, setPassword, setConfirm, onEnter }: FieldsProps) {
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      onEnter();
    }
  };
  return (
    <>
      <label>
        New password
        <PasswordInput
          autoComplete="new-password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          onKeyDown={onKey}
        />
      </label>
      <label>
        Confirm new password
        <PasswordInput
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          onKeyDown={onKey}
        />
      </label>
    </>
  );
}

/** Header menu: change your own password (POST /api/me/password). */
export function ChangePasswordModal({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);

  const save = () => {
    if (busy) return;
    const problem = checkPassword(password, confirm);
    if (problem) return toast(problem, true);
    setBusy(true);
    api.setMyPassword(password)
      .then(() => {
        toast('Password changed');
        onClose();
      })
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status !== 401) toast(err.message, true);
      })
      .finally(() => setBusy(false));
  };

  return (
    <Modal title="Change password" onClose={onClose}>
      <p className="muted">At least {MIN_PASSWORD} characters.</p>
      <PasswordFields password={password} confirm={confirm} setPassword={setPassword} setConfirm={setConfirm} onEnter={save} />
      <div className="row end">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" onClick={save} disabled={busy || !password || !confirm}>Save</button>
      </div>
    </Modal>
  );
}

/** Full-screen step shown when the account must choose its own password first. */
export function SetPasswordCard({ onDone, onLogOut }: { onDone: () => void; onLogOut: () => void }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const save = () => {
    if (busy) return;
    const problem = checkPassword(password, confirm);
    if (problem) return setError(problem);
    setBusy(true);
    setError('');
    api.setMyPassword(password)
      .then(onDone)
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.status !== 401) setError(err.message);
      })
      .finally(() => setBusy(false));
  };

  return (
    <main>
      <form
        className="card login"
        onSubmit={(e) => {
          e.preventDefault();
          save();
        }}
      >
        <h2>Set your own password</h2>
        <p className="muted">Choose a password only you know (at least {MIN_PASSWORD} characters).</p>
        <PasswordFields password={password} confirm={confirm} setPassword={setPassword} setConfirm={setConfirm} onEnter={save} />
        {error && <p className="error-text">{error}</p>}
        <button className="btn primary wide" disabled={busy}>Save password</button>
        <button type="button" className="link-btn" onClick={onLogOut}>Log out</button>
      </form>
    </main>
  );
}
