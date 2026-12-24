import { useRef, useState } from 'react';
import { useStore } from '../store.jsx';
import { Button } from '../ui.jsx';
import { go } from '../router.jsx';
import * as G from '../lib/goals.js';
import AddTask from './AddTask.jsx';
import { Grip, Menu, useUndo } from './TaskParts.jsx';

// What to accomplish. Nothing here reads or changes the study session.
export function TodayTasks() {
  const { data, today, act } = useStore();
  const [edit, setEdit] = useState(null);
  const saving = useRef(false);
  const [run, undoBar] = useUndo();
  const rename = async (e) => {
    e.preventDefault();
    if (saving.current || !edit) return;
    if (!edit.name.trim()) { setEdit(null); return; }
    saving.current = true;
    if ((await act(() => G.renameTask(edit.id, edit.name))).ok) setEdit(null);
    saving.current = false;
  };
  const list = G.activeTasks(data.tasks, today);
  const ids = list.map((t) => t.id);
  return (
    <section className="tasks" aria-labelledby="tasks-h">
      <AddTask title="Today’s Tasks" headingId="tasks-h" onAdd={(name) => act(() => G.addTask(name), { inline: true })} />
      {data.goals.some((g) => g.status === 'active' && !data.tasks.some((t) => t.id === `${g.id}:${today}`)) && <p className="prepare"><Button onClick={() => go(`plan/${today}`)}>Prepare Today</Button></p>}
      <ul className="rows">
        {list.map((t) => (
          <li className="row task" key={t.id} data-id={t.id}>
            <Grip id={t.id} ids={ids} onOrder={(o) => act(() => G.reorder(o))} />
            <input type="checkbox" aria-label={`Complete ${t.name}`} checked={false} onChange={() => run('Completed', () => G.setTask(t.id, 'done'))} />
            {edit?.id === t.id
              ? <form className="task-name" onSubmit={rename}><input aria-label="Task name" autoFocus value={edit.name} onBlur={rename} onKeyDown={(e) => e.key === 'Escape' && setEdit(null)} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></form>
              : <span className="task-name">{t.name}</span>}
            <Menu label={`More actions for ${t.name}`}>
              <Button variant="quiet" onClick={() => setEdit({ id: t.id, name: t.name })}>Edit</Button>
              {t.goalId && <Button variant="quiet" onClick={() => run('Skipped', () => G.setTask(t.id, 'skipped'))}>Skip</Button>}
              <Button variant="quiet" onClick={() => run('Removed', () => G.removeTask(t.id, today))}>Remove</Button>
            </Menu>
          </li>
        ))}
      </ul>
      {!list.length && <p className="empty">{G.tasksOn(data.tasks, today, today).some((t) => t.status === 'done') ? 'All tasks completed.' : 'Add a task to plan your day.'}</p>}
      {undoBar}
    </section>
  );
}
