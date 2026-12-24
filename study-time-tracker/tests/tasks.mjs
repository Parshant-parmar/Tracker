// Task management and study tracking are independent; study time appears only for finished days.
import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
const G = await import('../src/lib/goals.js');
const A = await import('../src/lib/actions.js');
const B = await import('../src/lib/backup.js');
const { loadAll, transact, r } = await import('../src/lib/db.js');
const { derive, duration, elapsed } = await import('../src/lib/logic.js');
const { todayKey, addDays, localMs, formatDuration } = await import('../src/lib/time.js');
let t = new Date(2026, 5, 10, 9).getTime(); Date.now = () => t; const min = (n) => { t += n * 60000; };
const today = todayKey(), yesterday = addDays(today, -1), tomorrow = addDays(today, 1);
const db = () => loadAll();
const sessions = async () => (await db()).sessions;
const byName = async (n) => (await db()).tasks.find((x) => x.name === n);
const view = async (now = today) => derive(await db(), now);

await G.saveGoal({ name: 'AI', taskName: 'Python', deadline: addDays(today, 30) });
await G.saveGoal({ name: 'LeetCode', recurring: true });
for (const n of ['A', 'B', 'C', '  D  ']) await G.addTask(n);
assert.ok(await byName('D'), 'names are trimmed');
await assert.rejects(G.addTask('   '));
await G.setTask((await byName('C')).id, 'done'); // without studying
assert.equal((await sessions()).length, 0);

const s = await A.startSession(); assert.equal(s.taskId, undefined); assert.equal(s.goalId, undefined);
const same = async () => assert.deepEqual(await sessions(), [snap]);
let snap = (await sessions())[0];
await G.setTask((await byName('A')).id, 'done');
await G.setTask((await byName('Python')).id, 'skipped');
await G.removeTask((await byName('B')).id, today);
await same();
await A.pauseSession(s.id); snap = (await sessions())[0];
await G.renameTask((await byName('D')).id, 'D2');
await G.reorder([(await byName('D2')).id, (await byName('LeetCode')).id]);
await G.setTask((await byName('LeetCode')).id, 'done');
const [goal, rec] = ["AI", "LeetCode"];
const goals = (await db()).goals;
await G.endGoal(goals.find((g) => g.name === goal).id, 'completed');
await G.endGoal(goals.find((g) => g.name === rec).id, 'archived');
await same();
await G.preparePlan(tomorrow);
assert.ok(!(await db()).tasks.some((x) => x.goalId && x.dayKey === tomorrow), 'ended goals stop generating');
console.log('ok task, goal and recurring actions never change the session');

// pause exclusion, several pauses, stays paused when re-read
min(30); assert.equal((await view()).active.pausedAt, snap.pausedAt);
await A.resumeSession(s.id); min(10); await A.pauseSession(s.id); min(5); await A.resumeSession(s.id); min(2);
const done = await A.endSession(s.id); assert.equal(duration(done), 12 * 60000);
console.log('ok repeated pause/resume excludes paused time');

// no minimum duration, including the very same millisecond
const one = await A.startSession(); t += 1000; assert.equal(duration(await A.endSession(one.id)), 1000);
t += 5; const zero = await A.startSession(); assert.equal(duration(await A.endSession(zero.id)), 1);
assert.equal(formatDuration(1000), '1s'); assert.equal(formatDuration(1), '<1s'); assert.equal(formatDuration(90000), '1m 30s');
t += 5; const twice = await Promise.allSettled([A.startSession(), A.startSession()]);
assert.equal(twice.filter((x) => x.status === 'fulfilled').length, 1);
const live = (await sessions()).find((x) => x.status === 'active'); t += 1000; await A.endSession(live.id);
console.log('ok one-second sessions kept; duplicate starts refused');

// a stuck in-progress session from the old version keeps its time and state
const old = await A.startSession(); min(4); await A.pauseSession(old.id);
await transact(['sessions'], 'readwrite', async (tx) => { const st = tx.objectStore('sessions'); await r(st.put({ ...(await r(st.get(old.id))), taskId: (await byName('A')).id })); });
min(600); const kept = (await view()).active; assert.equal(kept.id, old.id); assert.equal(elapsed(kept, t), 4 * 60000);
t -= 600 * 60000; await A.endSession(old.id);
console.log('ok legacy task-linked in-progress session preserved');

// visibility
let v = await view();
assert.equal(v.visible(today), false); assert.equal(v.overall.total, 0); assert.equal(v.months.length, 0);
assert.equal(v.visible(yesterday), true, 'an untracked past date is not "hidden"');
assert.equal(v.visible(tomorrow), false);
// midnight rollover: the unfinished day stays hidden
t = localMs(tomorrow, '00:30'); v = await view(tomorrow);
assert.equal(v.working, today); assert.equal(v.visible(today), false); assert.equal(v.visible(tomorrow), false);
await A.endDay(today, tomorrow); v = await view(tomorrow);
assert.equal(v.visible(today), true); const total = v.overall.total; assert.ok(total > 16 * 60000);
console.log('ok hidden until finished, including after midnight');
await A.reopenDay(today); v = await view(tomorrow);
assert.equal(v.visible(today), false); assert.equal(v.overall.total, 0);
const count = (await sessions()).length;
await A.endDay(today, tomorrow); v = await view(tomorrow);
assert.equal(v.overall.total, total); assert.equal((await sessions()).length, count);
console.log('ok reopen hides and re-finish restores without duplicates');

// History backfill on a never-tracked date must not become the working day
const past = addDays(today, -20);
await A.saveSession({ dayKey: past, startMs: localMs(past, '09:00'), endMs: localMs(past, '10:00'), historical: true });
v = await view(tomorrow); assert.equal(v.working, tomorrow); assert.equal(v.visible(past), true);
assert.equal(v.overall.total, total + 3600000);
const next = await A.startSession(); assert.equal(next.dayKey, tomorrow);
min(20);
// an overlap error never prints the hidden session's times
await assert.rejects(A.saveSession({ dayKey: past, startMs: next.startDateTime - 1000, endMs: t }), (e) => e.code === 'overlap' && !/\d:\d\d/.test(e.message));
await A.endSession(next.id);
console.log('ok backfill is finished history; overlap message leaks nothing');

// History task edits: sessions untouched, closed day stays closed
const snapS = await sessions(), days = (await db()).days;
await G.addTaskOn(past, 'Missed'); const m = await byName('Missed'); assert.equal(m.status, 'done');
await G.editTask(m.id, past, 'Missed 2'); await G.deleteOccurrence(m.id, past);
assert.deepEqual(await sessions(), snapS); assert.deepEqual((await db()).days, days);
await G.addTask('Gone'); const g = await byName('Gone'); await G.deleteOccurrence(g.id, todayKey());
assert.ok(!G.activeTasks((await db()).tasks, addDays(todayKey(), 1)).some((x) => x.id === g.id));
console.log('ok history edits stay local; deleted open task does not return');

// backup round trip keeps every record
const file = JSON.stringify(B.buildBackup(await db())), full = await db();
await A.deleteAllData();
await B.applyImport(B.planImport(B.parseBackup(file), await db()));
const back = await db();
for (const k of ['sessions', 'days', 'tasks', 'goals', 'cycles']) assert.equal(back[k].length, full[k].length, k);
assert.deepEqual(back.sessions.map(duration).sort(), full.sessions.map(duration).sort());
console.log('ok backup restores all records and durations');
process.exit(0);
