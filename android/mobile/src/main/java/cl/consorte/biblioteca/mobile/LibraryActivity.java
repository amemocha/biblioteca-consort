package cl.consorte.biblioteca.mobile;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.widget.Toast;

import androidx.browser.customtabs.CustomTabColorSchemeParams;
import androidx.browser.customtabs.CustomTabsCallback;
import androidx.browser.customtabs.CustomTabsClient;
import androidx.browser.customtabs.CustomTabsService;
import androidx.browser.customtabs.CustomTabsServiceConnection;
import androidx.browser.customtabs.CustomTabsSession;
import androidx.browser.trusted.TrustedWebActivityIntentBuilder;

import org.json.JSONException;
import org.json.JSONObject;

public class LibraryActivity extends Activity {
    static final Uri ORIGIN = Uri.parse("https://biblioteca-consort.onrender.com");
    static final Uri AUDIOS = ORIGIN.buildUpon().path("/").appendQueryParameter("seccion", "audios").build();
    private static BrowserConnection active;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        Uri page = getIntent().getData();
        if (page == null || !"https".equals(page.getScheme())
                || !ORIGIN.getAuthority().equals(page.getAuthority())) {
            page = ORIGIN;
        }
        if (active != null) active.close();
        active = new BrowserConnection(this, page);
        AudioWidget.refresh(this);
        MiniPlayerActivity.refresh();
        active.open();
    }

    @Override
    protected void onDestroy() {
        if (active != null && active.activity == this) active.close();
        super.onDestroy();
    }

    static boolean controlAudio(String command) {
        return active != null && active.session != null && !active.title.isEmpty()
                && active.session.postMessage("consort-audio/" + command, null) == CustomTabsService.RESULT_SUCCESS;
    }

    static String audioTitle() {
        return active == null ? "" : active.title;
    }

    static boolean audioPlaying() {
        return active != null && active.playing;
    }

    static int audioElapsed() {
        return active == null ? 0 : active.elapsed;
    }

    static int audioDuration() {
        return active == null ? 0 : active.duration;
    }

    static boolean inStudy() {
        return active != null && active.study;
    }

    static boolean hasAudioSession() {
        return active != null && active.session != null && active.channelRequested;
    }

    static void refreshFloatingWindow() {
        if (active != null) active.updateFloatingWindow();
    }

    static void refreshFloatingPreference() {
        if (active != null) {
            active.publishFloatingPreference();
            active.updateFloatingWindow();
        }
    }

    private static final class BrowserConnection extends CustomTabsServiceConnection {
        private final Context context;
        private final Uri page;
        private final FloatingAudioWindow floating;
        private final Handler handler = new Handler(Looper.getMainLooper());
        private final Runnable fallback = this::openInBrowser;
        private LibraryActivity activity;
        private String provider;
        private CustomTabsSession session;
        private boolean bound;
        private boolean validated;
        private boolean loaded;
        private boolean channelRequested;
        private String title = "";
        private boolean playing;
        private int elapsed;
        private int duration;
        private boolean study;
        private boolean pageVisible = true;
        private boolean ended;

        BrowserConnection(LibraryActivity activity, Uri page) {
            this.activity = activity;
            this.context = activity.getApplicationContext();
            this.page = page;
            this.floating = new FloatingAudioWindow(context);
        }

        void open() {
            provider = CustomTabsClient.getPackageName(context, null);
            bound = provider != null && CustomTabsClient.bindCustomTabsService(context, provider, this);
            if (bound) handler.postDelayed(fallback, 5000);
            else openInBrowser();
        }

        @Override
        public void onCustomTabsServiceConnected(ComponentName name, CustomTabsClient client) {
            if (activity == null) return;
            handler.removeCallbacks(fallback);
            client.warmup(0L);
            session = client.newSession(callback);
            if (session == null) {
                openInBrowser();
                return;
            }
            session.validateRelationship(CustomTabsService.RELATION_USE_AS_ORIGIN, ORIGIN, null);
            CustomTabColorSchemeParams colors = new CustomTabColorSchemeParams.Builder()
                    .setToolbarColor(0xFF172B46)
                    .setNavigationBarColor(0xFF172B46)
                    .build();
            try {
                new TrustedWebActivityIntentBuilder(page).setDefaultColorSchemeParams(colors)
                        .build(session).launchTrustedWebActivity(activity);
                finishLaunch();
            } catch (ActivityNotFoundException error) {
                openInBrowser();
            }
        }

        @Override
        public void onServiceDisconnected(ComponentName name) {
            session = null;
            reportPlayback("", false, 0, 0, false, true, false);
        }

        private final CustomTabsCallback callback = new CustomTabsCallback() {
            @Override
            public void onRelationshipValidationResult(int relation, Uri requestedOrigin, boolean result, Bundle extras) {
                if (relation == CustomTabsService.RELATION_USE_AS_ORIGIN && ORIGIN.equals(requestedOrigin)) {
                    validated = result;
                    connectMessaging();
                }
            }

            @Override
            public void onNavigationEvent(int event, Bundle extras) {
                if (event == NAVIGATION_STARTED) {
                    loaded = false;
                    channelRequested = false;
                    reportPlayback("", false, 0, 0, false, true, false);
                } else if (event == NAVIGATION_FINISHED) {
                    loaded = true;
                    connectMessaging();
                }
            }

            @Override
            public void onMessageChannelReady(Bundle extras) {
                String message = MiniPlayerActivity.supported(context)
                        ? "consort-audio/connect-pip" : "consort-audio/connect";
                if (session != null && active == BrowserConnection.this) {
                    session.postMessage(message, null);
                    publishFloatingPreference();
                }
            }

            @Override
            public void onPostMessage(String message, Bundle extras) {
                if (message.length() > 1800 || active != BrowserConnection.this) return;
                try {
                    JSONObject state = new JSONObject(message);
                    String type = state.optString("type");
                    if ("consort-audio/closed".equals(type)) {
                        reportPlayback("", false, 0, 0, false, true, false);
                        return;
                    }
                    if (!"consort-audio/state".equals(type)) return;
                    int total = Math.max(0, state.optInt("duration"));
                    int position = Math.min(total, Math.max(0, state.optInt("elapsed")));
                    boolean visible = state.optBoolean("visible", true);
                    reportPlayback(state.optString("title"), state.optBoolean("playing"),
                            position, total, state.optBoolean("study"), visible, state.optBoolean("ended"));
                } catch (JSONException ignored) {
                    // Ignore messages outside the playback protocol.
                }
            }
        };

        private void connectMessaging() {
            if (session != null && validated && loaded && !channelRequested) {
                channelRequested = session.requestPostMessageChannel(ORIGIN, ORIGIN, Bundle.EMPTY);
            }
        }

        private void reportPlayback(String updatedTitle, boolean updatedPlaying,
                int updatedElapsed, int updatedDuration, boolean updatedStudy, boolean visible, boolean updatedEnded) {
            boolean playbackChanged = !updatedTitle.equals(title) || updatedPlaying != playing
                    || updatedElapsed != elapsed || updatedDuration != duration || updatedStudy != study;
            if (!playbackChanged && visible == pageVisible && updatedEnded == ended) return;
            title = updatedTitle;
            playing = updatedPlaying;
            elapsed = updatedElapsed;
            duration = updatedDuration;
            study = updatedStudy;
            pageVisible = visible;
            ended = updatedEnded;
            if (active == this) {
                if (playbackChanged) {
                    AudioWidget.refresh(context);
                    MiniPlayerActivity.refresh();
                }
                updateFloatingWindow();
            }
        }

        private void publishFloatingPreference() {
            if (session == null) return;
            session.postMessage(Settings.canDrawOverlays(context)
                    ? "consort-audio/auto-float-enabled" : "consort-audio/auto-float-disabled", null);
        }

        private void updateFloatingWindow() {
            boolean blocked = MiniPlayerActivity.isOpen() || FloatingAudioSettingsActivity.isOpen();
            floating.update(pageVisible, ended, blocked);
        }

        private void openInBrowser() {
            if (activity == null) return;
            Intent link = new Intent(Intent.ACTION_VIEW, page).addCategory(Intent.CATEGORY_BROWSABLE);
            if (provider != null) link.setPackage(provider);
            Intent chooser = Intent.createChooser(link, null).putExtra(Intent.EXTRA_EXCLUDE_COMPONENTS,
                    new ComponentName[]{new ComponentName(context, LibraryActivity.class)});
            try {
                activity.startActivity(chooser);
            } catch (ActivityNotFoundException error) {
                Toast.makeText(context, R.string.browser_needed, Toast.LENGTH_LONG).show();
            }
            finishLaunch();
            close();
        }

        private void finishLaunch() {
            LibraryActivity launch = activity;
            activity = null;
            launch.finish();
        }

        void close() {
            handler.removeCallbacks(fallback);
            floating.hide();
            if (bound) context.unbindService(this);
            bound = false;
            session = null;
            activity = null;
            if (active == this) active = null;
        }
    }
}
