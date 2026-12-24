import { useEffect, useRef, useState } from 'react';
import { useStore } from '../store.jsx';
import { go } from '../router.jsx';
import Summary from '../components/Summary.jsx';
import { Grip, useUndo } from '../components/TaskParts.jsx';
import Activity from '../components/Activity.jsx';
import { Button, Page } from '../ui.jsx';
import * as G from '../lib/goals.js';
import { endDay } from '../lib/actions.js';
import { addDays, formatDayLong } from '../lib/time.js';

function Name({ task, day }) {
  const { act } = useStore();
  const [value, setValue] = useState(task.name);
  const timer = useRef(null);
  const save = (v) => { clearTimeout(timer.current); if (v.trim() && v.trim() !== task.name) act(() => G.savePlan(day, { [task.id]: v })); };
  return <input className="task-name" aria-label="Task name" value={value}
    onChange={(e) => { const v = e.target.value; setValue(v); clearTimeout(timer.current); timer.current = setTimeout(() => save(v), 400); }}
    onKeyDown={(e) => e.key === 'Enter' && save(value)}
    onBlur={() => (value.trim() ? save(value) : setValue(task.name))} />;
}

// closing = the working day being finished: its report sits above tomorrow's plan.
export default function Plan({ day: target, closing }) {
  const { data, derived, today, act, setLastCycle } = useStore();
  const day = closing ? (closing < today ? today : addDays(today, 1)) : target;
  const key = `stt-draft-${day}`;
  const [next, setNext] = useState(() => { try { return localStorage.getItem(key) || ''; } catch { return ''; } });
  const [busy, setBusy] = useState(false);
  const [run, undoBar] = useUndo();
  const type = (v) => { setNext(v); try { localStorage.setItem(key, v); } catch { /* optional */ } };
  useEffect(() => { act(() => G.preparePlan(day)); }, [day]); // eslint-disable-line react-hooks/exhaustive-deps
  const add = async () => { const v = next.trim(); if (v && (await act(() => G.savePlan(day, {}, [v]))).ok) type(''); };
  const finish = async () => {
    setBusy(true);
    if (next.trim()) await add();
    if (closing) {
      const res = await act(() => endDay(closing, day));
      if (res.ok) { setLastCycle(res.res.completedCycleId ? { dayKey: closing, cycleId: res.res.completedCycleId } : null); go(''); }
    } else go('');
    setBusy(false);
  };
  const rows = G.planRows(data.tasks, data.goals, day);
  const sessions = closing ? derived.sessionsByDay.get(closing) || [] : [];
  return (
    <Page title={closing ? 'End for the Day' : 'Plan'} subtitle={formatDayLong(closing || day)} back={{ to: '', label: 'Home' }}>
      {closing && <>
        <Summary dayKey={closing} />
        <details className="detail"><summary>View Detailed Activity</summary>
          <Activity dayKey={closing} sessions={sessions} showAll />
        </details>
      </>}
      <h2 className="section-title">Plan for {formatDayLong(day)}</h2>
      <ul className="rows">
        {rows.map((t) => (
          <li className="row task plan-row" key={t.id} data-id={t.id}>
            <Grip id={t.id} ids={rows.map((x) => x.id)} onOrder={(o) => act(() => G.reorder(o))} />
            <Name task={t} day={day} />
            <span className="sub">{t.goalId ? (data.goals.find((g) => g.id === t.goalId)?.recurring ? 'Recurring' : 'Goal') : t.added ? 'Added' : 'Unfinished'}</span>
            <Button variant="quiet" onClick={() => run('Removed', () => G.removeTask(t.id, day))}>Remove</Button>
          </li>
        ))}
      </ul>
      {undoBar}
      <div className="add"><input aria-label="Independent task" placeholder="Add a task" value={next} onChange={(e) => type(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} /><Button onClick={add}>Add</Button></div>
      <div className="actions"><Button variant="primary" disabled={busy} onClick={finish}>{closing ? 'Finish for Today' : 'Done'}</Button></div>
    </Page>
  );
}
