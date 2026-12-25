import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { fitsZone, intents, publicCard, zone } from './src/LiveGymSession.ts';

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
  return { ...card, modes: [input.modes[0]] };
}

export async function social(db, id, action, body, time = Date.now) {
  const visits = db.collection('circleVisits');
  const links = db.collection('circleLinks');
  const visit = visits.doc(id);
  const link = (peer) => links.doc([id, peer].sort().join('_'));
  const active = (v, now) => v?.gym === zone.id && v.expires > now && v.since <= now - 120000;
  const partner = (uid, card) => ({ id: uid, name: card.name, photo: card.photo });
  if (action === 'gyms') return { gyms: [zone] };
  if (action === 'leave') {
    await visit.delete();
    return {};
  }
  if (action === 'partners') {
    const list = await links.where('ids', 'array-contains', id).get();
    return {
      partners: list.docs.flatMap((doc) => doc.data().people?.filter((p) => p.id !== id) ?? []),
    };
  }
  if (action === 'observe' || action === 'status') {
    const current = await db.runTransaction(async (tx) => {
      const prior = (await tx.get(visit)).data();
      const now = time();
      const ongoing = prior?.gym === zone.id && prior.expires > now;
      if (action === 'observe') {
        requireState(
          [body.lat, body.lon, body.accuracy].every(Number.isFinite) &&
            fitsZone(zone, body, prior?.at ?? 0, now),
        );
      } else requireState(ongoing);
      const card = body.visible === true ? profile(body.profile) : null;
      const expires = action === 'observe' ? now + 75000 : prior.expires;
      const next = {
        gym: zone.id,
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
      tx.set(visit, next);
      return next;
    });
    const now = time();
    const inside = active(current, now);
    const members = [];
    if (inside) {
      const [nearby, relations] = await Promise.all([
        visits.where('expires', '>', now).get(),
        links.where('ids', 'array-contains', id).get(),
      ]);
      const hidden = new Set(
        relations.docs.filter((d) => d.data().blocked).flatMap((d) => d.data().ids),
      );
      for (const doc of nearby.docs) {
        const v = doc.data();
        if (doc.id !== id && active(v, now) && v.card && !hidden.has(doc.id))
          members.push({ id: doc.id, ...v.card });
      }
    }
    return {
      gym: zone.id,
      state: inside ? 'inside' : 'checking',
      expires: current.expires,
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
      requireState(relation?.people || (active(me, now) && active(other, now) && other.card));
      if (action === 'block') tx.set(ref, { ids: [id, peer], blocked: true });
      if (action === 'report')
        tx.create(db.collection('circleReports').doc(), { id, peer, at: now });
      if (action === 'match') {
        requireState(active(me, now) && active(other, now) && other.card);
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
      requireState(active(me, now) && me.card);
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
      active(other, now) &&
        other.card &&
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
