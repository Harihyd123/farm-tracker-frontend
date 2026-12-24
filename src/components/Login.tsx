import { useState, type FormEvent } from 'react';
import { api, ApiError } from '../api';
import { LOGIN_EMAIL_DOMAIN } from '../constants';
import { supabase } from '../supabase';
import { checkPassword, MIN_PASSWORD, PasswordFields } from './ChangePassword';
import { PasswordInput } from './PasswordInput';

interface Props {
  /** Shown above the form, e.g. why the user was signed out. */
  message: string;
  onSubmitted: () => void;
}

/** Usernames (no '@') map to the placeholder email managers and employees are created with. */
function toEmail(value: string): string {
  const v = value.trim();
  return v.includes('@') ? v : `${v.toLowerCase()}@${LOGIN_EMAIL_DOMAIN}`;
}

export function Login({ message, onSubmitted }: Props) {
  const [forgot, setForgot] = useState(false);
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!login.trim() || !password) return setError('Enter your username (or email) and password.');
    setBusy(true);
    setError('');
    setNotice('');
    onSubmitted();
    supabase.auth.signInWithPassword({ email: toEmail(login), password })
      .then(({ error: err }) => {
        if (err) setError(err.message);
      })
      .catch(() => setError('Network error. Check your connection.'))
      .finally(() => setBusy(false));
  };

  if (forgot) {
    return (
      <ForgotPassword
        initialUsername={login.includes('@') ? '' : login.trim()}
        onBack={() => setForgot(false)}
        onChanged={(username) => {
          setForgot(false);
          setLogin(username);
          setPassword('');
          setError('');
          setNotice('Password changed. Log in with your new password.');
        }}
      />
    );
  }

  return (
    <main>
      <form className="card login" onSubmit={submit}>
        <h2>Log in</h2>
        {(notice || message) && <p className="notice">{notice || message}</p>}
        <label>
          Username or email (admins)
          <input
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoFocus
            value={login}
            onChange={(e) => setLogin(e.target.value)}
          />
        </label>
        <label>
          Password
          <PasswordInput
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </label>
        {error && <p className="error-text">{error}</p>}
        <button className="btn primary wide" disabled={busy}>{busy ? 'Logging in…' : 'Log in'}</button>
        <button type="button" className="link-btn" onClick={() => setForgot(true)}>Forgot password?</button>
        <p className="muted small-note">Ask the farm admin for an account.</p>
      </form>
    </main>
  );
}

interface ForgotProps {
  initialUsername: string;
  onBack: () => void;
  onChanged: (username: string) => void;
}

function ForgotPassword({ initialUsername, onBack, onChanged }: ForgotProps) {
  const [username, setUsername] = useState(initialUsername);
  // null = not checked yet; false = the admin hasn't allowed a reset.
  const [allowed, setAllowed] = useState<boolean | null>(null);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const fail = (err: unknown) =>
    setError(err instanceof ApiError ? err.message : 'Something went wrong. Please try again.');

  const check = () => {
    const u = username.trim();
    if (!u) return setError('Enter your username.');
    setBusy(true);
    setError('');
    api.resetAllowed(u)
      .then(setAllowed)
      .catch(fail)
      .finally(() => setBusy(false));
  };

  const save = () => {
    if (busy) return;
    const problem = checkPassword(password, confirm);
    if (problem) return setError(problem);
    setBusy(true);
    setError('');
    api.resetPassword(username.trim(), password)
      .then(() => onChanged(username.trim()))
      .catch(fail)
      .finally(() => setBusy(false));
  };

  return (
    <main>
      <form
        className="card login"
        onSubmit={(e) => {
          e.preventDefault();
          if (allowed) save();
          else check();
        }}
      >
        <h2>Forgot password</h2>
        <label>
          Username
          <input
            type="text"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoFocus={!allowed}
            readOnly={Boolean(allowed)}
            value={username}
            onChange={(e) => {
              setUsername(e.target.value);
              setAllowed(null);
            }}
          />
        </label>

        {allowed === false && <p className="notice">Ask the admin to allow a password reset.</p>}

        {allowed && (
          <>
            <p className="muted">Choose a new password (at least {MIN_PASSWORD} characters).</p>
            <PasswordFields password={password} confirm={confirm} setPassword={setPassword} setConfirm={setConfirm} onEnter={save} />
          </>
        )}

        {error && <p className="error-text">{error}</p>}
        <button className="btn primary wide" disabled={busy}>{allowed ? 'Save new password' : 'Continue'}</button>
        <button type="button" className="link-btn" onClick={onBack}>Back to log in</button>
      </form>
    </main>
  );
}
