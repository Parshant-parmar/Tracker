import { useState } from 'react';
import Summary from '../components/Summary.jsx';
import Activity from '../components/Activity.jsx';
import { useStore } from '../store.jsx';
import { Link, go } from '../router.jsx';
import { Button, Page } from '../ui.jsx';
import { dayTotals } from '../lib/logic.js';
import { addDays, compareKeys, formatDayLong, formatDayShort, formatDuration, formatMonth, monthKeyOf } from '../lib/time.js';

// History: one selected day at a time. Also "View Today's Report".
export default function DayView({ dayKey }) {
  const { derived, today, lastCycle } = useStore();
  const [editing, setEditing] = useState(false);
  const { completedKeys, sessionsByDay, pending, working, active, visible } = derived;
  const reveal = visible(dayKey);
  const completed = derived.daysMap.get(dayKey)?.status === 'completed';
  const mk = monthKeyOf(today);
  const month = completedKeys.filter((k) => monthKeyOf(k) === mk);
  // Unfinished days stay reachable (from any month) because they still need an action.
  const reopened = [...derived.daysMap.values()].filter((d) => d.status !== 'completed').map((d) => d.dayKey);
  const open = [...new Set([...pending, ...reopened])].filter((k) => k !== dayKey && k !== today).sort((a, b) => compareKeys(b, a));
  const cycleNote = completed && lastCycle?.dayKey === dayKey ? lastCycle.cycleId : null;

  return (
    <Page title="History">
      <nav className="day-nav" aria-label="Choose a day">
        <Button variant="quiet" aria-label="Previous day" onClick={() => go(`day/${addDays(dayKey, -1)}`)}>‹</Button>
        <h2 aria-live="polite">{formatDayLong(dayKey)}</h2>
        <Button variant="quiet" aria-label="Next day" disabled={compareKeys(dayKey, today) >= 0} onClick={() => go(`day/${addDays(dayKey, 1)}`)}>›</Button>
      </nav>

      <Summary dayKey={dayKey} reveal={reveal} />
      {cycleNote && <p className="callout">That was day 7 of your cycle. <Link to={`cycle/${cycleNote}`}>See the 7-day report</Link></p>}
      <div className="report-tools"><Button aria-pressed={editing} onClick={() => setEditing(!editing)}>{editing ? 'Done' : 'Modify'}</Button></div>

      <Activity dayKey={dayKey} reveal={reveal} editing={editing} />

      {!completed && (working === dayKey || derived.daysMap.has(dayKey)) && <div className="actions"><Button variant="primary" onClick={() => go(active ? '' : `end/${dayKey}`)}>End for the Day</Button></div>}

      <footer className="history-foot">
        {open.length > 0 && (
          <p className="note">Not finished: {open.map((k) => <Link key={k} to={`day/${k}`}>{formatDayShort(k)} </Link>)}</p>
        )}
        <p><label>Open any date <input type="date" max={today} onChange={(e) => e.target.value && go(`day/${e.target.value}`)} /></label></p>
        {month.length > 0 && (
          <details className="detail">
            <summary>Finished days in {formatMonth(mk)}</summary>
            <ul className="rows">
              {month.map((k) => (
                <li key={k}><Link className="row" to={`day/${k}`}><span>{formatDayShort(k)}</span><span className="num">{formatDuration(dayTotals(sessionsByDay.get(k)).total)}</span></Link></li>
              ))}
            </ul>
          </details>
        )}
      </footer>
    </Page>
  );
}
