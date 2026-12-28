import assert from 'node:assert/strict';
import { setImmediate as flush } from 'node:timers/promises';
import test from 'node:test';
import { fitsZone, LiveSession, publicCard } from '../src/LiveGymSession.ts';
import { nearbyPrompt, nearbyVenues, pilotVenues } from '../src/circleVenues.ts';

const zone = { id: 'hill-ridge-test', name: 'Hill Ridge test zone (not a verified gym)', radius: 100, lat: 17.4418244, lon: 78.3445435 };
const fix = () => ({ lat: zone.lat, lon: zone.lon, accuracy: 10, at: Date.now() });
const profile = {
  name: '  Sam Example ', goal: 'Strength', experience: 'Intermediate',
  photo: 'data:image/jpeg;base64,/9j/2Q==', email: 'private', history: ['private'],
};

test('nearby discovery returns at most three venues, nearest first and no farther than 25 m', () => {
  const point = { lat: 0, lon: 0 };
  const venues = [25.01, 22, 25, 5, 9, 17].map((metres) => ({
    id: String(metres), lat: metres / 111194.92665, lon: 0, radius: 50,
  }));
  assert.deepEqual(nearbyVenues(point, venues).map(({ venue }) => venue.id), ['5', '9', '17']);
  assert.deepEqual(nearbyVenues(point, venues.filter((v) => Number(v.id) >= 25)).map(({ venue }) => venue.id), ['25']);
  assert.deepEqual(nearbyVenues(point), []);
});

test('dismissing a nearby prompt silences venues in that set, but not a newly detected venue', () => {
  const [first, second, later] = pilotVenues;
  const offer = nearbyPrompt([first, second], []);
  assert.equal(offer.venue, first);
  const persisted = JSON.parse(JSON.stringify(offer.acknowledged));
  assert.equal(nearbyPrompt([second, first], persisted).venue, undefined);
  assert.equal(nearbyPrompt([first], persisted).venue, undefined);
  assert.equal(nearbyPrompt([second, later, first], persisted).venue, later);
});

test('only fresh increasing fixes with the entire uncertainty circle inside qualify', () => {
  const point = fix();
  const valid = changes => fitsZone(zone, { ...point, ...changes }, point.at - 60001, point.at);
  assert.ok(valid({ at: point.at - 60000, accuracy: 30 }));
  for (const bad of [{ accuracy: 0 }, { accuracy: 31 }, { lat: zone.lat+0.00085 }, { at: point.at + 1 },
    { at: point.at - 60001 }, { at: NaN }]) assert.equal(valid(bad), false);
  assert.equal(fitsZone(zone, point, point.at, point.at), false);
});

test('publication allowlists first name, goal, experience and bounded JPEG payload', () => {
  assert.deepEqual(publicCard(profile), {
    name: 'Sam', goal: 'Strength', experience: 'Intermediate', photo: '/9j/2Q==',
  });
  for (const change of [{ goal: ' ' }, { photo: 'data:image/png;base64,/9j/2Q==' },
    { photo: `data:image/jpeg;base64,/9j/${'A'.repeat(50000)}` }])
    assert.equal(publicCard({ ...profile, ...change }), undefined);
});

function setup(t, respond) {
  t.mock.timers.enable({ apis: ['setTimeout', 'setInterval', 'Date'], now: 1000000 });
  const calls = [];
  const snapshots = [];
  const errors = [];
  const session = new LiveSession(state => snapshots.push(state), message => {
    errors.push(message);
    void session.leave();
  });
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    const action = url.split('/').pop();
    assert.equal(options.headers.Authorization, 'Bearer test-token');
    assert.equal(options.method, 'POST');
    const body = JSON.parse(options.body);
    calls.push({ action, body });
    const result = await respond?.(action, body);
    return { ok: true, json: async () => result ?? {
      gyms: [zone], gym: zone.id, state: 'inside', expires: Date.now() + 300000, members: [{ id: 'a' }],
    } };
  });
  const start = (locate = fix) => session.start(async () => 'test-token', locate);
  t.after(() => session.leave());
  return { calls, snapshots, errors, session, start };
}

test('starts hidden, uses status for edits and carries only current consent on 30s fixes', async t => {
  const { calls, start, session, snapshots } = setup(t);
  await start();
  assert.deepEqual(calls.map(c => c.action), ['gyms', 'observe']);
  assert.equal(calls[1].body.visible, false);
  assert.deepEqual(calls[1].body.profile, { modes: ['At the gym'] });
  session.edit('Partner', profile);
  await flush();
  assert.equal(calls[2].action, 'status');
  assert.equal(calls[2].body.visible, true);
  assert.equal(calls[2].body.at, undefined);
  t.mock.timers.tick(30000);
  await flush();
  assert.equal(calls[3].action, 'observe');
  assert.deepEqual(calls[3].body.profile, { ...publicCard(profile), modes: ['Partner'] });
  session.edit('Solo');
  await flush();
  assert.deepEqual(calls[4].body, { visible: false, profile: { modes: ['Solo'] } });
  await session.leave();
  t.mock.timers.tick(60000);
  assert.equal(calls.length, 6);
  assert.equal(calls.at(-1).action, 'leave');
  assert.equal(snapshots.at(-1).visible, false);
});

test('visit details require independent consent and are cleared on Solo or hide', async t => {
  const { calls, start, session } = setup(t);
  await start();
  const personal = {...profile, time:'Morning', days:['Tue','Sat']};
  session.edit('Need a spot', personal, {current:'Bench press'});
  await flush();
  assert.deepEqual(calls.at(-1).body.profile,{...publicCard(profile),modes:['Need a spot'],current:'Bench press'});
  session.edit('Need a spot',personal,{current:'Bench press',shareSchedule:true});
  await flush();
  t.mock.timers.tick(30000);
  await flush();
  assert.deepEqual(calls.at(-1).body.profile,{...publicCard(profile),modes:['Need a spot'],current:'Bench press',window:'Morning',frequency:'2 days a week'});
  session.edit('Solo',personal,{current:'Bench press',shareSchedule:true});
  await flush();
  assert.deepEqual(calls.at(-1).body.profile,{...publicCard(profile),modes:['Solo']});
  session.edit('Alternate',undefined,{current:'Bench press',shareSchedule:true});
  await flush();
  assert.deepEqual(calls.at(-1).body.profile,{modes:['Alternate']});
});

test('can publish a visit without advertising a specific intent', async t => {
  const { calls, start, session } = setup(t);
  await start();
  session.edit('At the gym', profile);
  await flush();
  assert.deepEqual(calls.at(-1), {
    action: 'status',
    body: { visible: true, profile: { ...publicCard(profile), modes: ['At the gym'] } },
  });
});

test('checking never shows members; capped roster expiry denies detail actions', async t => {
  let state = 'checking';
  const { session, start, snapshots, calls } = setup(t, action => action === 'observe' ? {
    state, gym: zone.id, members: [{ id: 'a' }], expires: Date.now() + 10000,
  } : undefined);
  await start();
  assert.deepEqual(snapshots.at(-1).visit.members, []);
  state = 'inside';
  t.mock.timers.tick(30000);
  await flush();
  assert.equal(snapshots.at(-1).visit.members.length, 1);
  t.mock.timers.tick(10000);
  assert.equal(snapshots.at(-1).visit, undefined);
  await assert.rejects(session.member('match', 'a'));
  assert.deepEqual(calls.map(c => c.action), ['gyms', 'observe', 'observe']);
});

test('match is explicit; reporting does not block and stale rosters cannot restore blocks', async t => {
  const { session, start, calls, snapshots } = setup(t);
  await start();
  await session.member('match', 'a');
  await session.member('report', 'a');
  assert.equal(snapshots.at(-1).visit.members.length, 1);
  await session.member('block', 'a');
  t.mock.timers.tick(30000);
  await flush();
  assert.deepEqual(snapshots.at(-1).visit.members, []);
  assert.deepEqual(calls.map(c => c.action), ['gyms', 'observe', 'match', 'report', 'block', 'observe']);
});

test('leaving while GPS is pending never starts presence', async t => {
  const { session, start, calls, snapshots } = setup(t);
  const pending = Promise.withResolvers();
  const started = start(() => pending.promise);
  await flush();
  await session.leave();
  pending.resolve(fix());
  await started;
  assert.deepEqual(calls.map(c => c.action), ['gyms']);
  assert.deepEqual(snapshots, []);
});

test('unknown zone fails closed before GPS', async t => {
  const { start, errors, calls } = setup(t, () => ({ gyms: [{ ...zone, radius: 200 }] }));
  const locate = t.mock.fn(fix);
  await start(locate);
  assert.equal(locate.mock.callCount(), 0);
  assert.equal(errors.length, 1);
  assert.equal(calls.length, 1);
});

test('a selected pilot venue is checked against the server and kept on location and visibility requests', async t => {
  const [venue] = pilotVenues;
  const { calls, session } = setup(t, () => ({
    gyms: [zone, venue], gym: venue.id, state: 'inside', expires: Date.now() + 75000, members: [],
  }));
  await session.start(async () => 'test-token', () => ({ ...fix(), lat: venue.lat, lon: venue.lon }), venue);
  session.edit('Partner', profile);
  await flush();
  assert.deepEqual(calls.map(({ action, body }) => [action, body.gym]), [
    ['gyms', undefined], ['observe', venue.id], ['status', venue.id],
  ]);
});

test('a delayed observe cannot undo a newer hide or repopulate a closed session', async t => {
  const pending = Promise.withResolvers();
  const { session, start, calls, snapshots } = setup(t, (action, body) => {
    if (action === 'observe' && body.visible) return pending.promise;
  });
  await start();
  session.edit('Partner', profile);
  await flush();
  t.mock.timers.tick(30000);
  await flush();
  assert.equal(calls.at(-1).body.visible, true);
  session.edit('Solo');
  await flush();
  assert.equal(snapshots.at(-1).visible, false);
  await session.leave();
  const count = snapshots.length;
  pending.resolve({ gym: 'test', state: 'inside', expires: Date.now() + 300000, members: [{ id: 'late' }] });
  await flush();
  t.mock.timers.tick(90000);
  assert.equal(snapshots.length, count);
  assert.equal(calls.at(-1).action, 'leave');
});

test('loss of precision after publication leaves without uploading a bad fix', async t => {
  const { session, start, calls, errors } = setup(t);
  await start(first => first ? fix() : { ...fix(), accuracy: 31 });
  session.edit('Partner', profile);
  await flush();
  t.mock.timers.tick(30000);
  await flush();
  assert.equal(errors.length, 1);
  assert.deepEqual(calls.map(c => c.action), ['gyms', 'observe', 'status', 'leave']);
});

test('stalled GPS ends presence and ignores a late fix', async t => {
  const pending = Promise.withResolvers();
  const { start, calls, errors } = setup(t);
  await start(first => first ? fix() : pending.promise);
  t.mock.timers.tick(30000);
  await flush();
  t.mock.timers.tick(45000);
  pending.resolve(fix());
  await flush();
  assert.equal(errors.length, 1);
  assert.deepEqual(calls.map(c => c.action), ['gyms', 'observe', 'leave']);
});
