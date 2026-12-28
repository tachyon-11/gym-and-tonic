import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { initializeApp as adminApp, deleteApp as deleteAdmin } from 'firebase-admin/app';
import { getFirestore as adminStore } from 'firebase-admin/firestore';
import { social } from '../circle.mjs';
import { zone } from '../src/LiveGymSession.ts';
import { pilotVenues } from '../src/circleVenues.ts';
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
  const checkIn = (id, visible = true, venue) =>
    call(id, 'observe', {
      gym: venue?.id,
      lat: (venue ?? zone).lat,
      lon: (venue ?? zone).lon,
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
  const [otherVenue] = pilotVenues;
  assert.ok((await call(a, 'gyms')).gyms.some(({ id }) => id === otherVenue.id));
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
  await assert.rejects(call(c, 'status', { gym: otherVenue.id }), /Unavailable/);
  now++;
  assert.equal((await checkIn(c, true, otherVenue)).gym, otherVenue.id);
  for (let i = 0; i < 2; i++) {
    now += 60000;
    await checkIn(b);
    assert.deepEqual((await checkIn(c, true, otherVenue)).members, []);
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
  for (const slots of [[-30], [10080], [1], [30, 30], ['30'], Array.from({ length: 15 }, (_, i) => i * 30)]) {
    await assert.rejects(call(b, 'availability', { slots }), /Unavailable/);
  }
  await call(b, 'availability', { slots: [7620] });
  assert.deepEqual((await call(b, 'partners')).availability, [7620]);
  assert.deepEqual((await call(a, 'partners')).partners[0].availability, [7620]);
  assert.deepEqual((await call(c, 'partners')).partners, []);
  await call(b, 'availability', { slots: [] });
  assert.equal((await call(a, 'partners')).partners[0].availability, undefined);
  const prior = (await db.collection('circleVisits').doc(b).get()).data();
  await call(b, 'leave');
  const send = { id: b, action: 'send', at: now + 3600000, routine: 'Upper push' };
  await assert.rejects(call(c, 'workoutinvite', send), /Unavailable/);
  await assert.rejects(call(a, 'workoutinvite', { ...send, at: now }), /Unavailable/);
  await assert.rejects(call(a, 'workoutinvite', { ...send, comment: 'x'.repeat(161) }), /Unavailable/);
  await assert.rejects(call(a, 'workoutinvite', { ...send, comment: ['not text'] }), /Unavailable/);
  const { workoutInvite } = await call(a, 'workoutinvite', { ...send, comment: ' Meet by the entrance. ' });
  assert.equal(workoutInvite.comment, 'Meet by the entrance.');
  assert.deepEqual((await call(b, 'partners')).partners[0].workoutInvite, workoutInvite);
  await assert.rejects(call(b, 'workoutinvite', { ...send, id: a }), /Unavailable/);
  const accept = { id: a, action: 'accept', inviteId: workoutInvite.id };
  const move = { ...accept, action: 'reschedule', at: now + 1000 };
  await assert.rejects(call(b, 'workoutinvite', move), /Unavailable/);
  await assert.rejects(call(a, 'workoutinvite', { ...accept, id: b }), /Unavailable/);
  await assert.rejects(call(b, 'workoutinvite', { ...accept, inviteId: 'stale' }), /Unavailable/);
  await call(b, 'workoutinvite', accept);
  assert.equal((await call(a, 'partners')).partners[0].workoutInvite.accepted, true);
  await call(b, 'workoutinvite', { ...accept, action: 'cancel' });
  const nextInvite = (await call(a, 'workoutinvite', { ...send, comment: '  ' })).workoutInvite;
  assert.equal(nextInvite.comment, undefined);
  await call(b, 'workoutinvite', { ...accept, action: 'decline', inviteId: nextInvite.id });
  assert.equal((await call(a, 'partners')).partners[0].workoutInvite, undefined);
  const details = { bio: 'Weekend runner.', tags: ['Running', 'Weekends'] };
  assert.deepEqual(await call(b, 'circleprofile'), { bio: '', tags: [] });
  await assert.rejects(call(b, 'circleprofile', { id: a, ...details }), /Unavailable/);
  await assert.rejects(call(b, 'circleprofile', { ...details, tags: ['x'.repeat(25)] }), /Unavailable/);
  assert.deepEqual(await call(b, 'circleprofile', { ...details, bio: ' Weekend runner. ' }), details);
  assert.deepEqual(await call(b, 'circleprofile'), details);
  assert.deepEqual((await call(a, 'partners')).partners, [{ id: b, name: 'b', photo: '/9j/2Q==', ...details }]);
  assert.deepEqual((await call(c, 'partners')).partners, []);
  assert.deepEqual(await call(c, 'circleprofile'), { bio: '', tags: [] });
  await assert.rejects(getDocFromServer(doc(store, `circleProfiles/${b}`)), { code: 'permission-denied' });
  await call(b, 'circleprofile', { bio: ' ', tags: ['', ' '] });
  assert.deepEqual((await call(a, 'partners')).partners, [{ id: b, name: 'b', photo: '/9j/2Q==' }]);
  await call(b, 'circleprofile', details);
  const first = (await call(a, 'workoutinvite', { ...send, comment: 'Same place' })).workoutInvite;
  await call(b, 'workoutinvite', { ...accept, inviteId: first.id });
  const reschedule = { ...move, inviteId: first.id };
  await assert.rejects(call(b, 'workoutinvite', { ...reschedule, at: first.at }), /Unavailable/);
  await assert.rejects(call(b, 'workoutinvite', { ...reschedule, at: now }), /Unavailable/);
  const { workoutInvite: moved } = await call(b, 'workoutinvite', reschedule);
  assert.notEqual(moved.id, first.id);
  assert.deepEqual(moved, { ...first, id: moved.id, from: b, at: move.at, accepted: false });
  await assert.rejects(call(b, 'workoutinvite', { ...accept, inviteId: moved.id }), /Unavailable/);
  await assert.rejects(call(a, 'workoutinvite', { ...accept, id: b, inviteId: first.id }), /Unavailable/);
  const { workoutInvite: confirmed } = await call(a, 'workoutinvite', { ...accept, id: b, inviteId: moved.id });
  now = confirmed.at;
  assert.deepEqual((await call(b, 'partners')).partners[0].plans, [confirmed]);
  await call(a, 'workoutinvite', send);
  assert.deepEqual((await call(a, 'partners')).partners[0].plans, [confirmed]);
  await call(a, 'remove', { id: b });
  await assert.rejects(call(b, 'workoutinvite', accept), /Unavailable/);
  assert.deepEqual((await call(b, 'partners')).partners, []);
  assert.deepEqual((await call(a, 'partners')).partners, []);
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

test('Circle nearby: only mutually visible fresh fixes within 25 m can see each other', async (t) => {
  const app = adminApp({ projectId: 'demo-gym-and-tonic' }, randomUUID());
  t.after(() => deleteAdmin(app));
  const db = adminStore(app);
  const a = '1'.repeat(64), b = '2'.repeat(64), far = '3'.repeat(64);
  let now = Date.now();
  const call = (id, action, body = {}) => social(db, id, action, body, () => now, true);
  const fix = (id, offset, visible = true) => ({
    gym: 'nearby', lat: 13 + offset / 111195, lon: 77, at: now, accuracy: 2, visible,
    profile: { name: id[0], photo: '/9j/2Q==', goal: 'Strength', experience: 'Beginner', modes: ['Alternate'] },
  });
  await assert.rejects(social(db, a, 'observe', fix(a, 0), () => now, false), /Unavailable/);
  const sample = (id, offset, visible) => call(id, 'observe', fix(id, offset, visible));
  for (let i = 0; i < 3; i++) {
    await sample(a, 0);
    await sample(b, 20, i === 2);
    await sample(far, 22);
    now += 60000;
  }
  now -= 59999;
  const roster = await sample(a, 0);
  assert.deepEqual(roster.members.map(({ id }) => id), [b]);
  assert.ok(!JSON.stringify(roster).includes('accuracy'));
  assert.deepEqual((await sample(b, 20, false)).members, []);
  assert.equal((await db.collection('circleVisits').doc(b).get()).data().fix, undefined);
  assert.deepEqual((await call(a, 'status', fix(a, 0))).members, []);
  await assert.rejects(call(a, 'match', { id: far }), /Unavailable/);
  now += 76000;
  await assert.rejects(call(a, 'status', fix(a, 0)), /Unavailable/);
});
