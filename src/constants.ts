import type { Status } from './types';

export const FARMS = ['Mango', 'Citrus', 'Palm oil', 'Paddy', 'Poultry'];

export const WORK = [
  'Ploughing', 'Sowing', 'Weeding', 'Harvesting', 'Irrigation', 'Spraying',
  'Loading', 'Feeding', 'Cleaning', 'Egg collection', 'Vaccination', 'Other',
];

export const CATEGORIES = ['Fertilizer', 'Pesticide', 'Material', 'Machines', 'Diesel', 'Other'];

export const DAY_UNITS: Record<Status, number> = { present: 1, half: 0.5, absent: 0 };

export const UNASSIGNED = 'Unassigned';

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
