import { supabase } from './supabase';
import type {
  Account, AccountInput, AccountPatch, Attendance, Credentials, AttendanceInput, Expense, ExpenseInput, Item, Me, MyRole, MyWork,
  Permission, Role, RoleInput, RolePatch, Worker,
} from './types';

/** Thrown after the error has already been reported via the handlers (unless the request was silent). */
export class ApiError extends Error {
  constructor(message: string, readonly status = 0) {
    super(message);
  }
}

interface Handlers {
  onUnauthorized: () => void;
  onError: (message: string) => void;
}

let handlers: Handlers = { onUnauthorized: () => {}, onError: () => {} };

export function configureApi(h: Handlers): void {
  handlers = h;
}

/** Use as `.catch(ignore)`: failures are already shown to the user. */
export function ignore(): void {}

interface Options {
  /** Don't toast errors (the caller handles them). 401 is always handled. */
  silent?: boolean;
}

async function accessToken(): Promise<string | null> {
  try {
    // getSession() refreshes an expired token, so every request uses a fresh one.
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  } catch {
    return null;
  }
}

async function request<T>(method: string, path: string, body?: unknown, opts: Options = {}): Promise<T> {
  const token = await accessToken();
  if (!token) {
    handlers.onUnauthorized();
    throw new ApiError('unauthorized', 401);
  }
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    if (!opts.silent) handlers.onError('Network error. Check your connection.');
    throw new ApiError('Network error. Check your connection.');
  }
  if (res.status === 401) {
    handlers.onUnauthorized();
    throw new ApiError('unauthorized', 401);
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const message = (data && typeof data.error === 'string' && data.error) || `Request failed (${res.status})`;
    if (!opts.silent) handlers.onError(message);
    throw new ApiError(message, res.status);
  }
  return data as T;
}

/** A request that needs no login (no Authorization header). Errors are thrown, not toasted. */
async function publicRequest<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError('Network error. Check your connection.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const message = (data && typeof data.error === 'string' && data.error) || `Request failed (${res.status})`;
    throw new ApiError(message, res.status);
  }
  return data as T;
}

const qs = (params: Record<string, string>) => '?' + new URLSearchParams(params).toString();

const toWorker = (r: Worker): Worker => ({ ...r, wage: Number(r.wage ?? 0), active: Boolean(r.active) });
const toAttendance = (r: Attendance): Attendance => ({
  ...r,
  wage: Number(r.wage ?? 0),
  paid: Boolean(r.paid),
  locked: Boolean(r.locked),
});
const toExpense = (r: Expense): Expense => ({ ...r, amount: Number(r.amount) });
const toAccount = (r: Account): Account => ({
  ...r,
  farms: r.farms ?? [],
  active: Boolean(r.active),
  username: r.username ?? null,
  must_change_password: Boolean(r.must_change_password),
  reset_allowed_until: r.reset_allowed_until ?? null,
  role_name: r.role_name ?? '',
  is_admin: Boolean(r.is_admin),
});
const toMyRole = (r: MyRole | null | undefined): MyRole => ({
  id: r?.id ?? '',
  name: r?.name ?? '',
  is_admin: Boolean(r?.is_admin),
  farm_limited: Boolean(r?.farm_limited),
  permissions: (r?.permissions ?? []) as Permission[],
});
const toRole = (r: Role): Role => ({
  ...toMyRole(r),
  worker_default: Boolean(r.worker_default),
  member_count: Number(r.member_count ?? 0),
});

export const api = {
  me: () =>
    request<Me>('GET', '/api/me', undefined, { silent: true }).then((m) => ({
      ...m,
      farms: m.farms ?? [],
      username: m.username ?? null,
      must_change_password: Boolean(m.must_change_password),
      role: toMyRole(m.role),
    })),
  /** Sets the signed-in user's own password (also clears a forced change). */
  // Changing the password ends the current session, so log straight back in with the new one.
  setMyPassword: async (password: string) => {
    const { data } = await supabase.auth.getSession();
    const email = data.session?.user.email;
    const out = await request<{ ok: boolean }>('POST', '/api/me/password', { password }, { silent: true });
    if (email) await supabase.auth.signInWithPassword({ email, password });
    return out;
  },

  /** No login needed: asks whether the admin allowed a reset for this username. */
  resetAllowed: (username: string) =>
    publicRequest<{ allowed: boolean }>('POST', '/api/password-reset', { username }).then((r) => Boolean(r.allowed)),
  resetPassword: (username: string, password: string) =>
    publicRequest<{ ok: boolean }>('POST', '/api/password-reset', { username, password }),

  workers: () => request<Worker[]>('GET', '/api/workers').then((rows) => rows.map(toWorker)),
  addWorker: (name: string, wage: number) =>
    request<{ worker: Worker; login: Credentials | null }>('POST', '/api/workers', { name, wage })
      .then((r) => ({ worker: toWorker(r.worker), login: r.login ?? null })),
  updateWorker: (id: string, patch: { name?: string; wage?: number }) =>
    request<Worker>('PATCH', `/api/workers/${encodeURIComponent(id)}`, patch).then(toWorker),
  removeWorker: (id: string) => request<unknown>('DELETE', `/api/workers/${encodeURIComponent(id)}`),

  attendance: (from: string, to: string) =>
    request<Attendance[]>('GET', '/api/attendance' + qs({ from, to })).then((rows) => rows.map(toAttendance)),
  unpaid: () =>
    request<Attendance[]>('GET', '/api/attendance' + qs({ unpaid: '1' })).then((rows) => rows.map(toAttendance)),
  saveDay: (row: AttendanceInput) =>
    request<Attendance>('PUT', '/api/attendance', row).then(toAttendance),
  clearDay: (date: string, worker_id: string) =>
    request<unknown>('DELETE', '/api/attendance' + qs({ date, worker_id })),

  pay: (worker_id: string, from: string, to: string) =>
    request<{ marked: number }>('POST', '/api/pay', { worker_id, from, to }).then((r) => Number(r.marked)),

  expenses: (from: string, to: string) =>
    request<Expense[]>('GET', '/api/expenses' + qs({ from, to })).then((rows) => rows.map(toExpense)),
  addExpense: (row: ExpenseInput) => request<Expense>('POST', '/api/expenses', row).then(toExpense),
  removeExpense: (id: string) => request<unknown>('DELETE', `/api/expenses/${encodeURIComponent(id)}`),

  items: () => request<Item[]>('GET', '/api/items'),
  addItem: (category: string, name: string) => request<Item>('POST', '/api/items', { category, name }),

  my: (from: string, to: string) =>
    request<MyWork>('GET', '/api/my' + qs({ from, to })).then((r) => ({
      worker: r.worker ? { ...r.worker, wage: Number(r.worker.wage ?? 0) } : null,
      days: (r.days ?? []).map(toAttendance),
      unpaid: (r.unpaid ?? []).map(toAttendance),
    })),

  roles: () => request<Role[]>('GET', '/api/roles').then((rows) => rows.map(toRole)),
  addRole: (row: RoleInput) => request<Role>('POST', '/api/roles', row),
  updateRole: (id: string, patch: RolePatch) => request<Role>('PATCH', `/api/roles/${encodeURIComponent(id)}`, patch),
  removeRole: (id: string) => request<unknown>('DELETE', `/api/roles/${encodeURIComponent(id)}`),
  removeAccount: (id: string) => request<unknown>('DELETE', `/api/accounts/${encodeURIComponent(id)}`),

  accounts: () => request<Account[]>('GET', '/api/accounts').then((rows) => rows.map(toAccount)),
  /** For a non-admin role the server generates the login and returns its username + password once. */
  addAccount: (row: AccountInput) =>
    request<Account & { password?: string }>('POST', '/api/accounts', row).then((r) => ({
      account: toAccount(r),
      login: r.username && r.password ? { username: r.username, password: r.password } : null,
    })),
  createEmployeeLogin: (worker_id: string) =>
    request<Credentials>('POST', '/api/accounts/employee', { worker_id }),
  /** `newUsername` is set when a role change gave them a new username (their password is unchanged). */
  updateAccount: (id: string, patch: AccountPatch) =>
    request<Account & { new_username?: string | null }>('PATCH', `/api/accounts/${encodeURIComponent(id)}`, patch)
      .then((r) => ({
        account: toAccount(r),
        newUsername: typeof r.new_username === 'string' && r.new_username ? r.new_username : null,
      })),
};
