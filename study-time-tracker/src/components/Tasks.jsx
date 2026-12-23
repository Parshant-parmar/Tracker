import { useState } from 'react';
import { useStore } from '../store.jsx';
import { Button, Confirm } from '../ui.jsx';
import { Link } from '../router.jsx';
import { startSession } from '../lib/actions.js';
import * as G from '../lib/goals.js';

export function TodayTasks({ canStart }) {
  const { data, today, act } = useStore();
  const [name, setName] = useState('');
  const [edit, setEdit] = useState(null);
  const [del, setDel] = useState(null);
  const save = async (e) => {
    e.preventDefault();
    const res = await act(() => (edit ? G.renameTask(edit.id, edit.name) : G.addTask(name)));
    if (res.ok) { setEdit(null); setName(''); }
  };
  const list = G.activeTasks(data.tasks, today);
  return (
    <section className="tasks" aria-labelledby="tasks-h">
      <h2 id="tasks-h" className="section-title">Today’s Tasks</h2>
      <ul className="rows">
        {list.map((t) => (
          <li className="row task" key={t.id}>
            {edit?.id === t.id ? (
              <form onSubmit={save}><input aria-label="Task name" autoFocus value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /><Button type="submit" variant="quiet">Save</Button></form>
            ) : (<>
              <label><input type="checkbox" checked={false} onChange={() => act(() => G.setTask(t.id, 'done'), { ok: 'Task completed.' })} /> <span>{t.name}{t.goalId && <span className="sub">{data.goals.find((g) => g.id === t.goalId)?.name}</span>}</span></label>
              <span className="row-actions">
                <Button variant="quiet" disabled={!canStart} onClick={() => act(() => startSession(t.id), { ok: 'Session started.' })}>Start</Button>
                <Button variant="quiet" onClick={() => setEdit({ id: t.id, name: t.name })}>Edit</Button>
                {t.goalId ? <Button variant="quiet" onClick={() => act(() => G.setTask(t.id, 'skipped'))}>Skip</Button>
                  : <Button variant="quiet" onClick={() => setDel(t)}>Delete</Button>}
              </span>
            </>)}
          </li>
        ))}
      </ul>
      {!list.length && <p className="empty">Nothing left for today.</p>}
      <form className="add" onSubmit={(e) => { setEdit(null); save(e); }}><input aria-label="New task" placeholder="Add a task" value={name} onChange={(e) => setName(e.target.value)} /><Button type="submit">Add</Button></form>
      {del && <Confirm title="Delete this task?" danger confirmLabel="Delete" onCancel={() => setDel(null)} onConfirm={async () => { await act(() => G.deleteTask(del.id)); setDel(null); }}><p>{del.name}</p></Confirm>}
    </section>
  );
}

export function DayTasks({ dayKey }) {
  const { data, today } = useStore();
  const tasks = G.tasksOn(data.tasks, dayKey, today);
  const won = data.goals.filter((g) => g.status === 'completed' && g.completedKey === dayKey);
  return (<>
    {[['done', 'Completed tasks'], ['open', 'Unfinished tasks'], ['skipped', 'Skipped tasks']].map(([s, title]) => {
      const list = tasks.filter((t) => t.status === s);
      return !!list.length && <section key={s}><h2 className="section-title">{title}</h2><ul className="rows">{list.map((t) => <li className="row" key={t.id}>{t.name}</li>)}</ul></section>;
    })}
    {!!won.length && <section><h2 className="section-title">Goals achieved</h2><ul className="rows">{won.map((g) => <li key={g.id}><Link className="row" to={`achievements/${g.id}`}>{g.name}</Link></li>)}</ul></section>}
  </>);
}
