import { useState } from 'react';
import { useStore } from '../store.jsx';
import { Button, Confirm } from '../ui.jsx';
import { go } from '../router.jsx';
import { startSession, endSession } from '../lib/actions.js';
import * as G from '../lib/goals.js';

export function TodayTasks({ canStart }) {
  const { data, derived, today, act } = useStore();
  const [name, setName] = useState('');
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);
  const [adding, setAdding] = useState(false);
  const [undo, setUndo] = useState(null);
  const [next, setNext] = useState(null); // task waiting for the current session to finish
  const { active, examToday } = derived;
  const start = (id) => act(() => startSession(id), { ok: 'Session started.' });
  const [busy, setBusy] = useState(false);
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
  return (
    <section className="tasks" aria-labelledby="tasks-h">
      <div className="tasks-head"><h2 id="tasks-h" className="section-title">Today’s Tasks</h2><Button variant="quiet" onClick={() => setAdding(true)}>+ Add Task</Button></div>
      {data.goals.some((g) => g.status === 'active' && !data.tasks.some((t) => t.id === `${g.id}:${today}`)) && <p className="prepare"><Button onClick={() => go(`plan/${today}`)}>Prepare Today</Button></p>}
      {adding && <form className="add" onSubmit={(e) => { setEdit(null); save(e); }} onKeyDown={(e) => e.key === 'Escape' && close()}><input autoFocus aria-label="New task" value={name} onChange={(e) => setName(e.target.value)} /><Button type="submit" disabled={busy || !name.trim()}>Save</Button><Button variant="quiet" onClick={close}>Cancel</Button></form>}
      <ul className="rows">
        {list.map((t) => (
          <li className={`row task${active?.taskId === t.id ? ' current' : ''}`} key={t.id} aria-current={active?.taskId === t.id || undefined}>
            {edit?.id === t.id ? (
              <form onSubmit={save}><input aria-label="Task name" autoFocus value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /><Button type="submit" variant="quiet">Save</Button></form>
            ) : (<>
              <label><input type="checkbox" checked={false} onChange={async () => { if ((await act(() => G.setTask(t.id, 'done'))).ok) setUndo(t); }} /> <span>{t.name}{t.goalId && <span className="sub">{data.goals.find((g) => g.id === t.goalId)?.name}</span>}</span></label>
              <span className="row-actions">
                {active?.taskId !== t.id && <Button variant="quiet" disabled={active ? examToday : !canStart} onClick={() => (active ? setNext(t) : start(t.id))}>Start</Button>}
                <Button variant="quiet" onClick={() => setEdit({ id: t.id, name: t.name })}>Edit</Button>
                {t.goalId ? <Button variant="quiet" onClick={() => act(() => G.setTask(t.id, 'skipped'))}>Skip</Button>
                  : <Button variant="quiet" onClick={() => setDel(t)}>Delete</Button>}
              </span>
            </>)}
          </li>
        ))}
      </ul>
      {!list.length && <p className="empty">{G.tasksOn(data.tasks, today, today).some((t) => t.status === 'done') ? 'All tasks completed.' : 'Add a task to plan your day.'}</p>}
      {undo && <p className="undo" role="status">Completed “{undo.name}” <Button variant="quiet" onClick={async () => { await act(() => G.editTask(undo.id, today, undo.name, 'open')); setUndo(null); }}>Undo</Button></p>}
      {next && <Confirm title="Finish the current session?" confirmLabel="Finish and start" busy={busy} onCancel={() => setNext(null)} onConfirm={async () => { setBusy(true); if ((await act(() => endSession(active.id))).ok) await start(next.id); setBusy(false); setNext(null); }}><p>Its study time will be saved, then “{next.name}” will start.</p></Confirm>}
      {del && <Confirm title="Delete this task?" danger confirmLabel="Delete" onCancel={() => setDel(null)} onConfirm={async () => { await act(() => G.deleteTask(del.id)); setDel(null); }}><p>{del.name}</p></Confirm>}
    </section>
  );
}
