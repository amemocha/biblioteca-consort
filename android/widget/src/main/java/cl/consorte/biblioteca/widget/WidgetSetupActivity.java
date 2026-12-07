package cl.consorte.biblioteca.widget;

import android.app.Activity;
import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.os.Bundle;
import android.view.View;
import android.widget.Toast;

public class WidgetSetupActivity extends Activity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.widget_setup);

        View panel = findViewById(R.id.setup_panel);
        int inset = Math.round(24 * getResources().getDisplayMetrics().density);
        panel.setOnApplyWindowInsetsListener((view, windowInsets) -> {
            view.setPadding(
                    inset + windowInsets.getSystemWindowInsetLeft(),
                    inset + windowInsets.getSystemWindowInsetTop(),
                    inset + windowInsets.getSystemWindowInsetRight(),
                    inset + windowInsets.getSystemWindowInsetBottom());
            return windowInsets;
        });

        AppWidgetManager manager = AppWidgetManager.getInstance(this);
        if (!manager.isRequestPinAppWidgetSupported()) {
            findViewById(R.id.widget_choices).setVisibility(View.GONE);
            return;
        }
        bindWidgetChoice(manager, R.id.add_library, ConsortWidget.Library.class);
        bindWidgetChoice(manager, R.id.add_christmas, ConsortWidget.Christmas.class);
        bindWidgetChoice(manager, R.id.add_duo, ConsortWidget.class);
        bindWidgetChoice(manager, R.id.add_rehearsal, ConsortWidget.Rehearsal.class);
    }

    private void bindWidgetChoice(AppWidgetManager manager, int buttonId, Class<? extends ConsortWidget> widget) {
        findViewById(buttonId).setOnClickListener(view -> {
            ComponentName provider = new ComponentName(this, widget);
            if (!manager.requestPinAppWidget(provider, null, null)) {
                Toast.makeText(this, R.string.manual_steps, Toast.LENGTH_LONG).show();
            }
        });
    }
}
