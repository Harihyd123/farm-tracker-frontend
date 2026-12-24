import type { Me, Permission, Status } from './types';

/** Every permission a role can have, in display order. */
export const PERMISSIONS: { key: Permission; label: string }[] = [
  { key: 'attendance', label: 'Mark attendance' },
  { key: 'add_workers', label: 'Add workers' },
  { key: 'edit_workers', label: 'Edit wages & remove workers' },
  { key: 'pay', label: 'Mark wages paid' },
  { key: 'expenses', label: 'Add expenses' },
  { key: 'delete_expenses', label: 'Delete any expense' },
  { key: 'reports', label: 'See reports' },
  { key: 'accounts', label: 'Manage accounts & roles' },
  { key: 'own_work', label: 'See own work (needs a linked worker)' },
];

export const PERMISSION_LABEL = Object.fromEntries(PERMISSIONS.map((p) => [p.key, p.label])) as Record<Permission, string>;

/** Whether the signed-in user may do something. Admins may do everything. */
export function can(me: Me, permission: Permission): boolean {
  return me.role.is_admin || me.role.permissions.includes(permission);
}

/** The farms a farm-limited user must pick from, or null when any farm is allowed. */
export function limitedFarms(me: Me): string[] | null {
  return me.role.farm_limited && !me.role.is_admin ? me.farms : null;
}

export const FARMS = ['Mango', 'Citrus', 'Palm oil', 'Paddy', 'Poultry'];

export const WORK = [
  'Ploughing', 'Sowing', 'Weeding', 'Harvesting', 'Irrigation', 'Spraying',
  'Loading', 'Feeding', 'Cleaning', 'Egg collection', 'Vaccination', 'Other',
];

export const CATEGORIES = ['Fertilizer', 'Pesticide', 'Material', 'Machines', 'Diesel', 'Other'];

export const DAY_UNITS: Record<Status, number> = { present: 1, half: 0.5, absent: 0 };

export const UNASSIGNED = 'Unassigned';

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Non-admin users log in with a username; it maps to this placeholder email domain. */
export const LOGIN_EMAIL_DOMAIN = 'login.invalid';

/** A real email (not the placeholder behind a username login). */
export function isRealEmail(email: string | null | undefined): boolean {
  return Boolean(email && email.includes('@') && !email.toLowerCase().endsWith('@' + LOGIN_EMAIL_DOMAIN));
}
