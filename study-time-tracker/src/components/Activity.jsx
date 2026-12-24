import { useState } from 'react';
import { useStore } from '../store.jsx';
import { Link } from '../router.jsx';
import { Button, Confirm } from '../ui.jsx';
import * as G from '../lib/goals.js';
import { duration } from '../lib/logic.js';
import { formatDuration, formatTime } from '../lib/time.js';

// One list for History, Modify and the day report.
export default function Activity({ dayKey, sessions, editing, onEdit, onDelete, onReduce, showAll }) {
  const { data, derived, today, act } = useStore();
  const reveal = showAll || derived.daysMap.get(dayKey)?.status === 'completed';
  const [name, setName] = useState('');
  const [del, setDel] = useState(null);
  const listed = G.tasksOn(data.tasks, dayKey, today);
  // Sessions can count under an unfinished earlier day; still show them under their task.
  const tasks = [...listed, ...data.tasks.filter((t) => !t.removed && !t.hidden?.includes(dayKey) && !listed.some((l) => l.id === t.id) && sessions.some((s) => s.taskId === t.id))];
  const items = tasks.map((t) => ({ t, list: sessions.filter((s) => s.taskId === t.id) }));
  const rest = sessions.filter((s) => !tasks.some((t) => t.id === s.taskId));
  if (rest.length) items.push({ list: rest });
  const goalName = (id) => ((g) => (g?.recurring ? 'Recurring' : g?.name))(data.goals.find((x) => x.id === id));
  const won = data.goals.filter((g) => g.status === 'completed' && g.completedKey === dayKey);
  return (<section aria-label="Activity">
    {!items.length && <p className="empty">No activity recorded.</p>}
    <ul className="rows">{items.map(({ t, list }) => (
      <li className="activity" key={t?.id || 'general'}>
        <div className="activity-head"><strong>{t ? t.name : 'General study'}</strong><span>{!reveal ? '' : list.length ? formatDuration(list.reduce((a, s) => a + (s.status === 'completed' ? duration(s) : 0), 0)) : 'No study time'}</span></div>
        {t && <span className="sub">{t.removed || (t.removedKey && dayKey >= t.removedKey) ? 'Removed' : t.status === 'done' ? 'Completed' : t.status === 'skipped' ? 'Skipped' : 'Unfinished'}{t.goalId && `, ${goalName(t.goalId)}`}</span>}
        {editing && t && <div className="row-actions">
          <Button variant="quiet" onClick={() => { const n = window.prompt('Task name', t.name); if (n !== null) act(() => G.editTask(t.id, dayKey, n)); }}>Rename</Button>
          <Button variant="quiet" onClick={() => act(() => G.editTask(t.id, dayKey, t.name, t.status === 'done' ? 'open' : 'done'))}>{t.status === 'done' ? 'Mark incomplete' : 'Mark complete'}</Button>
          <Button variant="quiet" onClick={() => setDel(t)}>Delete task</Button>
        </div>}
        {list.map((s) => <div className="activity-session" key={s.id}>
          <span>{formatTime(s.startDateTime)} to {s.status === 'active' ? 'now' : `${formatTime(s.endDateTime)}${reveal ? `, ${formatDuration(duration(s))}` : ''}`}</span>
          {editing && s.status === 'completed' && <span><Button variant="quiet" onClick={() => onEdit(s)}>Edit session</Button><Button variant="quiet" onClick={() => onReduce({ session: s, mode: s.excludedDuration ? 'edit' : 'add' })}>{s.excludedDuration ? 'Edit reduction' : 'Reduce time'}</Button><Button variant="quiet" onClick={() => onDelete(s)}>Delete session</Button></span>}
        </div>)}
      </li>))}</ul>
    {editing && <form className="add" onSubmit={async (e) => { e.preventDefault(); if ((await act(() => G.addTaskOn(dayKey, name))).ok) setName(''); }}><input aria-label="Missing task" placeholder="Missing completed task" value={name} onChange={(e) => setName(e.target.value)} /><Button type="submit">Add task</Button></form>}
    {!!won.length && <p>Goals achieved: {won.map((g) => <Link key={g.id} to={`achievements/${g.id}`}>{g.name} </Link>)}</p>}
    {del && <Confirm title="Delete this task?" danger confirmLabel="Delete" onCancel={() => setDel(null)} onConfirm={async () => { await act(() => G.deleteOccurrence(del.id, dayKey, { stop: derived.active?.taskId === del.id })); setDel(null); }}><p>{del.name}. Only this day’s entry is removed. Study sessions are kept.{derived.active?.taskId === del.id && ' The active session will be ended and saved.'}</p></Confirm>}
  </section>);
}
