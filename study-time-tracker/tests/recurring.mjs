import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
const G = await import('../src/lib/goals.js');
const A = await import('../src/lib/actions.js');
const B = await import('../src/lib/backup.js');
const { loadAll } = await import('../src/lib/db.js');
const { duration } = await import('../src/lib/logic.js');
const { todayKey, addDays } = await import('../src/lib/time.js');
let t = new Date(2026, 5, 1, 23, 0).getTime(); Date.now = () => t;
const day = todayKey(), next = addDays(day, 1), third = addDays(day, 2);
const names = async (d) => G.activeTasks((await loadAll()).tasks, d).map((x) => x.name);

await G.saveGoal({ name: 'LeetCode', recurring: true });
let d = await loadAll(); const rec = d.goals[0];
assert.ok(rec.recurring && !rec.deadline && rec.startKey === day);
assert.deepEqual(await names(day), ['LeetCode']);
const s = await A.startSession(); t += 60000;
await G.setTask(d.tasks[0].id, 'done');
assert.equal((await loadAll()).sessions[0].status, 'active', 'completing keeps the session running');
await A.endSession(s.id);
await G.preparePlan(next); await G.preparePlan(next);
await assert.rejects(G.endGoal(rec.id, 'completed'), /only be archived/);
t = new Date(2026, 5, 2, 0, 5).getTime(); // past midnight
assert.deepEqual(await names(next), ['LeetCode']);
await G.removeTask(`${rec.id}:${next}`, next); await G.preparePlan(next);
assert.deepEqual(await names(next), []);
await G.preparePlan(third); // unfinished days never pile up
await G.saveGoal({ id: rec.id, name: 'Practice' });
assert.deepEqual(await names(third), ['Practice']);
assert.equal((await loadAll()).tasks.find((x) => x.id === `${rec.id}:${day}`).name, 'LeetCode');
await G.deleteOccurrence(`${rec.id}:${day}`, day);
d = await loadAll(); assert.equal(duration(d.sessions.find((x) => x.id === s.id)), 60000); assert.equal(d.sessions[0].goalId, undefined, 'nothing is attributed');
B.parseBackup(JSON.stringify(B.buildBackup(d))); // backup accepts a goal without a deadline
await G.endGoal(rec.id, 'archived'); await G.preparePlan(addDays(day, 3));
d = await loadAll(); assert.ok(!d.tasks.some((x) => x.dayKey === addDays(day, 3)));
console.log('recurring task tests passed');
process.exit(0);
