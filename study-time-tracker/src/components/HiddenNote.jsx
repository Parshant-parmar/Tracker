import { useStore } from '../store.jsx';
import { hiddenNote } from '../lib/logic.js';

// Shown once per aggregate page while an unfinished day is being left out of its numbers.
export default function HiddenNote() {
  const { derived, today } = useStore();
  const { visible, working } = derived;
  if (!visible(today)) return <p className="hint">{hiddenNote(today, today)}</p>;
  if (!visible(working)) return <p className="hint">An unfinished day is left out until you finish it.</p>;
  return null;
}
