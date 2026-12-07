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
        View addWidget = findViewById(R.id.add_widget);
        addWidget.setVisibility(manager.isRequestPinAppWidgetSupported() ? View.VISIBLE : View.GONE);
        addWidget.setOnClickListener(view -> {
            ComponentName provider = new ComponentName(this, ConsortWidget.class);
            if (!manager.requestPinAppWidget(provider, null, null)) {
                Toast.makeText(this, R.string.manual_steps, Toast.LENGTH_LONG).show();
            }
        });
    }
}
