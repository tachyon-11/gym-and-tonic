import test from 'node:test';
import assert from 'node:assert/strict';
import { maxBytes, parseDraft, validateBatch, voiceWav } from '../src/VoiceLogData.ts';

const group = {
  exercise: 'Curl', equipment: 'Dumbbell', basis: 'per_hand', count: 2,
  weight: 12.5, unit: 'lb', reps: 8, seconds: null, meters: null, source: 'private',
};
const row = (patch = {}) => parseDraft({ sets: [{ ...group, ...patch }], questions: [] }).rows[0];

test('canonical 16 kHz mono PCM16LE WAV with exact Azure clip bounds', () => {
  const pcm = new Uint8Array(8000);
  pcm.set([0xff, 0x80, 0, 0x7f]);
  const wav = Buffer.from(voiceWav(pcm));
  assert.equal(wav.subarray(0, 44).toString('hex'),
    '52494646641f000057415645666d74201000000001000100803e0000007d00000200100064617461401f0000');
  assert.deepEqual(wav.subarray(44), Buffer.from(pcm));
  assert.equal(voiceWav(new Uint8Array(maxBytes)).byteLength, maxBytes + 44);
  for (const n of [7998, 8001, maxBytes + 2]) assert.throws(() => voiceWav(new Uint8Array(n)));
});

test('review excludes transcript and sources, expands independent sets and preserves pounds', () => {
  const draft = parseDraft({ transcript: 'private', sets: [group], questions: ['Check reps'] });
  assert.ok(!JSON.stringify(draft).includes('private'));
  assert.deepEqual(draft.questions, ['Check reps']);
  const sets = validateBatch(draft.rows);
  const expected = { exercise: { name: 'Curl', equipment: 'Dumbbell', basis: 'PerHand', unit: 'lb' },
    load: 12.5, reps: 8 };
  assert.deepEqual(sets, [expected, expected]);
  assert.notEqual(sets[0].exercise, sets[1].exercise);
});

test('missing weight, basis, equipment or bad edits block the whole batch', () => {
  const missing = row({ weight: null, unit: null });
  assert.equal(missing.load, '');
  for (const change of [missing, row({ basis: 'unknown' }), { equipment: ' ' }, { reps: '1.2' },
    { unit: '' }, { count: '59' }, { load: '1e2' }, { seconds: '10' }, { load: '0' }]) {
    assert.equal(validateBatch([row(), { ...row(), ...change }]), undefined);
  }
  assert.equal(validateBatch([{ ...missing, load: '3,5', unit: 'kg' }])[0].load, 3.5);
  assert.equal(validateBatch([]), undefined);
});

test('timed and bodyweight sets never inherit a load', () => {
  const plain = { weight: null, unit: null, count: 1 };
  const timed = { ...plain, reps: null, seconds: 60 };
  const hold = row({ ...timed, basis: 'hold' });
  const sets = validateBatch([hold, row({ ...timed, basis: 'cardio', meters: 200 }),
    row({ ...plain, basis: 'bodyweight' })]);
  assert.equal(sets[0].seconds, 60);
  assert.equal(sets[1].meters, 200);
  assert.equal(sets[2].reps, 8);
  assert.ok(sets.every(set => !('load' in set)));
  assert.equal(validateBatch([{ ...hold, meters: '5' }]), undefined);
  assert.equal(validateBatch([row({ basis: 'bodyweight' })]), undefined);
});

test('reject malformed and oversized responses rather than silently dropping groups', () => {
  for (const patch of [{ count: 0 }, { count: 59 }, { count: 1.5 }, { weight: '20' },
    { unit: 'oz' }, { basis: 'other' }]) {
    assert.throws(() => parseDraft({ sets: [group, { ...group, ...patch }], questions: [] }));
  }
});
