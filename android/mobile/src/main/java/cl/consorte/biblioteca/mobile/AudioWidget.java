package cl.consorte.biblioteca.mobile;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.widget.RemoteViews;

public class AudioWidget extends AppWidgetProvider {
    private final int layout;

    private AudioWidget(int layout) {
        this.layout = layout;
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) {
            manager.updateAppWidget(id, build(context, manager.getAppWidgetOptions(id)));
        }
    }

    @Override
    public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        manager.updateAppWidget(id, build(context, options));
    }

    private RemoteViews build(Context context, Bundle options) {
        int width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH);
        int height = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT);
        int visibleLayout = width > 0 && width < 185 ? R.layout.audio_compact : layout;
        if (visibleLayout == R.layout.audio_compact && height > 0 && height < 65 && width >= 76) {
            visibleLayout = R.layout.audio_compact_row;
        }
        RemoteViews views = new RemoteViews(context.getPackageName(), visibleLayout);
        Intent audios = new Intent(context, LibraryActivity.class).setData(LibraryActivity.AUDIOS);
        views.setOnClickPendingIntent(R.id.open_audios, PendingIntent.getActivity(context, 0, audios, PendingIntent.FLAG_IMMUTABLE));
        bindControl(context, views, R.id.toggle_audio, ToggleAudioActivity.PLAY_PAUSE);
        boolean playing = LibraryActivity.audioPlaying();
        views.setTextViewText(R.id.toggle_audio, context.getString(playing ? R.string.pause_symbol : R.string.play_symbol));
        views.setContentDescription(R.id.toggle_audio, context.getString(playing ? R.string.pause : R.string.play));
        if (visibleLayout == R.layout.audio_tall || visibleLayout == R.layout.audio_narrow) {
            bindControl(context, views, R.id.previous_audio, ToggleAudioActivity.PREVIOUS);
            bindControl(context, views, R.id.next_audio, ToggleAudioActivity.NEXT);
            boolean studying = LibraryActivity.inStudy();
            views.setContentDescription(R.id.previous_audio, context.getString(studying ? R.string.rewind : R.string.previous));
            views.setContentDescription(R.id.next_audio, context.getString(studying ? R.string.advance : R.string.next));
            String title = LibraryActivity.audioTitle();
            views.setTextViewText(R.id.open_audios, title.isEmpty() ? context.getString(R.string.audio) : title);
            views.setContentDescription(R.id.open_audios, title.isEmpty() ? context.getString(R.string.audio)
                    : context.getString(R.string.open_current_audio, title));
            int length = LibraryActivity.audioDuration();
            int elapsed = LibraryActivity.audioElapsed();
            views.setProgressBar(R.id.audio_progress, Math.max(1, length), elapsed, false);
            if (visibleLayout == R.layout.audio_tall) {
                views.setTextViewText(R.id.audio_time, context.getString(R.string.audio_timing,
                        formatTime(elapsed), formatTime(length)));
            }
        }
        return views;
    }

    private static void bindControl(Context context, RemoteViews views, int button, String command) {
        views.setOnClickPendingIntent(button, ToggleAudioActivity.action(context, command));
    }

    private static String formatTime(int seconds) {
        int remainder = seconds % 60;
        return (seconds / 60) + ":" + (remainder < 10 ? "0" : "") + remainder;
    }

    static void refresh(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        for (AudioWidget provider : new AudioWidget[]{new Compact(), new Tall(), new Narrow()}) {
            int[] ids = manager.getAppWidgetIds(new ComponentName(context, provider.getClass()));
            if (ids.length != 0) provider.onUpdate(context, manager, ids);
        }
    }

    public static final class Compact extends AudioWidget {
        public Compact() { super(R.layout.audio_compact); }
    }

    public static final class Tall extends AudioWidget {
        public Tall() { super(R.layout.audio_tall); }
    }

    public static final class Narrow extends AudioWidget {
        public Narrow() { super(R.layout.audio_narrow); }
    }
}
