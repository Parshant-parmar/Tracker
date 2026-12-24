import { useState } from 'react';
import { useStore } from '../store.jsx';
import { Button } from '../ui.jsx';
import { endSession, pauseSession, resumeSession } from '../lib/actions.js';

// Controls for the one stored session. Time is tracked from timestamps and deliberately not shown.
export default function Timer({ session }) {
  const { act } = useStore();
  const [busy, setBusy] = useState(false);
  const paused = Boolean(session.pausedAt);
  const run = async (fn, ok) => { setBusy(true); await act(() => fn(session.id), { ok }); setBusy(false); };
  return (<>
    <p className={`state${paused ? ' muted' : ''}`} role="status">● {paused ? 'Paused' : 'Studying'}</p>
    <div className="timer">
      <Button disabled={busy} onClick={() => run(paused ? resumeSession : pauseSession)}>{paused ? 'Resume' : 'Pause'}</Button>
      <Button variant="primary" disabled={busy} onClick={() => run(endSession, 'Session recorded.')}>End Session</Button>
    </div>
  </>);
}
