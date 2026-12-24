import { useStore } from '../store.jsx';
import { Stat } from '../ui.jsx';
import { tasksOn } from '../lib/goals.js';
import { dayTotals } from '../lib/logic.js';
import { formatDuration } from '../lib/time.js';

// The one daily summary, used when closing a day and in historical reports.
export default function Summary({ dayKey, children }) {
  const { data, derived, today } = useStore();
  const tasks = tasksOn(data.tasks, dayKey, today);
  const won = data.goals.filter((g) => g.status === 'completed' && g.completedKey === dayKey);
  return (
    <dl className="stats">
      <Stat label="Total Study" value={formatDuration(dayTotals(derived.sessionsByDay.get(dayKey) || []).total)} />
      <Stat label="Tasks completed" value={tasks.filter((t) => t.status === 'done').length} />
      <Stat label="Unfinished" value={tasks.filter((t) => t.status === 'open').length} />
      {won.length > 0 && <Stat label="Goals achieved" value={won.map((g) => g.name).join(', ')} />}
      {children}
    </dl>
  );
}
