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
