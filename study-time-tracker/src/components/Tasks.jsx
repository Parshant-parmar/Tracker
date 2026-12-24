import { useState } from 'react';
import { useStore } from '../store.jsx';
import { Button, Confirm } from '../ui.jsx';
import { go } from '../router.jsx';
import { startSession, endSession } from '../lib/actions.js';
import * as G from '../lib/goals.js';
import { Grip, Menu, useUndo } from './TaskParts.jsx';

export function TodayTasks({ canStart }) {
  const { data, derived, today, act } = useStore();
  const [name, setName] = useState('');
  const [edit, setEdit] = useState(null);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [next, setNext] = useState(null); // task waiting for the current session to finish
  const [run, undoBar] = useUndo();
  const { active, examToday } = derived;
  const start = (id) => act(() => startSession(id), { ok: 'Session started.' });
  const close = () => { setAdding(false); setName(''); };
  const save = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    const res = await act(() => (edit ? G.renameTask(edit.id, edit.name) : G.addTask(name)));
    setBusy(false);
    if (res.ok) { if (edit) setEdit(null); else close(); }
  };
  const list = G.activeTasks(data.tasks, today);
  const ids = list.map((t) => t.id);
  return (
    <section className="tasks" aria-labelledby="tasks-h">
      <div className="tasks-head"><h2 id="tasks-h" className="section-title">Today’s Tasks</h2><Button variant="quiet" onClick={() => setAdding(true)}>+ Add Task</Button></div>
      {data.goals.some((g) => g.status === 'active' && !data.tasks.some((t) => t.id === `${g.id}:${today}`)) && <p className="prepare"><Button onClick={() => go(`plan/${today}`)}>Prepare Today</Button></p>}
      {adding && <form className="add" onSubmit={(e) => { setEdit(null); save(e); }} onKeyDown={(e) => e.key === 'Escape' && close()}><input autoFocus aria-label="New task" value={name} onChange={(e) => setName(e.target.value)} /><Button type="submit" disabled={busy || !name.trim()}>Add</Button><Button variant="quiet" onClick={close}>Cancel</Button></form>}
      <ul className="rows">
        {list.map((t) => {
          const current = active?.taskId === t.id;
          return (
            <li className={`row task${current ? ' current' : ''}`} key={t.id} data-id={t.id} aria-current={current || undefined}>
              <Grip id={t.id} ids={ids} onOrder={(o) => act(() => G.reorder(o))} />
              <input type="checkbox" aria-label={`Complete ${t.name}`} checked={false} onChange={() => run('Completed', () => G.setTask(t.id, 'done', { stop: true }))} />
              {edit?.id === t.id
                ? <form className="task-name" onSubmit={save}><input aria-label="Task name" autoFocus value={edit.name} onBlur={save} onKeyDown={(e) => e.key === 'Escape' && setEdit(null)} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></form>
                : <span className="task-name">{t.name}{t.goalId && <span className="sub">{((g) => (g?.recurring ? 'Recurring' : g?.name))(data.goals.find((x) => x.id === t.goalId))}</span>}</span>}
              {current
                ? <span className="state">{active.pausedAt ? 'Paused' : 'Studying'}</span>
                : <Button variant="quiet" disabled={active ? examToday : !canStart} onClick={() => (active ? setNext(t) : start(t.id))}>Start</Button>}
              <Menu label={`More actions for ${t.name}`}>
                <Button variant="quiet" onClick={() => setEdit({ id: t.id, name: t.name })}>Edit</Button>
                {t.goalId ? <Button variant="quiet" onClick={() => run('Skipped', () => G.setTask(t.id, 'skipped', { stop: true }))}>Skip</Button>
                  : <Button variant="quiet" onClick={() => run('Removed', () => G.removeTask(t.id, today))}>Remove</Button>}
              </Menu>
            </li>
          );
        })}
      </ul>
      {!list.length && <p className="empty">{G.tasksOn(data.tasks, today, today).some((t) => t.status === 'done') ? 'All tasks completed.' : 'Add a task to plan your day.'}</p>}
      {undoBar}
      {next && <Confirm title="Finish the current session?" confirmLabel="Finish and start" busy={busy} onCancel={() => setNext(null)} onConfirm={async () => { setBusy(true); if ((await act(() => endSession(active.id))).ok) await start(next.id); setBusy(false); setNext(null); }}><p>Its study time will be saved, then “{next.name}” will start.</p></Confirm>}
    </section>
  );
}
