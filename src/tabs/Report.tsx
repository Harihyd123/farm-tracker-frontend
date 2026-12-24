import { useCallback, useEffect, useState, type ReactNode } from 'react';
import type { TabProps } from '../App';
import { api, ignore } from '../api';
import { DAY_UNITS, FARMS, MONTHS, UNASSIGNED } from '../constants';
import { days, label, money, monthRange, sum, thisMonth, yearRange } from '../format';
import { useLatest } from '../hooks';
import type { Attendance, Expense, Worker } from '../types';

type Mode = 'month' | 'year';

interface Data {
  workers: Worker[];
  attendance: Attendance[];
  expenses: Expense[];
}

export function Report({ reloadKey, onLoaded }: TabProps) {
  const begin = useLatest();
  const [mode, setMode] = useState<Mode>('month');
  const [month, setMonth] = useState(thisMonth());
  const [year, setYear] = useState(Number(thisMonth().slice(0, 4)));
  const [data, setData] = useState<Data | null>(null);

  const validYear = Number.isInteger(year) && year >= 2000 && year <= 2100;

  const load = useCallback(() => {
    if (mode === 'year' && !validYear) return;
    const isCurrent = begin();
    const [from, to] = mode === 'month' ? monthRange(month) : yearRange(year);
    Promise.all([api.workers(), api.attendance(from, to), api.expenses(from, to)])
      .then(([workers, attendance, expenses]) => {
        if (!isCurrent()) return;
        setData({ workers, attendance: attendance.filter((r) => r.status !== 'absent'), expenses });
        onLoaded();
      })
      .catch(ignore);
  }, [begin, mode, month, year, validYear, onLoaded]);

  useEffect(load, [load, reloadKey]);

  return (
    <>
      <div className="row">
        <div className="seg">
          <button className={mode === 'month' ? 'active' : ''} onClick={() => setMode('month')}>Monthly</button>
          <button className={mode === 'year' ? 'active' : ''} onClick={() => setMode('year')}>Yearly</button>
        </div>
        {mode === 'month' ? (
          <input
            className="grow"
            type="month"
            aria-label="Month"
            value={month}
            onChange={(e) => e.target.value && setMonth(e.target.value)}
          />
        ) : (
          <input
            className="narrow"
            type="number"
            aria-label="Year"
            min="2000"
            max="2100"
            value={Number.isNaN(year) ? '' : year}
            onChange={(e) => setYear(parseInt(e.target.value, 10))}
          />
        )}
      </div>

      {data && <ReportBody data={data} yearly={mode === 'year'} />}
    </>
  );
}

function ReportBody({ data, yearly }: { data: Data; yearly: boolean }) {
  const { workers, attendance, expenses } = data;
  const wages = sum(attendance, (r) => r.wage);
  const spent = sum(expenses, (x) => x.amount);
  const due = sum(attendance.filter((r) => !r.paid), (r) => r.wage);

  if (attendance.length === 0 && expenses.length === 0) {
    return <div className="empty">Nothing recorded in this period.</div>;
  }

  return (
    <>
      <div className="totals">
        <div className="chip blue"><span>Wages</span><b>{money(wages)}</b></div>
        <div className="chip orange"><span>Expenses</span><b>{money(spent)}</b></div>
        <div className="chip green"><span>Total cost</span><b>{money(wages + spent)}</b></div>
        <div className="chip orange"><span>Wages still due</span><b>{money(due)}</b></div>
      </div>

      {yearly && <MonthTable attendance={attendance} expenses={expenses} />}
      <WorkerTable workers={workers} attendance={attendance} />
      <WorkTable workers={workers} attendance={attendance} />
      <FarmTable attendance={attendance} expenses={expenses} />
      <SimpleTable
        title="Expenses by type"
        head="Type"
        rows={groupSum(expenses, (x) => x.category, (x) => x.amount)}
      />
      <SimpleTable
        title="Expenses by item"
        head="Item"
        rows={groupSum(expenses, (x) => `${x.item || 'No item'} (${x.category})`, (x) => x.amount)}
      />
    </>
  );
}

function groupSum<T>(rows: T[], key: (r: T) => string, value: (r: T) => number): [string, number][] {
  const map = new Map<string, number>();
  for (const r of rows) map.set(key(r), (map.get(key(r)) ?? 0) + value(r));
  return [...map.entries()].sort((a, b) => b[1] - a[1]);
}

function Table({ title, head, body, foot }: { title: string; head: ReactNode; body: ReactNode; foot: ReactNode }) {
  return (
    <>
      <h3>{title}</h3>
      <div className="table-wrap">
        <table>
          <thead>{head}</thead>
          <tbody>{body}</tbody>
          <tfoot>{foot}</tfoot>
        </table>
      </div>
    </>
  );
}

function MonthTable({ attendance, expenses }: { attendance: Attendance[]; expenses: Expense[] }) {
  const byMonth = MONTHS.map((name, i) => {
    const mm = String(i + 1).padStart(2, '0');
    const w = sum(attendance.filter((r) => r.date.slice(5, 7) === mm), (r) => r.wage);
    const e = sum(expenses.filter((x) => x.date.slice(5, 7) === mm), (x) => x.amount);
    return { name, w, e };
  });
  const tw = sum(byMonth, (m) => m.w);
  const te = sum(byMonth, (m) => m.e);
  return (
    <Table
      title="Month by month"
      head={<tr><th>Month</th><th className="num">Wages</th><th className="num">Expenses</th><th className="num">Total</th></tr>}
      body={byMonth.map((m) => (
        <tr key={m.name}>
          <td>{m.name}</td>
          <td className="num">{money(m.w)}</td>
          <td className="num">{money(m.e)}</td>
          <td className="num">{money(m.w + m.e)}</td>
        </tr>
      ))}
      foot={<tr><td>Total</td><td className="num">{money(tw)}</td><td className="num">{money(te)}</td><td className="num">{money(tw + te)}</td></tr>}
    />
  );
}

function workerName(workers: Worker[], id: string): string {
  return workers.find((w) => w.id === id)?.name ?? 'Unknown';
}

function workerIds(attendance: Attendance[]): string[] {
  return [...new Set(attendance.map((r) => r.worker_id))];
}

function WorkerTable({ workers, attendance }: { workers: Worker[]; attendance: Attendance[] }) {
  if (attendance.length === 0) return null;
  const rows = workerIds(attendance).map((id) => {
    const mine = attendance.filter((r) => r.worker_id === id);
    const earned = sum(mine, (r) => r.wage);
    const paid = sum(mine.filter((r) => r.paid), (r) => r.wage);
    return { id, name: workerName(workers, id), d: sum(mine, (r) => DAY_UNITS[r.status]), earned, paid };
  }).sort((a, b) => a.name.localeCompare(b.name));
  const t = {
    d: sum(rows, (r) => r.d),
    earned: sum(rows, (r) => r.earned),
    paid: sum(rows, (r) => r.paid),
  };
  return (
    <Table
      title="Workers"
      head={<tr><th>Worker</th><th className="num">Days</th><th className="num">Earned</th><th className="num">Paid</th><th className="num">Due</th></tr>}
      body={rows.map((r) => (
        <tr key={r.id}>
          <td>{r.name}</td>
          <td className="num">{days(r.d)}</td>
          <td className="num">{money(r.earned)}</td>
          <td className="num">{money(r.paid)}</td>
          <td className="num">{money(r.earned - r.paid)}</td>
        </tr>
      ))}
      foot={
        <tr>
          <td>Total</td>
          <td className="num">{days(t.d)}</td>
          <td className="num">{money(t.earned)}</td>
          <td className="num">{money(t.paid)}</td>
          <td className="num">{money(t.earned - t.paid)}</td>
        </tr>
      }
    />
  );
}

function WorkTable({ workers, attendance }: { workers: Worker[]; attendance: Attendance[] }) {
  if (attendance.length === 0) return null;
  const types = [...new Set(attendance.map((r) => label(r.work)))].sort((a, b) =>
    a === UNASSIGNED ? 1 : b === UNASSIGNED ? -1 : a.localeCompare(b),
  );
  const cell = (rows: Attendance[], type: string) =>
    sum(rows.filter((r) => label(r.work) === type), (r) => DAY_UNITS[r.status]);
  const rows = workerIds(attendance)
    .map((id) => ({ id, name: workerName(workers, id), mine: attendance.filter((r) => r.worker_id === id) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const fmt = (n: number) => (n ? days(n) : '–');
  return (
    <Table
      title="Work done (days)"
      head={<tr><th>Worker</th>{types.map((t) => <th key={t} className="num">{t}</th>)}<th className="num">Total</th></tr>}
      body={rows.map((r) => (
        <tr key={r.id}>
          <td>{r.name}</td>
          {types.map((t) => <td key={t} className="num">{fmt(cell(r.mine, t))}</td>)}
          <td className="num">{days(sum(r.mine, (x) => DAY_UNITS[x.status]))}</td>
        </tr>
      ))}
      foot={
        <tr>
          <td>Total</td>
          {types.map((t) => <td key={t} className="num">{fmt(cell(attendance, t))}</td>)}
          <td className="num">{days(sum(attendance, (x) => DAY_UNITS[x.status]))}</td>
        </tr>
      }
    />
  );
}

function FarmTable({ attendance, expenses }: { attendance: Attendance[]; expenses: Expense[] }) {
  const names = new Set([...attendance.map((r) => label(r.farm)), ...expenses.map((x) => label(x.farm))]);
  const order = (f: string) => (f === UNASSIGNED ? 1e9 : FARMS.includes(f) ? FARMS.indexOf(f) : 1e6);
  const rows = [...names]
    .sort((a, b) => order(a) - order(b) || a.localeCompare(b))
    .map((farm) => {
      const att = attendance.filter((r) => label(r.farm) === farm);
      const exp = expenses.filter((x) => label(x.farm) === farm);
      return { farm, d: sum(att, (r) => DAY_UNITS[r.status]), w: sum(att, (r) => r.wage), e: sum(exp, (x) => x.amount) };
    });
  const t = { d: sum(rows, (r) => r.d), w: sum(rows, (r) => r.w), e: sum(rows, (r) => r.e) };
  return (
    <Table
      title="By farm"
      head={<tr><th>Farm</th><th className="num">Days</th><th className="num">Wages</th><th className="num">Expenses</th><th className="num">Total</th></tr>}
      body={rows.map((r) => (
        <tr key={r.farm}>
          <td>{r.farm}</td>
          <td className="num">{days(r.d)}</td>
          <td className="num">{money(r.w)}</td>
          <td className="num">{money(r.e)}</td>
          <td className="num">{money(r.w + r.e)}</td>
        </tr>
      ))}
      foot={
        <tr>
          <td>Total</td>
          <td className="num">{days(t.d)}</td>
          <td className="num">{money(t.w)}</td>
          <td className="num">{money(t.e)}</td>
          <td className="num">{money(t.w + t.e)}</td>
        </tr>
      }
    />
  );
}

function SimpleTable({ title, head, rows }: { title: string; head: string; rows: [string, number][] }) {
  if (rows.length === 0) return null;
  return (
    <Table
      title={title}
      head={<tr><th>{head}</th><th className="num">Amount</th></tr>}
      body={rows.map(([name, amount]) => (
        <tr key={name}><td>{name}</td><td className="num">{money(amount)}</td></tr>
      ))}
      foot={<tr><td>Total</td><td className="num">{money(sum(rows, (r) => r[1]))}</td></tr>}
    />
  );
}
