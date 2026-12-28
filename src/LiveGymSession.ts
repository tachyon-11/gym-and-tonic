import type { Profile } from './session';
import { apiBase, circleBase } from './backend.ts';
import { distanceMetres, pilotVenues, type Zone } from './circleVenues.ts';
import { exercises } from './sets.ts';

export const nearbyMode = 'nearby';
const venue = circleBase && process.env.EXPO_PUBLIC_CIRCLE_GYM;
export const zone: Zone = venue
  ? JSON.parse(venue)
  : {
      id: 'hill-ridge-test',
      name: 'Hill Ridge test zone',
      radius: 100,
      lat: 17.4418244,
      lon: 78.3445435,
    };
if (
  !zone ||
  typeof zone.id !== 'string' ||
  zone.id === nearbyMode ||
  !/^[\w-]+$/.test(zone.id) ||
  typeof zone.name !== 'string' ||
  !zone.name.trim() ||
  !Number.isFinite(zone.lat) ||
  Math.abs(zone.lat) > 90 ||
  !Number.isFinite(zone.lon) ||
  Math.abs(zone.lon) > 180 ||
  !Number.isFinite(zone.radius) ||
  zone.radius < 30 ||
  zone.radius > 200
)
  throw new Error('Invalid Circle gym configuration.');
export const circleZones = [zone, ...pilotVenues.filter((item) => item.id !== zone.id)];
export const defaultIntent = 'At the gym';
export const intents = [defaultIntent, 'Solo', 'Alternate', 'Spotting', 'Need a spot', 'Partner'];
export const visitExercises = exercises.map((name) => name === 'Bench' ? 'Bench press' : name);
export type VisitSharing = { current?: string; window?: string; frequency?: string };

export function visitSchedule(p: Pick<Profile, 'days' | 'time'>): VisitSharing {
  if (!['Morning', 'Afternoon', 'Evening'].includes(p.time) || !p.days.length) return {};
  return { window: p.time, frequency: `${p.days.length} ${p.days.length === 1 ? 'day' : 'days'} a week` };
}
export type Member = {
  id: string;
  name: string;
  photo: string;
  modes: string[];
  goal: string;
  experience: string;
  bio: string;
  split: string;
  window: string;
  frequency: string;
  note: string;
  current: string;
  next: string;
  regularity: string;
};
type Verdict = { score?: number; reason: string } | null;
export type Comparison = { today: Verdict; regular: Verdict };
type Visit = {
  state: 'inside' | 'checking' | 'outside';
  gym: string;
  expires: number;
  members: Member[];
};
export type CircleProfile = { bio: string; tags: string[] };
export const circleProfileLimits = { bio: 160, tag: 24, tags: 2 };
export type Partner = Pick<Member, 'id' | 'name' | 'photo'> & Partial<CircleProfile> & {
  workoutInvite?: import('./workoutInvite').WorkoutInvite;
  availability?: number[];
  plans?: import('./workoutInvite').WorkoutInvite[];
};
export type Pairing = {
  code: string;
  expires: number;
  other?: Partner;
  confirmed?: boolean;
  connected?: boolean;
};
type Replies = {
  partners: { partners: Partner[]; availability?: number[] };
  availability: { availability: number[] };
  circleprofile: CircleProfile;
  workoutinvite: { workoutInvite: import('./workoutInvite').WorkoutInvite | null };
  invite: Pairing;
  scan: Pairing;
  poll: Pairing;
  confirm: Pairing;
  decline: unknown;
  remove: unknown;
  gyms: { gyms: Zone[]; nearby?: boolean };
  observe: Visit;
  status: Visit;
  match: Comparison;
  report: unknown;
  block: unknown;
  leave: unknown;
};
export type Fix = { lat: number; lon: number; at: number; accuracy: number };
export type Snapshot = { visit?: Visit; visible: boolean; intent: string; saving: boolean; sharing?: VisitSharing };
export const initial: Snapshot = { visible: false, intent: defaultIntent, saving: false };

export function publicCard(p: Profile) {
  const name = p.name.trim().split(/\s+/)[0];
  const goal = p.goal.trim();
  const experience = p.experience.trim();
  const photo = /^data:image\/jpeg;base64,(\/9j\/[A-Za-z0-9+/]*={0,2})$/i.exec(p.photo)?.[1];
  if (
    !photo ||
    photo.length > 50000 ||
    photo.length % 4 ||
    ![name, goal, experience].every((v) => v && v.length <= 120)
  )
    return;
  return { name, goal, experience, photo };
}

export function freshFix(fix: Fix, last: number, now: number) {
  const { lat, lon, at, accuracy } = fix;
  if (
    !Number.isSafeInteger(at) ||
    at <= last ||
    at > now ||
    now - at > 60000 ||
    !(accuracy > 0 && accuracy <= 30) ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    Math.abs(lat) > 90 ||
    Math.abs(lon) > 180
  )
    return false;
  return true;
}

export function fitsZone(zone: Zone, fix: Fix, last: number, now: number) {
  return freshFix(fix, last, now) && distanceMetres(zone, fix) + fix.accuracy <= zone.radius;
}

export class VisitError extends Error {}

export async function post<A extends keyof Replies>(
  token: string,
  action: A,
  body: object,
): Promise<Replies[A]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    const result = await fetch(`${circleBase ?? apiBase}/social/${action}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (result.status === 401) throw new VisitError('Sign in again to use Around.');
    if (result.status === 409)
      throw new VisitError('Pairing unavailable. Check both visits and try a new code.');
    if (!result.ok) throw new VisitError('Around is unavailable. Try again.');
    return await result.json();
  } finally {
    clearTimeout(timeout);
  }
}

// One foreground opt-in. Never reuse a visit, its credentials or its visibility on restart.
export class LiveSession {
  private token = '';
  private zone?: Zone;
  private gym?: string;
  private last = 0;
  private closed = false;
  private sampling = false;
  private revision = 0;
  private timer?: ReturnType<typeof setInterval>;
  private watchdog?: ReturnType<typeof setTimeout>;
  private expiry?: ReturnType<typeof setTimeout>;
  private state = initial;
  private blocked = new Set<string>();
  private card?: ReturnType<typeof publicCard>;
  private change: (state: Snapshot) => void;
  private failed: (message: string) => void;

  constructor(change: (state: Snapshot) => void, failed: (message: string) => void) {
    this.change = change;
    this.failed = failed;
  }

  private fail(error: unknown) {
    if (!this.closed)
      this.failed(error instanceof VisitError ? error.message : 'Couldn’t refresh Around.');
  }

  async start(token: () => Promise<string>, locate: (first: boolean) => Promise<Fix>, selected?: Zone | typeof nearbyMode) {
    try {
      const anywhere = selected === nearbyMode;
      const target = anywhere ? zone : selected ?? zone;
      this.gym = anywhere ? nearbyMode : selected?.id;
      this.token = await token();
      if (this.closed) return;
      if (!this.token) throw new VisitError('Sign in to use Around.');
      const { gyms, nearby } = await post(this.token, 'gyms', {});
      if (this.closed) return;
      const zones = gyms.filter(
        (g) =>
          g.id === target.id && g.radius === target.radius && g.lat === target.lat && g.lon === target.lon,
      );
      if (anywhere ? nearby !== true : zones.length !== 1)
        throw new VisitError(anywhere ? 'Nearby people isn’t enabled on this server.' : 'Configured gym unavailable.');
      this.zone = zones[0];
      const sample = async () => {
        if (this.closed || this.sampling || this.state.saving) return;
        this.sampling = true;
        this.watchdog = setTimeout(
          () => this.fail(new VisitError('Location check timed out.')),
          45000,
        );
        try {
          const revision = this.revision;
          if (this.last) {
            // Refresh through the account-scoped provider; keep the last token for immediate leave.
            const refreshed = await token();
            if (this.closed) return;
            if (!refreshed) throw new VisitError('Sign in again to use Around.');
            this.token = refreshed;
          }
          const fix = await locate(!this.last);
          if (this.closed || revision !== this.revision) return;
          if (anywhere ? !freshFix(fix, this.last, Date.now()) :
            !this.zone || !fitsZone(this.zone, fix, this.last, Date.now())) {
            throw new VisitError(anywhere ? 'A fresh precise location is required.' :
              'A fresh fix within the zone (±30 m or better) is required.');
          }
          this.last = fix.at;
          await this.send(revision, fix);
        } catch (error) {
          this.fail(error);
        } finally {
          clearTimeout(this.watchdog);
          this.sampling = false;
        }
      };
      await sample();
      if (!this.closed) this.timer = setInterval(sample, 30000);
    } catch (error) {
      this.fail(error);
    }
  }

  edit(intent: string, publish?: Profile, options: { current?: string; shareSchedule?: boolean } = {}) {
    if (
      this.closed ||
      !this.state.visit ||
      this.state.visit.expires <= Date.now() ||
      this.state.saving ||
      !intents.includes(intent)
    )
      return;
    this.card = publish && publicCard(publish);
    if (publish && !this.card) return this.fail(new VisitError('Update your profile first.'));
    const sharing = publish && intent !== 'Solo' ? {
      ...(options.current && visitExercises.includes(options.current) ? { current: options.current } : {}),
      ...(options.shareSchedule ? visitSchedule(publish) : {}),
    } : undefined;
    this.state = { ...this.state, intent, visible: !!this.card, saving: true, sharing };
    this.change(this.state);
    void this.send(++this.revision).catch((error) => this.fail(error));
  }

  private async send(revision: number, fix?: Fix) {
    const { intent, visible, sharing } = this.state;
    const visit = await post(this.token, fix ? 'observe' : 'status', {
      ...fix,
      gym: this.gym,
      visible,
      profile: { ...this.card, ...sharing, modes: [intent] },
    });
    if (this.closed || revision !== this.revision) return;
    const ttl = visit.expires - Date.now();
    if (
      visit.gym !== (this.gym ?? this.zone?.id) ||
      !['checking', 'inside'].includes(visit.state) ||
      !(ttl > 0 && ttl <= 300000)
    )
      throw new VisitError('Visit ended. Check your location and try again.');
    visit.members =
      visit.state === 'inside' ? visit.members.filter((m) => !this.blocked.has(m.id)) : [];
    clearTimeout(this.expiry);
    this.expiry = setTimeout(() => {
      // A member may expire before our own lease. Drop all details until the next fix.
      this.state = { ...this.state, visit: undefined };
      this.change(this.state);
    }, ttl);
    this.state = { ...this.state, visit, saving: false };
    this.change(this.state);
  }

  async member(action: 'match' | 'block' | 'report', id: string) {
    const { visit } = this.state;
    if (
      this.closed ||
      !visit ||
      visit.expires <= Date.now() ||
      !visit.members.some((m) => m.id === id)
    )
      throw new VisitError('Profile unavailable.');
    if (action === 'match') return post(this.token, action, { id });
    await post(this.token, action, { id });
    if (action === 'block' && !this.closed) {
      this.blocked.add(id);
      const current = this.state.visit;
      if (current) {
        this.state = {
          ...this.state,
          visit: { ...current, members: current.members.filter((m) => m.id !== id) },
        };
        this.change(this.state);
      }
    }
  }

  async leave() {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this.timer);
    clearTimeout(this.watchdog);
    clearTimeout(this.expiry);
    this.card = undefined;
    this.state = initial;
    if (this.last) await post(this.token, 'leave', {});
  }
}
