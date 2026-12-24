export type Status = 'present' | 'half' | 'absent';

export type Role = 'admin' | 'manager' | 'employee';

export interface Me {
  id: string;
  email: string;
  name: string;
  role: Role;
  worker_id: string | null;
  /** Farms this user may work with (admins get all farms). */
  farms: string[];
  /** Employees log in with a username instead of an email. */
  username: string | null;
  /** Set for new or reset accounts: the user must choose a password first. */
  must_change_password: boolean;
}

export interface Account {
  id: string;
  email: string;
  name: string;
  role: Role;
  worker_id: string | null;
  farms: string[];
  active: boolean;
  created_at: string;
  last_sign_in_at: string | null;
  username: string | null;
  must_change_password: boolean;
  /** While in the future, the user may reset their own password via Forgot password. */
  reset_allowed_until: string | null;
}

/** A generated login to hand to an employee. */
export interface Credentials {
  username: string;
  password: string;
}

/** Admins: name + email + password. Managers: name + farms (the server generates a username). */
export interface AccountInput {
  email?: string;
  password?: string;
  name: string;
  role: Role;
  farms?: string[];
  worker_id?: string | null;
}

export interface AccountPatch {
  name?: string;
  role?: Role;
  farms?: string[];
  worker_id?: string | null;
  active?: boolean;
  password?: string;
  allow_reset?: boolean;
}

export interface Worker {
  id: string;
  name: string;
  wage: number;
  active: boolean;
  created_at: string;
}

export interface Attendance {
  id: string;
  date: string;
  worker_id: string;
  status: Status;
  farm: string | null;
  work: string | null;
  wage: number;
  paid: boolean;
  /** Set for a manager when the row is on a farm they don't manage (no wage/work/paid sent). */
  locked?: boolean;
}

export interface Expense {
  id: string;
  date: string;
  farm: string | null;
  category: string;
  item: string | null;
  amount: number;
  created_at: string;
  created_by?: string | null;
}

export interface Item {
  id: string;
  category: string;
  name: string;
}

export interface MyWork {
  worker: { id: string; name: string; wage: number } | null;
  days: Attendance[];
  unpaid: Attendance[];
}

export type AttendanceInput = Omit<Attendance, 'id' | 'locked'>;
export type ExpenseInput = Omit<Expense, 'id' | 'created_at' | 'created_by'>;
