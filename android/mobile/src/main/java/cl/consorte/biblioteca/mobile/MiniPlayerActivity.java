package cl.consorte.biblioteca.mobile;

import android.app.Activity;
import android.app.PictureInPictureParams;
import android.app.RemoteAction;
import android.content.Context;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.drawable.Icon;
import android.os.Bundle;
import android.util.Rational;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import java.util.Arrays;

public class MiniPlayerActivity extends Activity {
    private static MiniPlayerActivity visiblePlayer;
    private boolean showedPicture;
    private boolean controlsPlaying;
    private boolean controlsStudy;

    static boolean supported(Context context) {
        return context.getPackageManager().hasSystemFeature(PackageManager.FEATURE_PICTURE_IN_PICTURE);
    }

    static boolean isOpen() {
        return visiblePlayer != null;
    }

    static void refresh() {
        if (visiblePlayer != null) visiblePlayer.updatePlayback();
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (!supported(this) || LibraryActivity.audioTitle().isEmpty()) {
            Toast.makeText(this, R.string.float_audio_required, Toast.LENGTH_SHORT).show();
            finish();
            return;
        }
        setContentView(R.layout.floating_audio);
        visiblePlayer = this;
        LibraryActivity.refreshFloatingWindow();
        updatePlayback();
        findViewById(R.id.floating_title).post(() -> {
            if (isFinishing() || isInPictureInPictureMode()) return;
            try {
                if (enterPictureInPictureMode(pictureParams())) return;
            } catch (IllegalStateException ignored) {
                // Android can disable picture-in-picture for the app.
            }
            Toast.makeText(this, R.string.float_not_enabled, Toast.LENGTH_LONG).show();
            finish();
        });
    }

    private PictureInPictureParams pictureParams() {
        controlsPlaying = LibraryActivity.audioPlaying();
        controlsStudy = LibraryActivity.inStudy();
        return new PictureInPictureParams.Builder()
                .setAspectRatio(new Rational(16, 9))
                .setActions(Arrays.asList(
                    action(android.R.drawable.ic_media_previous,
                            controlsStudy ? R.string.rewind : R.string.previous, ToggleAudioActivity.PREVIOUS),
                    action(controlsPlaying ? android.R.drawable.ic_media_pause : android.R.drawable.ic_media_play,
                            controlsPlaying ? R.string.pause : R.string.play, ToggleAudioActivity.PLAY_PAUSE),
                    action(android.R.drawable.ic_media_next,
                            controlsStudy ? R.string.advance : R.string.next, ToggleAudioActivity.NEXT)))
                .build();
    }

    private RemoteAction action(int icon, int label, String command) {
        String text = getString(label);
        return new RemoteAction(Icon.createWithResource(this, icon), text, text,
                ToggleAudioActivity.pictureAction(this, command));
    }

    private void updatePlayback() {
        String title = LibraryActivity.audioTitle();
        if (title.isEmpty()) {
            finish();
            return;
        }
        TextView heading = findViewById(R.id.floating_title);
        heading.setText(title);
        TextView status = findViewById(R.id.floating_status);
        status.setText(LibraryActivity.audioPlaying() ? R.string.playing : R.string.paused);
        ProgressBar progress = findViewById(R.id.floating_progress);
        progress.setMax(Math.max(1, LibraryActivity.audioDuration()));
        progress.setProgress(LibraryActivity.audioElapsed());
        if (isInPictureInPictureMode()
                && (controlsPlaying != LibraryActivity.audioPlaying() || controlsStudy != LibraryActivity.inStudy())) {
            setPictureInPictureParams(pictureParams());
        }
    }

    @Override
    public void onPictureInPictureModeChanged(boolean inPicture, Configuration configuration) {
        super.onPictureInPictureModeChanged(inPicture, configuration);
        if (inPicture) showedPicture = true;
        else if (showedPicture) finish();
    }

    @Override
    protected void onDestroy() {
        if (visiblePlayer == this) visiblePlayer = null;
        LibraryActivity.refreshFloatingWindow();
        super.onDestroy();
    }
}
