import { useState } from 'react';
import { useStore } from '../store.jsx';
import { go } from '../router.jsx';
import { Button, Confirm, Field, Modal, Page } from '../ui.jsx';
import * as G from '../lib/goals.js';
import { formatDayLong, formatDuration } from '../lib/time.js';

const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;
const TITLES = { active: 'Goals', future: 'Future Plans', completed: 'Achievements' };

function Report({ goal }) {
  const { data } = useStore();
  const x = G.goalReport(goal, data.sessions);
  return (<div className="report">
    <p><strong>{goal.name}</strong></p>
    <p>Started: {formatDayLong(goal.startKey)}<br />Completed: {formatDayLong(goal.completedKey)}<br />Total journey: {days(x.journey)}<br />Active study days: {x.activeDays}<br />Total effort: {formatDuration(x.total)}</p>
    <p>{x.left > 0 ? `Completed ${days(x.left)} ahead of schedule.` : x.left < 0 ? `Completed ${days(-x.left)} late.` : 'Completed on time.'}</p>
  </div>);
}

export default function Goals({ view, id }) {
  const { data, act } = useStore();
  const [form, setForm] = useState(null); // goal being added/edited
  const [ask, setAsk] = useState(null); // {goal, kind}
  const [won, setWon] = useState(null);
  const [busy, setBusy] = useState(false);
  const list = data.goals.filter((g) => g.status === view);
  const open = view === 'completed' && list.find((g) => g.id === id);
  const full = form && form.as !== 'future';

  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    if ((await act(() => G.saveGoal(form, form.as))).ok) setForm(null);
    setBusy(false);
  };
  const confirm = async () => {
    setBusy(true);
    const { goal, kind } = ask;
    const res = await act(() => (kind === 'delete' ? G.removeGoal(goal.id) : G.endGoal(goal.id, kind)));
    setBusy(false); setAsk(null);
    if (res.ok && kind === 'completed') setWon(res.res);
  };
  const input = (key, label, props) => <Field label={label}>{(fid) => <input id={fid} value={form[key] || ''} onChange={(e) => setForm({ ...form, [key]: e.target.value })} {...props} />}</Field>;

  return (
    <Page title={TITLES[view]}>
      {view !== 'completed' && <Button onClick={() => setForm(view === 'future' ? { as: 'future' } : { as: 'active' })}>{view === 'future' ? 'Add plan' : 'New goal'}</Button>}
      {!list.length && <p className="empty">Nothing here yet.</p>}
      <ul className="rows">
        {list.map((g) => {
          const x = view !== 'future' && G.goalReport(g, data.sessions);
          return (
            <li className="row task" key={g.id}>
              <span><strong>{g.name}</strong>
                {view === 'active' && <span className="muted"><br />{formatDayLong(g.deadline)} · {x.left < 0 ? `${days(-x.left)} overdue` : x.left ? `${days(x.left)} left` : 'Due today'} · {formatDuration(x.total)} studied</span>}
                {view === 'completed' && <span className="muted"><br />{formatDayLong(g.completedKey)} · {formatDuration(x.total)}</span>}
                {view === 'future' && g.description && <span className="muted"><br />{g.description}</span>}
              </span>
              <span className="row-actions">
                {view === 'active' && <>
                  <Button variant="primary" onClick={() => setAsk({ goal: g, kind: 'completed' })}>Finish Goal</Button>
                  <Button variant="quiet" onClick={() => setForm(g)}>Edit</Button>
                  <Button variant="quiet" onClick={() => setAsk({ goal: g, kind: 'archived' })}>Archive</Button>
                </>}
                {view === 'future' && <>
                  <Button variant="quiet" onClick={() => setForm({ ...g, as: 'active' })}>Make goal</Button>
                  <Button variant="quiet" onClick={() => setForm(g)}>Edit</Button>
                </>}
                {view === 'completed' && <Button variant="quiet" onClick={() => go(`achievements/${g.id}`)}>Report</Button>}
                {view !== 'active' && <Button variant="quiet" onClick={() => setAsk({ goal: g, kind: 'delete' })}>Delete</Button>}
              </span>
            </li>
          );
        })}
      </ul>
      {form && (
        <Modal title={full ? 'Goal' : 'Future plan'} onClose={() => setForm(null)}>
          <form onSubmit={submit}>
            {input('name', 'Name', { required: true })}
            {full && input('taskName', 'Daily task name', { required: true })}
            {full && input('deadline', 'Deadline', { type: 'date', required: true })}
            {input('description', 'Description (optional)')}
            <div className="modal-actions"><Button onClick={() => setForm(null)}>Cancel</Button><Button type="submit" variant="primary" disabled={busy}>Save</Button></div>
          </form>
        </Modal>
      )}
      {ask && <Confirm title={{ completed: 'Finish this goal?', archived: 'Archive this goal?', delete: 'Delete this?' }[ask.kind]} confirmLabel="Confirm" busy={busy} onCancel={() => setAsk(null)} onConfirm={confirm}><p>{ask.goal.name}. Study sessions are kept.</p></Confirm>}
      {won && <Modal title="Goal Achieved!" onClose={() => setWon(null)} actions={<Button variant="primary" onClick={() => setWon(null)}>Done</Button>}>
        <div className="party" aria-hidden="true"><span>🎉</span><span>🏆</span><span>🎊</span></div><Report goal={won} />
      </Modal>}
      {open && <Modal title="Achievement" onClose={() => go('achievements')} actions={<Button variant="primary" onClick={() => go('achievements')}>Close</Button>}><Report goal={open} /></Modal>}
    </Page>
  );
}
