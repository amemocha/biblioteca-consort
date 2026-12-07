package cl.consorte.biblioteca.mobile;

import android.app.Activity;
import android.content.Intent;
import android.os.Bundle;

public class ToggleAudioActivity extends Activity {
    static final String PLAY_PAUSE = "toggle";
    static final String PREVIOUS = "previous";
    static final String NEXT = "next";

    @Override
    public void onCreate(Bundle state) {
        super.onCreate(state);
        String action = getIntent().getAction();
        String command = PREVIOUS.equals(action) || NEXT.equals(action) ? action : PLAY_PAUSE;
        if (!LibraryActivity.controlAudio(command)) {
            startActivity(new Intent(this, LibraryActivity.class).setData(LibraryActivity.AUDIOS));
        }
        finish();
    }
}
