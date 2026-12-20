package site.rustcord.android;

import android.content.Context;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.HashMap;
import java.util.Map;
import java.util.concurrent.Callable;

public final class ClientUpdater {
    private static final String JS_BUNDLE = "browser.js";
    private static final String CSS_BUNDLE = "browser.css";
    private static final String[] BUNDLES = {JS_BUNDLE, CSS_BUNDLE};
    private static final int MAX_ATTEMPTS = 3;

    public static final class Release {
        public final String hash;
        public final String title;
        private final Map<String, String> assets;

        Release(String hash, String title, Map<String, String> assets) {
            this.hash = hash;
            this.title = title;
            this.assets = assets;
        }

        String assetUrl(String name) {
            return assets.get(name);
        }
    }

    public static boolean isInstalled(Context ctx) {
        var dir = bundleDir(ctx);
        var js = new File(dir, JS_BUNDLE);
        return js.isFile() && js.length() > 0;
    }

    /** Installs the bundles if they are missing. */
    public static void ensureInstalled(Context ctx) throws IOException {
        if (isInstalled(ctx)) return;

        Release release;
        try {
            release = fetchLatestRelease();
        } catch (IOException ex) {
            // GitHub's API allows few requests per address and phones often share one, but downloads have no such limit.
            // With no version known, the next update check replaces this copy.
            Logger.w("Could not look up the newest client, downloading it directly: " + ex);
            var assets = new HashMap<String, String>();
            for (var name : BUNDLES) assets.put(name, Constants.CLIENT_DOWNLOAD_URL + name);
            release = new Release(null, "RustCord", assets);
        }
        installRelease(ctx, release);
    }

    /**
     * Downloads the latest release if it differs from the installed one, for the next time the app starts.
     * Returns the release if there was one. Never throws.
     */
    public static Release autoUpdate(Context ctx) {
        try {
            var release = fetchLatestRelease();
            if (release.hash.equals(AppSettings.getInstalledHash(ctx))) return null;

            installRelease(ctx, release);
            return release;
        } catch (IOException ex) {
            Logger.w("Failed to auto update RustCord: " + ex);
            return null;
        }
    }

    public static void loadBundles(Context ctx) throws IOException {
        HttpClient.clientJs = readBundle(new File(bundleDir(ctx), JS_BUNDLE));
        var css = new File(bundleDir(ctx), CSS_BUNDLE);
        HttpClient.clientCss = css.isFile() ? readBundle(css) : "";
    }

    public static Release fetchLatestRelease() throws IOException {
        try (var is = HttpClient.open(Constants.CLIENT_RELEASE_API_URL).getInputStream()) {
            var json = new JSONObject(HttpClient.readAsText(is));

            var title = json.optString("name", "").trim();
            var hash = title.isEmpty()
                    ? json.optString("published_at", "")
                    : title.substring(title.lastIndexOf(' ') + 1);

            var assets = new HashMap<String, String>();
            var jsonAssets = json.optJSONArray("assets");
            if (jsonAssets != null) {
                for (int i = 0; i < jsonAssets.length(); i++) {
                    var asset = jsonAssets.optJSONObject(i);
                    if (asset != null) {
                        assets.put(asset.optString("name"), asset.optString("browser_download_url"));
                    }
                }
            }

            return new Release(hash, title.isEmpty() ? hash : title, assets);
        } catch (JSONException ex) {
            throw new IOException("Failed to parse the GitHub release", ex);
        }
    }

    public static synchronized void installRelease(Context ctx, Release release) throws IOException {
        var dir = bundleDir(ctx);
        if (!dir.isDirectory() && !dir.mkdirs()) {
            throw new IOException("Failed to create " + dir);
        }

        // Download everything before replacing anything, so a lost connection can't leave mismatched files
        for (var name : BUNDLES) {
            var url = release.assetUrl(name);
            if (url == null || url.isEmpty()) throw new IOException(release.title + " has no " + name);

            withRetries(() -> {
                download(url, new File(dir, name + ".tmp"));
                return null;
            });
        }
        for (var name : BUNDLES) {
            if (!new File(dir, name + ".tmp").renameTo(new File(dir, name))) {
                throw new IOException("Failed to replace " + name);
            }
        }

        AppSettings.setInstalledHash(ctx, release.hash);
    }

    private static File bundleDir(Context ctx) {
        return new File(ctx.getFilesDir(), "rustcord");
    }

    private static void download(String url, File dest) throws IOException {
        try (var is = HttpClient.open(url).getInputStream(); var os = new FileOutputStream(dest)) {
            copy(is, os);
        }
    }

    private static void copy(InputStream is, OutputStream os) throws IOException {
        var buf = new byte[16384];
        int n;
        while ((n = is.read(buf)) > -1) {
            os.write(buf, 0, n);
        }
    }

    private static String readBundle(File file) throws IOException {
        try (var is = new FileInputStream(file)) {
            return HttpClient.readAsText(is);
        }
    }

    private static <T> T withRetries(Callable<T> task) throws IOException {
        IOException lastError = null;
        for (int attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
            try {
                return task.call();
            } catch (Exception ex) {
                lastError = ex instanceof IOException ? (IOException) ex : new IOException(ex);
                Logger.w("RustCord download attempt " + attempt + " failed: " + ex);
                if (attempt < MAX_ATTEMPTS) {
                    try {
                        Thread.sleep(1000L * attempt);
                    } catch (InterruptedException ie) {
                        Thread.currentThread().interrupt();
                        break;
                    }
                }
            }
        }
        throw lastError == null ? new IOException("RustCord download failed") : lastError;
    }
}
