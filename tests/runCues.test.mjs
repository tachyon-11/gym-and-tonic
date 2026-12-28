import assert from 'node:assert/strict';
import test from 'node:test';
import { heartRateBpm, runCueTracker } from '../src/runCues.ts';
import { languages } from '../src/languages.ts';
import { runCueText } from '../src/runCueCopy.ts';

test('all supported languages localize progress, pace, and encouragement cues', () => {
  const cues = [{ km: 2, goal: true }, { kind: 'fast' }, { kind: 'slow' }, { encourage: true }];
  for (const language of Object.keys(languages).filter(code => code !== 'en-IN')) {
    for (const cue of cues) {
      const spoken = runCueText(cue, language);
      assert.match(spoken, /\p{Letter}/u, language);
      assert.notEqual(spoken, runCueText(cue, 'en-IN'), language);
      assert.doesNotMatch(spoken, /\{km\}/);
      if (cue.km) assert.match(spoken, /2/);
    }
  }
});

test('heart-rate measurement handles both packet widths and rejects bad contact or truncated data', () => {
  const parse = (...bytes) => heartRateBpm(Uint8Array.from(bytes));
  assert.equal(parse(0, 143), 143);
  assert.equal(parse(7, 170, 0), 170);
  assert.equal(parse(4, 143), undefined);
  assert.equal(parse(1, 143), undefined);
  assert.equal(parse(1, 0, 1), undefined);
});

test('pace alerts need a sustained deviation and do not repeat until pace changes', () => {
  const track = runCueTracker({ km: 5, pace: 360 });
  const sample = (at, pace) => track({ at: at * 1000, metres: 0, pace });
  assert.equal(sample(0, 300), undefined);
  assert.equal(sample(29, 300), undefined);
  assert.equal(sample(30, 300)?.kind, 'fast');
  assert.equal(sample(100, 300), undefined);
  assert.equal(sample(101, 400), undefined);
  assert.equal(sample(130, undefined), undefined);
  assert.equal(sample(131, 400), undefined);
  assert.equal(sample(161, 400)?.kind, 'slow');
});

test('encouragement rides with a kilometre cue, and the distance goal fires once', () => {
  const track = runCueTracker({ km: 3.5, pace: 360 });
  const sample = (at, metres) => track({ at: at * 1000, metres, pace: 360 });
  assert.equal(sample(100, 999), undefined);
  assert.equal(sample(101, 1000)?.km, 1);
  assert.equal(sample(110, 1001), undefined);
  assert.equal(sample(301, 2000)?.encourage, true);
  assert.equal(sample(401, 3000)?.encourage, undefined);
  assert.equal(sample(402, 3500)?.goal, true);
  assert.equal(sample(403, 3501), undefined);
});

test('a quiet stretch gets encouragement only when current pace is on target', () => {
  const track = runCueTracker({ km: 5, pace: 600 });
  const sample = (at, pace) => track({ at: at * 1000, metres: 600, pace });
  assert.equal(sample(0, 600), undefined);
  assert.equal(sample(299, 600), undefined);
  assert.equal(sample(300, undefined), undefined);
  assert.equal(sample(301, 640), undefined);
  assert.equal(sample(302, 600)?.encourage, true);
  assert.equal(sample(601, 600), undefined);
  assert.equal(sample(602, 600)?.encourage, true);
});
