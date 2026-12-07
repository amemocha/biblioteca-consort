package cl.consorte.biblioteca.mobile;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

public class ToggleAudioActivity extends Activity {
    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        if (!LibraryActivity.toggleAudio()) {
            startActivity(new Intent(this, LibraryActivity.class).setData(LibraryActivity.AUDIOS));
        }
        finish();
    }
}
