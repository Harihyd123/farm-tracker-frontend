import type { Credentials } from '../types';
import { Modal } from './Modal';

interface Props {
  name: string;
  login: Credentials;
  onClose: () => void;
}

/** Shows a freshly generated employee login so the admin/manager can hand it over. */
export function CredentialsModal({ name, login, onClose }: Props) {
  return (
    <Modal title={`Login created for ${name}`} onClose={onClose}>
      <div className="cred">
        <span className="muted">Username</span>
        <code className="cred-value">{login.username}</code>
        <span className="muted">Password</span>
        <code className="cred-value">{login.password}</code>
      </div>
      <p className="muted">They will be asked to set their own password the first time they log in.</p>
      <div className="row end">
        <button className="btn primary" autoFocus onClick={onClose}>OK</button>
      </div>
    </Modal>
  );
}
