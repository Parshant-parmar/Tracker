import { transact, r } from './db.js';
import { AppError } from './actions.js';
import { duration, finished } from './logic.js';
import { todayKey, isValidKey, dayNum, addDays } from './time.js';

const uid = () => crypto.randomUUID();
const run = (fn) => transact(['goals', 'tasks', 'sessions', 'days'], 'readwrite', (tx) =>
  fn(tx.objectStore('goals'), tx.objectStore('tasks'), tx.objectStore('sessions'), tx.objectStore('days')));
const need = (v, label) => { const s = (v || '').trim(); if (!s) throw new AppError(`Enter a ${label}.`); return s; };

// A task or goal can't close while its timer runs. With stop, both happen in one transaction.
async function closeSession(sessions, match, stop) {
  const s = (await r(sessions.index('status').getAll('active'))).find(match);
  if (!s) return;
  if (!stop) throw new AppError('A study session is still active for this. End it first.', 'active');
  await r(sessions.put(finished(s, Date.now())));
}
// Repairs timers left running for a closed task (the old Skip bug, or an import).
// Time stops when the task was closed, so none is invented.
export const repair = () => run(async (g, t, sessions) => {
  for (const s of await r(sessions.index('status').getAll('active'))) {
    const x = s.taskId && await r(t.get(s.taskId));
    if (x && x.status !== 'open') await r(sessions.put(finished(s, Date.now(), Math.min(s.pausedAt ?? Date.now(), x.updatedAt || Date.now()))));
  }
});

// Tomorrow's renames must not change today's records, so names are resolved per day.
export const nameOn = (t, day) => t.names?.[day] || (t.renames || []).find((n) => day < n.before)?.name || t.name;
// One record per goal per day: the id itself prevents duplicates. updatedAt 0 = untouched.
export const byOrder = (a, b) => rank(a) - rank(b);
// Until reordered by hand: carried tasks, then goal tasks, then ones added while planning.
const rank = (t) => t.order ?? (t.goalId ? 2e12 : 0);
const gone = (t, day) => t.removed || (t.removedKey && day >= t.removedKey) || t.hidden?.includes(day);
async function generate(goal, tasks, day, name) {
  const id = `${goal.id}:${day}`;
  if (goal.status === 'active' && !(await r(tasks.get(id))))
    await r(tasks.add({ id, goalId: goal.id, name: name?.trim() || goal.taskName, dayKey: day, status: 'open', updatedAt: 0 }));
}
// Rows shown while planning a day. Nothing is written until the plan is saved.
export function planRows(tasks, goals, day) {
  const rows = tasks.filter((t) => !gone(t, day) && t.status === 'open' && (t.goalId ? t.dayKey === day : t.dayKey <= day))
    .sort(byOrder)
    .map((t) => ({ id: t.id, goalId: t.goalId, name: nameOn(t, day), added: !t.goalId && t.dayKey === day }));
  for (const g of goals) if (g.status === 'active' && !tasks.some((t) => t.id === `${g.id}:${day}`))
    rows.push({ id: `${g.id}:${day}`, goalId: g.id, name: g.taskName });
  return rows;
}
export const savePlan = (day, names = {}, added = []) => run(async (g, t) => {
  for (const goal of await r(g.getAll())) await generate(goal, t, day, names[`${goal.id}:${day}`]);
  for (const [id, raw] of Object.entries(names)) {
    const x = await r(t.get(id));
    const name = (raw || '').trim();
    if (x?.status !== 'open' || !name || name === nameOn(x, day)) continue;
    const renames = x.goalId || x.dayKey >= day ? x.renames
      : [...(x.renames || []).filter((n) => n.before !== day), { before: day, name: nameOn(x, addDays(day, -1)) }];
    await r(t.put({ ...x, name, ...(renames && { renames }), updatedAt: Date.now() }));
  }
  for (const n of added) if (n.trim()) await r(t.add({ id: uid(), goalId: null, name: n.trim(), dayKey: day, status: 'open', order: 3e12 + Date.now(), updatedAt: Date.now() }));
});

// status 'future' = a Future Plan. Converting it is one write, so it can't be lost halfway.
export const saveGoal = (f, status) => run(async (g, t, s, days) => {
  const old = f.id ? await r(g.get(f.id)) : null;
  const next = status || old?.status || 'active';
  const rec = { ...old, id: old?.id || uid(), status: next, name: need(f.name, 'name'), description: (f.description || '').trim(), updatedAt: Date.now() };
  const recurring = old ? Boolean(old.recurring) : Boolean(f.recurring);
  if (recurring) Object.assign(rec, { recurring: true, taskName: rec.name, startKey: old?.startKey || todayKey() });
  else if (next === 'active') {
    rec.taskName = need(f.taskName, 'daily task name');
    if (!isValidKey(f.deadline)) throw new AppError('Choose a deadline.');
    rec.deadline = f.deadline;
    rec.startKey = old?.startKey || todayKey();
  }
  await r(g.put(rec));
  // New only; editing never generates. A closed day gets its first occurrence tomorrow.
  const today = todayKey();
  if (!old || old.status === 'future') await generate(rec, t, (await r(days.get(today)))?.status === 'completed' ? addDays(today, 1) : today);
  // A new default name reaches untouched future occurrences only.
  if (recurring && old && old.taskName !== rec.taskName) for (const x of await r(t.getAll()))
    if (x.goalId === rec.id && x.dayKey > today && x.status === 'open' && x.name === old.taskName) await r(t.put({ ...x, name: rec.taskName, updatedAt: Date.now() }));
});

export const endGoal = (id, status, { stop } = {}) => run(async (g, t, s) => {
  const goal = await r(g.get(id));
  if (goal?.status !== 'active') throw new AppError('This goal is no longer active.');
  if (goal.recurring && status === 'completed') throw new AppError('Recurring tasks can only be archived.');
  await closeSession(s, (x) => x.goalId === id, stop);
  const rec = { ...goal, status, updatedAt: Date.now(), ...(status === 'completed' && { completedKey: todayKey() }) };
  await r(g.put(rec));
  const studied = new Set((await r(s.getAll())).map((x) => x.taskId));
  for (const x of await r(t.getAll())) if (x.goalId === id && x.dayKey >= todayKey() && x.status === 'open')
    await r(studied.has(x.id) ? t.put({ ...x, status: 'skipped', doneKey: todayKey(), updatedAt: Date.now() }) : t.delete(x.id));
  return rec;
});
// Future plans are removed outright; achievements are hidden so task history and sessions stay.
export const removeGoal = (id) => run(async (g) => {
  const goal = await r(g.get(id));
  if (goal?.status === 'future') await r(g.delete(id));
  else if (goal) await r(g.put({ ...goal, status: 'deleted', updatedAt: Date.now() }));
});

export const addTask = (name) => run((g, t) => r(t.add({ id: uid(), goalId: null, name: need(name, 'task name'), dayKey: todayKey(), status: 'open', order: Date.now(), updatedAt: Date.now() })));
const change = (id, fn, close) => run(async (g, t, s) => {
  const x = await r(t.get(id)); if (x?.status !== 'open') return null;
  if (close) await closeSession(s, (v) => v.taskId === id, close.stop);
  await r(t.put({ ...fn(x), updatedAt: Date.now() }));
  return x; // previous record, for Undo
});
export const setTask = (id, status, { stop } = {}) => change(id, (x) => ({ ...x, status, doneKey: todayKey() }), status !== 'open' && { stop });
// Carried-forward tasks remember earlier names so past days don't change.
export const renameTask = (id, name) => change(id, (x) => ((x.renames || []).some((n) => todayKey() < n.before)
  ? { ...x, renames: x.renames.map((n) => (todayKey() < n.before ? { ...n, name: need(name, 'task name') } : n)) }
  : { ...x, name: need(name, 'task name'),
  renames: !x.goalId && x.dayKey < todayKey() ? [...(x.renames || []).filter((n) => n.before !== todayKey()), { before: todayKey(), name: (x.renames || []).find((n) => n.before === todayKey())?.name || x.name }] : x.renames }));
// Never deletes sessions. keepHistory (delete from Home): a carried task stays on the days it was listed.
export const deleteTask = (id, { stop, keepHistory } = {}) => run(async (g, t, s) => {
  const x = await r(t.get(id)); if (!x) return;
  await closeSession(s, (v) => v.taskId === id, stop);
  if (keepHistory && !x.goalId && x.dayKey < todayKey())
    return r(t.put({ ...x, status: 'skipped', doneKey: todayKey(), removedKey: todayKey(), updatedAt: Date.now() }));
  for (const v of await r(s.getAll())) if (v.taskId === id) { const { taskId, ...rest } = v; await r(s.put({ ...rest, updatedAt: Date.now() })); }
  await r(x.goalId ? t.put({ ...x, status: 'skipped', removed: true, updatedAt: Date.now() }) : t.delete(id));
});
// History edits touch only the selected day.
export const editTask = (id, day, name, status) => run(async (g, t, s) => {
  const x = await r(t.get(id)); if (!x) return;
  if (status && status !== 'open') await closeSession(s, (v) => v.taskId === id, true);
  const value = need(name, 'task name');
  const rec = { ...x, updatedAt: Date.now() };
  if (x.goalId) rec.name = value; else if (value !== nameOn(x, day)) rec.names = { ...x.names, [day]: value };
  if (status) { rec.status = status; if (status === 'open') delete rec.doneKey; else rec.doneKey = day; }
  await r(t.put(rec));
});
// Removes one day's occurrence. Sessions stay (with their goal); other days and plans are untouched.
export const deleteOccurrence = (id, day, { stop } = {}) => run(async (g, t, s) => {
  const x = await r(t.get(id)); if (!x) return;
  await closeSession(s, (v) => v.taskId === id, stop);
  for (const v of await r(s.getAll())) if (v.taskId === id && (x.goalId || v.dayKey === day)) { const { taskId, ...rest } = v; await r(s.put({ ...rest, updatedAt: Date.now() })); }
  await r(t.put({ ...x, ...(x.goalId ? { removed: true } : { hidden: [...new Set([...(x.hidden || []), day])] }), updatedAt: Date.now() }));
});
// ---------- planning a future day. Every change is saved at once, so it survives refresh. ----------
export const preparePlan = (day) => run(async (g, t) => { for (const goal of await r(g.getAll())) await generate(goal, t, day); });
// One removal for today and the plan. Goal task: that date only. Independent: never carried again from this day.
// The record and its sessions are kept; a running timer is saved in the same transaction.
export const removeTask = (id, day) => run(async (g, t, s) => {
  const x = await r(t.get(id)); if (!x) return null;
  await closeSession(s, (v) => v.taskId === id, true);
  await r(t.put({ ...x, ...(x.goalId ? { removed: true } : { removedKey: day }), updatedAt: Date.now() }));
  return x;
});
export const restoreTask = (prev) => run(async (g, t) => { await r(t.put({ ...prev, updatedAt: Date.now() })); });
export const reorder = (ids) => run(async (g, t) => {
  for (const [order, id] of ids.entries()) { const x = await r(t.get(id)); if (x && x.order !== order) await r(t.put({ ...x, order, updatedAt: Date.now() })); }
});
export const addTaskOn = (day, name) => run((g, t) => r(t.add({ id: uid(), goalId: null, name: need(name, 'task name'), dayKey: day, status: 'done', doneKey: day, updatedAt: Date.now() })));

export const activeTasks = (tasks, today) => tasks.filter((t) => !gone(t, today) && t.status === 'open' && (t.goalId ? t.dayKey === today : t.dayKey <= today))
  .sort(byOrder).map((t) => ({ ...t, name: nameOn(t, today) }));

export function tasksOn(tasks, day, today) {
  if (day > today) return [];
  return tasks.flatMap((t) => {
    if (gone(t, day)) return [];
    const name = nameOn(t, day);
    if (t.goalId) return t.dayKey === day ? [{ ...t, name }] : [];
    if (t.dayKey > day || (t.status !== 'open' && t.doneKey < day)) return [];
    return [{ ...t, name, status: t.doneKey === day ? t.status : 'open' }];
  });
}

export function goalReport(goal, sessions, today = todayKey()) {
  const mine = sessions.filter((s) => s.goalId === goal.id && s.status === 'completed');
  const end = goal.completedKey || today;
  return {
    total: mine.reduce((a, s) => a + duration(s), 0),
    activeDays: new Set(mine.filter((s) => duration(s) > 0).map((s) => s.dayKey)).size,
    journey: dayNum(end) - dayNum(goal.startKey) + 1, // inclusive of start and completion days
    left: dayNum(goal.deadline) - dayNum(end),
  };
}
