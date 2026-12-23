import { transact, r } from './db.js';
import { AppError } from './actions.js';
import { duration } from './logic.js';
import { todayKey, isValidKey, dayNum } from './time.js';

const uid = () => crypto.randomUUID();
const run = (fn) => transact(['goals', 'tasks', 'sessions'], 'readwrite', (tx) =>
  fn(tx.objectStore('goals'), tx.objectStore('tasks'), tx.objectStore('sessions')));
const need = (v, label) => { const s = (v || '').trim(); if (!s) throw new AppError(`Enter a ${label}.`); return s; };

// One record per goal per local day: the id itself prevents duplicates. updatedAt 0 = untouched.
async function generate(goal, tasks, day) {
  const id = `${goal.id}:${day}`;
  if (goal.status === 'active' && !(await r(tasks.get(id))))
    await r(tasks.add({ id, goalId: goal.id, name: goal.taskName, dayKey: day, status: 'open', updatedAt: 0 }));
}
export const ensureDaily = (day = todayKey()) => run(async (g, t) => { for (const x of await r(g.getAll())) await generate(x, t, day); });

// status 'future' = a Future Plan. Converting it is one write, so it can't be lost halfway.
export const saveGoal = (f, status) => run(async (g, t) => {
  const old = f.id ? await r(g.get(f.id)) : null;
  const next = status || old?.status || 'active';
  const rec = { ...old, id: old?.id || uid(), status: next, name: need(f.name, 'name'), description: (f.description || '').trim(), updatedAt: Date.now() };
  if (next === 'active') {
    rec.taskName = need(f.taskName, 'daily task name');
    if (!isValidKey(f.deadline)) throw new AppError('Choose a deadline.');
    rec.deadline = f.deadline;
    rec.startKey = old?.startKey || todayKey();
  }
  await r(g.put(rec));
  await generate(rec, t, todayKey());
});

export const endGoal = (id, status) => run(async (g, t, s) => {
  const goal = await r(g.get(id));
  if (goal?.status !== 'active') throw new AppError('This goal is no longer active.');
  if ((await r(s.index('status').getAll('active'))).some((x) => x.goalId === id)) throw new AppError('End this goal’s study session first.');
  const rec = { ...goal, status, updatedAt: Date.now(), ...(status === 'completed' && { completedKey: todayKey() }) };
  await r(g.put(rec));
  const key = `${id}:${todayKey()}`;
  if ((await r(t.get(key)))?.status === 'open') await r(t.delete(key));
  return rec;
});
// Future plans are removed outright; achievements are hidden so task history and sessions stay.
export const removeGoal = (id) => run(async (g) => {
  const goal = await r(g.get(id));
  if (goal?.status === 'future') await r(g.delete(id));
  else if (goal) await r(g.put({ ...goal, status: 'deleted', updatedAt: Date.now() }));
});

export const addTask = (name) => run((g, t) => r(t.add({ id: uid(), goalId: null, name: need(name, 'task name'), dayKey: todayKey(), status: 'open', updatedAt: Date.now() })));
const change = (id, fn) => run(async (g, t) => { const x = await r(t.get(id)); if (x?.status === 'open') await r(t.put({ ...fn(x), updatedAt: Date.now() })); });
export const setTask = (id, status) => change(id, (x) => ({ ...x, status, doneKey: todayKey() }));
// Carried-forward tasks remember earlier names so past days don't change.
export const renameTask = (id, name) => change(id, (x) => ({ ...x, name: need(name, 'task name'),
  renames: !x.goalId && x.dayKey < todayKey() ? [...(x.renames || []).filter((n) => n.before !== todayKey()), { before: todayKey(), name: (x.renames || []).find((n) => n.before === todayKey())?.name || x.name }] : x.renames }));
// Unlinks sessions (never deletes them). Goal tasks stay as a hidden record so they aren't generated again.
export const deleteTask = (id) => run(async (g, t, s) => {
  const x = await r(t.get(id)); if (!x) return;
  for (const v of await r(s.getAll())) if (v.taskId === id) { const { taskId, ...rest } = v; await r(s.put({ ...rest, updatedAt: Date.now() })); }
  await r(x.goalId ? t.put({ ...x, status: 'skipped', removed: true, updatedAt: Date.now() }) : t.delete(id));
});
export const editTask = (id, day, name, status) => run(async (g, t) => {
  const x = await r(t.get(id)); if (!x) return;
  const old = (x.renames || []).find((n) => day < n.before);
  const rec = { ...x, updatedAt: Date.now(), ...(old ? { renames: x.renames.map((n) => (n === old ? { ...n, name: need(name, 'task name') } : n)) } : { name: need(name, 'task name') }) };
  if (status) { rec.status = status; if (status === 'open') delete rec.doneKey; else rec.doneKey = day; }
  await r(t.put(rec));
});
export const addTaskOn = (day, name) => run((g, t) => r(t.add({ id: uid(), goalId: null, name: need(name, 'task name'), dayKey: day, status: 'done', doneKey: day, updatedAt: Date.now() })));

export const activeTasks = (tasks, today) => tasks.filter((t) => t.status === 'open' && (t.goalId ? t.dayKey === today : true));

export function tasksOn(tasks, day, today) {
  if (day > today) return [];
  return tasks.flatMap((t) => {
    if (t.removed) return [];
    const name = (t.renames || []).find((n) => day < n.before)?.name || t.name;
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
