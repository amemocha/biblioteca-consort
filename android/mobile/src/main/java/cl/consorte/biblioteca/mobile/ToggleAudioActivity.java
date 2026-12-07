package cl.consorte.biblioteca.mobile;

import android.app.Activity;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;

public class ToggleAudioActivity extends Activity {
    static final String PLAY_PAUSE = "toggle";
    static final String PREVIOUS = "previous";
    static final String NEXT = "next";

    static PendingIntent action(Context context, String command) {
        Intent intent = new Intent(context, ToggleAudioActivity.class).setAction(command);
        return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_IMMUTABLE);
    }

    static PendingIntent pictureAction(Context context, String command) {
        Intent intent = new Intent(context, PictureControl.class).setAction(command);
        return PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_IMMUTABLE);
    }

    public static class PictureControl extends BroadcastReceiver {
        @Override
        public void onReceive(Context context, Intent intent) {
            String action = intent.getAction();
            if (PLAY_PAUSE.equals(action) || PREVIOUS.equals(action) || NEXT.equals(action)) {
                LibraryActivity.controlAudio(action);
            }
        }
    }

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
