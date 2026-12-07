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

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] appWidgetIds) {
        RemoteViews card = new RemoteViews(context.getPackageName(), R.layout.consort_widget);
        card.setOnClickPendingIntent(R.id.open_library, browserLink(context, LIBRARY));
        card.setOnClickPendingIntent(R.id.open_christmas, browserLink(context, CHRISTMAS));
        manager.updateAppWidget(appWidgetIds, card);
    }

    private PendingIntent browserLink(Context context, Uri uri) {
        Intent intent = new Intent(Intent.ACTION_VIEW, uri)
                .addCategory(Intent.CATEGORY_BROWSABLE)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(context, 0, intent, PendingIntent.FLAG_IMMUTABLE);
    }
}
