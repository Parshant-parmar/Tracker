import 'fake-indexeddb/auto';
import assert from 'node:assert/strict';
import * as G from '../src/lib/goals.js';
import { startSession, endSession, deleteSession } from '../src/lib/actions.js';
import { transact, r } from '../src/lib/db.js';
import { todayKey } from '../src/lib/time.js';
const all = (s) => transact([s], 'readonly', (tx) => r(tx.objectStore(s).getAll()));
await G.saveGoal({ name: 'AI', taskName: 'NumPy', deadline: '2099-01-01' }, 'active');
const [task] = await all('tasks');
const s = await startSession();
await endSession(s.id);
// History deletion of a task leaves sessions byte-for-byte alone, including old links.
await transact(['sessions'], 'readwrite', async (tx) => { await r(tx.objectStore('sessions').put({ ...(await r(tx.objectStore('sessions').get(s.id))), taskId: task.id, goalId: task.goalId })); });
const before = await all('sessions');
await G.deleteOccurrence(task.id, todayKey());
await G.savePlan(todayKey());
assert.deepEqual(await all('sessions'), before);
assert.equal((await all('tasks')).length, 1, 'record kept, not regenerated');
assert.equal(G.tasksOn(await all('tasks'), todayKey(), todayKey()).length, 0);
// Session deletion leaves tasks alone.
const tasks = await all('tasks');
await deleteSession(s.id);
assert.deepEqual(await all('tasks'), tasks);
console.log('activity tests passed');
