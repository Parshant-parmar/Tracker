import { useEffect, useState } from 'react';
import { useStore } from '../store.jsx';
import { Button } from '../ui.jsx';
import { restoreTask } from '../lib/goals.js';

// Drag handle that works with mouse, touch and arrow keys.
export function Grip({ id, ids, onOrder }) {
  const move = (to) => {
    const from = ids.indexOf(id), at = ids.indexOf(to);
    if (at < 0 || at === from) return;
    const next = ids.filter((x) => x !== id); next.splice(at, 0, id); onOrder(next);
  };
  return <button type="button" className="grip" aria-label="Reorder (drag or arrow keys)"
    onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
    onPointerUp={(e) => move(document.elementFromPoint(e.clientX, e.clientY)?.closest('li[data-id]')?.dataset.id)}
    onKeyDown={(e) => { const by = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (by) { e.preventDefault(); move(ids[ids.indexOf(id) + by]); } }}>⠿</button>;
}

export const Menu = ({ label, children }) => (
  <details className="menu" onClick={(e) => { if (e.target.closest('button')) e.currentTarget.open = false; }} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false; }}>
    <summary aria-label={label}>⋯</summary><div>{children}</div>
  </details>
);

// Temporary Undo. Restores the task only: saved study time stays and no timer restarts.
export function useUndo() {
  const { act } = useStore();
  const [undo, setUndo] = useState(null);
  useEffect(() => { if (!undo) return undefined; const id = setTimeout(() => setUndo(null), 8000); return () => clearTimeout(id); }, [undo]);
  const run = async (verb, op) => { const res = await act(op); if (res.ok && res.res) setUndo({ verb, prev: res.res }); };
  const bar = undo && <p className="undo" role="status">{undo.verb} “{undo.prev.name}” <Button variant="quiet" onClick={async () => { if ((await act(() => restoreTask(undo.prev))).ok) setUndo(null); }}>Undo</Button></p>;
  return [run, bar];
}
