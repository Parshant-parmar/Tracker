import { useStore } from '../store.jsx';
import { Stat } from '../ui.jsx';
import { tasksOn } from '../lib/goals.js';
import { dayTotals } from '../lib/logic.js';
import { formatDuration } from '../lib/time.js';

// The one daily summary. reveal: the day's study time may be shown. full: End for the Day detail.
export default function Summary({ dayKey, reveal, full }) {
  const { data, derived, today } = useStore();
  const tasks = tasksOn(data.tasks, dayKey, today);
  const count = (status) => tasks.filter((t) => t.status === status).length;
  const won = data.goals.filter((g) => g.status === 'completed' && g.completedKey === dayKey);
  const list = derived.sessionsByDay.get(dayKey) || [];
  // No finished-day record and no sessions means nothing was tracked, which is not the same as zero.
  const tracked = list.length > 0 || derived.daysMap.has(dayKey);
  return (
    <dl className="stats stats-2">
      {reveal && (full || tracked) && <Stat label="Total Study Time" value={formatDuration(dayTotals(list).total)} />}
      <Stat label="Tasks Completed" value={`${count('done')}/${tasks.length}`} />
      {full && <Stat label="Unfinished" value={count('open')} />}
      {full && count('skipped') > 0 && <Stat label="Skipped" value={count('skipped')} />}
      {full && won.length > 0 && <Stat label="Goals achieved" value={won.map((g) => g.name).join(', ')} />}
    </dl>
  );
}
