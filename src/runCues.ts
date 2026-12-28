export function heartRateBpm(bytes: Uint8Array) {
  const wide = (bytes[0] & 1) !== 0;
  if (bytes.length < (wide ? 3 : 2) || ((bytes[0] & 6) === 4)) return;
  const bpm = wide ? bytes[1] + bytes[2] * 256 : bytes[1];
  if (bpm >= 25 && bpm <= 250) return bpm;
}

type CueKind = 'fast' | 'slow';
export type RunGoal = { km: number; pace: number };
export type RunSample = { at: number; metres: number; pace?: number };
export type RunCue = { km?: number; goal?: boolean; kind?: CueKind; encourage?: boolean };

export function runCueTracker(goal: RunGoal) {
  let milestone = 0;
  let reached = false;
  let lastCue = -Infinity;
  let lastEncouragement = -Infinity;
  let started: number | undefined;
  const since: Partial<Record<CueKind, number>> = {};
  const announced = new Set<CueKind>();
  return ({ at, metres, pace }: RunSample): RunCue | undefined => {
    started ??= at;
    const active: Record<CueKind, boolean> = {
      fast: pace != null && pace < goal.pace - 20,
      slow: pace != null && pace > goal.pace + 20,
    };
    const order = ['fast', 'slow'] as const;
    for (const kind of order) {
      if (active[kind]) since[kind] ??= at;
      else {
        delete since[kind];
        announced.delete(kind);
      }
    }
    const km = Math.floor(metres / 1000);
    const hitGoal = !reached && metres >= goal.km * 1000;
    const kind = order.find(key => active[key] && !announced.has(key) && at - (since[key] ?? at) >= 30_000);
    const nextKm = km > milestone ? km : undefined;
    const encourage = !hitGoal && !kind && pace != null && !active.fast && !active.slow &&
      at - lastEncouragement >= 180_000 &&
      ((nextKm != null && nextKm >= goal.km / 2) || at - Math.max(started, lastCue) >= 300_000);
    if (!hitGoal && (at - lastCue < 60_000 || (!nextKm && !kind && !encourage))) return;
    const cue: RunCue = { km: nextKm, goal: hitGoal, kind };
    if (kind) announced.add(kind);
    if (encourage) {
      cue.encourage = true;
      lastEncouragement = at;
    }
    reached ||= hitGoal;
    milestone = km;
    lastCue = at;
    return cue;
  };
}
