import { useCallback, useEffect, useState } from 'react';
import type { TabProps } from '../App';
import { api, ignore } from '../api';
import { DAY_UNITS } from '../constants';
import { days, money, monthRange, shortDate, sum, thisMonth } from '../format';
import { useLatest } from '../hooks';
import type { MyWork as MyWorkData, Status } from '../types';

const STATUS_LABEL: Record<Status, string> = { present: 'Present', half: 'Half day', absent: 'Absent' };

/** The signed-in user's own days, earnings and dues (needs a linked worker). */
export function MyWork({ reloadKey, onLoaded }: TabProps) {
  const begin = useLatest();
  const [month, setMonth] = useState(thisMonth());
  const [data, setData] = useState<MyWorkData | null>(null);

  const load = useCallback(() => {
    const isCurrent = begin();
    const [from, to] = monthRange(month);
    api.my(from, to)
      .then((d) => {
        if (!isCurrent()) return;
        setData(d);
        onLoaded();
      })
      .catch(ignore);
  }, [begin, month, onLoaded]);

  useEffect(load, [load, reloadKey]);

  if (!data) return null;

  if (!data.worker) {
    return <div className="empty">Your account isn't linked to a worker yet. Ask the admin.</div>;
  }

  const rows = [...data.days].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <>
      <div className="card">
        <div className="worker-head" style={{ marginBottom: 0 }}>
          <strong>{data.worker.name}</strong>
          <span className="muted">{money(data.worker.wage)}/day</span>
        </div>
      </div>

      <div className="row">
        <label className="grow">
          Month
          <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        </label>
      </div>

      <div className="chips">
        <div className="chip green"><b>{days(sum(rows, (r) => DAY_UNITS[r.status]))}</b><span>Days this month</span></div>
        <div className="chip blue"><b>{money(sum(rows, (r) => r.wage))}</b><span>Earned this month</span></div>
        <div className="chip orange"><b>{money(sum(data.unpaid, (r) => r.wage))}</b><span>Still due</span></div>
      </div>

      {rows.length === 0 ? (
        <div className="empty">No days recorded this month.</div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Status</th>
                <th>Farm</th>
                <th>Work</th>
                <th className="num">Wage</th>
                <th>Paid</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id || r.date}>
                  <td>{shortDate(r.date)}</td>
                  <td>{STATUS_LABEL[r.status] ?? r.status}</td>
                  <td>{r.farm ?? '–'}</td>
                  <td>{r.work ?? '–'}</td>
                  <td className="num">{money(r.wage)}</td>
                  <td>{r.status === 'absent' ? '' : r.paid ? '✓' : '–'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
