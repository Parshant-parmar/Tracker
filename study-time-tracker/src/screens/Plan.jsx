import { useState } from 'react';
import { useStore } from '../store.jsx';
import { go } from '../router.jsx';
import { Button, Page } from '../ui.jsx';
import { deleteTask, planRows, savePlan } from '../lib/goals.js';
import { formatDayLong } from '../lib/time.js';

export default function Plan({ day }) {
  const { data, today, act } = useStore();
  const [names, setNames] = useState({});
  const [added, setAdded] = useState([]);
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const isToday = day === today;
  const rows = planRows(data.tasks, data.goals, day);
  const add = () => { if (next.trim()) { setAdded([...added, next.trim()]); setNext(''); } };
  const save = async (e) => {
    e.preventDefault(); setBusy(true);
    const res = await act(() => savePlan(day, names, [...added, next]), { ok: 'Plan saved.' });
    setBusy(false);
    if (res.ok) go('');
  };
  return (
    <Page title={isToday ? 'Prepare Today' : 'Plan Tomorrow'} subtitle={formatDayLong(day)} back={{ to: '', label: 'Home' }}>
      <form onSubmit={save}>
        <ul className="rows">
          {rows.map((t) => (
            <li className="row task" key={t.id}>
              <label className="field">{t.goalId ? data.goals.find((g) => g.id === t.goalId)?.name : 'Independent task'}
                <input required value={names[t.id] ?? t.name} onChange={(e) => setNames({ ...names, [t.id]: e.target.value })} /></label>
              {t.added && <Button variant="quiet" onClick={() => { const { [t.id]: _, ...rest } = names; setNames(rest); act(() => deleteTask(t.id)); }}>Remove</Button>}
            </li>
          ))}
          {added.map((n, i) => <li className="row task" key={i}><span>{n}</span><Button variant="quiet" onClick={() => setAdded(added.filter((_, j) => j !== i))}>Remove</Button></li>)}
        </ul>
        <div className="add"><input aria-label="Independent task" placeholder="Add an independent task" value={next} onChange={(e) => setNext(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} /><Button onClick={add}>Add</Button></div>
        <div className="actions"><Button type="submit" variant="primary" disabled={busy}>{isToday ? 'Save today’s plan' : 'Finish for Today'}</Button></div>
      </form>
    </Page>
  );
}
