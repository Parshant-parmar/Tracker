import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';

// Build a real version-1 database first, then let the app upgrade it.
const old = { id: 's1', startDateTime: Date.UTC(2026, 0, 5, 9), endDateTime: Date.UTC(2026, 0, 5, 10), status: 'completed', dayKey: '2026-01-05', excludedDuration: 0, createdAt: 1, updatedAt: 1 };
await new Promise((done) => {
  const q = indexedDB.open('study-time-tracker', 1);
  q.onupgradeneeded = () => {
    const s = q.result.createObjectStore('sessions', { keyPath: 'id' });
    s.createIndex('status', 'status'); s.createIndex('dayKey', 'dayKey'); s.createIndex('start', 'startDateTime');
    for (const [n, k] of [['days', 'dayKey'], ['cycles', 'id'], ['examModes', 'id'], ['meta', 'key']]) q.result.createObjectStore(n, { keyPath: k });
    s.put(old); q.transaction.objectStore('meta').put({ key: 'settings', theme: 'dark' });
  };
  q.onsuccess = () => { q.result.close(); done(); };
});
const { loadAll } = await import('../src/lib/db.js');
const G = await import('../src/lib/goals.js');
const A = await import('../src/lib/actions.js');
const B = await import('../src/lib/backup.js');
const { todayKey, addDays } = await import('../src/lib/time.js');
const today = todayKey(), next = addDays(today, 1), later = addDays(today, 5);

let d = await loadAll();
assert.deepEqual(d.sessions, [old]); assert.equal(d.settings.theme, 'dark');
await G.saveGoal({ name: 'AI', taskName: 'Study AI', deadline: later });
d = await loadAll(); assert.equal(d.tasks.length, 1);
const goal = d.goals[0];
await G.renameTask(d.tasks[0].id, 'Chapter 1');
await G.addTask('Read');
// A record made by the previous version: linked to a task and its goal.
const s = await A.startSession();
const { transact, r } = await import('../src/lib/db.js');
await transact(['sessions'], 'readwrite', async (tx) => { const st = tx.objectStore('sessions'); await r(st.put({ ...(await r(st.get(s.id))), taskId: d.tasks[0].id, goalId: goal.id })); });
await new Promise((r) => setTimeout(r, 20)); await A.endSession(s.id);
await G.savePlan(next, { [`${goal.id}:${next}`]: 'Chapter 2', [(await loadAll()).tasks.find((t) => !t.goalId).id]: 'Read more' }, ['New']);
await G.savePlan(next);
d = await loadAll();
assert.equal(d.tasks.length, 4); // no duplicates
assert.deepEqual(G.activeTasks(d.tasks, today).map((t) => t.name).sort(), ['Chapter 1', 'Read']);
d = await loadAll();
assert.deepEqual(G.activeTasks(d.tasks, next).map((t) => t.name).sort(), ['Chapter 2', 'New', 'Read more']);
assert.equal(G.tasksOn(d.tasks, today, next).find((t) => t.goalId).name, 'Chapter 1');
assert.deepEqual(Object.keys(G.goalReport(goal)).sort(), ['journey', 'left']);
await G.endGoal(goal.id, 'completed');
await assert.rejects(G.endGoal(goal.id, 'completed'));
d = await loadAll();
const file = JSON.stringify(B.buildBackup(d));
const older = JSON.parse(file); older.schemaVersion = 1; delete older.goals; delete older.tasks;
await B.applyImport(B.planImport(B.parseBackup(JSON.stringify(older)), d));
assert.equal((await loadAll()).goals.length, 1);
await A.deleteAllData();
await B.applyImport(B.planImport(B.parseBackup(file), await loadAll()));
d = await loadAll();
assert.equal(d.goals[0].status, 'completed'); assert.equal(d.sessions.find((x) => x.id === s.id).goalId, goal.id);
console.log('goals tests passed');
process.exit(0);
