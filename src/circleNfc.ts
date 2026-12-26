import { requireOptionalNativeModule, type EventSubscription } from 'expo';
import { Platform } from 'react-native';

type Events = {
  onCode: (event: { code: string }) => void;
  onReadError: () => void;
};
type CircleNfc = {
  addListener<E extends keyof Events>(name: E, handler: Events[E]): EventSubscription;
  isSupported(): boolean;
  share(code: string, ttl: number): Promise<void>;
  read(): Promise<void>;
  stop(): Promise<void>;
};

export const circleNfc = Platform.OS === 'android'
  ? requireOptionalNativeModule<CircleNfc>('CircleNfc')
  : null;
