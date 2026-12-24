import type { Credentials } from '../types';
import { CopyButton } from './CopyButton';
import { Modal } from './Modal';

interface Props {
  name: string;
  login: Credentials;
  onClose: () => void;
}

/** Shows a freshly generated employee login so the admin/manager can hand it over. */
export function CredentialsModal({ name, login, onClose }: Props) {
  const both = `Farm Tracker login for ${name}\nUsername: ${login.username}\nPassword: ${login.password}\nhttps://farm-tracker-wheat.vercel.app`;
  return (
    <Modal title={`Login created for ${name}`} onClose={onClose}>
      <div className="cred">
        <span className="muted">Username</span>
        <div className="cred-row">
          <code className="cred-value">{login.username}</code>
          <CopyButton text={login.username} what="username" />
        </div>
        <span className="muted">Password</span>
        <div className="cred-row">
          <code className="cred-value">{login.password}</code>
          <CopyButton text={login.password} what="password" />
        </div>
      </div>
      <p className="muted">They will be asked to set their own password the first time they log in.</p>
      <div className="row end">
        <CopyButton text={both} what="login details" label="Copy both" />
        <button className="btn primary" autoFocus onClick={onClose}>OK</button>
      </div>
    </Modal>
  );
}

/** Shows the new username a role change generated (the password stays the same). */
export function NewUsernameModal({ name, username, onClose }: { name: string; username: string; onClose: () => void }) {
  return (
    <Modal title={`Role changed for ${name}`} onClose={onClose}>
      <div className="cred">
        <span className="muted">New username</span>
        <div className="cred-row">
          <code className="cred-value">{username}</code>
          <CopyButton text={username} what="username" />
        </div>
      </div>
      <p className="muted">Their old username no longer works. Their password is unchanged.</p>
      <div className="row end">
        <button className="btn primary" autoFocus onClick={onClose}>OK</button>
      </div>
    </Modal>
  );
}
