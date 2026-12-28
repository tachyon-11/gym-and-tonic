const bases = {
  total: 'Total',
  per_hand: 'PerHand',
  bodyweight: 'Bodyweight',
  added: 'Added',
  assisted: 'Assisted',
  cardio: 'Cardio',
  hold: 'Hold',
} as const;
export const choices = Object.values(bases);
type Basis = (typeof choices)[number];
export type VoiceSet = {
  exercise: { name: string; equipment: string; basis: Basis; unit?: string };
  load?: number;
  reps?: number;
  seconds?: number;
  meters?: number;
};
export type VoiceRow = {
  name: string;
  equipment: string;
  basis: Basis | '';
  unit: 'kg' | 'lb' | '';
  count: string;
  load: string;
  reps: string;
  seconds: string;
  meters: string;
};
export type Draft = { rows: VoiceRow[]; questions: string[] };

export async function requestVoice(
  base: string,
  body: ArrayBuffer,
  token: string,
  language: string,
  signal: AbortSignal,
  current: () => boolean,
  hint: (message: string) => void,
) {
  const headers = { Authorization: `Bearer ${token}`, 'X-Unit': 'kg', 'X-Tonic-Language': language };
  // Negotiate before uploading. Never replay audio after a failed POST.
  const health = await fetch(`${base}/health`, { signal });
  const staged = health.ok && (await health.json())?.voiceStages === true;
  if (signal.aborted || !current()) return;
  if (staged) hint('Transcribing · Saaras v3');
  const response = await fetch(`${base}/voice${staged ? '/transcribe' : ''}`, {
    method: 'POST', body, signal, headers: { ...headers, 'Content-Type': 'audio/wav' },
  });
  if (!staged || !response.ok) return response;
  const result = await response.json();
  if (signal.aborted || !current()) return;
  const { transcript, ticket } = result ?? {};
  if (typeof transcript !== 'string' || !transcript.trim() || transcript.length > 5000 ||
      typeof ticket !== 'string' || !ticket || ticket.length > 80) throw Error();
  hint('Structuring sets · Sarvam 105B');
  return fetch(`${base}/voice/structure`, {
    method: 'POST', body: JSON.stringify({ transcript, ticket }), signal,
    headers: { ...headers, 'Content-Type': 'application/json' },
  });
}

function numeric(value: unknown) {
  if (value == null) return '';
  if (typeof value !== 'number' || !Number.isFinite(value)) throw Error();
  return String(value);
}

export function parseDraft(data: unknown): Draft {
  if (
    !data ||
    typeof data !== 'object' ||
    !('sets' in data) ||
    !Array.isArray(data.sets) ||
    !data.sets.length ||
    !('questions' in data) ||
    !Array.isArray(data.questions) ||
    !data.questions.every((q) => typeof q === 'string' && q.length <= 250)
  )
    throw Error();
  let total = 0;
  const rows = data.sets.map((item): VoiceRow => {
    const { exercise, equipment, basis, weight, unit, count, reps, seconds, meters } = item;
    if (
      typeof exercise !== 'string' ||
      typeof equipment !== 'string' ||
      typeof basis !== 'string' ||
      (!Object.hasOwn(bases, basis) && basis !== 'unknown') ||
      !Number.isInteger(count) ||
      count < 1 ||
      (total += count) > 60 ||
      (unit != null && unit !== 'kg' && unit !== 'lb')
    )
      throw Error();
    return {
      name: exercise.trim(),
      equipment: equipment.trim(),
      basis: basis === 'unknown' ? '' : bases[basis as keyof typeof bases],
      unit: unit ?? '',
      count: String(count),
      load: numeric(weight),
      reps: numeric(reps),
      seconds: numeric(seconds),
      meters: numeric(meters),
    };
  });
  for (const row of rows) {
    if (row.equipment) continue;
    const same = rows.filter(
      (r) => r.name.toLowerCase() === row.name.toLowerCase() && r.basis === row.basis,
    );
    const known = new Set(same.map((r) => r.equipment).filter(Boolean));
    if (known.size === 1) row.equipment = [...known][0];
    else if (!known.size)
      row.equipment = row.name.match(/^(Barbell|Dumbbell|Machine|Cable)\b/i)?.[0] ?? '';
  }
  return { rows, questions: data.questions };
}

export function weighted(basis: VoiceRow['basis']) {
  return basis !== '' && basis !== 'Bodyweight' && basis !== 'Cardio' && basis !== 'Hold';
}

function positive(text: string, integer = false) {
  if (!(integer ? /^\d+$/ : /^\d+(?:[.,]\d+)?$/).test(text)) return;
  const value = Number(text.replace(',', '.'));
  if (value > 0 && value <= 1e6) return value;
}

export function validateBatch(rows: VoiceRow[]): VoiceSet[] | undefined {
  const sets: VoiceSet[] = [];
  for (const row of rows) {
    const name = row.name.trim(),
      equipment = row.equipment.trim(),
      { basis } = row;
    const count = positive(row.count, true);
    if (
      !name ||
      !equipment ||
      name.length > 64 ||
      equipment.length > 64 ||
      !basis ||
      !count ||
      count + sets.length > 60
    )
      return;
    const set: VoiceSet = { exercise: { name, equipment, basis } };
    if (basis === 'Cardio' || basis === 'Hold') {
      if (row.load || row.reps || (!row.seconds && !row.meters)) return;
      if (row.seconds && !(set.seconds = positive(row.seconds, true))) return;
      if (row.meters && (basis !== 'Cardio' || !(set.meters = positive(row.meters)))) return;
    } else {
      if (row.seconds || row.meters || !(set.reps = positive(row.reps, true))) return;
      if (basis === 'Bodyweight') {
        if (row.load) return;
        set.exercise.unit = 'bodyweight';
      } else {
        if (!row.unit || !(set.load = positive(row.load))) return;
        set.exercise.unit = row.unit;
      }
    }
    for (let i = 0; i < count; i++) sets.push({ ...set, exercise: { ...set.exercise } });
  }
  return sets.length ? sets : undefined;
}

export const maxBytes = 90 * 32000;

// Azure accepts only a canonical 44-byte header followed by mono PCM16LE.
export function voiceWav(pcm: Uint8Array) {
  const n = pcm.byteLength;
  if (n < 8000 || n > maxBytes || n % 2) throw Error();
  const wav = new ArrayBuffer(44 + n);
  const view = new DataView(wav);
  const bytes = new Uint8Array(wav);
  function tag(offset: number, value: string) {
    for (let i = 0; i < value.length; i++) bytes[offset + i] = value.charCodeAt(i);
  }
  tag(0, 'RIFF');
  view.setUint32(4, 36 + n, true);
  tag(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, 16000, true);
  view.setUint32(28, 32000, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  tag(36, 'data');
  view.setUint32(40, n, true);
  bytes.set(pcm, 44);
  return wav;
}
