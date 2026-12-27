import type { getGrantedPermissions } from 'react-native-health-connect';

export function canReadWearable(
  granted: Readonly<Awaited<ReturnType<typeof getGrantedPermissions>>>,
  recordType: 'SleepSession' | 'Steps',
) {
  return granted.some((permission) => permission.accessType === 'read' && permission.recordType === recordType);
}
