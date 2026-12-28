import assert from 'node:assert/strict';
import test from 'node:test';
import { demoPlans, inviteGroup, inviteTime, localDate, localTime, mutualTimes, pastPlans, planWeek, reminderAt, validSlots } from '../src/workoutInvite.ts';

test('only explicitly shared slots suggest future dates in India, rolling over at the exact start', () => {
  const saturday = 5 * 1440 + 420;
  const at = Date.parse('2026-11-07T07:00:00+05:30');
  assert.deepEqual(mutualTimes([], [saturday], at - 1), []);
  assert.deepEqual(mutualTimes([saturday], undefined, at - 1), []);
  assert.deepEqual(mutualTimes([saturday], [0], at - 1), []);
  assert.deepEqual(mutualTimes([0, saturday], [saturday, 0], at - 1), [at, Date.parse('2026-11-08T18:30:00Z')]);
  assert.deepEqual(mutualTimes([saturday], [saturday], at), [Date.parse('2026-11-14T01:30:00Z')]);
  assert.equal(inviteTime(localDate(new Date(at)), localTime(new Date(at))), at);
  for (const slots of [[-30], [10080], [1], ['30'], [0, 0], Array.from({ length: 15 }, (_, i) => i * 30)]) {
    assert.equal(validSlots(slots), false);
  }
  assert.equal(validSlots([0, 10050]), true);
});

test('the demo bridge has eight planned weeks, with Dec 12 moved to Sunday in the same week', () => {
  assert.deepEqual(demoPlans.map(({ at }) => new Date(at).toISOString().slice(0, 16)),
    ['11-07', '11-14', '11-21', '11-28', '12-05', '12-13', '12-19', '12-26'].map((date) => `2026-${date}T01:30`));
  const week = planWeek(demoPlans[5].at);
  assert.equal(week[5], Date.parse('2026-12-12T00:00:00+05:30'));
  assert.equal(week[6], Date.parse('2026-12-13T00:00:00+05:30'));
});

test('only past accepted plans enter the latest twelve, even before the next invite', () => {
  const plans = Array.from({ length: 12 }, (_, i) => ({ ...demoPlans[0], at: 12 - i }));
  const current = { ...plans[0], at: 13 };
  assert.deepEqual(pastPlans(plans, current, 12), plans);
  assert.deepEqual(pastPlans(plans, { ...current, accepted: false }, 13), plans);
  assert.deepEqual(pastPlans(plans, current, 13), [current, ...plans.slice(0, 11)]);
});

test('invite date and time use local time and reject rollover and invalid times', () => {
  assert.equal(inviteTime('2028-02-29', '07:05'), new Date(2028, 1, 29, 7, 5).getTime());
  for (const [date, time] of [['2027-02-29', '07:05'], ['2028-02-29', '24:00'], ['2028-02-29', '07:05:30'], ['2028-02-29', ''], ['2028-2-9', '07:05']]) {
    assert.ok(Number.isNaN(inviteTime(date, time)));
  }
});

test('upcoming invites distinguish received, sent, and confirmed and hide at start time', () => {
  const invite = { id: 'invite', from: 'partner', at: 10_000, routine: 'Upper push', accepted: false };
  assert.equal(inviteGroup(invite, 'partner', 0), 'Received');
  assert.equal(inviteGroup(invite, 'other', 0), 'Sent');
  assert.equal(inviteGroup({ ...invite, accepted: true }, 'partner', 0), 'Confirmed');
  assert.equal(inviteGroup(invite, 'partner', invite.at), undefined);
});

test('only confirmed sessions more than 30 minutes away get a reminder', () => {
  const invite = { id: 'invite', from: 'partner', at: 10_800_000, routine: 'Upper push', accepted: true };
  assert.equal(reminderAt(invite, 0), 9_000_000);
  assert.equal(reminderAt(invite, 9_000_000), undefined);
  assert.equal(reminderAt({ ...invite, accepted: false }, 0), undefined);
});
