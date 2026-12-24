import type { Attendance, AttendanceInput, Expense, ExpenseInput, Item, Worker } from './types';

const PIN_KEY = 'farm-pin';

export function getPin(): string {
  try {
    return localStorage.getItem(PIN_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setPin(pin: string): void {
  try {
    localStorage.setItem(PIN_KEY, pin);
  } catch {
    // Storage unavailable (private mode): the PIN lasts only for this page.
  }
  memoryPin = pin;
}

let memoryPin = '';

/** Thrown after the error has already been reported via the handlers. */
export class ApiError extends Error {}

interface Handlers {
  onUnauthorized: (hadPin: boolean) => void;
  onError: (message: string) => void;
}

let handlers: Handlers = { onUnauthorized: () => {}, onError: () => {} };

export function configureApi(h: Handlers): void {
  handlers = h;
}

/** Use as `.catch(ignore)`: failures are already shown to the user. */
export function ignore(): void {}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const pin = getPin() || memoryPin;
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: { 'Content-Type': 'application/json', 'x-app-pin': pin },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    handlers.onError('Network error. Check your connection.');
    throw new ApiError('network');
  }
  if (res.status === 401) {
    handlers.onUnauthorized(Boolean(pin));
    throw new ApiError('unauthorized');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const message = (data && typeof data.error === 'string' && data.error) || `Request failed (${res.status})`;
    handlers.onError(message);
    throw new ApiError(message);
  }
  return data as T;
}

const qs = (params: Record<string, string>) => '?' + new URLSearchParams(params).toString();

const toWorker = (r: Worker): Worker => ({ ...r, wage: Number(r.wage), active: Boolean(r.active) });
const toAttendance = (r: Attendance): Attendance => ({ ...r, wage: Number(r.wage), paid: Boolean(r.paid) });
const toExpense = (r: Expense): Expense => ({ ...r, amount: Number(r.amount) });

export const api = {
  workers: () => request<Worker[]>('GET', '/api/workers').then((rows) => rows.map(toWorker)),
  addWorker: (name: string, wage: number) =>
    request<Worker>('POST', '/api/workers', { name, wage }).then(toWorker),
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
};
