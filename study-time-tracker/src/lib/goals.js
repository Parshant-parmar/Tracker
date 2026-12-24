import { transact, r } from './db.js';
import { AppError } from './actions.js';
import { todayKey, isValidKey, dayNum, addDays } from './time.js';

// Task and goal writes never open the sessions store: they cannot stop, pause or change study time.
const uid = () => crypto.randomUUID();
const run = (fn) => transact(['goals', 'tasks', 'days'], 'readwrite', (tx) =>
  fn(tx.objectStore('goals'), tx.objectStore('tasks'), tx.objectStore('days')));
const need = (v, label) => { const s = (v || '').trim(); if (!s) throw new AppError(`Enter a ${label}.`); return s; };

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
export const saveGoal = (f, status) => run(async (g, t, days) => {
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

// Finishing or archiving stops generation. Sessions are only read, to keep any old linked record.
export const endGoal = (id, status) => transact(['goals', 'tasks', 'sessions'], 'readwrite', async (tx) => {
  const g = tx.objectStore('goals'), t = tx.objectStore('tasks');
  const goal = await r(g.get(id));
  if (goal?.status !== 'active') throw new AppError('This goal is no longer active.');
  if (goal.recurring && status === 'completed') throw new AppError('Recurring tasks can only be archived.');
  const rec = { ...goal, status, updatedAt: Date.now(), ...(status === 'completed' && { completedKey: todayKey() }) };
  await r(g.put(rec));
  const linked = new Set((await r(tx.objectStore('sessions').getAll())).map((x) => x.taskId));
  for (const x of await r(t.getAll())) if (x.goalId === id && x.dayKey >= todayKey() && x.status === 'open')
    await r(linked.has(x.id) ? t.put({ ...x, status: 'skipped', doneKey: todayKey(), updatedAt: Date.now() }) : t.delete(x.id));
  return rec;
});
// Future plans are removed outright; achievements are hidden so task history and sessions stay.
export const removeGoal = (id) => run(async (g) => {
  const goal = await r(g.get(id));
  if (goal?.status === 'future') await r(g.delete(id));
  else if (goal) await r(g.put({ ...goal, status: 'deleted', updatedAt: Date.now() }));
});

export const addTask = (name) => run((g, t) => r(t.add({ id: uid(), goalId: null, name: need(name, 'task name'), dayKey: todayKey(), status: 'open', order: Date.now(), updatedAt: Date.now() })));
const change = (id, fn) => run(async (g, t) => {
  const x = await r(t.get(id)); if (x?.status !== 'open') return null;
  await r(t.put({ ...fn(x), updatedAt: Date.now() }));
  return x; // previous record, for Undo
});
export const setTask = (id, status) => change(id, (x) => ({ ...x, status, doneKey: todayKey() }));
// Carried-forward tasks remember earlier names so past days don't change.
export const renameTask = (id, name) => change(id, (x) => ((x.renames || []).some((n) => todayKey() < n.before)
  ? { ...x, renames: x.renames.map((n) => (todayKey() < n.before ? { ...n, name: need(name, 'task name') } : n)) }
  : { ...x, name: need(name, 'task name'),
  renames: !x.goalId && x.dayKey < todayKey() ? [...(x.renames || []).filter((n) => n.before !== todayKey()), { before: todayKey(), name: (x.renames || []).find((n) => n.before === todayKey())?.name || x.name }] : x.renames }));
// History edits touch only the selected day.
export const editTask = (id, day, name, status) => run(async (g, t) => {
  const x = await r(t.get(id)); if (!x) return;
  const value = need(name, 'task name');
  const rec = { ...x, updatedAt: Date.now() };
  if (x.goalId) rec.name = value; else if (value !== nameOn(x, day)) rec.names = { ...x.names, [day]: value };
  if (status) { rec.status = status; if (status === 'open') delete rec.doneKey; else rec.doneKey = day; }
  await r(t.put(rec));
});
// Removes one day's entry from History. The record stays; other days, plans and sessions are untouched.
// An independent task still open today is removed for good, as it is from Home.
export const deleteOccurrence = (id, day) => run(async (g, t) => {
  const x = await r(t.get(id)); if (!x) return;
  const patch = x.goalId ? { removed: true }
    : x.status === 'open' && day === todayKey() ? { removedKey: day }
      : { hidden: [...new Set([...(x.hidden || []), day])] };
  await r(t.put({ ...x, ...patch, updatedAt: Date.now() }));
});
// ---------- planning a future day. Every change is saved at once, so it survives refresh. ----------
export const preparePlan = (day) => run(async (g, t) => { for (const goal of await r(g.getAll())) await generate(goal, t, day); });
// One removal for today and the plan. Goal task: that date only. Independent: never carried again from this day.
// The record is kept.
export const removeTask = (id, day) => run(async (g, t) => {
  const x = await r(t.get(id)); if (!x) return null;
  await r(t.put({ ...x, ...(x.goalId ? { removed: true } : { removedKey: day }), updatedAt: Date.now() }));
  return x;
});
export const restoreTask = (prev) => run(async (g, t) => { await r(t.put({ ...prev, updatedAt: Date.now() })); });
export const reorder = (ids) => run(async (g, t) => {
  for (const [order, id] of ids.entries()) { const x = await r(t.get(id)); if (x && x.order !== order) await r(t.put({ ...x, order, updatedAt: Date.now() })); }
});
export const addTaskOn = (day, name) => run((g, t) => r(t.add({ id: uid(), goalId: null, name: need(name, 'task name'), dayKey: day, status: day < todayKey() ? 'done' : 'open', ...(day < todayKey() && { doneKey: day }), order: Date.now(), updatedAt: Date.now() })));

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

// Calendar facts only. Study time is never attributed to a goal.
export function goalReport(goal, today = todayKey()) {
  const end = goal.completedKey || today;
  return {
    journey: dayNum(end) - dayNum(goal.startKey) + 1, // inclusive of start and completion days
    left: goal.deadline ? dayNum(goal.deadline) - dayNum(end) : null,
  };
}
