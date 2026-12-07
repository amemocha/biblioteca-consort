package cl.consorte.biblioteca.mobile;

import android.app.KeyguardManager;
import android.content.Context;
import android.graphics.Insets;
import android.graphics.PixelFormat;
import android.graphics.Point;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import android.view.Gravity;
import android.view.LayoutInflater;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.view.WindowMetrics;
import android.widget.Button;
import android.widget.ProgressBar;
import android.widget.TextView;

final class FloatingAudioWindow {
    private static final int WINDOW_TYPE = WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY;
    private final Context context;
    private WindowManager manager;
    private View panel;
    private WindowManager.LayoutParams position;
    private boolean expanded;
    private boolean dismissed;
    private int x = -1;
    private int y = -1;

    FloatingAudioWindow(Context context) {
        this.context = context;
    }

    void update(boolean libraryVisible, boolean ended, boolean blocked) {
        if (blocked) {
            dismissUntilVisible();
            return;
        }
        if (libraryVisible) dismissed = false;
        String title = LibraryActivity.audioTitle();
        if (libraryVisible || ended || title.isEmpty() || dismissed || !Settings.canDrawOverlays(context)
                || !context.getSystemService(PowerManager.class).isInteractive()
                || context.getSystemService(KeyguardManager.class).isKeyguardLocked()) {
            hide();
            return;
        }

        boolean playing = LibraryActivity.audioPlaying();
        if (panel == null && (!playing || !show())) return;
        TextView heading = panel.findViewById(R.id.overlay_title);
        heading.setText(title);
        TextView status = panel.findViewById(R.id.overlay_status);
        status.setText(playing ? R.string.playing : R.string.paused);
        Button toggle = panel.findViewById(R.id.overlay_play);
        toggle.setText(playing ? R.string.pause_symbol : R.string.play_symbol);
        toggle.setContentDescription(context.getString(playing ? R.string.pause : R.string.play));
        boolean study = LibraryActivity.inStudy();
        panel.findViewById(R.id.overlay_previous).setContentDescription(context.getString(study ? R.string.rewind : R.string.previous));
        panel.findViewById(R.id.overlay_next).setContentDescription(context.getString(study ? R.string.advance : R.string.next));
        ProgressBar progress = panel.findViewById(R.id.overlay_progress);
        progress.setMax(Math.max(1, LibraryActivity.audioDuration()));
        progress.setProgress(LibraryActivity.audioElapsed());
    }

    private boolean show() {
        Context windowContext = context;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowManager displayManager = context.getSystemService(WindowManager.class);
            windowContext = context.createDisplayContext(displayManager.getDefaultDisplay())
                    .createWindowContext(WINDOW_TYPE, null);
        }
        manager = windowContext.getSystemService(WindowManager.class);
        panel = LayoutInflater.from(windowContext).inflate(R.layout.automatic_floating_audio, null);
        position = new WindowManager.LayoutParams(0, WindowManager.LayoutParams.WRAP_CONTENT, WINDOW_TYPE,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE, PixelFormat.TRANSLUCENT);
        position.gravity = Gravity.TOP | Gravity.LEFT;
        place(x, y);
        panel.findViewById(R.id.overlay_close).setOnClickListener(view -> dismissUntilVisible());
        panel.findViewById(R.id.overlay_resize).setOnClickListener(view -> {
            int right = position.x + position.width;
            expanded = !expanded;
            move(right - width(), position.y);
        });
        panel.findViewById(R.id.overlay_play).setOnClickListener(view -> LibraryActivity.controlAudio(ToggleAudioActivity.PLAY_PAUSE));
        panel.findViewById(R.id.overlay_previous).setOnClickListener(view -> LibraryActivity.controlAudio(ToggleAudioActivity.PREVIOUS));
        panel.findViewById(R.id.overlay_next).setOnClickListener(view -> LibraryActivity.controlAudio(ToggleAudioActivity.NEXT));
        Dragger dragger = new Dragger(windowContext);
        panel.setOnTouchListener(dragger);
        panel.findViewById(R.id.overlay_grip).setOnTouchListener(dragger);
        try {
            manager.addView(panel, position);
            return true;
        } catch (WindowManager.BadTokenException | SecurityException error) {
            panel = null;
            manager = null;
            return false;
        }
    }

    private void dismissUntilVisible() {
        dismissed = true;
        hide();
    }

    void hide() {
        if (panel == null) return;
        manager.removeViewImmediate(panel);
        panel = null;
        manager = null;
    }

    private Point availableSize() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowMetrics metrics = manager.getCurrentWindowMetrics();
            Insets insets = metrics.getWindowInsets().getInsetsIgnoringVisibility(
                    WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            return new Point(metrics.getBounds().width() - insets.left - insets.right,
                    metrics.getBounds().height() - insets.top - insets.bottom);
        }
        Point size = new Point();
        manager.getDefaultDisplay().getSize(size);
        return size;
    }

    private int dp(int size) {
        return Math.round(size * context.getResources().getDisplayMetrics().density);
    }

    private int width() {
        return Math.max(1, Math.min(dp(expanded ? 292 : 220), availableSize().x - dp(16)));
    }

    private void place(int newX, int newY) {
        Point area = availableSize();
        position.width = width();
        panel.measure(View.MeasureSpec.makeMeasureSpec(position.width, View.MeasureSpec.EXACTLY),
                View.MeasureSpec.makeMeasureSpec(0, View.MeasureSpec.UNSPECIFIED));
        int maxX = Math.max(0, area.x - position.width);
        int maxY = Math.max(0, area.y - panel.getMeasuredHeight());
        position.x = Math.min(maxX, newX == -1 ? Math.max(0, maxX - dp(10)) : Math.max(0, newX));
        position.y = Math.min(maxY, newY == -1 ? dp(12) : Math.max(0, newY));
    }

    private void move(int newX, int newY) {
        place(Math.max(0, newX), Math.max(0, newY));
        x = position.x;
        y = position.y;
        manager.updateViewLayout(panel, position);
    }

    private final class Dragger implements View.OnTouchListener {
        private final int slop;
        private float downX;
        private float downY;
        private int startX;
        private int startY;
        private boolean moved;

        Dragger(Context windowContext) {
            slop = ViewConfiguration.get(windowContext).getScaledTouchSlop();
        }

        @Override
        public boolean onTouch(View view, MotionEvent event) {
            if (event.getActionMasked() == MotionEvent.ACTION_DOWN) {
                downX = event.getRawX();
                downY = event.getRawY();
                startX = position.x;
                startY = position.y;
                moved = false;
            } else if (event.getActionMasked() == MotionEvent.ACTION_MOVE) {
                int deltaX = Math.round(event.getRawX() - downX);
                int deltaY = Math.round(event.getRawY() - downY);
                moved = moved || Math.abs(deltaX) > slop || Math.abs(deltaY) > slop;
                if (moved) move(startX + deltaX, startY + deltaY);
            } else if (event.getActionMasked() == MotionEvent.ACTION_UP && !moved) {
                view.performClick();
            }
            return true;
        }
    }
}
