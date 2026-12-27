import assert from 'node:assert/strict';
import test from 'node:test';
import { inviteTime } from '../src/workoutInvite.ts';

test('invite date and time use local time and reject rollover and invalid times', () => {
  assert.equal(inviteTime('2028-02-29', '07:05'), new Date(2028, 1, 29, 7, 5).getTime());
  for (const [date, time] of [['2027-02-29', '07:05'], ['2028-02-29', '24:00'], ['2028-02-29', '07:05:30'], ['2028-02-29', ''], ['2028-2-9', '07:05']]) {
    assert.ok(Number.isNaN(inviteTime(date, time)));
  }
});
