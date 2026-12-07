package cl.consorte.biblioteca.mobile;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.widget.Toast;

public class FloatingAudioSettingsActivity extends Activity {
    private static final int OVERLAY_SETTINGS = 1;
    private static FloatingAudioSettingsActivity open;

    static boolean isOpen() {
        return open != null;
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (!Intent.ACTION_VIEW.equals(getIntent().getAction())
                || !Uri.parse("consort://ventana-automatica").equals(getIntent().getData())
                || !LibraryActivity.hasAudioSession()) {
            finish();
            return;
        }
        open = this;
        LibraryActivity.refreshFloatingWindow();
        if (state != null) return;
        try {
            startActivityForResult(new Intent(Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.fromParts("package", getPackageName(), null)), OVERLAY_SETTINGS);
        } catch (ActivityNotFoundException | SecurityException error) {
            Toast.makeText(this, R.string.auto_float_settings_unavailable, Toast.LENGTH_LONG).show();
            finish();
        }
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == OVERLAY_SETTINGS) finish();
    }

    @Override
    protected void onDestroy() {
        if (open == this) {
            open = null;
            LibraryActivity.refreshFloatingPreference();
        }
        super.onDestroy();
    }
}
