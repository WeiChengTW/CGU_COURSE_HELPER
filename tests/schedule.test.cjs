const test = require('node:test');
const assert = require('node:assert/strict');
const { parseSlots, coursesConflict } = require('../lib/schedule.js');

const slot = (day, start, end = start) => ({ day, start, end });

test('normalizes explicit slots and removes duplicates', () => {
  assert.deepEqual(parseSlots({ slots: [{ day: 1, start: 3, end: 4 }, { day: 1, start: 3, end: 4 }] }), [slot(1, 3, 4)]);
});

test('accepts a raw Chinese weekday range', () => {
  assert.deepEqual(parseSlots('二 3-4'), [slot(2, 3, 4)]);
});

test('accepts Chinese weekday and period words', () => {
  assert.deepEqual(parseSlots('星期五第2至4節'), [slot(5, 2, 4)]);
});

test('maps API WEEK=2 to Monday', () => {
  assert.deepEqual(parseSlots({ WEEK: 2, CWEEKNAME: '一', S_PTIME: '3', E_PTIME: '4' }), [slot(1, 3, 4)]);
});

test('maps API WEEK=1 to Sunday', () => {
  assert.deepEqual(parseSlots({ WEEK: 1, CWEEKNAME: '日', S_PTIME: 7, E_PTIME: 7 }), [slot(7, 7)]);
});

test('maps API WEEK=7 to Saturday', () => {
  assert.deepEqual(parseSlots({ WEEK: 7, CWEEKNAME: '六', S_PTIME: 1, E_PTIME: 2 }), [slot(6, 1, 2)]);
});

test('reads PTIMELIST array records with actual field names', () => {
  assert.deepEqual(parseSlots({ PTIMELIST: [{ WEEK: 3, CWEEKNAME: '二', S_PTIME: '5', E_PTIME: '6' }] }), [slot(2, 5, 6)]);
});

test('reads PTIMELIST JSON exported by an API response', () => {
  assert.deepEqual(parseSlots({ PTIMELIST: '[{"WEEK":4,"CWEEKNAME":"三","S_PTIME":"2","E_PTIME":"4"}]' }), [slot(3, 2, 4)]);
});

test('reads a single PTIMELIST object', () => {
  assert.deepEqual(parseSlots({ PTIMELIST: { WEEK: 5, CWEEKNAME: '四', S_PTIME: 9, E_PTIME: 9 } }), [slot(4, 9)]);
});

test('decodes a Sunday-first thirteen-period CTIMEMASK', () => {
  const sunday = '0000000000001';
  const monday = '0011000000000';
  assert.deepEqual(parseSlots({ CTIMEMASK: `${sunday}${monday}${'0'.repeat(13 * 5)}` }), [slot(1, 3), slot(1, 4), slot(7, 13)]);
});

test('decodes a fourteen-bit CTIMEMASK with a leading sentinel', () => {
  const monday = '00000110000000';
  assert.deepEqual(parseSlots({ CTIMEMASK: `${'0'.repeat(14)}${monday}${'0'.repeat(14 * 5)}` }), [slot(1, 5), slot(1, 6)]);
});

test('accepts key-value PTIMELIST text', () => {
  assert.deepEqual(parseSlots({ PTIMELIST: 'WEEK=6,CWEEKNAME=五,S_PTIME=2,E_PTIME=4' }), [slot(5, 2, 4)]);
});

test('keeps every meeting in a semicolon-separated CTIMEMASK', () => {
  assert.deepEqual(parseSlots({ CTIMEMASK: '一 3-3;四 3-4' }), [slot(1, 3), slot(4, 3, 4)]);
});

test('accepts a raw key-value schedule record', () => {
  assert.deepEqual(parseSlots('WEEK=2 CWEEKNAME=一 S_PTIME=3 E_PTIME=4'), [slot(1, 3, 4)]);
});

test('normalizes reversed periods', () => {
  assert.deepEqual(parseSlots({ WEEK: 2, S_PTIME: 4, E_PTIME: 3 }), [slot(1, 3, 4)]);
});

test('supports an API time array nested under time', () => {
  assert.deepEqual(parseSlots({ time: [{ WEEK: 2, S_PTIME: 1, E_PTIME: 1 }, { WEEK: 1, S_PTIME: 8, E_PTIME: 9 }] }), [slot(1, 1), slot(7, 8, 9)]);
});

test('adjacent periods do not conflict', () => {
  assert.equal(coursesConflict({ slots: [slot(2, 3)] }, { slots: [slot(2, 4)] }), false);
});

test('overlapping periods conflict inclusively', () => {
  assert.equal(coursesConflict({ slots: [slot(2, 3, 4)] }, { slots: [slot(2, 4, 5)] }), true);
});

test('different weekdays do not conflict', () => {
  assert.equal(coursesConflict({ slots: [slot(2, 3, 4)] }, { slots: [slot(3, 3, 4)] }), false);
});

test('multiple slots conflict when any pair overlaps', () => {
  assert.equal(coursesConflict({ slots: [slot(1, 1), slot(5, 8, 9)] }, { slots: [slot(5, 9)] }), true);
});

test('different known terms never conflict', () => {
  assert.equal(coursesConflict({ term: '115-1', slots: [slot(2, 3)] }, { term: '115-2', slots: [slot(2, 3)] }), false);
});

test('API academic year and term are used for term isolation', () => {
  assert.equal(coursesConflict({ ACADMICYEAR: 115, ACADMICTERM: 1, slots: [slot(2, 3)] }, { ACADMICYEAR: 115, ACADMICTERM: 2, slots: [slot(2, 3)] }), false);
});

test('unknown terms still compare schedule slots', () => {
  assert.equal(coursesConflict({ slots: [slot(2, 3)] }, { slots: [slot(2, 3)] }), true);
});

test('missing or invalid schedules are safe and non-conflicting', () => {
  assert.deepEqual(parseSlots(null), []);
  assert.deepEqual(parseSlots({ PTIMELIST: [{ WEEK: 'not-a-day', S_PTIME: 'x', E_PTIME: 'y' }] }), []);
  assert.equal(coursesConflict({}, { slots: [slot(1, 1)] }), false);
});
