package site.rustcord.android;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.Intent;
import android.net.Uri;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;

/** Tells people about new versions of this app. The client inside it is kept up to date by {@link ClientUpdater}. */
public final class AppUpdater {
    private static final long CHECK_INTERVAL = 24 * 60 * 60 * 1000;

    private AppUpdater() {}

    /** Call this from a background thread. */
    public static void check(Activity activity) {
        if (BuildConfig.DEBUG || !AppSettings.isAutoUpdatesEnabled(activity)) return;

        var now = System.currentTimeMillis();
        if (Math.abs(now - AppSettings.getLastAppCheck(activity)) < CHECK_INTERVAL) return;

        String title;
        try (var is = HttpClient.open(Constants.APP_RELEASE_API_URL).getInputStream()) {
            title = new JSONObject(HttpClient.readAsText(is)).optString("name");
        } catch (IOException | JSONException ex) {
            Logger.w("Could not check for a new version of the app: " + ex);
            return;
        }
        AppSettings.setLastAppCheck(activity, now);

        if (versionCode(title) <= BuildConfig.VERSION_CODE) return;

        activity.runOnUiThread(() -> {
            if (activity.isFinishing() || activity.isDestroyed()) return;
            new AlertDialog.Builder(activity)
                    .setTitle(R.string.app_update_title)
                    .setMessage(activity.getString(R.string.app_update_message, title))
                    .setPositiveButton(R.string.download, (dialog, which) ->
                            activity.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(Constants.APP_RELEASE_PAGE_URL))))
                    .setNegativeButton(R.string.later, null)
                    .show();
        });
    }

    /** The release is called "RustCord Pocket 1.0.X", where X is the version code. */
    private static int versionCode(String title) {
        try {
            return Integer.parseInt(title.substring(title.lastIndexOf('.') + 1).trim());
        } catch (NumberFormatException ex) {
            return 0;
        }
    }
}
