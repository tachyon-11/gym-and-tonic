import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { initializeApp as adminApp, deleteApp as deleteAdmin } from 'firebase-admin/app';
import { getFirestore as adminStore } from 'firebase-admin/firestore';
import { social } from '../circle.mjs';
import { zone } from '../src/LiveGymSession.ts';
import test from 'node:test';
import { initializeApp, deleteApp } from 'firebase/app';
import {
  connectFirestoreEmulator,
  doc,
  getDocFromServer,
  getFirestore,
  setDoc,
  writeBatch,
} from 'firebase/firestore';
import { queueWorkout } from '../src/workoutSync.ts';
import { restore } from '../src/restore.ts';

test('private workout log accepts atomic appends, replays on another device and isolates users', async (t) => {
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080');
  const uid = randomUUID();
  const path = `owners/${uid}/training/head`;
  function device(sub) {
    const app = initializeApp({ projectId: 'demo-gym-and-tonic' }, randomUUID());
    t.after(() => deleteApp(app));
    const db = getFirestore(app);
    connectFirestoreEmulator(db, '127.0.0.1', 8080, { mockUserToken: { sub } });
    return db;
  }
  const db = device(uid);
  const other = device(uid);
  const stranger = device(randomUUID());
  const denied = { code: 'permission-denied' };
  const read = async (db, suffix = '') => (await getDocFromServer(doc(db, path + suffix))).data();
  assert.equal(await read(db), undefined);
  const exercise = { name: 'Bench press', equipment: 'Barbell', basis: 'Total', unit: 'kg' };
  for (const revision of [1, 2]) {
    const key = randomUUID();
    const event = queueWorkout({ history: [] }, key, [{ exercise, reps: 8, load: 40 }], Date.now())
      .pendingWrites[0];
    const head = doc(db, path);
    const change = doc(db, `${path}/changes/${revision}`);
    const receipt = doc(db, `${path}/receipts/${key}`);
    await assert.rejects(setDoc(head, { key, revision }), denied);
    const batch = writeBatch(db);
    batch.set(head, { key, revision });
    batch.set(change, event);
    batch.set(receipt, { revision });
    await batch.commit();
    assert.deepEqual(await read(other, `/receipts/${key}`), { revision });
    await assert.rejects(setDoc(change, event), denied);
    await assert.rejects(read(stranger, `/changes/${revision}`), denied);
  }
  const snapshot = await restore(await read(other), (n) => read(other, `/changes/${n}`));
  assert.equal(snapshot.history.length, 2);
  assert.equal(snapshot.history[0].kg, 40);
});

test('Circle: same-gym visits, single-use invitations and reciprocal partner lifecycle', async (t) => {
  assert.equal(process.env.FIRESTORE_EMULATOR_HOST, '127.0.0.1:8080');
  const projectId = 'demo-gym-and-tonic';
  const app = adminApp({ projectId }, randomUUID());
  t.after(() => deleteAdmin(app));
  const db = adminStore(app);
  const a = 'a'.repeat(64),
    b = 'b'.repeat(64),
    c = 'c'.repeat(64);
  let now = Date.now();
  const call = (id, action, body = {}) => social(db, id, action, body, () => now);
  const checkIn = (id, visible = true) =>
    call(id, 'observe', {
      lat: zone.lat,
      lon: zone.lon,
      at: now,
      accuracy: 10,
      visible,
      profile: {
        name: `${id[0]} Private`,
        photo: '/9j/2Q==',
        goal: 'Strength',
        experience: 'Beginner',
        modes: ['Alternate'],
        email: 'not shared',
      },
    });
  assert.equal((await checkIn(a)).state, 'checking');
  await assert.rejects(
    call(c, 'observe', {
      lat: zone.lat,
      lon: zone.lon + 1,
      accuracy: 10,
      at: now,
      visible: false,
    }),
    /Unavailable/,
  );
  await assert.rejects(call(a, 'invite'), /Unavailable/);
  await checkIn(b);
  await checkIn(c, false);
  for (let i = 0; i < 2; i++) {
    now += 60000;
    await checkIn(b);
    await checkIn(c, false);
    const result = await checkIn(a);
    if (i === 1)
      assert.deepEqual(
        result.members.map((m) => m.name),
        ['b'],
      );
  }
  const client = initializeApp({ projectId }, randomUUID());
  t.after(() => deleteApp(client));
  const store = getFirestore(client);
  connectFirestoreEmulator(store, '127.0.0.1', 8080, { mockUserToken: { sub: a } });
  const { code, expires } = await call(a, 'invite');
  const stored = (await db.collection('circleVisits').doc(a).get()).data();
  assert.equal(stored.lat, undefined);
  assert.equal(stored.lon, undefined);
  assert.equal(stored.card.email, undefined);
  assert.equal(expires - now, 60000);
  await assert.rejects(getDocFromServer(doc(store, `circleInvites/${code}`)), {
    code: 'permission-denied',
  });
  await assert.rejects(call(a, 'scan', { code }), /Unavailable/);
  await assert.rejects(call(c, 'scan', { code }), /Unavailable/);
  assert.equal((await call(b, 'scan', { code })).other.name, 'a');
  await assert.rejects(call(b, 'scan', { code }), /Unavailable/);
  assert.equal((await call(a, 'poll', { code })).other.name, 'b');
  await call(a, 'confirm', { code });
  await call(a, 'confirm', { code });
  assert.deepEqual((await call(b, 'partners')).partners, []);
  assert.ok((await call(b, 'confirm', { code })).connected);
  assert.ok((await call(a, 'poll', { code })).connected);
  await assert.rejects(call(c, 'poll', { code }), /Unavailable/);
  assert.deepEqual((await call(a, 'partners')).partners, [{ id: b, name: 'b', photo: '/9j/2Q==' }]);
  assert.equal((await call(b, 'partners')).partners[0].id, a);
  const prior = (await db.collection('circleVisits').doc(b).get()).data();
  await db.collection('circleVisits').doc(b).update({ gym: 'another-venue' });
  assert.equal((await call(b, 'partners')).partners[0].id, a);
  await call(a, 'remove', { id: b });
  assert.deepEqual((await call(b, 'partners')).partners, []);
  const differentGym = await call(a, 'invite');
  await assert.rejects(call(b, 'scan', differentGym), /Unavailable/);
  await db.collection('circleVisits').doc(b).set(prior);
  await assert.rejects(call(b, 'confirm', { code }), /Unavailable/);
  const cancelled = await call(a, 'invite');
  await call(b, 'scan', cancelled);
  await call(a, 'decline', cancelled);
  await assert.rejects(call(b, 'confirm', cancelled), /Unavailable/);
  const expired = await call(a, 'invite');
  now += 60000;
  await assert.rejects(call(b, 'scan', expired), /Unavailable/);
  await checkIn(a);
  await checkIn(b);
  const hidden = await call(a, 'invite');
  await call(b, 'scan', hidden);
  await call(a, 'status', { visible: false });
  await assert.rejects(call(b, 'confirm', hidden), /Unavailable/);
  now++;
  await checkIn(a);
  const blocked = await call(a, 'invite');
  await call(a, 'block', { id: b });
  await assert.rejects(call(b, 'scan', blocked), /Unavailable/);
  assert.deepEqual((await checkIn(b)).members, []);
  await call(a, 'leave');
  await assert.rejects(call(a, 'invite'), /Unavailable/);
});
