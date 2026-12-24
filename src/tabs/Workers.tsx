import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { TabProps } from '../App';
import { api, ignore } from '../api';
import { CredentialsModal } from '../components/Credentials';
import { useToast } from '../components/Toast';
import { can } from '../constants';
import { money, sum } from '../format';
import { useLatest } from '../hooks';
import type { Attendance, Credentials, Worker } from '../types';

export function Workers({ reloadKey, onLoaded, me }: TabProps) {
  const toast = useToast();
  const begin = useLatest();
  const canAdd = can(me, 'add_workers');
  const canEdit = can(me, 'edit_workers');
  const canPay = can(me, 'pay');
  const [workers, setWorkers] = useState<Worker[] | null>(null);
  const [unpaid, setUnpaid] = useState<Attendance[]>([]);
  const [name, setName] = useState('');
  const [wage, setWage] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<{ name: string; login: Credentials } | null>(null);

  const load = useCallback(() => {
    const isCurrent = begin();
    // Dues are only fetched for users who may pay wages.
    Promise.all([api.workers(), canPay ? api.unpaid() : Promise.resolve([] as Attendance[])])
      .then(([w, rows]) => {
        if (!isCurrent()) return;
        setWorkers(w);
        setUnpaid(rows);
        onLoaded();
      })
      .catch(ignore);
  }, [begin, onLoaded, canPay]);

  useEffect(load, [load, reloadKey]);

  const add = (e: FormEvent) => {
    e.preventDefault();
    const n = Number(wage || 0);
    if (!name.trim()) return toast('Enter a name', true);
    if (!Number.isFinite(n) || n < 0) return toast('Enter a valid wage', true);
    setBusy(true);
    api.addWorker(name.trim(), n)
      .then(({ worker: w, login }) => {
        toast(`Added ${w.name}`);
        if (login) setCreated({ name: w.name, login });
        setName('');
        setWage('');
        load();
      })
      .catch(ignore)
      .finally(() => setBusy(false));
  };

  const active = (workers ?? []).filter((w) => w.active);

  return (
    <>
      {canAdd && (
        <form className="card blue" onSubmit={add}>
          <h2>Add worker</h2>
          <div className="row">
            <input className="grow" placeholder="Name" value={name} onChange={(e) => setName(e.target.value)} />
            <input
              className="narrow"
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              placeholder="Daily wage ₹"
              value={wage}
              onChange={(e) => setWage(e.target.value)}
            />
            <button className="btn blue" disabled={busy}>Add</button>
          </div>
        </form>
      )}

      {workers && active.length === 0 && <div className="empty">No workers yet.</div>}

      {active.map((w) => {
        const rows = unpaid.filter((r) => r.worker_id === w.id && !r.locked);
        return (
          <WorkerCard key={w.id} worker={w} unpaid={rows} onChanged={load} canEdit={canEdit} canPay={canPay} />
        );
      })}

      {created && <CredentialsModal name={created.name} login={created.login} onClose={() => setCreated(null)} />}
    </>
  );
}

interface CardProps {
  worker: Worker;
  unpaid: Attendance[];
  onChanged: () => void;
  /** May change wages and remove workers. */
  canEdit: boolean;
  /** May see dues and mark wages paid. */
  canPay: boolean;
}

function WorkerCard({ worker, unpaid, onChanged, canEdit, canPay }: CardProps) {
  const toast = useToast();
  const [wage, setWage] = useState(String(worker.wage));
  useEffect(() => setWage(String(worker.wage)), [worker.wage]);

  const first = unpaid[0]?.date ?? '';
  const last = unpaid[unpaid.length - 1]?.date ?? '';
  const [from, setFrom] = useState(first);
  const [to, setTo] = useState(last);
  useEffect(() => {
    setFrom(first);
    setTo(last);
  }, [first, last]);

  const due = sum(unpaid, (r) => r.wage);

  const saveWage = () => {
    const n = Number(wage);
    if (wage.trim() === '' || !Number.isFinite(n) || n < 0) return setWage(String(worker.wage));
    if (n === worker.wage) return;
    api.updateWorker(worker.id, { wage: n })
      .then(() => {
        toast('Wage saved. It applies to new days only.');
        onChanged();
      })
      .catch(() => setWage(String(worker.wage)));
  };

  const remove = () => {
    if (!confirm(`Remove ${worker.name}? Their past records are kept.`)) return;
    api.removeWorker(worker.id)
      .then(() => {
        toast(`Removed ${worker.name}`);
        onChanged();
      })
      .catch(ignore);
  };

  const markPaid = () => {
    if (!from || !to) return toast('Pick both dates', true);
    if (from > to) return toast('"Paid from" must be before "to"', true);
    api.pay(worker.id, from, to)
      .then((marked) => {
        toast(marked > 0 ? `Marked ${marked} day${marked === 1 ? '' : 's'} paid` : 'No unpaid days in that range');
        onChanged();
      })
      .catch(ignore);
  };

  return (
    <div className="card blue">
      <div className="worker-head">
        <strong>{worker.name}</strong>
        {canEdit && <button className="btn small danger" onClick={remove}>Remove</button>}
      </div>

      <div className="row" style={canPay ? undefined : { marginBottom: 0 }}>
        {canEdit ? (
          <label className="narrow">
            Daily wage (₹)
            <input
              type="number"
              inputMode="decimal"
              min="0"
              step="any"
              value={wage}
              onChange={(e) => setWage(e.target.value)}
              onBlur={saveWage}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            />
          </label>
        ) : (
          <label className="narrow">
            Daily wage
            <span className="fixed">{money(worker.wage)}</span>
          </label>
        )}
        {canPay && (
          <div className="grow">
            {unpaid.length > 0 ? (
              <>
                <span className="due">{money(due)} due</span>{' '}
                <span className="muted">({unpaid.length} unpaid day{unpaid.length === 1 ? '' : 's'})</span>
              </>
            ) : (
              <span className="ok">All paid ✓</span>
            )}
          </div>
        )}
      </div>

      {canPay && unpaid.length > 0 && (
        <div className="row" style={{ alignItems: 'flex-end', marginBottom: 0 }}>
          <label className="narrow">
            Paid from
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
          </label>
          <label className="narrow">
            to
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} />
          </label>
          <button className="btn blue" onClick={markPaid}>Mark paid</button>
        </div>
      )}
    </div>
  );
}
