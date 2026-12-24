import { useCallback, useEffect, useRef, useState } from 'react';
import type { TabProps } from '../App';
import { api, ignore } from '../api';
import { useToast } from '../components/Toast';
import { can, DAY_UNITS, FARMS, limitedFarms, WORK } from '../constants';
import { days, money, sum, today } from '../format';
import { useLatest } from '../hooks';
import type { Attendance, AttendanceInput, Status, Worker } from '../types';

const STATUS_BUTTONS: { status: Status; label: string }[] = [
  { status: 'present', label: 'Present' },
  { status: 'half', label: 'Half day' },
  { status: 'absent', label: 'Absent' },
];

export function Today({ reloadKey, onLoaded, me }: TabProps) {
  const toast = useToast();
  const begin = useLatest();
  const [date, setDate] = useState(today());
  const [workers, setWorkers] = useState<Worker[] | null>(null);
  const [records, setRecords] = useState<Record<string, Attendance>>({});
  // Per-worker save counter so an older save response never overwrites a newer edit.
  const saveSeq = useRef<Record<string, number>>({});
  const dateRef = useRef(date);
  dateRef.current = date;

  const load = useCallback(() => {
    const isCurrent = begin();
    Promise.all([api.workers(), api.attendance(date, date)])
      .then(([w, rows]) => {
        if (!isCurrent()) return;
        setWorkers(w);
        setRecords(Object.fromEntries(rows.map((r) => [r.worker_id, r])));
        onLoaded();
      })
      .catch(ignore);
  }, [begin, date, onLoaded]);

  useEffect(load, [load, reloadKey]);

  const save = (row: AttendanceInput) => {
    const seq = (saveSeq.current[row.worker_id] ?? 0) + 1;
    saveSeq.current[row.worker_id] = seq;
    const isLatest = () => saveSeq.current[row.worker_id] === seq;
    setRecords((r) => ({ ...r, [row.worker_id]: { id: r[row.worker_id]?.id ?? '', ...row } }));
    api.saveDay(row)
      .then((saved) => {
        if (isLatest() && saved.date === dateRef.current) setRecords((r) => ({ ...r, [saved.worker_id]: saved }));
      })
      .catch(() => isLatest() && load());
  };

  const clear = (workerId: string) => {
    saveSeq.current[workerId] = (saveSeq.current[workerId] ?? 0) + 1;
    setRecords((r) => {
      const next = { ...r };
      delete next[workerId];
      return next;
    });
    api.clearDay(date, workerId).then(() => toast('Cleared')).catch(load);
  };

  // Rows locked to a farm outside this user's farms never count towards this user's totals.
  const all = Object.values(records).filter((r) => !r.locked);
  const shown = (workers ?? []).filter((w) => w.active || records[w.id]);

  return (
    <>
      <div className="row">
        <label className="grow">
          Date
          <input type="date" value={date} onChange={(e) => {
              if (!e.target.value) return;
              setRecords({});
              setDate(e.target.value);
            }}
          />
        </label>
      </div>

      <div className="chips">
        <div className="chip green"><b>{days(sum(all, (r) => DAY_UNITS[r.status]))}</b><span>Present</span></div>
        <div className="chip blue"><b>{money(sum(all, (r) => r.wage))}</b><span>Wages</span></div>
        <div className="chip orange">
          <b>{money(sum(all.filter((r) => !r.paid), (r) => r.wage))}</b><span>Unpaid</span>
        </div>
      </div>

      {workers && shown.length === 0 && (
        <div className="empty">No workers yet. Add them in the Workers tab.</div>
      )}

      {shown.map((w) => (
        <DayCard
          key={w.id}
          worker={w}
          date={date}
          record={records[w.id]}
          farms={limitedFarms(me)}
          canPay={can(me, 'pay')}
          onSave={save}
          onClear={() => clear(w.id)}
        />
      ))}
    </>
  );
}

interface CardProps {
  worker: Worker;
  date: string;
  record: Attendance | undefined;
  onSave: (row: AttendanceInput) => void;
  onClear: () => void;
  /** The user's farms when their role is farm-limited (a farm is then required), or null (any farm, optional). */
  farms: string[] | null;
  /** May tick the Paid box. */
  canPay: boolean;
}

function DayCard({ worker, date, record, onSave, onClear, farms, canPay }: CardProps) {
  const [wageDraft, setWageDraft] = useState('');
  const wage = record?.wage;
  useEffect(() => setWageDraft(wage === undefined ? '' : String(wage)), [wage]);

  if (record?.locked) {
    return (
      <div className="card locked">
        <div className="worker-head">
          <strong>{worker.name}</strong>
          <span className="muted">{money(worker.wage)}/day</span>
        </div>
        <div className="muted">Marked at {record.farm ?? 'another farm'} (not one of your farms)</div>
      </div>
    );
  }

  // Farm-limited users must always send one of their farms, even for an absent day.
  const farm = farms
    ? (record?.farm && farms.includes(record.farm) ? record.farm : farms[0] ?? null)
    : record?.farm ?? null;

  const base = (): AttendanceInput => ({
    date,
    worker_id: worker.id,
    status: record?.status ?? 'present',
    farm,
    work: record?.work ?? null,
    wage: record?.wage ?? 0,
    paid: record?.paid ?? false,
  });

  const setStatus = (status: Status) =>
    onSave({ ...base(), status, wage: worker.wage * DAY_UNITS[status] });

  const commitWage = () => {
    const n = Number(wageDraft);
    if (!record || wageDraft.trim() === '' || !Number.isFinite(n) || n < 0) {
      setWageDraft(wage === undefined ? '' : String(wage));
      return;
    }
    if (n !== record.wage) onSave({ ...base(), wage: n });
  };

  const working = record && record.status !== 'absent';

  return (
    <div className="card">
      <div className="worker-head">
        <strong>{worker.name}</strong>
        <span className="muted">{money(worker.wage)}/day</span>
      </div>

      <div className="status">
        {STATUS_BUTTONS.map((b) => (
          <button
            key={b.status}
            className={`s-${b.status}${record?.status === b.status ? ' on' : ''}`}
            onClick={() => setStatus(b.status)}
          >
            {b.label}
          </button>
        ))}
      </div>

      {working && (
        <div className="day-fields">
          {farms ? (
            farms.length === 1 ? (
              <label>
                Farm
                <span className="fixed">{farms[0]}</span>
              </label>
            ) : (
              <label>
                Farm
                <select value={farm ?? ''} onChange={(e) => onSave({ ...base(), farm: e.target.value })}>
                  {farms.map((f) => <option key={f}>{f}</option>)}
                </select>
              </label>
            )
          ) : (
            <label>
              Farm
              <select value={record.farm ?? ''} onChange={(e) => onSave({ ...base(), farm: e.target.value || null })}>
                <option value="">Pick farm</option>
                {FARMS.map((f) => <option key={f}>{f}</option>)}
                {record.farm && !FARMS.includes(record.farm) && <option>{record.farm}</option>}
              </select>
            </label>
          )}
          <label>
            Work
            <select value={record.work ?? ''} onChange={(e) => onSave({ ...base(), work: e.target.value || null })}>
              <option value="">Pick work</option>
              {WORK.map((w) => <option key={w}>{w}</option>)}
              {record.work && !WORK.includes(record.work) && <option>{record.work}</option>}
            </select>
          </label>
          <label>
            Wage (₹)
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={wageDraft}
              onChange={(e) => setWageDraft(e.target.value)}
              onBlur={commitWage}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
          </label>
          {canPay && (
            <label className="paid-box">
              <input
                type="checkbox"
                checked={record.paid}
                onChange={(e) => onSave({ ...base(), paid: e.target.checked })}
              />
              Paid
            </label>
          )}
        </div>
      )}

      {record && (
        <div className="row end">
          <button className="btn small danger" onClick={onClear}>Clear</button>
        </div>
      )}
    </div>
  );
}
