import { useEffect, useState } from 'react';
import { useStore } from '../store.jsx';
import { Button } from '../ui.jsx';
import { endSession, pauseSession, resumeSession } from '../lib/actions.js';
import { elapsed } from '../lib/logic.js';

const clock = (ms) => { const t = Math.floor(ms / 1000); return [t / 3600, (t / 60) % 60, t % 60].map((n) => String(Math.floor(n)).padStart(2, '0')).join(':'); };

// The one timer. Home and task rows both render this from the same stored session.
export default function Timer({ session }) {
  const { act } = useStore();
  const [now, setNow] = useState(Date.now());
  const [busy, setBusy] = useState(false);
  const paused = Boolean(session.pausedAt);
  useEffect(() => {
    setNow(Date.now());
    if (paused) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [paused, session]);
  const run = async (fn, ok) => { setBusy(true); await act(() => fn(session.id), { ok }); setBusy(false); };
  return (
    <div className="timer">
      <span className="timer-time">{clock(elapsed(session, now))}{paused && <span className="muted"> · Paused</span>}</span>
      <span className="row-actions">
        <Button disabled={busy} onClick={() => run(paused ? resumeSession : pauseSession)}>{paused ? 'Resume' : 'Pause'}</Button>
        <Button variant="primary" disabled={busy} onClick={() => run(endSession, 'Session recorded.')}>End Session</Button>
      </span>
    </div>
  );
}
