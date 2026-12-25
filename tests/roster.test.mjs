import test from 'node:test';
import assert from 'node:assert/strict';
import {
  availabilityGroups,
  demoPeople,
  examples,
  filterRoster,
  status,
  toggleIntent,
} from '../src/roster.ts';

test('group by availability without duplicating multi-interest people or exposing Solo interests', () => {
  const multi = { ...demoPeople[0], modes: ['Alternate', 'Spotting'] };
  const solo = { ...demoPeople[1], modes: ['Alternate', 'Solo'] };
  const groups = availabilityGroups([multi, solo, ...demoPeople.slice(2)]);
  assert.deepEqual(
    groups.flatMap(([, people]) => people.map((p) => p.id)),
    ['mira', 'kabir', 'dev', 'tara'],
  );
  assert.equal(groups[1][0], 'Solo today');
  assert.deepEqual(availabilityGroups(demoPeople)[0][1], demoPeople.slice(0, 2));
});

test('the original four people have matching filters and independent score horizons', () => {
  const names = (filter) => filterRoster(demoPeople, filter).map((p) => p.name);
  assert.deepEqual(names('Everyone'), ['Mira', 'Kabir', 'Dev', 'Tara']);
  assert.deepEqual(names('Alternates'), ['Mira', 'Kabir']);
  assert.deepEqual(names('Spotters'), ['Dev']);
  assert.deepEqual(names('Partners'), ['Tara']);
  assert.equal(examples.dev.today, null);
  assert.equal(examples.dev.regular.score, 32);
  assert.deepEqual(filterRoster(demoPeople, 'Spotters', ['dev']), []);
  assert.deepEqual(names('Spotters'), ['Dev']);
});

test('Solo masks invitations and preserves selections when toggled off', () => {
  const open = toggleIntent(['Alternate'], 'Spotting');
  const solo = toggleIntent(open, 'Solo');
  assert.equal(status(solo), 'Solo today');
  const people = [{ ...demoPeople[0], modes: solo }];
  assert.equal(filterRoster(people, 'Everyone').length, 1);
  assert.equal(filterRoster(people, 'Alternates').length, 0);
  assert.deepEqual(toggleIntent(solo, 'Solo'), open);
  assert.deepEqual(toggleIntent(['Partner'], 'Partner'), ['Solo']);
});
