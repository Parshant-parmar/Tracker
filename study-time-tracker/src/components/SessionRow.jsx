import { Button } from '../ui.jsx';
import { formatTime, formatDuration, formatDayShort, dayKeyOf } from '../lib/time.js';
import { duration, excluded } from '../lib/logic.js';

// One recorded session. Only ever rendered for a day whose study statistics are visible.
export default function SessionRow({ session: s, editing, onEdit, onDelete, onReduce }) {
  const range = `${formatTime(s.startDateTime)} – ${formatTime(s.endDateTime)}`;
  const crosses = dayKeyOf(s.endDateTime) !== dayKeyOf(s.startDateTime);
  return (
    <li className="line session-line">
      <span className="line-main">
        {range}
        {dayKeyOf(s.startDateTime) !== s.dayKey && <span className="tag">starts {formatDayShort(dayKeyOf(s.startDateTime))}</span>}
        {crosses && <span className="tag">ends {formatDayShort(dayKeyOf(s.endDateTime))}</span>}
      </span>
      <span className="num">{formatDuration(duration(s))}</span>
      {editing && (
        <span className="row-actions">
          <Button variant="quiet" onClick={() => onEdit(s)} aria-label={`Edit session ${range}`}>Edit</Button>
          <Button variant="quiet" onClick={() => onReduce({ session: s, mode: excluded(s) ? 'edit' : 'add' })}>{excluded(s) ? 'Edit reduction' : 'Reduce time'}</Button>
          <Button variant="quiet" onClick={() => onDelete(s)} aria-label={`Delete session ${range}`}>Delete</Button>
        </span>
      )}
    </li>
  );
}
