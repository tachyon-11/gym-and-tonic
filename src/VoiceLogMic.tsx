import { useState } from 'react';
import { uuid } from 'expo';
import { Microphone } from './Tonic';
import { VoiceReview } from './VoiceLogReview';
import type { Draft, VoiceSet } from './VoiceLogData';

export type VoiceProps = {
  onBusy: (busy: boolean) => void;
  onSave: (sets: VoiceSet[], id: string) => Promise<boolean>;
  disabled: boolean;
};

// The recording build uses the existing browser mic; Android has its own hold gesture.
export function VoiceLog({ onSave }: VoiceProps) {
  const [draft, setDraft] = useState<Draft>();
  if (!draft) return <Microphone label="Record workout" onDraft={setDraft} />;
  return <VoiceReview draft={draft} onClose={() => setDraft(undefined)}
    onSave={async sets => {
      const saved = await onSave(sets, uuid.v4());
      if (saved) setDraft(undefined);
      return saved;
    }} />;
}
