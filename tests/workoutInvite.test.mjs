import assert from 'node:assert/strict';
import test from 'node:test';
import { inviteGroup, inviteTime, reminderAt } from '../src/workoutInvite.ts';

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
