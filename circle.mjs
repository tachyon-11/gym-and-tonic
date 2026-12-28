import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { circleProfileLimits, circleZones, fitsZone, freshFix, intents, nearbyMode, publicCard, visitExercises, zone } from './src/LiveGymSession.ts';
import { distanceMetres, nearbyRadius } from './src/circleVenues.ts';
import { pastPlans, validSlots, workoutInviteCommentLimit } from './src/workoutInvite.ts';

class Unavailable extends Error {}
function requireState(ok) {
  if (!ok) throw new Unavailable('Unavailable');
}

function profile(input) {
  requireState(
    input &&
      [input.name, input.goal, input.experience, input.photo].every((v) => typeof v === 'string') &&
      intents.includes(input.modes?.[0]),
  );
  const card = publicCard({ ...input, photo: `data:image/jpeg;base64,${input.photo}` });
  requireState(card);
  const mode = input.modes[0];
  const sharing = {};
  if (mode !== 'Solo' && input.current !== undefined) {
    requireState(visitExercises.includes(input.current));
    sharing.current = input.current;
  }
  if (mode !== 'Solo' && (input.window !== undefined || input.frequency !== undefined)) {
    requireState(['Morning', 'Afternoon', 'Evening'].includes(input.window) &&
      typeof input.frequency === 'string' && /^(1 day|[2-7] days) a week$/.test(input.frequency));
    sharing.window = input.window;
    sharing.frequency = input.frequency;
  }
  return { ...card, ...sharing, modes: [mode] };
}

export async function social(db, id, action, body, time = Date.now, allowNearby = process.env.CIRCLE_NEARBY === '1') {
  const visits = db.collection('circleVisits');
  const links = db.collection('circleLinks');
  const visit = visits.doc(id);
  const link = (peer) => links.doc([id, peer].sort().join('_'));
  const active = (v, now, gym = v?.gym) =>
    !!v && v.gym === gym && (gym === nearbyMode ? allowNearby : circleZones.some((z) => z.id === gym)) &&
    v.expires > now && v.since <= now - 120000;
  const peers = (me, other, now) =>
    active(me, now) && active(other, now, me.gym) && !!other.card &&
    (me.gym !== nearbyMode || (me.card && me.fix && other.fix &&
      distanceMetres(me.fix, other.fix) + me.fix.accuracy + other.fix.accuracy <= nearbyRadius));
  const partner = (uid, card) => ({ id: uid, name: card.name, photo: card.photo });
  if (action === 'gyms') return { gyms: circleZones, nearby: allowNearby };
  if (action === 'leave') {
    await visit.delete();
    return {};
  }
  if (action === 'circleprofile') {
    const ref = db.collection('circleProfiles').doc(id);
    requireState(!Array.isArray(body));
    const keys = Object.keys(body);
    if (!keys.length) return (await ref.get()).data() ?? { bio: '', tags: [] };
    requireState(keys.length === 2 && keys.includes('bio') && keys.includes('tags') &&
      typeof body.bio === 'string' && body.bio.length <= circleProfileLimits.bio &&
      Array.isArray(body.tags) && body.tags.length <= circleProfileLimits.tags &&
      body.tags.every((tag) => typeof tag === 'string' && tag.length <= circleProfileLimits.tag));
    const details = { bio: body.bio.trim(), tags: [...new Set(body.tags.map((tag) => tag.trim()).filter(Boolean))] };
    if (details.bio || details.tags.length) await ref.set(details);
    else await ref.delete();
    return details;
  }
  const schedules = db.collection('circleAvailability');
  if (action === 'availability') {
    requireState(Object.keys(body).length === 1 && validSlots(body.slots));
    if (body.slots.length) await schedules.doc(id).set({ slots: body.slots });
    else await schedules.doc(id).delete();
    return { availability: body.slots };
  }
  if (action === 'partners') {
    const list = await links.where('ids', 'array-contains', id).get();
    const now = time();
    const partners = list.docs.flatMap((doc) => {
      const { people, blocked, workoutInvite, plans } = doc.data();
      if (blocked || !people) return [];
      const history = pastPlans(plans, workoutInvite, now);
      return people.filter((p) => p.id !== id).map((p) => ({
        ...p,
        ...(workoutInvite?.at > now && { workoutInvite }),
        ...(history.length && { plans: history }),
      }));
    });
    const [own, ...docs] = await db.getAll(schedules.doc(id), ...partners.flatMap((p) => [
      db.collection('circleProfiles').doc(p.id), schedules.doc(p.id),
    ]));
    return { availability: own.data()?.slots ?? [], partners: partners.map((p, index) => {
      const profile = docs[2 * index].data();
      const availability = docs[2 * index + 1].data()?.slots;
      return { ...p, ...(profile && { bio: profile.bio, tags: profile.tags }), ...(availability && { availability }) };
    }) };
  }
  if (action === 'workoutinvite') {
    const peer = body.id;
    requireState(typeof peer === 'string' && /^[a-f0-9]{64}$/.test(peer) && peer !== id);
    const ref = link(peer);
    return db.runTransaction(async (tx) => {
      const relation = (await tx.get(ref)).data();
      requireState(relation?.people?.length === 2 && !relation.blocked &&
        relation.people.some((person) => person.id === id) &&
        relation.people.some((person) => person.id === peer));
      const now = time();
      const current = relation.workoutInvite;
      let workoutInvite = null;
      if (body.action === 'send' || body.action === 'reschedule') {
        requireState(Number.isSafeInteger(body.at) && body.at > now && body.at <= 8640000000000000);
      }
      if (body.action === 'send') {
        requireState(!(current?.at > now) &&
          typeof body.routine === 'string' && body.routine.trim() && body.routine.length <= 256 &&
          (body.comment === undefined ||
            (typeof body.comment === 'string' && body.comment.length <= workoutInviteCommentLimit)));
        const comment = body.comment?.trim();
        workoutInvite = { id: randomUUID(), from: id, at: body.at, routine: body.routine.trim(), accepted: false };
        if (comment) workoutInvite.comment = comment;
      } else {
        requireState(current?.at > now && current.id === body.inviteId);
        if (body.action === 'reschedule') {
          requireState(current.accepted && current.at !== body.at);
          workoutInvite = { ...current, id: randomUUID(), from: id, at: body.at, accepted: false };
        } else if (body.action === 'accept' || body.action === 'decline') {
          requireState(current.from === peer && !current.accepted);
          if (body.action === 'accept') workoutInvite = { ...current, accepted: true };
        } else {
          requireState(body.action === 'cancel' && (current.from === id || current.accepted));
        }
      }
      tx.update(ref, { workoutInvite, plans: pastPlans(relation.plans, current, now) });
      return { workoutInvite };
    });
  }
  if (action === 'observe' || action === 'status') {
    const anywhere = body.gym === nearbyMode;
    const target = body.gym === undefined ? zone : circleZones.find((z) => z.id === body.gym);
    requireState(anywhere ? allowNearby : target);
    const gym = anywhere ? nearbyMode : target.id;
    const current = await db.runTransaction(async (tx) => {
      const prior = (await tx.get(visit)).data();
      const now = time();
      const ongoing = prior?.gym === gym && prior.expires > now;
      if (action === 'observe') {
        requireState(
          Number.isFinite(body.accuracy) && (anywhere
            ? freshFix(body, prior?.at ?? 0, now)
            : fitsZone(target, body, prior?.at ?? 0, now)),
        );
      } else requireState(ongoing);
      const card = body.visible === true ? profile(body.profile) : null;
      const expires = action === 'observe' ? (anywhere ? body.at : now) + 75000 : prior.expires;
      const next = {
        gym,
        card,
        expires,
        purgeAt: new Date(expires),
        since: ongoing ? prior.since : now,
        at: action === 'observe' ? body.at : prior.at,
        lease:
          ongoing &&
          prior.card &&
          card &&
          prior.card.name === card.name &&
          prior.card.photo === card.photo
            ? prior.lease
            : randomUUID(),
      };
      if (anywhere && card) {
        if (action === 'observe') next.fix = { lat: body.lat, lon: body.lon, accuracy: body.accuracy };
        else if (prior.fix) next.fix = prior.fix;
      }
      tx.set(visit, next);
      return next;
    });
    const now = time();
    const inside = active(current, now);
    const members = [];
    let expires = current.expires;
    if (inside && (!anywhere || current.fix)) {
      const [nearby, relations] = await Promise.all([
        visits.where('expires', '>', now).get(),
        links.where('ids', 'array-contains', id).get(),
      ]);
      const hidden = new Set(
        relations.docs.filter((d) => d.data().blocked).flatMap((d) => d.data().ids),
      );
      for (const doc of nearby.docs) {
        const v = doc.data();
        if (doc.id !== id && peers(current, v, now) && !hidden.has(doc.id)) {
          members.push({ id: doc.id, ...v.card });
          if (anywhere) expires = Math.min(expires, v.expires);
        }
      }
    }
    return {
      gym: current.gym,
      state: inside ? 'inside' : 'checking',
      expires,
      members,
    };
  }
  return db.runTransaction(async (tx) => {
    const read = async (ref) => (await tx.get(ref)).data();
    const me = await read(visit);
    const now = time();
    if (['remove', 'block', 'report', 'match'].includes(action)) {
      const peer = body.id;
      requireState(typeof peer === 'string' && /^[a-f0-9]{64}$/.test(peer) && peer !== id);
      const ref = link(peer);
      const relation = await read(ref);
      requireState(!relation?.blocked);
      if (action === 'remove') {
        requireState(relation?.people);
        tx.delete(ref);
        return {};
      }
      const other = await read(visits.doc(peer));
      requireState(relation?.people || peers(me, other, now));
      if (action === 'block') tx.set(ref, { ids: [id, peer], blocked: true });
      if (action === 'report')
        tx.create(db.collection('circleReports').doc(), { id, peer, at: now });
      if (action === 'match') {
        requireState(peers(me, other, now));
        if (!me.card) return { today: null, regular: null };
        const shared = me.card.goal === other.card.goal;
        const modes = [me.card.modes[0], other.card.modes[0]];
        const fits =
          (modes.includes('Spotting') && modes.includes('Need a spot')) ||
          (modes[0] === modes[1] && ['Partner', 'Alternate'].includes(modes[0]));
        return {
          today: fits ? { reason: 'Compatible training intents' } : null,
          regular: shared ? { reason: 'Same training goal' } : null,
        };
      }
      return {};
    }
    const invites = db.collection('circleInvites');
    if (action === 'invite') {
      requireState(active(me, now) && me.card && (me.gym !== nearbyMode || me.fix));
      const code = randomUUID();
      const expires = now + 60000;
      tx.create(invites.doc(code), {
        owner: id,
        ownerLease: me.lease,
        expires,
        purgeAt: new Date(expires),
        approvals: [],
      });
      return { code, expires };
    }
    const { code } = body;
    requireState(typeof code === 'string' && /^[a-f0-9-]{36}$/.test(code));
    const ref = invites.doc(code);
    const invite = await read(ref);
    requireState(invite && invite.expires > now);
    if (action === 'scan') {
      requireState(id !== invite.owner && !invite.scanner && me?.card);
      invite.scanner = id;
      invite.scannerLease = me.lease;
    }
    const { owner, scanner, expires, approvals } = invite;
    requireState(id === owner || id === scanner);
    if (action === 'decline' && !invite.connected) {
      tx.delete(ref);
      return {};
    }
    const peer = id === owner ? scanner : owner;
    requireState(['scan', 'poll', 'confirm'].includes(action));
    requireState(
      active(me, now) &&
        me.card &&
        me.lease === (id === owner ? invite.ownerLease : invite.scannerLease),
    );
    if (!peer) {
      requireState(action === 'poll');
      return { code, expires };
    }
    const other = await read(visits.doc(peer));
    requireState(
      peers(me, other, now) &&
        other.lease === (peer === owner ? invite.ownerLease : invite.scannerLease),
    );
    const relation = await read(link(peer));
    requireState(!relation?.blocked && (!relation || invite.connected));
    if (invite.connected) {
      requireState(action === 'poll' && relation?.people);
      return { code, expires, connected: true };
    }
    if (action === 'confirm' && !approvals.includes(id)) approvals.push(id);
    if (approvals.length === 2) {
      tx.create(link(peer), {
        ids: [id, peer],
        people: [partner(id, me.card), partner(peer, other.card)],
      });
      invite.connected = true;
    }
    if (action !== 'poll') tx.set(ref, invite);
    return {
      code,
      expires,
      other: partner(peer, other.card),
      confirmed: approvals.includes(id),
      connected: !!invite.connected,
    };
  });
}

if (import.meta.main) {
  initializeApp();
  createServer(async (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json');
    const route = /^\/social\/([a-z]+)$/.exec(req.url);
    if (req.method !== 'POST' || !route) return res.writeHead(404).end();
    const token = req.headers.authorization?.match(/^Bearer (\S+)$/)?.[1];
    if (!token) return res.writeHead(401).end();
    try {
      const user = await getAuth().verifyIdToken(token);
      const id = createHash('sha256').update(user.uid).digest('hex');
      let text = '';
      req.setEncoding('utf8');
      for await (const chunk of req) {
        text += chunk;
        if (text.length > 60000) return res.writeHead(413).end();
      }
      const body = JSON.parse(text);
      requireState(body && typeof body === 'object');
      res.end(JSON.stringify(await social(getFirestore(), id, route[1], body)));
    } catch (error) {
      if (error instanceof SyntaxError) return res.writeHead(400).end();
      if (error instanceof Unavailable) return res.writeHead(409).end();
      if (error.code?.startsWith?.('auth/')) return res.writeHead(401).end();
      console.error('Circle request failed', error.code ?? error.name);
      res.writeHead(500).end();
    }
  }).listen(Number(process.env.PORT ?? 8790), process.env.HOST ?? '127.0.0.1');
}
