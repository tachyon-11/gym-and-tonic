package app.gymandtonic.healthconnect;

import android.app.Activity;
import android.app.AlertDialog;
import android.os.Bundle;

public final class WearablePrivacyActivity extends Activity {
  @Override
  protected void onCreate(Bundle savedInstanceState) {
    super.onCreate(savedInstanceState);
    new AlertDialog.Builder(this)
      .setTitle("Wearable data privacy")
      .setMessage("Gym & Tonic uses read-only access. Sleep check-ins compare recent sleep sessions on this phone. Optional steps add a small bonus to Tonic Load. The app does not save or share these readings or read workout heart rate. You can remove access at any time in Health Connect.")
      .setPositiveButton(android.R.string.ok, null)
      .setOnDismissListener(dialog -> finish())
      .show();
  }
}
