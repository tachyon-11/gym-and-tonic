const { copyFile, mkdir } = require('node:fs/promises');
const { join } = require('node:path');
const { AndroidConfig, withAndroidManifest, withDangerousMod, withGradleProperties } = require('expo/config-plugins');

const activity = 'app.gymandtonic.healthconnect.WearablePrivacyActivity';
const alias = '.WearablePermissionUsageActivity';

module.exports = function withWearableAccess(config) {
  config = withGradleProperties(config, (config) => {
    AndroidConfig.BuildProperties.updateAndroidBuildProperty(config.modResults, 'android.minSdkVersion', '26');
    return config;
  });
  // Keep the permission rationale separate from the app's main launch activity.
  config = withAndroidManifest(config, (config) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(config.modResults);
    app.activity = (app.activity ?? []).filter((entry) => entry.$['android:name'] !== activity);
    app.activity.push({
      $: { 'android:name': activity, 'android:exported': 'true' },
      'intent-filter': [{
        action: [{ $: { 'android:name': 'androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE' } }],
      }],
    });
    app['activity-alias'] = (app['activity-alias'] ?? []).filter((entry) => entry.$['android:name'] !== alias);
    app['activity-alias'].push({
      $: {
        'android:name': alias,
        'android:targetActivity': activity,
        'android:exported': 'true',
        'android:permission': 'android.permission.START_VIEW_PERMISSION_USAGE',
      },
      'intent-filter': [{
        action: [{ $: { 'android:name': 'android.intent.action.VIEW_PERMISSION_USAGE' } }],
        category: [{ $: { 'android:name': 'android.intent.category.HEALTH_PERMISSIONS' } }],
      }],
    });
    return config;
  });
  return withDangerousMod(config, ['android', async (config) => {
    const source = join(config.modRequest.platformProjectRoot, 'app/src/main/java/app/gymandtonic/healthconnect');
    await mkdir(source, { recursive: true });
    await copyFile(require.resolve('./WearablePrivacyActivity.java'), join(source, 'WearablePrivacyActivity.java'));
    return config;
  }]);
};
