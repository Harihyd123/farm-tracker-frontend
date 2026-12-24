export type Status = 'present' | 'half' | 'absent';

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
}

export interface Expense {
  id: string;
  date: string;
  farm: string | null;
  category: string;
  item: string | null;
  amount: number;
  created_at: string;
}

export interface Item {
  id: string;
  category: string;
  name: string;
}

export type AttendanceInput = Omit<Attendance, 'id'>;
export type ExpenseInput = Omit<Expense, 'id' | 'created_at'>;
