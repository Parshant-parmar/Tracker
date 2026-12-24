import { useEffect, useState } from 'react';
import { useStore } from '../store.jsx';
import { go } from '../router.jsx';
import Activity from '../components/Activity.jsx';
import { Button, Page, Stat } from '../ui.jsx';
import * as G from '../lib/goals.js';
import { endDay } from '../lib/actions.js';
import { dayTotals } from '../lib/logic.js';
import { addDays, formatDayLong, formatDuration } from '../lib/time.js';

function Name({ task, day }) {
  const { act } = useStore();
  const [value, setValue] = useState(task.name);
  return <input aria-label="Task name" value={value} onChange={(e) => { setValue(e.target.value); if (e.target.value.trim()) act(() => G.savePlan(day, { [task.id]: e.target.value })); }} onBlur={() => !value.trim() && setValue(task.name)} />;
}

// closing = the working day being finished: its report sits above tomorrow's plan.
export default function Plan({ day: target, closing }) {
  const { data, derived, today, act, setLastCycle } = useStore();
  const day = closing ? (closing < today ? today : addDays(today, 1)) : target;
  const key = `stt-draft-${day}`;
  const [next, setNext] = useState(() => { try { return localStorage.getItem(key) || ''; } catch { return ''; } });
  const [busy, setBusy] = useState(false);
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
  const tasks = closing ? G.tasksOn(data.tasks, closing, today) : [];
  const count = (s) => tasks.filter((t) => t.status === s).length;
  return (
    <Page title={closing ? 'End for the Day' : 'Plan'} subtitle={formatDayLong(closing || day)} back={{ to: '', label: 'Home' }}>
      {closing && <>
        <dl className="stats">
          <Stat label="Total Study" value={formatDuration(dayTotals(sessions).total)} />
          <Stat label="Completed" value={count('done')} />
          <Stat label="Unfinished" value={count('open')} />
          <Stat label="Skipped" value={count('skipped')} />
        </dl>
        <Activity dayKey={closing} sessions={sessions} showAll />
      </>}
      <h2 className="section-title">Plan for {formatDayLong(day)}</h2>
      <ul className="rows">
        {rows.map((t, i) => (
          <li className="row task plan-row" key={t.id}>
            <Name task={t} day={day} />
            <span className="sub">{t.goalId ? 'Goal' : t.added ? 'Added' : 'Unfinished'}</span>
            <span className="row-actions">
              <Button variant="quiet" aria-label={`Move ${t.name} up`} disabled={!i} onClick={() => act(() => G.movePlanned(day, t.id, -1))}>↑</Button>
              <Button variant="quiet" aria-label={`Move ${t.name} down`} disabled={i === rows.length - 1} onClick={() => act(() => G.movePlanned(day, t.id, 1))}>↓</Button>
              <Button variant="quiet" onClick={() => act(() => G.removePlanned(t.id, day))}>Remove</Button>
            </span>
          </li>
        ))}
      </ul>
      <div className="add"><input aria-label="Independent task" placeholder="Add a task" value={next} onChange={(e) => type(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} /><Button onClick={add}>Add</Button></div>
      <div className="actions"><Button variant="primary" disabled={busy} onClick={finish}>{closing ? 'Finish for Today' : 'Done'}</Button></div>
    </Page>
  );
}
