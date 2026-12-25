import type { VoiceSet } from './VoiceLogData';

export type VoiceProps = {
  onSave: (sets: VoiceSet[], id: string) => Promise<boolean>;
  disabled: boolean;
};

// Metro selects VoiceLogMic.android.tsx on Android.
export function VoiceLog(props: VoiceProps) {
  return null;
}
