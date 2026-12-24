export type Status = 'present' | 'half' | 'absent';

/** One of PERMISSIONS in constants.ts. */
export type Permission =
  | 'attendance'
  | 'add_workers'
  | 'edit_workers'
  | 'pay'
  | 'expenses'
  | 'delete_expenses'
  | 'reports'
  | 'accounts'
  | 'own_work';

/** The signed-in user's role (admins get every permission). */
export interface MyRole {
  id: string;
  name: string;
  is_admin: boolean;
  /** Users with this role only work with their assigned farms. */
  farm_limited: boolean;
  permissions: Permission[];
}

export interface Role extends MyRole {
  /** Logins created for new workers get this role. */
  worker_default: boolean;
  member_count: number;
}

export interface RoleInput {
  name: string;
  permissions: Permission[];
  farm_limited: boolean;
}

export interface RolePatch {
  name?: string;
  permissions?: Permission[];
  farm_limited?: boolean;
  /** Can only be turned on (the previous default role loses it). */
  worker_default?: true;
}

export interface Me {
  id: string;
  email: string;
  name: string;
  role: MyRole;
  worker_id: string | null;
  /** Farms this user may work with (admins get all farms). */
  farms: string[];
  /** Non-admin users log in with a username instead of an email. */
  username: string | null;
  /** Set for new or reset accounts: the user must choose a password first. */
  must_change_password: boolean;
}

export interface Account {
  id: string;
  /** For username logins this is a placeholder ending in @login.invalid. */
  email: string;
  name: string;
  role_id: string;
  role_name: string;
  is_admin: boolean;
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

/** Admin roles: name + email + password. Others: farms (if farm-limited) and an optional worker. */
export interface AccountInput {
  name: string;
  role_id: string;
  email?: string;
  password?: string;
  farms?: string[];
  worker_id?: string | null;
}

export interface AccountPatch {
  name?: string;
  role_id?: string;
  email?: string;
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
