import 'fake-indexeddb/auto';
import { JSDOM } from 'jsdom';
import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { loadAll } from '../src/lib/db.js';

const out = await build({ entryPoints: ['src/main.jsx'], bundle: true, write: false, format: 'esm', jsx: 'automatic',
  loader: { '.css': 'empty' }, define: { __APP_VERSION__: '"test"', 'process.env.NODE_ENV': '"development"' } });
const dom = new JSDOM('<!doctype html><div id="root"></div>', { url: 'http://localhost/', pretendToBeVisual: true });
const w = dom.window;
for (const k of ['window', 'document', 'navigator', 'HTMLElement', 'Node', 'Event', 'MouseEvent', 'KeyboardEvent', 'location', 'localStorage', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame']) {
  try { Object.defineProperty(globalThis, k, { value: w[k], configurable: true, writable: true }); } catch {}
}
w.HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', ''); };
w.HTMLDialogElement.prototype.close = function () { this.removeAttribute('open'); };
w.scrollTo = () => {};
globalThis.IS_REACT_ACT_ENVIRONMENT = false;
const errors = []; const ce = console.error; console.error = (...a) => { errors.push(a.join(' ')); ce(...a); };

const code = out.outputFiles[0].text;
await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
const wait = (ms = 60) => new Promise((r) => setTimeout(r, ms));
const $ = (sel, text) => [...w.document.querySelectorAll(sel)].find((e) => !text || e.textContent.trim() === text);
const click = async (el) => { assert.ok(el, 'element missing'); el.dispatchEvent(new w.MouseEvent('click', { bubbles: true })); await wait(); };
await wait(200);

const text = () => w.document.body.textContent;
const main = () => w.document.querySelector('.content').textContent;
const at = async (hash) => { w.location.hash = `/${hash}`; await wait(120); };
const label = (l) => w.document.querySelector(`[aria-label="${l}"]`);
const type = async (el, v) => { Object.getOwnPropertyDescriptor(w.HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new w.Event('input', { bubbles: true })); await wait(); };
const submit = async (el) => { el.closest('form').dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true })); await wait(150); };
const escape = async (el) => { el.dispatchEvent(new w.KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(); };
const DURATION = /\d+h \d+m|\b\d+m\b|\b\d+s\b|\d{1,2}:\d{2}/;
const HIDDEN = 'study statistics will be available after finishing the day';
const step = (m) => console.log('ok', m);
const sessions = async () => (await loadAll()).sessions;

assert.ok($('button', 'Start Session') && !label('New task')); step('home renders, task input hidden');
await click($('button', '+ Add Task'));
assert.equal(w.document.activeElement, label('New task')); step('input opens focused');
await type(label('New task'), 'draft'); await escape(label('New task'));
assert.ok(!label('New task') && !(await loadAll()).tasks.length); step('Escape cancels');
await click($('button', '+ Add Task'));
await type(label('New task'), '   '); assert.ok($('button', 'Add').disabled); await submit(label('New task'));
assert.equal((await loadAll()).tasks.length, 0); step('blank names rejected');
await type(label('New task'), '  Read notes  ');
const form = label('New task').closest('form'); const ev = () => form.dispatchEvent(new w.Event('submit', { bubbles: true, cancelable: true }));
ev(); ev(); await wait(200);
assert.deepEqual((await loadAll()).tasks.map((x) => x.name), ['Read notes']); assert.ok(!label('New task')); step('submit saves once, trimmed, and closes');
// failed save: text survives
await click($('button', '+ Add Task')); await type(label('New task'), 'Keep me');
const add = w.IDBObjectStore?.prototype ?? globalThis.IDBObjectStore.prototype; const realAdd = add.add;
add.add = function () { throw new Error('disk full'); }; const quiet = console.error; console.error = () => {};
await submit(label('New task'));
add.add = realAdd; console.error = quiet;
assert.equal(label('New task').value, 'Keep me'); assert.ok(text().includes('couldn’t save this task')); step('failed save keeps text and says so');
await submit(label('New task')); assert.equal((await loadAll()).tasks.length, 2); step('retry succeeds');
const row = w.document.querySelector('li.task');
assert.ok(!/Start|Studying/.test(row.textContent)); step('task rows carry no timer controls');

await click($('button', 'Start Session'));
assert.ok($('button', 'End Session') && !$('button', 'Start Session') && text().includes('Studying'));
assert.ok(!text().includes('General Study') && !DURATION.test(w.document.querySelector('.status').textContent)); step('active session shows status and controls only');
await click(label('Complete Read notes'));
assert.equal((await sessions()).filter((x) => x.status === 'active').length, 1); step('completing a task keeps the session');
await click($('button', 'Pause')); assert.ok(text().includes('Paused') && $('button', 'Resume'));
await at('history'); await at(''); assert.ok($('button', 'Resume')); step('paused state survives navigation');
await click($('button', 'Resume'));
await click($('button', 'End Session'));
assert.ok($('button', 'Start Session') && !text().includes('Session recorded') && !w.document.querySelector('.toast')); step('session ends silently');

const checkHidden = async (hash) => {
  await at(hash);
  assert.ok(main().includes(HIDDEN), `${hash}: note`);
  assert.equal(main().split(HIDDEN).length - 1, 1, `${hash}: note once`);
  assert.ok(!DURATION.test(main()) && !/Total Study Time|Longest|Total sessions/.test(main()), `${hash}: ${main()}`);
};
for (const h of ['history', 'stats', 'monthly']) await checkHidden(h);
step('History, Analytics, Monthly hide the open day');
await at('history'); await click($('button', 'Modify'));
assert.ok(!$('button', '+ Add Session') && $('button', '+ Add Task') && label('Status of Read notes')); await checkHidden('history');
step('Modify on the open day: tasks editable, sessions hidden');

await at(''); await click($('button', 'End for the Day')); await wait(150);
assert.ok(text().includes('Total Study Time') && text().includes('Tasks Completed') && text().includes('1/2') && text().includes('Plan for') && $('h2', 'Study Sessions')); step('End for the Day reveals report above the plan');
await at('stats'); await checkHidden('stats'); assert.equal((await loadAll()).days.length, 0); step('leaving without finishing hides it again');

await at(''); await click($('button', 'End for the Day')); await wait(150);
await click($('button', '+ Add Task')); await type(label('New task'), 'Tomorrow item');
await click($('button', 'Finish for Today')); await wait(250);
assert.ok((await loadAll()).tasks.some((x) => x.name === 'Tomorrow item')); step('pending planning text is saved on finish');
assert.ok(text().includes('You’re done for today.') && !$('button', 'Start Session')); step('closed home');
await click($('button', 'View Today’s Report')); await wait(100);
assert.ok(main().includes('Total Study Time') && $('h2', 'Tasks') && $('h2', 'Study Sessions') && DURATION.test(main()));
assert.ok(!$('button', '+ Add Session') && !label('Delete task Read notes')); step('report is separated; no edit controls outside Modify');
await click($('button', 'Modify')); assert.ok($('button', '+ Add Session') && label('Delete task Read notes'));
const n = (await sessions()).length;
await click(label('Delete task Read notes')); await click([...w.document.querySelectorAll('dialog button')].find((b) => b.textContent === 'Delete')); await wait(120);
assert.equal((await sessions()).length, n); assert.equal((await loadAll()).days[0].status, 'completed'); step('deleting history task keeps sessions and closed day');
await at('stats'); assert.ok(main().includes('Total study time') && !main().includes(HIDDEN)); step('finished day appears in Analytics');
await at(''); await click(label('More') ?? $('summary', '⋯')); await click($('button', 'Reopen Day'));
await click([...w.document.querySelectorAll('dialog button')].find((b) => b.textContent === 'Reopen Day')); await wait(150);
assert.ok($('button', 'Start Session')); await checkHidden('history'); step('reopening hides it again');

for (const h of ['goals', 'achievements', 'exam', 'settings']) { await at(h); assert.ok(w.document.querySelector('h1'), h); }
step('remaining routes render');
assert.equal(errors.filter((e) => !/act\(/.test(e)).length, 0, errors.join('\n'));
console.log('UI workflow test passed');
process.exit(0);
