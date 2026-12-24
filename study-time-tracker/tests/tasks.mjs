import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
const G = await import('../src/lib/goals.js');
const A = await import('../src/lib/actions.js');
const { loadAll, transact, r } = await import('../src/lib/db.js');
const { duration } = await import('../src/lib/logic.js');
const { todayKey, addDays } = await import('../src/lib/time.js');
const real = Date.now(); let t = real; Date.now = () => t; const min = (n) => { t += n * 60000; };
const today = todayKey();
await G.saveGoal({ name: 'AI', taskName: 'Python', deadline: addDays(today, 30) });
const task = async () => (await loadAll()).tasks[0];
const last = async (id) => (await loadAll()).sessions.find((s) => s.id === id);
const id = (await task()).id;

// Skip while paused: refused without consent, then atomic.
let s = await A.startSession(id); min(10); await A.pauseSession(s.id); min(5);
await assert.rejects(G.setTask(id, 'skipped'), /still active/);
assert.equal((await task()).status, 'open'); assert.equal((await last(s.id)).status, 'active');
await G.setTask(id, 'skipped', { stop: true });
assert.equal((await task()).status, 'skipped'); assert.equal(duration(await last(s.id)), 10 * 60000);
await assert.rejects(A.startSession(id), /no longer open/);

// Undo, complete while running, delete while running.
await G.editTask(id, today, 'Python', 'open');
s = await A.startSession(id); min(3);
await G.setTask(id, 'done', { stop: true }); assert.equal(duration(await last(s.id)), 3 * 60000);
await G.editTask(id, today, 'Python', 'open'); s = await A.startSession(id); min(2);
await assert.rejects(G.deleteTask(id)); await G.deleteTask(id, { stop: true });
assert.equal((await last(s.id)).status, 'completed'); assert.equal((await last(s.id)).taskId, undefined);

// A timer already stuck on a skipped task is repaired without inventing time.
await G.addTask('Read'); const read = (await loadAll()).tasks.find((x) => x.name === 'Read');
s = await A.startSession(read.id); min(7);
await transact(['tasks'], 'readwrite', async (tx) => { await r(tx.objectStore('tasks').put({ ...read, status: 'skipped', updatedAt: t })); });
min(600); await G.repair();
assert.equal(duration(await last(s.id)), 7 * 60000);
assert.equal((await loadAll()).sessions.filter((x) => x.status === 'active').length, 0);

// Deleting a carried task today keeps it on earlier days.
const old = { id: 'c', goalId: null, name: 'Old', dayKey: addDays(today, -2), status: 'open', updatedAt: 1 };
await transact(['tasks'], 'readwrite', async (tx) => { await r(tx.objectStore('tasks').put(old)); });
await G.deleteTask('c', { keepHistory: true });
const all = (await loadAll()).tasks;
assert.ok(G.tasksOn(all, addDays(today, -1), today).some((x) => x.id === 'c'));
assert.ok(!G.tasksOn(all, today, today).some((x) => x.id === 'c'));
// Closing saves the next plan; deleting one day's goal task leaves goal, plan and time alone.
await A.endDay(today, addDays(today, 1));
const g = (await loadAll()).goals[0];
await G.deleteOccurrence(`${g.id}:${today}`, today);
const d = await loadAll();
assert.equal(d.goals[0].status, 'active'); assert.equal(d.days[0].status, 'completed');
assert.equal(d.tasks.find((x) => x.id === `${g.id}:${addDays(today, 1)}`).status, 'open');
assert.equal(d.sessions.filter((x) => x.goalId === g.id).reduce((a, x) => a + duration(x), 0), 15 * 60000);
// Removal is permanent, keeps history and is undoable; seconds are kept.
const tomorrow = addDays(today, 1);
await A.reopenDay(today);
await G.addTask('Apply');
const apply = async () => (await loadAll()).tasks.find((x) => x.name === 'Apply');
s = await A.startSession((await apply()).id); t += 1000;
const prev = await G.removeTask((await apply()).id, today);
assert.equal(duration(await last(s.id)), 1000);
for (const day of [today, tomorrow, addDays(today, 9)]) assert.ok(!G.planRows((await loadAll()).tasks, [], day).some((x) => x.name === 'Apply'));
await G.restoreTask(prev);
assert.equal(G.activeTasks((await loadAll()).tasks, tomorrow).filter((x) => x.name === 'Apply').length, 1);
assert.equal((await last(s.id)).status, 'completed');
console.log('task and timer consistency tests passed');
process.exit(0);
