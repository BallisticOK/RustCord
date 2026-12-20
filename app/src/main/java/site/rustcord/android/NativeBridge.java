package site.rustcord.android;

import android.graphics.Color;
import android.util.Base64;
import android.webkit.JavascriptInterface;

/** Available to the page as RustCordAndroidNative. Embedded frames can see it too, so it must never return private data. */
public class NativeBridge {
    private final MainActivity activity;

    public NativeBridge(MainActivity activity) {
        this.activity = activity;
    }

    @JavascriptInterface
    public void openSettings() {
        activity.runOnUiThread(activity::openSettings);
    }

    @JavascriptInterface
    public void openUpdater() {
        activity.runOnUiThread(activity::openUpdaterDialog);
    }

    @JavascriptInterface
    public void openQuickCss(String css) {
        activity.runOnUiThread(() -> activity.openQuickCssEditor(css));
    }

    @JavascriptInterface
    public void saveFile(String name, String mimeType, String base64) {
        byte[] data;
        try {
            data = Base64.decode(base64, Base64.DEFAULT);
        } catch (IllegalArgumentException ex) {
            Logger.e("Page sent a file that could not be read", ex);
            return;
        }
        activity.runOnUiThread(() -> activity.saveFile(name, mimeType, data));
    }

    @JavascriptInterface
    public void setBarColor(int red, int green, int blue) {
        activity.runOnUiThread(() -> activity.setBarColor(Color.rgb(red, green, blue)));
    }

    @JavascriptInterface
    public String getClientCss() {
        return HttpClient.clientCss == null ? "" : HttpClient.clientCss;
    }
}
