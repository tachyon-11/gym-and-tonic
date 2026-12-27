import assert from 'node:assert/strict';
import test from 'node:test';
import { canReadWearable } from '../src/wearablePermissions.ts';

test('sleep and step reads require independent read permissions', () => {
  const heartRate = { accessType: 'read', recordType: 'HeartRate' };
  const sleep = { accessType: 'read', recordType: 'SleepSession' };
  assert.equal(canReadWearable([heartRate, { ...sleep, accessType: 'write' }], 'SleepSession'), false);
  assert.equal(canReadWearable([sleep], 'SleepSession'), true);
  assert.equal(canReadWearable([sleep], 'Steps'), false);
  assert.equal(canReadWearable([{ accessType: 'read', recordType: 'Steps' }], 'Steps'), true);
});
