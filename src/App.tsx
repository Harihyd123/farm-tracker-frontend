import { useCallback, useEffect, useRef, useState } from 'react';
import { configureApi, getPin, setPin } from './api';
import { Modal } from './components/Modal';
import { useToast } from './components/Toast';
import { Expenses } from './tabs/Expenses';
import { Report } from './tabs/Report';
import { Today } from './tabs/Today';
import { Workers } from './tabs/Workers';

const TABS = [
  { id: 'today', label: 'Today' },
  { id: 'workers', label: 'Workers' },
  { id: 'expenses', label: 'Expenses' },
  { id: 'report', label: 'Report' },
] as const;

type TabId = (typeof TABS)[number]['id'];

/** Props every tab receives. `reloadKey` changes whenever data must be refetched. */
export interface TabProps {
  reloadKey: number;
  onLoaded: () => void;
}

export function App() {
  const toast = useToast();
  const [tab, setTab] = useState<TabId>('today');
  const [reloadKey, setReloadKey] = useState(0);
  const [pinPrompt, setPinPrompt] = useState<null | { wrong: boolean }>(null);
  const announceRefresh = useRef(false);

  useEffect(() => {
    configureApi({
      onUnauthorized: (hadPin) => setPinPrompt((p) => p ?? { wrong: hadPin }),
      onError: (message) => toast(message, true),
    });
  }, [toast]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') reload();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [reload]);

  const onLoaded = useCallback(() => {
    if (announceRefresh.current) {
      announceRefresh.current = false;
      toast('Up to date');
    }
  }, [toast]);

  const refresh = () => {
    announceRefresh.current = true;
    reload();
  };

  const savePin = (pin: string) => {
    setPin(pin);
    setPinPrompt(null);
    reload();
  };

  const props: TabProps = { reloadKey, onLoaded };

  return (
    <>
      <header className="banner">
        <h1>🌾 Farm Tracker</h1>
        <button className="icon-btn" title="Refresh" aria-label="Refresh" onClick={refresh}>↻</button>
      </header>

      <nav className="tabs">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`tab t-${t.id}${tab === t.id ? ' active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
          </button>
        ))}
      </nav>

      <main>
        <section className="panel active">
          {tab === 'today' && <Today {...props} />}
          {tab === 'workers' && <Workers {...props} />}
          {tab === 'expenses' && <Expenses {...props} />}
          {tab === 'report' && <Report {...props} />}
        </section>
      </main>

      {pinPrompt && <PinModal wrong={pinPrompt.wrong} onSave={savePin} />}
    </>
  );
}

function PinModal({ wrong, onSave }: { wrong: boolean; onSave: (pin: string) => void }) {
  const [pin, setPinValue] = useState(wrong ? '' : getPin());
  const submit = () => {
    if (pin.trim()) onSave(pin.trim());
  };
  return (
    <Modal title="Enter PIN">
      <p className="muted">{wrong ? 'Wrong PIN, please try again.' : 'Ask the farm owner for the PIN.'}</p>
      <input
        type="password"
        inputMode="numeric"
        autoComplete="current-password"
        autoFocus
        value={pin}
        onChange={(e) => setPinValue(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && submit()}
      />
      <div className="row end">
        <button className="btn primary" onClick={submit} disabled={!pin.trim()}>Save</button>
      </div>
    </Modal>
  );
}
