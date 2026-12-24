# Sections 28–35: change report

## 1. Summary
Tasks and study time are now independent. One general Start Session button is the only way to start. History shows a selected date with separate Tasks and Study Sessions sections. Study time is hidden until a day is finished, through one rule (`studyVisible` in `src/lib/logic.js`). Add Task is one shared component.

## 2. Modified files (under study-time-tracker/)
- Added: `src/components/AddTask.jsx`, `src/components/HiddenNote.jsx`, `CHANGES.md`
- Removed: `src/screens/History.jsx` (History and the day report are now one screen, `DayView.jsx`)
- Changed: `README.md`, `src/App.jsx`, `src/store.jsx`, `src/styles.css`
- Components: `Activity`, `SessionForm`, `SessionRow`, `Summary`, `TaskParts`, `Tasks`, `Timer`
- Lib: `actions.js`, `goals.js`, `logic.js`, `time.js`
- Screens: `CycleReport`, `DayView`, `Goals`, `Home`, `MonthReport`, `Monthly`, `Plan`, `Stats`
- Tests: `run`, `ui`, `goals`, `activity`, `tasks`, `recurring`

## 3. Obsolete functionality removed
- Task Start buttons, Studying/Paused row badges, highlighting and the session-switch dialog
- `startSession(taskId)`, the `stop` options, `closeSession`, the startup `repair()` routine that ended sessions, and the unused `deleteTask`
- Stripping session links when a history task was deleted
- Goal and recurring study totals, active study days, total effort
- "Session started/recorded" notifications and task/goal names on the session card

## 4. Bugs fixed
- Reopened days were still counted in 7-day totals and averages.
- The overlap error printed the times of a hidden session.
- Adding a session to an untracked past date made it the current working day, so new study time went to it.
- A session ended in the same millisecond it started was rejected.
- Sessions under a minute could show as "60s", and 90 seconds showed as "2m".
- Finish for Today closed the day even if saving the pending task failed.
- A reopened day with no sessions had no way to be finished again.
- Home offered no Remove for a single goal or recurring occurrence.
- Deleting today's unfinished task from History let it return tomorrow.
- On phones, the two header stats were squeezed into three columns.

## 5. UI/UX
Compact task rows. Add Task beside the heading with Enter, Escape, Add and Cancel. History date arrows, one Modify button, inline rename and a status picker (no browser prompt). Finished-day list moved into a collapsed section. Analytics shows a message, not zeros, before the first finished day.

## 6. Database changes
None. Same schema version (2) and backup format. A History backfill on an untracked past date writes an ordinary completed `days` record.

## 7. Existing data
No migration, clearing or rewriting. Old `taskId`/`goalId` links stay on sessions and survive export/import. An in-progress task-linked session keeps its time and paused state (tested by upgrading from the original build in Chromium).

## 8. Automated tests (`npm test`, all passed)
- `run.mjs`: 68 checks
- `ui.mjs`: 23 workflow steps (jsdom), including a failed save
- `tasks.mjs`: 9 groups for independence, short sessions, visibility, midnight, backfill and backup
- `goals`, `activity`, `pause`, `recurring`: passed
- No lint or type check is configured in the project.

Some old tests asserted the old behaviour (task-linked starts, goal totals, reopened days counted in cycles) and were rewritten.

## 9. Browser tests (headless Chromium, all passed, no page errors)
22 checks: upgrade from the original build, refresh while paused and running, silent end, double click, keyboard task entry, hidden stats via direct links, planning draft recovery, closed day, History edit/add/delete, 390px dark layout, goal celebration, ending the day with a running and a paused session, and a 7-day report with a reopened day.

## 10. Production build
`npm run build` succeeds (JS 229.6 kB, 71.9 kB gzipped; CSS 15.6 kB).

## 11. Limitations and untested
- **Tasks ticked after midnight** count to the new calendar date. If you finish yesterday after midnight, a task ticked at 00:15 shows as unfinished in yesterday's report. The original build did this too; changing it means changing how tasks roll over.
- **Daily goal/recurring tasks** are created by planning at End for the Day. If you skip that, press "Prepare Today" (unchanged behaviour).
- A session left running by the old skipped-task bug is no longer ended automatically. End it yourself and correct its time in History.
- Hiding is on screen only. A backup file and browser developer tools contain raw records, and the import preview can show session counts or times of skipped records.
- Not tested: real phones, Safari, Firefox, two tabs at once, installed web-app mode. Midnight handling was tested with a simulated clock, not in the browser. Exam Mode is covered at data level and route rendering only.

## 12. Requirement checklist
| Section | Status |
|---|---|
| 28 Separate tasks from study tracking | Done |
| 29 No individual goal/recurring time | Done. Daily generation still relies on planning or "Prepare Today" |
| 30 History redesign | Done |
| 31 Reveal only at end of day | Done on screen; see the backup/import limitation |
| 32 Effortless task creation | Done |
| 33 Preserve data | Done |
| 34 Regression testing | Done except the untested items in 11 |
| 35 Deliverables | Done |
