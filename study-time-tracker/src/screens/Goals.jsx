import { useState } from 'react';
import { useStore } from '../store.jsx';
import { go } from '../router.jsx';
import { Button, Confirm, Field, Modal, Page } from '../ui.jsx';
import * as G from '../lib/goals.js';
import { formatDayLong, formatDuration } from '../lib/time.js';

const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;
const TITLES = { active: 'Goals', completed: 'Achievements' };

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
  const { data, derived, act } = useStore();
  const [form, setForm] = useState(null); // goal being added/edited
  const [ask, setAsk] = useState(null); // {goal, kind}
  const [won, setWon] = useState(null);
  const [busy, setBusy] = useState(false);
  const list = data.goals.filter((g) => g.status === view || (view === 'active' && g.status === 'future'));
  const open = view === 'completed' && list.find((g) => g.id === id);

  const submit = async (e) => {
    e.preventDefault(); setBusy(true);
    if ((await act(() => G.saveGoal(form, 'active'))).ok) setForm(null);
    setBusy(false);
  };
  const confirm = async () => {
    setBusy(true);
    const { goal, kind } = ask;
    const res = await act(() => (kind === 'delete' ? G.removeGoal(goal.id) : G.endGoal(goal.id, kind, { stop: derived.active?.goalId === goal.id })));
    setBusy(false); setAsk(null);
    if (res.ok && kind === 'completed') setWon(res.res);
  };
  const input = (key, label, props) => <Field label={label}>{(fid) => <input id={fid} value={form[key] || ''} onChange={(e) => setForm({ ...form, [key]: e.target.value })} {...props} />}</Field>;

  return (
    <Page title={TITLES[view]} actions={view === 'active' && <Button variant="primary" onClick={() => setForm({})}>+ New</Button>}>
      {!list.length && <p className="empty">{view === 'active' ? 'No goals yet.' : 'No achievements yet.'}</p>}
      {list.length > 0 && <ul className="rows">
        {list.map((g) => {
          const planned = g.status === 'future';
          const x = !planned && G.goalReport(g.recurring ? { ...g, deadline: g.startKey } : g, data.sessions);
          return (
            <li className="row goal" key={g.id}>
              <div>
                <strong>{g.name}</strong>
                {g.recurring && <span className="sub">Recurring daily · since {formatDayLong(g.startKey)} · {formatDuration(x.total)} studied</span>}
                {view === 'active' && !planned && !g.recurring && <span className="sub">Deadline: {formatDayLong(g.deadline)}<br />{x.left < 0 ? `${days(-x.left)} overdue` : x.left ? `${days(x.left)} remaining` : 'Due today'} · {formatDuration(x.total)} studied</span>}
                {planned && <span className="sub">No deadline yet{g.description ? ` · ${g.description}` : ''}</span>}
                {view === 'completed' && <span className="sub">{formatDayLong(g.completedKey)} · {formatDuration(x.total)}</span>}
              </div>
              <div className="goal-actions">
                {view === 'completed' ? <Button onClick={() => go(`achievements/${g.id}`)}>Report</Button>
                  : planned ? <Button onClick={() => setForm(g)}>Add deadline</Button>
                  : !g.recurring && <Button onClick={() => setAsk({ goal: g, kind: 'completed' })}>Finish Goal</Button>}
                <details className="menu" onClick={(e) => { if (e.target.closest('button')) e.currentTarget.open = false; }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false; }}>
                  <summary aria-label={`More actions for ${g.name}`}>⋯</summary>
                  <div>
                    {view === 'active' && !planned && <><Button variant="quiet" onClick={() => setForm(g)}>Edit</Button><Button variant="quiet" onClick={() => setAsk({ goal: g, kind: 'archived' })}>Archive</Button></>}
                    {(planned || view === 'completed') && <Button variant="quiet" onClick={() => setAsk({ goal: g, kind: 'delete' })}>Delete</Button>}
                  </div>
                </details>
              </div>
            </li>
          );
        })}
      </ul>}
      {form && (
        <Modal title={form.recurring ? 'Recurring task' : 'Goal'} onClose={() => setForm(null)}>
          <form onSubmit={submit}>
            {!form.id && <div className="row-actions" role="group" aria-label="Type">
              {[[false, 'Goal'], [true, 'Recurring task']].map(([v, label]) => <Button key={label} variant={Boolean(form.recurring) === v ? 'primary' : 'quiet'} aria-pressed={Boolean(form.recurring) === v} onClick={() => setForm({ ...form, recurring: v })}>{label}</Button>)}
            </div>}
            {input('name', form.recurring ? 'Task name' : 'Name', { required: true })}
            {!form.recurring && input('taskName', 'Daily task name', { required: true })}
            {!form.recurring && input('deadline', 'Deadline', { type: 'date', required: true })}
            {input('description', 'Description (optional)')}
            <div className="modal-actions"><Button onClick={() => setForm(null)}>Cancel</Button><Button type="submit" variant="primary" disabled={busy}>Save</Button></div>
          </form>
        </Modal>
      )}
      {ask && <Confirm title={{ completed: 'Finish this goal?', archived: 'Archive this goal?', delete: 'Delete this?' }[ask.kind]} confirmLabel="Confirm" busy={busy} onCancel={() => setAsk(null)} onConfirm={confirm}><p>{ask.goal.name}. Study sessions are kept.{ask.kind !== 'delete' && derived.active?.goalId === ask.goal.id && ' Its active study session will be ended and saved.'}</p></Confirm>}
      {won && <Modal title="Goal Achieved!" onClose={() => setWon(null)} actions={<Button variant="primary" onClick={() => setWon(null)}>Done</Button>}>
        <div className="party" aria-hidden="true"><span>🎉</span><span>🏆</span><span>🎊</span></div><Report goal={won} />
      </Modal>}
      {open && <Modal title="Achievement" onClose={() => go('achievements')} actions={<Button variant="primary" onClick={() => go('achievements')}>Close</Button>}><Report goal={open} /></Modal>}
    </Page>
  );
}
