import { useCallback, useEffect, useState, type FormEvent } from 'react';
import type { TabProps } from '../App';
import { api, ignore } from '../api';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';
import { can, CATEGORIES, FARMS, limitedFarms } from '../constants';
import { money, monthRange, shortDate, sum, thisMonth, today } from '../format';
import { useLatest } from '../hooks';
import type { Expense, Item } from '../types';

const NEW_ITEM = '__new__';

export function Expenses({ reloadKey, onLoaded, me }: TabProps) {
  const toast = useToast();
  // Farm-limited users must book every expense on one of their farms.
  const managerFarms = limitedFarms(me);
  const canAdd = can(me, 'expenses');
  const canDeleteAny = can(me, 'delete_expenses');
  const beginItems = useLatest();
  const beginList = useLatest();

  const [items, setItems] = useState<Item[]>([]);
  const [date, setDate] = useState(today());
  const [farm, setFarm] = useState(managerFarms?.[0] ?? '');
  const [category, setCategory] = useState('');
  const [item, setItem] = useState('');
  const [amount, setAmount] = useState('');
  const [busy, setBusy] = useState(false);
  const [addingItem, setAddingItem] = useState(false);

  const [month, setMonth] = useState(thisMonth());
  const [expenses, setExpenses] = useState<Expense[] | null>(null);

  const loadItems = useCallback(() => {
    const isCurrent = beginItems();
    api.items().then((rows) => isCurrent() && setItems(rows)).catch(ignore);
  }, [beginItems]);

  const loadList = useCallback(() => {
    const isCurrent = beginList();
    const [from, to] = monthRange(month);
    api.expenses(from, to)
      .then((rows) => {
        if (!isCurrent()) return;
        setExpenses(rows);
        onLoaded();
      })
      .catch(ignore);
  }, [beginList, month, onLoaded]);

  useEffect(loadItems, [loadItems, reloadKey]);
  useEffect(loadList, [loadList, reloadKey]);

  const categoryItems = items
    .filter((i) => i.category === category)
    .sort((a, b) => a.name.localeCompare(b.name));

  const pickItem = (value: string) => {
    if (value === NEW_ITEM) setAddingItem(true);
    else setItem(value);
  };

  const add = (e: FormEvent) => {
    e.preventDefault();
    const n = Number(amount);
    if (!date) return toast('Pick a date', true);
    if (managerFarms && !managerFarms.includes(farm)) return toast('Pick a farm', true);
    if (!category) return toast('Pick a category', true);
    if (amount.trim() === '' || !Number.isFinite(n) || n < 0) return toast('Enter a valid amount', true);
    setBusy(true);
    api.addExpense({ date, farm: farm || null, category, item: item || null, amount: n })
      .then(() => {
        toast('Expense added');
        setAmount('');
        loadList();
      })
      .catch(ignore)
      .finally(() => setBusy(false));
  };

  const remove = (x: Expense) => {
    if (!confirm(`Delete ${x.category} ${money(x.amount)} on ${shortDate(x.date)}?`)) return;
    api.removeExpense(x.id)
      .then(() => {
        toast('Expense deleted');
        loadList();
      })
      .catch(ignore);
  };

  const onItemSaved = (saved: Item) => {
    setItems((list) => [...list.filter((i) => i.id !== saved.id), saved]);
    setItem(saved.name);
    setAddingItem(false);
  };

  return (
    <>
      {canAdd && (
        <form className="card orange" onSubmit={add}>
          <h2>Add expense</h2>
          <div className="grid">
            <label>
              Date
              <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </label>
            {managerFarms ? (
              managerFarms.length === 1 ? (
                <label>
                  Farm
                  <span className="fixed">{managerFarms[0]}</span>
                </label>
              ) : (
                <label>
                  Farm
                  <select value={farm} required onChange={(e) => setFarm(e.target.value)}>
                    <option value="" disabled>Pick farm</option>
                    {managerFarms.map((f) => <option key={f}>{f}</option>)}
                  </select>
                </label>
              )
            ) : (
              <label>
                Farm (optional)
                <select value={farm} onChange={(e) => setFarm(e.target.value)}>
                  <option value="">No farm</option>
                  {FARMS.map((f) => <option key={f}>{f}</option>)}
                </select>
              </label>
            )}
            <label>
              Category
              <select
                value={category}
                required
                onChange={(e) => {
                  setCategory(e.target.value);
                  setItem('');
                }}
              >
                <option value="" disabled>Pick category</option>
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label>
              Item
              <select value={item} disabled={!category} onChange={(e) => pickItem(e.target.value)}>
                <option value="">{category ? 'No item' : 'Item (pick category first)'}</option>
                {categoryItems.map((i) => <option key={i.id} value={i.name}>{i.name}</option>)}
                <option value={NEW_ITEM}>+ Add new item…</option>
              </select>
            </label>
            <label>
              Amount (₹)
              <input
                type="number"
                inputMode="decimal"
                min="0"
                step="any"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
              />
            </label>
          </div>
          <button className="btn primary" disabled={busy}>Add expense</button>
        </form>
      )}

      <div className="row">
        <label className="grow">
          Month
          <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
        </label>
      </div>

      {expenses && (
        <div className="card orange">
          {expenses.length === 0 ? (
            <div className="empty">No expenses this month.</div>
          ) : (
            <>
              {expenses.map((x) => (
                <div className="exp-item" key={x.id}>
                  <div>
                    <div>{x.category}{x.item ? ` · ${x.item}` : ''}</div>
                    <div className="muted">{shortDate(x.date)}{x.farm ? ` · ${x.farm}` : ''}</div>
                  </div>
                  <div className="row" style={{ margin: 0, flexWrap: 'nowrap' }}>
                    <strong>{money(x.amount)}</strong>
                    {(canDeleteAny || (canAdd && x.created_by === me.id)) && (
                      <button className="btn small danger" onClick={() => remove(x)}>Delete</button>
                    )}
                  </div>
                </div>
              ))}
              <div className="exp-item">
                <strong>Month total</strong>
                <strong>{money(sum(expenses, (x) => x.amount))}</strong>
              </div>
            </>
          )}
        </div>
      )}

      {addingItem && (
        <NewItemModal category={category} onSaved={onItemSaved} onClose={() => setAddingItem(false)} />
      )}
    </>
  );
}

interface ModalProps {
  category: string;
  onSaved: (item: Item) => void;
  onClose: () => void;
}

function NewItemModal({ category, onSaved, onClose }: ModalProps) {
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);

  const save = () => {
    if (!name.trim() || busy) return;
    setBusy(true);
    api.addItem(category, name.trim())
      .then(onSaved)
      .catch(ignore)
      .finally(() => setBusy(false));
  };

  return (
    <Modal title="New item" onClose={onClose}>
      <p className="muted">Category: {category}</p>
      <input
        autoFocus
        placeholder="Item name"
        value={name}
        onChange={(e) => setName(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            save();
          }
        }}
      />
      <div className="row end">
        <button className="btn" onClick={onClose}>Cancel</button>
        <button className="btn primary" onClick={save} disabled={!name.trim() || busy}>Save item</button>
      </div>
    </Modal>
  );
}
