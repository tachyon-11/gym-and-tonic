import test from 'node:test';
import assert from 'node:assert/strict';
import { classify, detectWorkout, matches, nearby, sample, best } from '../src/session.ts';
import {
  changedRoutine,
  mergeSets,
  parseSets,
  parseWorkout,
  routineTranscript,
  setLabel,
  validSet,
  workoutTemplate,
} from '../src/sets.ts';
import { comebackGap, metrics, savedSessions, shortSummary, summaryInput } from '../src/history.ts';

test('comeback requires two distinct logged days and starts at seven calendar days', () => {
  const now = new Date(2026, 11, 27, 8);
  const last = new Date(2026, 11, 20, 20);
  const log = (day, hour = 12) => ({ date: new Date(2026, 11, day, hour).toISOString(), lift: 'Bench', reps: 8 });
  const profile = { ...sample, history: [log(20), log(20, 20), { date: 'Demo' }, { date: 'invalid' }] };
  assert.equal(comebackGap(profile, now), undefined);
  profile.history.push(log(18), log(28));
  assert.equal(comebackGap(profile, now), String(last.getTime()));
  profile.runs = [{ date: log(21).date, km: 2, minutes: 13 }];
  assert.equal(comebackGap(profile, now), undefined);
});

test('spoken routine names stay separate from exercise names and repeated sets', () => {
  const { name, body } = routineTranscript(
    'Create a routine called push day with bench press three sets of 10 reps at 25 kilograms, then shoulder press two sets of 8 reps at 15 kilograms.',
  );
  assert.equal(name, 'push day');
  assert.deepEqual(parseWorkout(body, ['Bench', 'Shoulder press']), {
    Bench: Array(3).fill({ kg: '25', reps: '10' }),
    'Shoulder press': Array(2).fill({ kg: '15', reps: '8' }),
  });
  const plain = routineTranscript('Bench three sets of ten, squat two sets of eight');
  assert.equal(plain.name, undefined);
  assert.deepEqual(parseWorkout(plain.body, ['Bench', 'Squat']), {
    Bench: Array(3).fill({ kg: '', reps: '10' }),
    Squat: Array(2).fill({ kg: '', reps: '8' }),
  });
});

test('only changes in logged exercise or set counts need a routine decision', () => {
  const template = { moves: ['Bench', 'Squat'], plan: { Bench: [{}], Squat: [{}, {}] } };
  const bench = { lift: 'Bench', kg: 30, reps: 9 };
  const squat = { lift: 'Squat', kg: 50, reps: 5 };
  const entries = [bench, squat, { ...squat, kg: 55 }];
  assert.equal(changedRoutine(template, entries), false);
  assert.equal(changedRoutine(template, [bench, squat]), true);
  assert.equal(changedRoutine(template, [...entries, squat]), true);
  assert.equal(changedRoutine(template, [bench, bench, squat]), true);
  assert.equal(changedRoutine(template, [bench, squat, { lift: 'Deadlift' }]), true);
  assert.equal(changedRoutine({ moves: ['Bench'] }, [bench, bench, bench]), false);
});

test('partial sets retain only known metrics without counting missing reps as volume', () => {
  assert.ok(validSet({ kg: '22.5', reps: '' }));
  assert.ok(validSet({ kg: '', reps: '7' }));
  assert.ok(!validSet({ kg: '', reps: '' }));
  assert.ok(!validSet({ kg: '15', reps: '0' }));
  assert.ok(!validSet({ kg: '1501', reps: '' }));
  const sets = [
    { kg: 22.5, reps: null },
    { kg: null, reps: 7 },
  ];
  assert.deepEqual(sets.map(setLabel), ['22.5 kg', '7 reps']);
  assert.equal(metrics({ sets }), '2 sets · 7 reps');
});

test('template keeps only logged targets, in order, without comments or session metadata', () => {
  const entry = { lift: 'Bench', kg: 30, reps: 8, note: 'Easy', sessionId: 'a' };
  assert.deepEqual(
    workoutTemplate([entry, { ...entry, reps: null }, { ...entry, lift: 'Squat', kg: null }]),
    {
      Bench: [
        { kg: 30, reps: 8 },
        { kg: 30, reps: null },
      ],
      Squat: [{ kg: null, reps: 8 }],
    },
  );
});

test('saved sessions separate same-date logs and group legacy sets without demo rows', () => {
  const date = '2026-12-20T12:00:00.000Z';
  const set = { date, lift: 'Bench', kg: 20, reps: 8 };
  const sessions = savedSessions({
    ...sample,
    history: [
      ...sample.history,
      set,
      set,
      {
        ...set,
        sessionId: 'a',
        details: { name: 'Morning', place: 'Private gym', comment: 'Felt strong' },
      },
      { ...set, sessionId: 'a', kg: null, note: 'Last rep slow' },
      { ...set, sessionId: 'b' },
    ],
    runs: [{ date: '2026-12-21T10:00:00Z', km: 5, minutes: 27.5, effort: 7 }],
  });
  assert.equal(sessions.length, 4);
  assert.equal(metrics(sessions[0]), '5 km · 27.5 min · 5:30 /km');
  assert.equal(sessions.at(-1).sets.length, 2);
  const morning = sessions.find((s) => s.id === 'a');
  assert.equal(morning.name, 'Morning');
  assert.equal(morning.place, 'Private gym');
  assert.equal(metrics(morning), '2 sets · 16 reps · 160 kg × reps');
  const input = summaryInput(morning);
  assert.equal(input.comment, 'Felt strong');
  assert.equal(input.sets[1].note, 'Last rep slow');
  assert.doesNotMatch(JSON.stringify(input), /Private gym|Morning|sessionId/);
});

test('recaps reject empty responses and cap long or multiline output', () => {
  assert.throws(() => shortSummary('  '));
  assert.equal(shortSummary('One\nTwo\nThree\nFour'), 'One Two Three');
  assert.ok(shortSummary('Long '.repeat(60)).length <= 120);
});

test('workout praise compares only last week at the same lift and weight', () => {
  const bench = { lift: 'Bench', kg: 25, reps: 10, date: '2026-12-25T12:00:00' };
  const session = { date: bench.date, sets: [bench] };
  const last = { ...bench, date: '2026-12-19T12:00:00', reps: 8 };
  const unrelated = [{ ...last, kg: 20 }, { ...last, lift: 'Squat' }, { ...last, date: '2026-12-21T12:00:00' }];
  assert.equal(summaryInput(session, unrelated).improvement, undefined);
  assert.equal(summaryInput(session, [last, { ...last, reps: 11 }]).improvement, undefined);
  assert.equal(summaryInput(session, [last]).improvement.lastWeekBestReps, 8);
  assert.equal(summaryInput(session).oneLine, true);
  assert.equal(shortSummary('Great work!\nSecond sentence.', true), 'Great work!');
  assert.equal(summaryInput({ ...session, comment: 'Felt strong' }).oneLine, false);
  assert.equal(summaryInput({ ...session, sets: [{ ...bench, note: 'Heavy' }] }).oneLine, false);
});

test('numbered voice comments update only the intended set and preserve omitted weights', () => {
  const moves = ['Bench', 'Incline bench'];
  const result = parseWorkout('I did incline bench first set 10 reps feeling good', moves);
  assert.deepEqual(result, {
    'Incline bench': [{ position: 1, reps: '10', kg: '', note: 'feeling good' }],
  });
  const rows = mergeSets([], result['Incline bench']);
  const second = parseWorkout(
    'Incline bench second set 8 reps at 25 kg note rep 7 was slow',
    moves,
  );
  const both = mergeSets(rows, second['Incline bench']);
  assert.deepEqual(both[0], rows[0]);
  assert.deepEqual(both[1], { kg: '25', reps: '8', note: 'rep 7 was slow' });
  assert.equal(mergeSets(both, parseSets('second set 9 reps felt better'))[1].kg, '25');
});

test('exercise last fills the first blank row and repeated dictation extends the draft', () => {
  assert.deepEqual(parseWorkout('Add exercise squat', ['Squat']), { Squat: [] });
  assert.deepEqual(parseSets('add another set of 8 reps at 20kg'), [{ kg: '20', reps: '8' }]);
  const blank = { kg: '', reps: '' };
  const first = parseWorkout('I did 4 reps 20 kg on bench', ['Bench']).Bench;
  const rows = mergeSets([blank, blank, blank], first);
  assert.deepEqual(rows, [{ kg: '20', reps: '4' }, blank, blank]);
  const three = parseSets('I did 3 sets of 10 reps with 25 kg');
  const expected = Array(3).fill({ kg: '25', reps: '10' });
  assert.deepEqual(mergeSets(rows, three), [rows[0], ...expected]);
  assert.deepEqual(mergeSets([blank, blank, blank], parseSets('4 sets of 10 reps with 25 kg')), [
    ...expected,
    expected[0],
  ]);
  assert.equal(parseSets('3 sets of 1- reps with 25 kg'), undefined);
});

test('follow-up comments and corrections preserve measurements and other sets', () => {
  const rows = mergeSets([], parseSets('3 sets of 10 reps with 25 kg'));
  const note = parseSets('I felt a bit tired after logging my second set.');
  const updated = mergeSets(rows, note);
  assert.deepEqual(updated[1], { kg: '25', reps: '10', note: 'felt a bit tired' });
  assert.equal(updated[0], rows[0]);
  assert.equal(updated[2], rows[2]);
  assert.equal(mergeSets([], note), undefined);
  const edited = mergeSets(updated, parseSets('change second set to 8 reps'));
  assert.deepEqual(mergeSets(edited, parseSets('set 2 22.5 kg'))[1], {
    kg: '22.5',
    reps: '8',
    note: 'felt a bit tired',
  });
  assert.equal(
    mergeSets(rows.slice(0, 2), parseSets('felt a bit tired'))[1].note,
    'felt a bit tired',
  );
});

test('multiple spoken set notes stay separate', () => {
  const result = parseWorkout('Bench first set 10 reps feeling good, second set 8 reps felt hard', [
    'Bench',
  ]);
  assert.deepEqual(
    result.Bench.map((s) => s.note),
    ['feeling good', 'felt hard'],
  );
});

test('workout dictation routes several lifts and rejects partial or unnamed results', () => {
  const moves = ['Bench', 'Squat'];
  assert.deepEqual(
    parseWorkout(
      'I did bench press 2 sets of 8 at 25kg, then squats 10 at 40kg. Bench 6 at 30kg',
      moves,
    ),
    {
      Bench: [
        { kg: '25', reps: '8' },
        { kg: '25', reps: '8' },
        { kg: '30', reps: '6' },
      ],
      Squat: [{ kg: '40', reps: '10' }],
    },
  );
  assert.equal(parseWorkout('Bench 8 at 25kg then squats 3 sets', moves), undefined);
  assert.equal(parseWorkout('3 sets of 8 at 25kg', moves), undefined);
});
import { lastSet, progressRange, weeklyStats } from '../src/stats.ts';

test('rolling presets include today and handle leap years and short months', () => {
  const now = new Date(2024, 2, 31, 12);
  assert.deepEqual(progressRange('Last 7 days', now).start, new Date(2024, 2, 25));
  assert.deepEqual(progressRange('Last 4 weeks', now).start, new Date(2024, 2, 4));
  assert.deepEqual(progressRange('Last month', now).start, new Date(2024, 2, 1));
  assert.equal(progressRange('Last 7 days', now).end.getTime(), now.getTime());
});

test('custom ranges include both local days and clip partial weeks for runs and sets', () => {
  const now = new Date(2026, 11, 25, 8);
  const period = { from: '2026-12-20', to: '2026-12-21' };
  const { start, end } = progressRange(period, now);
  const entries = [19, 20, 21, 22].map((day) => ({
    date: new Date(2026, 11, day, 23, 59, 59, 999).toISOString(),
    lift: 'Bench',
    reps: 5,
    kg: 20,
  }));
  const stats = weeklyStats(entries, start, end, [
    { date: start.toISOString(), km: 3, minutes: 18 },
  ]);
  assert.equal(stats.volume, 200);
  assert.deepEqual(
    stats.buckets.map((b) => b.days.size),
    [1, 1],
  );
  assert.equal(stats.buckets[0].runs.length, 1);
  const oneDay = progressRange({ ...period, from: period.to }, now);
  assert.equal(weeklyStats(entries, oneDay.start, oneDay.end).sets.length, 1);
  for (const to of ['2026-12-19', '2026-12-26', '2026-02-30', '']) {
    assert.equal(progressRange({ ...period, to }, now), null);
  }
});

test('progress counts distinct training days, volume, custom moves and Monday boundaries', () => {
  const day = new Date(2026, 11, 21, 9);
  const entry = { lift: 'Bench', kg: 25, reps: 10, date: day.toISOString() };
  const stats = weeklyStats(
    [
      entry,
      { ...entry, lift: 'Custom' },
      { ...entry, date: new Date(2026, 11, 20, 22).toISOString() },
      ...sample.history,
    ],
    1,
    day,
  );
  assert.equal(stats.buckets[0].days.size, 1);
  assert.equal(stats.volume, 500);
  assert.equal(stats.distribution[0], 1);
  assert.equal(stats.unassigned, 1);
});

test('translated dictation preserves a weight-first set group without accepting unknown load units', () => {
  assert.deepEqual(parseWorkout('Bench press, 25 kg weight, 3 sets of 10 reps.', ['Bench']), {
    Bench: Array.from({ length: 3 }, () => ({ kg: '25', reps: '10' })),
  });
  assert.equal(parseWorkout('Bench press, 25 lb weight, 3 sets of 10 reps.', ['Bench']), undefined);
});

test('dictation keeps rep order and expands a repeated rep count', () => {
  assert.deepEqual(
    parseSets('I did 3 sets 10, 9, 12 with 25 kg.'),
    ['10', '9', '12'].map((reps) => ({ kg: '25', reps })),
  );
  assert.deepEqual(
    parseSets('Three sets of eight reps at twenty-five kilograms'),
    Array(3).fill({ kg: '25', reps: '8' }),
  );
  assert.deepEqual(parseSets('22.5 kg for ten and nine reps'), [
    { kg: '22.5', reps: '10' },
    { kg: '22.5', reps: '9' },
  ]);
});
test('unclear weights, missing or inconsistent reps never overwrite sets', () => {
  for (const phrase of [
    '3 sets 10 9 with 25kg',
    '3 sets with 25kg',
    '8 at 25kg and 10 at 20kg',
    '10 reps',
    '10 at -25kg',
    '0 sets 8 with 25kg',
  ])
    assert.equal(parseSets(phrase), undefined);
});

test('goals, schedule and PRs outrank just sharing a session; contacts stay private', () => {
  assert.equal(matches(sample, 'Legs', 0)[0].name, 'Arjun S.');
  const swimmer = {
    ...sample,
    goals: classify('hybrid athlete, swimming'),
    time: 'Morning',
    days: ['Wed'],
    split: 'Upper / Lower',
    email: 'private',
    history: [],
  };
  const result = matches(swimmer, 'Push', 0);
  assert.equal(result[0].name, 'Mira K.');
  assert.deepEqual(Object.keys(result[0]).sort(), ['name', 'score', 'sharedDays', 'why']);
  assert.equal(matches(sample, 'Push', 1).length, 1);
  assert.equal(nearby(12.9784, 77.6408).name, 'Indiranagar');
  assert.equal(nearby(12.981, 77.6408), undefined);
  assert.equal(nearby(12.9794, 77.6408, 50), undefined);
  assert.equal(nearby(12.9794, 77.6408, 20).name, 'Indiranagar');
});

test('regular matches require shared days and time, not the same workout today', () => {
  const profile = { ...sample, days: ['Tue', 'Wed'], time: 'Evening' };
  const regulars = matches(profile, 'Push', 0, true);
  assert.deepEqual(regulars, matches(profile, 'Pull', 0, true));
  assert.deepEqual(
    regulars.map((m) => m.sharedDays),
    [['Tue'], ['Tue']],
  );
  assert.deepEqual(matches({ ...profile, days: ['Wed'] }, 'Legs', 0, true), []);
});

test('routine history ignores demos and backfills; a run counts once per training day', () => {
  const now = new Date(2026, 11, 25, 18);
  const last = { date: new Date(2026, 11, 25, 12).toISOString(), lift: 'Bench', kg: 42, reps: 6 };
  const prior = { ...last, kg: 50 };
  const history = [
    prior,
    last,
    { ...prior, date: new Date(2026, 11, 24, 12).toISOString() },
    ...sample.history,
  ];
  assert.equal(lastSet(history, 'Bench'), last);
  assert.equal(lastSet(history, 'Squat'), undefined);
  const run = { date: last.date, km: 4, minutes: 24, effort: 6 };
  assert.equal(weeklyStats([last], 1, now, [run]).buckets[0].days.size, 1);
  assert.equal(weeklyStats([], 1, now, [run]).buckets[0].days.size, 1);
});

test('a lighter set does not replace a PR and sports stay distinct', () => {
  assert.equal(best([...sample.history, { lift: 'Bench', kg: 35 }], 'Bench'), 60);
  assert.deepEqual(classify('get jacked for football and cricket'), [
    'Build muscle',
    'Football',
    'Cricket',
  ]);
});

test('recognises Hinglish workout cues without guessing ambiguous days', () => {
  assert.equal(detectWorkout('Aaj chest hai'), 'Push');
  assert.equal(detectWorkout('Back day'), 'Pull');
  assert.equal(detectWorkout('chest and legs'), undefined);
  assert.equal(detectWorkout('spot chahiye'), undefined);
});
