package cl.consorte.biblioteca.widget;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.widget.RemoteViews;

public class ConsortWidget extends AppWidgetProvider {
    private static final Uri LIBRARY = Uri.parse("https://biblioteca-consort.onrender.com/");
    private static final Uri CHRISTMAS = LIBRARY.buildUpon()
            .appendQueryParameter("carpeta", "villancicos")
            .build();
    private static final Uri CALENDAR = LIBRARY.buildUpon()
            .appendQueryParameter("seccion", "calendario")
            .build();

    private enum Link {
        LIBRARY(R.id.open_library, ConsortWidget.LIBRARY),
        CHRISTMAS(R.id.open_christmas, ConsortWidget.CHRISTMAS),
        CALENDAR(R.id.open_calendar, ConsortWidget.CALENDAR);

        final int button;
        final Uri uri;

        Link(int button, Uri uri) {
            this.button = button;
            this.uri = uri;
        }
    }

    private final int layout;
    private final Link[] links;

    public ConsortWidget() {
        this(R.layout.consort_widget, Link.LIBRARY, Link.CHRISTMAS);
    }

    private ConsortWidget(int layout, Link... links) {
        this.layout = layout;
        this.links = links;
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        RemoteViews card = new RemoteViews(context.getPackageName(), layout);
        for (Link link : links) {
            card.setOnClickPendingIntent(link.button, browserLink(context, link.uri));
        }
        manager.updateAppWidget(appWidgetIds, card);
    }

    private static PendingIntent browserLink(Context context, Uri uri) {
        Intent intent = new Intent(Intent.ACTION_VIEW, uri)
                .addCategory(Intent.CATEGORY_BROWSABLE)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_IMMUTABLE);
    }

    public static final class Library extends ConsortWidget {
        public Library() {
            super(R.layout.library_widget, Link.LIBRARY);
        }
    }

    public static final class Christmas extends ConsortWidget {
        public Christmas() {
            super(R.layout.christmas_widget, Link.CHRISTMAS);
        }
    }

    public static final class Rehearsal extends ConsortWidget {
        public Rehearsal() {
            super(R.layout.rehearsal_widget, Link.LIBRARY, Link.CHRISTMAS, Link.CALENDAR);
        }
    }
}
