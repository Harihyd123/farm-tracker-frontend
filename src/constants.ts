import type { Role, Status } from './types';

export const ROLE_LABEL: Record<Role, string> = { admin: 'Admin', manager: 'Manager', employee: 'Employee' };

export const FARMS = ['Mango', 'Citrus', 'Palm oil', 'Paddy', 'Poultry'];

export const WORK = [
  'Ploughing', 'Sowing', 'Weeding', 'Harvesting', 'Irrigation', 'Spraying',
  'Loading', 'Feeding', 'Cleaning', 'Egg collection', 'Vaccination', 'Other',
];

export const CATEGORIES = ['Fertilizer', 'Pesticide', 'Material', 'Machines', 'Diesel', 'Other'];

export const DAY_UNITS: Record<Status, number> = { present: 1, half: 0.5, absent: 0 };

export const UNASSIGNED = 'Unassigned';

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Managers and employees log in with a username; it maps to this placeholder email domain. */
export const LOGIN_EMAIL_DOMAIN = 'login.invalid';
