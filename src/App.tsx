import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { api, ApiError, configureApi } from './api';
import { ChangePasswordModal, SetPasswordCard } from './components/ChangePassword';
import { Login } from './components/Login';
import { useToast } from './components/Toast';
import { ROLE_LABEL } from './constants';
import { supabase } from './supabase';
import { Accounts } from './tabs/Accounts';
import { Expenses } from './tabs/Expenses';
import { MyWork } from './tabs/MyWork';
import { Report } from './tabs/Report';
import { Today } from './tabs/Today';
import { Workers } from './tabs/Workers';
import type { Me, Role } from './types';

const TABS = [
  { id: 'today', label: 'Today', roles: ['admin', 'manager'] },
  { id: 'workers', label: 'Workers', roles: ['admin', 'manager'] },
  { id: 'expenses', label: 'Expenses', roles: ['admin', 'manager'] },
  { id: 'report', label: 'Report', roles: ['admin'] },
  { id: 'accounts', label: 'Accounts', roles: ['admin'] },
] as const satisfies readonly { id: string; label: string; roles: readonly Role[] }[];

type TabId = (typeof TABS)[number]['id'];

const SESSION_ENDED = 'Your session ended. Please log in again.';
const DISABLED = 'This account is disabled.';

/** Props every tab receives. `reloadKey` changes whenever data must be refetched. */
export interface TabProps {
  reloadKey: number;
  onLoaded: () => void;
  me: Me;
}

export function App() {
  const toast = useToast();
  // undefined = still checking for a saved session.
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [me, setMe] = useState<Me | null>(null);
  const [meFailed, setMeFailed] = useState(false);
  const [meKey, setMeKey] = useState(0);
  const [loginMessage, setLoginMessage] = useState('');
  const [tab, setTab] = useState<TabId>('today');
  const [reloadKey, setReloadKey] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const announceRefresh = useRef(false);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session)).catch(() => setSession(null));
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const endSession = useCallback((message: string) => {
    setLoginMessage(message);
    setMe(null);
    supabase.auth.signOut({ scope: 'local' }).catch(() => setSession(null));
  }, []);

  useEffect(() => {
    configureApi({
      onUnauthorized: () => endSession(SESSION_ENDED),
      onError: (message) => toast(message, true),
    });
  }, [toast, endSession]);

  // Load the profile whenever a different user signs in (not on token refreshes).
  const userId = session?.user.id ?? null;
  useEffect(() => {
    setMe(null);
    setMeFailed(false);
    if (!userId) return;
    let current = true;
    api.me()
      .then((m) => {
        if (!current) return;
        setMe(m);
        setLoginMessage('');
      })
      .catch((err: unknown) => {
        if (!current || !(err instanceof ApiError) || err.status === 401) return;
        if (err.status === 403) return endSession(DISABLED);
        toast(err.message, true);
        setMeFailed(true);
      });
    return () => {
      current = false;
    };
  }, [userId, meKey, toast, endSession]);

  const reload = useCallback(() => setReloadKey((k) => k + 1), []);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible') reload();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [reload]);

  useEffect(() => {
    if (!menuOpen) return;
    const close = (e: MouseEvent) => {
      if (!(e.target as Element).closest('.menu-wrap')) setMenuOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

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

  const logOut = () => {
    setMenuOpen(false);
    setLoginMessage('');
    setTab('today');
    supabase.auth.signOut().catch(() => supabase.auth.signOut({ scope: 'local' }));
  };

  if (session === undefined) {
    return <Banner />;
  }

  if (!session) {
    return (
      <>
        <Banner />
        <Login message={loginMessage} onSubmitted={() => setLoginMessage('')} />
      </>
    );
  }

  if (!me) {
    return (
      <>
        <Banner />
        <main>
          {meFailed ? (
            <div className="card">
              <p className="muted">Couldn't load your account.</p>
              <div className="row end">
                <button className="btn" onClick={logOut}>Log out</button>
                <button className="btn primary" onClick={() => setMeKey((k) => k + 1)}>Try again</button>
              </div>
            </div>
          ) : (
            <div className="empty">Loading…</div>
          )}
        </main>
      </>
    );
  }

  if (me.must_change_password) {
    return (
      <>
        <Banner subtitle={me.username ?? me.email} />
        <SetPasswordCard
          onDone={() => {
            toast('Password saved');
            setMeKey((k) => k + 1);
          }}
          onLogOut={logOut}
        />
      </>
    );
  }

  const tabs = TABS.filter((t) => (t.roles as readonly Role[]).includes(me.role));
  const activeTab = tabs.some((t) => t.id === tab) ? tab : tabs[0]?.id;
  const props: TabProps = { reloadKey, onLoaded, me };

  return (
    <>
      <Banner subtitle={`${me.name || me.username || me.email} ·${ROLE_LABEL[me.role] ?? me.role}`}>
        <button className="icon-btn" title="Refresh" aria-label="Refresh" onClick={refresh}>↻</button>
        <div className="menu-wrap">
          <button
            className="icon-btn"
            title="Account"
            aria-label="Account menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((o) => !o)}
          >
            ☰
          </button>
          {menuOpen && (
            <div className="menu" role="menu">
              <div className="menu-who muted">{me.username ?? me.email}</div>
              <button
                role="menuitem"
                onClick={() => {
                  setMenuOpen(false);
                  setChangingPassword(true);
                }}
              >
                Change password
              </button>
              <button role="menuitem" className="danger" onClick={logOut}>Log out</button>
            </div>
          )}
        </div>
      </Banner>

      {me.role !== 'employee' && (
        <nav className={`tabs cols-${tabs.length}`}>
          {tabs.map((t) => (
            <button
              key={t.id}
              className={`tab t-${t.id}${activeTab === t.id ? ' active' : ''}`}
              onClick={() => setTab(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>
      )}

      <main>
        <section className="panel active">
          {me.role === 'employee' ? (
            <MyWork {...props} />
          ) : (
            <>
              {activeTab === 'today' && <Today {...props} />}
              {activeTab === 'workers' && <Workers {...props} />}
              {activeTab === 'expenses' && <Expenses {...props} />}
              {activeTab === 'report' && <Report {...props} />}
              {activeTab === 'accounts' && <Accounts {...props} />}
            </>
          )}
        </section>
      </main>

      {changingPassword && <ChangePasswordModal onClose={() => setChangingPassword(false)} />}
    </>
  );
}

function Banner({ subtitle, children }: { subtitle?: string; children?: ReactNode }) {
  return (
    <header className="banner">
      <div className="banner-title">
        <h1>🌾 Farm Tracker</h1>
        {subtitle && <div className="who">{subtitle}</div>}
      </div>
      {children && <div className="banner-actions">{children}</div>}
    </header>
  );
}
