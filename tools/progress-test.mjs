import assert from 'node:assert/strict';
import { streak, heatCells, goalOf, setGoal, trimWeek, weekTotals, todayStamp, dayKey, DEFAULT_GOAL, KEEP_DAYS } from '../src/progress.ts';

const d = new Date(2026, 11, 2); // 2 Dec 2026 Wednesday
assert.equal(todayStamp(d), '2026-12-2');
assert.equal(dayKey(1, d), '2026-12-1');

const week = {
  '2026-12-2': { ayahs: ['1:1'], errors: 0 },
  '2026-12-1': { ayahs: ['1:2'], errors: 1 },
  '2026-11-30': { ayahs: ['1:3'] },
  '2026-11-28': { ayahs: ['2:1'] }, // gap on 29th
};
assert.equal(streak(week, d), 3); // today + yesterday + 30 Nov
const noToday = { ...week }; delete noToday['2026-12-2'];
assert.equal(streak(noToday, d), 2); // today empty, still counts 1 Dec and 30 Nov
assert.equal(streak({}, d), 0);

const totals = weekTotals(week, d);
assert.equal(totals.ayahs, 4); // 4 ayahs in the last 7 days (28 Nov is within 7 days? 2,1,30,29,28,27,26 — yes 28 Nov)
assert.equal(totals.errors, 1);

const cells = heatCells(week, d, 2);
assert.equal(cells.length, 14);
assert.ok(cells.some((c) => c.d === '2026-12-2' && c.n === 1 && c.level === 1));
assert.equal(cells[0].d <= cells[cells.length - 1].d, true);
// Monday-first: 2 Dec 2026 is Wednesday, last cell of a 2-week grid should be Sunday 6 Dec
assert.equal(cells[cells.length - 1].d, '2026-12-6');

const old = { '2020-1-1': { ayahs: ['1:1'] }, '2026-12-2': { ayahs: ['1:1'] } };
assert.ok(!('2020-1-1' in trimWeek(old, d)));
assert.ok('2026-12-2' in trimWeek(old, d));
assert.equal(KEEP_DAYS, 120);

globalThis.localStorage = { m: {}, getItem(k){ return this.m[k]??null; }, setItem(k,v){ this.m[k]=String(v); } };
assert.equal(goalOf(), DEFAULT_GOAL);
assert.equal(setGoal(10), 10);
assert.equal(goalOf(), 10);
assert.equal(setGoal(7), DEFAULT_GOAL); // not in GOALS
console.log('progress tests ok');
