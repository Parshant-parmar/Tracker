import { useRef, useState } from 'react';
import { useStore } from '../store.jsx';
import { Button } from '../ui.jsx';
import { endSession, pauseSession, resumeSession } from '../lib/actions.js';

// Controls for the one stored session. Time comes from timestamps and is deliberately not shown.
// Every action is quiet: the changed controls are the only confirmation.
export default function Timer({ session }) {
  const { act } = useStore();
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const paused = Boolean(session.pausedAt);
  const run = async (fn) => {
    if (lock.current) return;
    lock.current = true; setBusy(true);
    await act(() => fn(session.id));
    lock.current = false; setBusy(false);
  };
  return (<>
    <p className={`state${paused ? ' muted' : ''}`} role="status">● {paused ? 'Paused' : 'Studying'}</p>
    <div className="timer">
      <Button disabled={busy} onClick={() => run(paused ? resumeSession : pauseSession)}>{paused ? 'Resume' : 'Pause'}</Button>
      <Button variant="primary" disabled={busy} onClick={() => run(endSession)}>End Session</Button>
    </div>
  </>);
}
