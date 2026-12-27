import { toByteArray } from 'base64-js';
import { PermissionsAndroid, Platform } from 'react-native';
import { BleManager } from 'react-native-ble-plx';
import { heartRateBpm } from './runCues';
import type { RunSensor } from './runHeartRate';

const service = '0000180d-0000-1000-8000-00805f9b34fb';
const measurement = '00002a37-0000-1000-8000-00805f9b34fb';

export async function openRunHeartRate() {
  const permissions = PermissionsAndroid.PERMISSIONS;
  const required = Number(Platform.Version) >= 31
    ? [permissions.BLUETOOTH_SCAN, permissions.BLUETOOTH_CONNECT]
    : [permissions.ACCESS_FINE_LOCATION];
  const result = await PermissionsAndroid.requestMultiple(required);
  if (required.some(permission => result[permission] !== PermissionsAndroid.RESULTS.GRANTED)) {
    throw new Error('Allow nearby devices to connect to your heart-rate sensor.');
  }
  const manager = new BleManager();
  return {
    scan: (found: (sensor: RunSensor) => void, error: () => void) =>
      manager.startDeviceScan([service], null, (failure, device) => {
        if (failure) error();
        else if (device) found({ id: device.id, name: device.localName ?? device.name ?? 'Heart-rate sensor' });
      }),
    stopScan: () => manager.stopDeviceScan(),
    async connect(id: string, read: (bpm: number | undefined) => void, lost: () => void) {
      const connected = await manager.connectToDevice(id, { timeout: 12_000 });
      const device = await connected.discoverAllServicesAndCharacteristics();
      device.onDisconnected(lost);
      device.monitorCharacteristicForService(service, measurement, (error, characteristic) => {
        if (error) return lost();
        if (characteristic?.value) {
          try {
            read(heartRateBpm(toByteArray(characteristic.value)));
          } catch (error) {
            console.warn('Invalid heart-rate packet.', error);
            read(undefined);
          }
        }
      });
    },
    close: () => manager.destroy(),
  };
}
