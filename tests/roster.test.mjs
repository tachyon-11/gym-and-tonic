import test from 'node:test';
import assert from 'node:assert/strict';
import { demoProfile } from '../src/demoProfile.ts';
import { savedSessions } from '../src/history.ts';
import {
  availabilityGroups,
  demoPeople,
  examples,
  filterRoster,
  matchFacts,
  suggestedMember,
  status,
  toggleIntent,
} from '../src/roster.ts';

test('each demo session has independent, dated workouts and no cloud outbox', () => {
  const now = new Date('2026-12-26T12:00:00Z');
  const first = demoProfile(now);
  const second = demoProfile(now);
  first.history[0].reps = 999;
  first.runs[0].km = 999;
  first.goals.length = 0;
  assert.notEqual(second.history[0].reps, 999);
  assert.notEqual(second.runs[0].km, 999);
  assert.ok(second.goals.length);
  const sessions = savedSessions(second);
  assert.ok(sessions.some((session) => session.run));
  assert.ok(sessions.some((session) => session.sets.length));
  assert.ok(sessions.every((session) => Date.parse(session.date) <= now.getTime()));
  assert.equal(second.pendingWrites, undefined);
});

test('group by availability without duplicating multi-interest people or exposing Solo interests', () => {
  const multi = { ...demoPeople[0], modes: ['Alternate', 'Spotting'] };
  const solo = { ...demoPeople[1], modes: ['Alternate', 'Solo'] };
  const groups = availabilityGroups([multi, solo, ...demoPeople.slice(2)]);
  assert.deepEqual(
    groups.flatMap(([, people]) => people.map((p) => p.id)),
    ['mira', 'kabir', 'dev', 'ujjwal', 'tara'],
  );
  assert.equal(groups[1][0], 'Solo today');
  assert.deepEqual(availabilityGroups(demoPeople)[0][1], demoPeople.slice(0, 2));
});

test('availability filters preserve the original people and independent score horizons', () => {
  const names = (filter) => filterRoster(demoPeople, filter).map((p) => p.name);
  assert.deepEqual(names('Everyone'), ['Mira', 'Kabir', 'Dev', 'Tara', 'Ujjwal']);
  assert.deepEqual(names('Alternates'), ['Mira', 'Kabir']);
  assert.deepEqual(names('Spotters'), ['Dev', 'Ujjwal']);
  assert.deepEqual(names('Partners'), ['Tara']);
  assert.equal(examples.dev.today, null);
  assert.equal(examples.dev.regular.score, 32);
  assert.deepEqual(filterRoster(demoPeople, 'Spotters', ['dev','ujjwal']), []);
  assert.deepEqual(names('Spotters'), ['Dev', 'Ujjwal']);
});

test('spotting recommendations require a shared exercise and complementary non-solo intent', () => {
  const viewer = {modes:['Need a spot'], current:'Bench press',window:'Morning',frequency:'4 days a week'};
  const spotter = demoPeople.find(m => m.id === 'ujjwal');
  const people = [demoPeople[0], {...spotter, current:'Squat'}, {...spotter, modes:['Solo','Spotting']}, spotter];
  assert.equal(suggestedMember(people,viewer),spotter);
  assert.equal(suggestedMember(people,{...viewer,current:''}),undefined);
  assert.equal(suggestedMember(people,{...viewer,modes:['Solo','Need a spot']}),undefined);
  assert.deepEqual(matchFacts(viewer,spotter),['You’re both benching.','{name} is happy to spot.','You train on similar schedules.']);
  assert.deepEqual(matchFacts({...viewer,window:undefined},spotter),['You’re both benching.','{name} is happy to spot.']);
  assert.deepEqual(matchFacts(viewer,people[2]),[]);
});

test('Solo masks invitations and preserves selections when toggled off', () => {
  const open = toggleIntent(['Alternate'], 'Spotting');
  const solo = toggleIntent(open, 'Solo');
  assert.equal(status(solo), 'Solo today');
  const people = [{ ...demoPeople[0], modes: solo }];
  assert.equal(filterRoster(people, 'Everyone').length, 1);
  assert.equal(filterRoster(people, 'Alternates').length, 0);
  assert.deepEqual(toggleIntent(solo, 'Solo'), open);
  assert.deepEqual(toggleIntent(['Partner'], 'Partner'), []);
});

test('unset availability and explicit At the gym share a group without appearing in intent filters', () => {
  const people = [
    { ...demoPeople[0], modes: [] },
    { ...demoPeople[1], modes: ['At the gym'] },
  ];
  assert.deepEqual(availabilityGroups(people), [['At the gym', people]]);
  assert.deepEqual(filterRoster(people, 'Everyone'), people);
  assert.deepEqual(filterRoster(people, 'Spotters'), []);
});
