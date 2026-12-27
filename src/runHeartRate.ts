export type RunSensor = { id: string; name: string };

export async function openRunHeartRate(): Promise<{
  scan: (found: (sensor: RunSensor) => void, error: () => void) => Promise<void>;
  stopScan: () => Promise<void>;
  connect: (id: string, read: (bpm: number | undefined) => void, lost: () => void) => Promise<void>;
  close: () => Promise<void>;
}> {
  throw new Error('Live Bluetooth heart rate needs Android.');
}
