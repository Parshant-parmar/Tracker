import { useState } from 'react';
import { useStore } from '../store.jsx';
import { Link } from '../router.jsx';
import { Button, Confirm } from '../ui.jsx';
import * as G from '../lib/goals.js';
import { deleteSession } from '../lib/actions.js';
import { dayTotals, hiddenNote } from '../lib/logic.js';
import { formatDuration, formatTime, formatDayLong } from '../lib/time.js';
import AddTask from './AddTask.jsx';
import SessionRow from './SessionRow.jsx';
import SessionForm from './SessionForm.jsx';
import ReduceTimeDialog from './ReduceTimeDialog.jsx';

const STATUS = { done: ['✓', 'Completed'], open: ['○', 'Unfinished'], skipped: ['–', 'Skipped'] };

function TaskLine({ task, dayKey, kind, editing, onDelete }) {
  const { act } = useStore();
  const [mark, label] = STATUS[task.status];
  const rename = async (e) => {
    const input = e.target, value = input.value.trim();
    if (!value || value === task.name || !(await act(() => G.editTask(task.id, dayKey, value))).ok) input.value = task.name;
  };
  return (
    <li className={`line task-line is-${task.status}`}>
      <span className="mark" role="img" aria-label={label}>{mark}</span>
      {editing ? (<>
        <input key={task.name} className="line-main" aria-label={`Task name: ${task.name}`} defaultValue={task.name} onBlur={rename} onKeyDown={(e) => e.key === 'Enter' && e.target.blur()} />
        <span className="row-actions">
          <select aria-label={`Status of ${task.name}`} value={task.status} onChange={(e) => act(() => G.editTask(task.id, dayKey, task.name, e.target.value))}>
            {Object.entries(STATUS).map(([v, [, text]]) => <option key={v} value={v}>{text}</option>)}
          </select>
          <Button variant="quiet" onClick={() => onDelete(task)} aria-label={`Delete task ${task.name}`}>Delete</Button>
        </span>
      </>) : (<>
        <span className="line-main">{task.name}{kind && <span className="kind">{kind}</span>}</span>
        {task.status === 'skipped' && <span className="muted">Skipped</span>}
      </>)}
    </li>
  );
}

// The day report used by History, Modify and End for the Day: two independent sections.
// reveal comes from the shared visibility rule (or the End for the Day report itself).
export default function Activity({ dayKey, reveal, editing }) {
  const { data, derived, today, act } = useStore();
  const [form, setForm] = useState(null);
  const [del, setDel] = useState(null); // {task} or {session}
  const [reduce, setReduce] = useState(null);
  const [busy, setBusy] = useState(false);
  const tasks = G.tasksOn(data.tasks, dayKey, today).sort(G.byOrder);
  const sessions = reveal ? (derived.sessionsByDay.get(dayKey) || []).filter((s) => s.status === 'completed') : [];
  const kindOf = (t) => { const g = t.goalId && data.goals.find((x) => x.id === t.goalId); return t.goalId ? (g?.recurring ? 'Recurring' : g?.name || 'Goal') : ''; };
  const won = data.goals.filter((g) => g.status === 'completed' && g.completedKey === dayKey);
  const tracked = derived.daysMap.has(dayKey);
  const confirm = async () => {
    setBusy(true);
    const res = await act(() => (del.task ? G.deleteOccurrence(del.task.id, dayKey) : deleteSession(del.session.id)));
    setBusy(false);
    if (res.ok) setDel(null);
  };

  return (<>
    <section className="report-block" aria-label="Tasks">
      {editing
        ? <AddTask title="Tasks" onAdd={(name) => act(() => G.addTaskOn(dayKey, name), { inline: true })} />
        : <div className="section-head"><h2 className="section-title">Tasks</h2></div>}
      {tasks.length
        ? <ul className="lines">{tasks.map((t) => <TaskLine key={t.id} task={t} dayKey={dayKey} kind={kindOf(t)} editing={editing} onDelete={(task) => setDel({ task })} />)}</ul>
        : <p className="empty">No tasks on this day.</p>}
      {won.length > 0 && <p className="hint">Goals achieved: {won.map((g) => <Link key={g.id} to={`achievements/${g.id}`}>{g.name} </Link>)}</p>}
    </section>

    <section className="report-block" aria-label="Study sessions">
      <div className="section-head">
        <h2 className="section-title">Study Sessions</h2>
        {editing && reveal && <Button variant="quiet" onClick={() => setForm({})}>+ Add Session</Button>}
      </div>
      {!reveal ? <p className="empty">{hiddenNote(dayKey, today)}</p>
        : !sessions.length ? <p className="empty">{tracked ? 'No study sessions on this day.' : 'Nothing was recorded for this date.'}</p>
          : <>
            <ul className="lines">{sessions.map((s) => <SessionRow key={s.id} session={s} editing={editing} onEdit={(x) => setForm({ session: x })} onDelete={(session) => setDel({ session })} onReduce={setReduce} />)}</ul>
            <p className="line total"><span className="line-main">Total</span><span className="num">{formatDuration(dayTotals(sessions).total)}</span></p>
          </>}
    </section>

    {reveal && form && <SessionForm session={form.session} defaultDate={dayKey} onClose={() => setForm(null)} />}
    {reveal && reduce && <ReduceTimeDialog session={reduce.session} mode={reduce.mode} onClose={() => setReduce(null)} />}
    {del && (
      <Confirm title={del.task ? 'Delete this task?' : 'Delete this session?'} danger confirmLabel="Delete" busy={busy} onCancel={() => setDel(null)} onConfirm={confirm}>
        {del.task ? <p>{del.task.name}. {!del.task.goalId && del.task.status === 'open' && dayKey === today ? 'It won’t carry forward again.' : 'Only this day’s entry is removed.'} Study sessions are not affected.</p> : (<>
          <p>{formatTime(del.session.startDateTime)} – {formatTime(del.session.endDateTime)} on {formatDayLong(del.session.dayKey)}</p>
          <p>Tasks are not affected. This can’t be undone unless restored from backup.</p>
        </>)}
      </Confirm>
    )}
  </>);
}
