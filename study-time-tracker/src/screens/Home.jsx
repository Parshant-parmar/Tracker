import { reopenDay } from '../lib/actions.js';
import { addDays } from '../lib/time.js';
import { useState } from 'react';
import Timer from '../components/Timer.jsx';
import { nameOn } from '../lib/goals.js';
import { TodayTasks } from '../components/Tasks.jsx';
import { useStore } from '../store.jsx';
import { Link, go } from '../router.jsx';
import { Button, Confirm, Modal } from '../ui.jsx';
import { startSession, endSession, endDay } from '../lib/actions.js';
import { formatDayLong, formatDayMonth, formatDayShort, greetingFor } from '../lib/time.js';

export default function Home() {
  const { data, derived, today, act, setLastCycle } = useStore();
  const { active, exam, examToday, todayCompleted, working, pending, sessionsByDay } = derived;
  const [dialog, setDialog] = useState(null); // 'confirm' | 'active' | 'empty'
  const [busy, setBusy] = useState(false);

  const finishedToday = todayCompleted && pending.length === 0;
  const canStart = !active && !examToday && !finishedToday;
  const workingCount = (sessionsByDay.get(working) || []).filter((s) => s.status === 'completed').length;
  const isToday = working === today;
  const goals = data.goals.filter((g) => g.status === 'active' && !g.recurring);
  const task = active && data.tasks.find((t) => t.id === active.taskId);
  const goal = active && data.goals.find((g) => g.id === active.goalId);

  const onStart = () => act(() => startSession(), { ok: 'Session started.' });
  const onEnd = async () => { setBusy(true); await act(() => endSession(active.id), { ok: 'Session recorded.' }); setBusy(false); setDialog(null); };

  const onEndDay = () => (active ? setDialog('active') : go(`end/${working}`));
  const endAndReview = async () => { setDialog(null); if ((await act(() => endSession(active.id))).ok) go(`end/${working}`); };

  if (derived.daysMap.get(today)?.status === 'completed' && !active) return (
    <main className="page closed">
      <h1>You’re done for today.</h1>
      <p className="muted">Tomorrow is planned. Enjoy your time off.</p>
      <div className="actions">
        <Button onClick={() => go(`day/${today}`)}>View Today’s Report</Button>
        <Button variant="primary" onClick={() => go(`plan/${addDays(today, 1)}`)}>Edit Tomorrow’s Plan</Button>
        <details className="menu"><summary aria-label="More">⋯</summary><div><Button variant="quiet" onClick={() => setDialog('reopen')}>Reopen Day</Button></div></details>
      </div>
      {dialog === 'reopen' && <Confirm title="Reopen today?" confirmLabel="Reopen Day" onCancel={() => setDialog(null)} onConfirm={async () => { setDialog(null); await act(() => reopenDay(today), { ok: 'Day reopened.' }); }}><p>Your sessions, tasks and tomorrow’s plan are kept.</p></Confirm>}
    </main>
  );

  return (
    <main className="page home" id="main">
      <header className="home-head">
        <h1 className="greeting">{greetingFor(new Date().getHours())}</h1>
        <p className="date">{formatDayLong(today)}</p>
      </header>

      <section className="status" aria-labelledby="status-title">
        {active ? (
          <>
            <h2 id="status-title" className="eyebrow">Focus Session</h2>
            <p><strong>{task ? nameOn(task, today) : goal?.name || 'General Study'}</strong></p>
            <Timer session={active} />
          </>
        ) : examToday ? (
          <>
            <h2 id="status-title" className="eyebrow">Exam Mode</h2>
            <p className="started">{formatDayMonth(exam.exam.from)} → {formatDayMonth(exam.exam.to)}</p>
            <p className="hint">Tracking is paused.</p>
            <Button size="hero" disabled>Start Session</Button>
          </>
        ) : finishedToday ? (
          <>
            <h2 id="status-title" className="eyebrow">Today is finished</h2>
            <p className="hint">Reopen the day if you need to add or correct sessions.</p>
            <Button variant="primary" size="hero" onClick={() => go(`day/${today}`)}>View today’s report</Button>
            <Button size="hero" disabled>Start Session</Button>
          </>
        ) : (
          <>
            <h2 id="status-title" className="eyebrow">Focus Session</h2>
            <Button variant="primary" size="hero" onClick={onStart} disabled={!canStart}>Start Session</Button>
          </>
        )}
      </section>

      <TodayTasks canStart={canStart} />

      {goals.length > 0 && <section className="home-goals" aria-label="Active goals">
        <h2 className="section-title">Active goals</h2>
        <ul className="rows">{goals.map((g) => <li key={g.id}><Link className="row" to="goals"><span>{g.name}</span><span className="num">{formatDayShort(g.deadline)}</span></Link></li>)}</ul>
      </section>}

      <div className="home-foot">
        {pending.length > 0 && !(isToday && workingCount === 0) && (
          <p className="note">
            {!isToday && `${formatDayLong(working)} hasn’t been finished. `}
            <Link to={isToday ? `day/${working}` : `end/${working}`}>{isToday ? 'Review sessions' : 'Finish it and prepare today'}</Link>
          </p>
        )}
        <Button variant="quiet" onClick={onEndDay} >End for the Day</Button>
      </div>

      {dialog === 'active' && (
        <Confirm title="A study session is still active" confirmLabel="End session and continue" onCancel={() => setDialog(null)} onConfirm={endAndReview}><p>The time studied so far will be saved.</p></Confirm>
      )}
      {dialog === 'reopen' && (
        <Confirm title="Reopen today?" confirmLabel="Reopen Day" onCancel={() => setDialog(null)} onConfirm={async () => { setDialog(null); await act(() => reopenDay(today), { ok: 'Day reopened.' }); }}><p>Your sessions, tasks and tomorrow’s plan are kept.</p></Confirm>
      )}
    </main>
  );
}
