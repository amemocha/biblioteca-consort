package cl.consorte.biblioteca.mobile;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;

public class AudioWidget extends AppWidgetProvider {
    private final int layout;

    private AudioWidget(int layout) {
        this.layout = layout;
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        manager.updateAppWidget(ids, build(context));
    }

    private RemoteViews build(Context context) {
        RemoteViews views = new RemoteViews(context.getPackageName(), layout);
        Intent audios = new Intent(context, LibraryActivity.class).setData(LibraryActivity.AUDIOS);
        Intent toggle = new Intent(context, ToggleAudioActivity.class);
        views.setOnClickPendingIntent(R.id.open_audios, PendingIntent.getActivity(context, 0, audios, PendingIntent.FLAG_IMMUTABLE));
        views.setOnClickPendingIntent(R.id.toggle_audio, PendingIntent.getActivity(context, 0, toggle, PendingIntent.FLAG_IMMUTABLE));
        boolean playing = LibraryActivity.audioPlaying();
        views.setTextViewText(R.id.toggle_audio, context.getString(playing ? R.string.pause_symbol : R.string.play_symbol));
        views.setContentDescription(R.id.toggle_audio, context.getString(playing ? R.string.pause : R.string.play));
        if (layout == R.layout.audio_tall) {
            String title = LibraryActivity.audioTitle();
            views.setTextViewText(R.id.audio_title, title.isEmpty() ? context.getString(R.string.choose_audio) : title);
        }
        return views;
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
