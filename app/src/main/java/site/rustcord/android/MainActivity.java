package site.rustcord.android;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.text.InputType;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebView;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.RadioGroup;
import android.widget.Switch;
import android.widget.Toast;

import androidx.webkit.ScriptHandler;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONObject;

import java.io.IOException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

public class MainActivity extends Activity {
    public static final int FILECHOOSER_RESULTCODE = 8485;
    private static final int SAVE_FILE_RESULTCODE = 8486;
    private static final int MEDIA_PERMISSION_REQUEST = 8487;

    private static final Set<String> DISCORD_ORIGINS = new HashSet<>(Arrays.asList(
            "https://discord.com", "https://ptb.discord.com", "https://canary.discord.com"));

    private WebView wv;
    private String defaultUserAgent;
    private String androidScript;
    private final List<ScriptHandler> scriptHandlers = new ArrayList<>();

    private boolean pageLoaded = false;
    private Uri startUrl;

    public ValueCallback<Uri[]> filePathCallback;
    private byte[] fileToSave;
    private PermissionRequest mediaRequest;
    private View fullscreenView;
    private WebChromeClient.CustomViewCallback fullscreenCallback;

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        // https://developer.chrome.com/docs/devtools/remote-debugging/webviews/
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);

        setContentView(R.layout.activity_main);

        wv = findViewById(R.id.webview);

        applyWindowInsets();

        setBarColor(getColor(R.color.background));
        wv.setBackgroundColor(getColor(R.color.background));

        wv.setWebViewClient(new AppWebViewClient(this));
        wv.setWebChromeClient(new AppChromeClient(this));
        wv.setDownloadListener((url, userAgent, disposition, mimeType, length) -> openExternally(Uri.parse(url)));

        var s = wv.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);
        s.setMediaPlaybackRequiresUserGesture(false);

        defaultUserAgent = s.getUserAgentString();
        applyUserAgent();

        wv.addJavascriptInterface(new NativeBridge(this), "RustCordAndroidNative");

        startUrl = getIntent().getData();
        loadClient();
    }

    @Override
    protected void onDestroy() {
        wv.destroy();
        super.onDestroy();
    }

    /** Downloads the client if needed and opens Discord with it, without blocking the screen. */
    private void loadClient() {
        if (!ClientUpdater.isInstalled(this)) {
            Toast.makeText(this, R.string.downloading_rustcord, Toast.LENGTH_LONG).show();
        }

        new Thread(() -> {
            try (var is = getResources().openRawResource(R.raw.android_script)) {
                androidScript = HttpClient.readAsText(is);
                ClientUpdater.ensureInstalled(this);
                ClientUpdater.loadBundles(this);
            } catch (IOException ex) {
                Logger.e("Failed to load RustCord", ex);
                runOnUiThread(this::showLoadError);
                return;
            }

            runOnUiThread(() -> {
                if (isDestroyed()) return;
                registerScripts();
                pageLoaded = true;
                wv.loadUrl(Utils.isDiscordUrl(startUrl) ? startUrl.toString() : homeUrl());
            });

            if (AppSettings.isAutoUpdatesEnabled(this)) {
                var release = ClientUpdater.autoUpdate(this);
                if (release != null) runOnUiThread(() ->
                        Toast.makeText(this, getString(R.string.updated_for_next_start, release.title), Toast.LENGTH_SHORT).show());
            }
            AppUpdater.check(this);
        }).start();
    }

    private void showLoadError() {
        if (isFinishing() || isDestroyed()) return;
        new AlertDialog.Builder(this)
                .setMessage(R.string.rustcord_download_failed)
                .setCancelable(false)
                .setPositiveButton(R.string.retry, (dialog, which) -> loadClient())
                .setNegativeButton(R.string.close, (dialog, which) -> finish())
                .show();
    }

    private String homeUrl() {
        return DiscordBranch.getWebUrl(this) + "channels/@me";
    }

    /** Has the WebView run RustCord before any of Discord's own code, which RustCord's patches rely on. */
    private void registerScripts() {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)) return;

        for (var handler : scriptHandlers) handler.remove();
        scriptHandlers.clear();
        for (var script : new String[] { HttpClient.clientJs, androidScript }) {
            scriptHandlers.add(WebViewCompat.addDocumentStartJavaScript(wv, script, DISCORD_ORIGINS));
        }
    }

    /** For old WebViews that registerScripts does not support. */
    void injectScriptsIfNeeded() {
        if (!scriptHandlers.isEmpty() || HttpClient.clientJs == null) return;

        wv.evaluateJavascript(HttpClient.clientJs, null);
        wv.evaluateJavascript(androidScript, null);
    }

    void openExternally(Uri url) {
        var scheme = url.getScheme();
        // Pages may not open things inside this phone, such as files or other apps' private screens
        if (scheme == null || Arrays.asList("about", "blob", "content", "data", "file", "intent", "javascript").contains(scheme)) return;

        try {
            startActivity(new Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE));
        } catch (ActivityNotFoundException ex) {
            Toast.makeText(this, R.string.no_app_for_link, Toast.LENGTH_SHORT).show();
        }
    }

    @Override
    public boolean onKeyDown(int keyCode, KeyEvent event) {
        if (keyCode != KeyEvent.KEYCODE_BACK) return super.onKeyDown(keyCode, event);

        if (fullscreenView != null) {
            exitFullscreen();
            return true;
        }

        // "true" and "false" come from RustCord. Anything else means the page is not running it.
        wv.evaluateJavascript("window.RustCordMobile?.onBackPress()", handled -> {
            if ("true".equals(handled)) return;

            if (!"false".equals(handled) && wv.canGoBack()) wv.goBack();
            else moveTaskToBack(true);
        });
        return true;
    }

    /** Colours the areas behind Android's status and navigation bars, with icons that stay readable on it. */
    @SuppressWarnings("deprecation") // the replacements do not exist on older phones
    void setBarColor(int color) {
        findViewById(R.id.root).setBackgroundColor(color);
        getWindow().setStatusBarColor(color);
        getWindow().setNavigationBarColor(color);

        var isLight = Color.red(color) * 0.299 + Color.green(color) * 0.587 + Color.blue(color) * 0.114 > 150;
        var decorView = getWindow().getDecorView();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            var light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            decorView.getWindowInsetsController().setSystemBarsAppearance(isLight ? light : 0, light);
        } else {
            var light = View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) light |= View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR;
            decorView.setSystemUiVisibility(isLight ? light : 0);
        }
    }

    void enterFullscreen(View view, WebChromeClient.CustomViewCallback callback) {
        if (fullscreenView != null) {
            callback.onCustomViewHidden();
            return;
        }

        fullscreenView = view;
        fullscreenCallback = callback;
        view.setBackgroundColor(0xff000000);
        ((ViewGroup) getWindow().getDecorView()).addView(view, new ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    void exitFullscreen() {
        if (fullscreenView == null) return;

        ((ViewGroup) getWindow().getDecorView()).removeView(fullscreenView);
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        fullscreenView = null;

        var callback = fullscreenCallback;
        fullscreenCallback = null;
        callback.onCustomViewHidden();
    }

    void requestMediaPermission(PermissionRequest request) {
        var permissions = new ArrayList<String>();
        for (var resource : request.getResources()) {
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource)) permissions.add(Manifest.permission.RECORD_AUDIO);
            if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource)) permissions.add(Manifest.permission.CAMERA);
        }
        // Only Discord itself may use the microphone and camera, not pages embedded in it
        if (!Utils.isDiscordUrl(request.getOrigin()) || permissions.isEmpty() || mediaRequest != null) {
            request.deny();
            return;
        }

        mediaRequest = request;
        requestPermissions(permissions.toArray(new String[0]), MEDIA_PERMISSION_REQUEST);
    }

    void cancelMediaPermission(PermissionRequest request) {
        if (mediaRequest == request) mediaRequest = null;
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(requestCode, permissions, results);
        if (requestCode != MEDIA_PERMISSION_REQUEST || mediaRequest == null) return;

        var granted = new ArrayList<String>();
        for (var resource : mediaRequest.getResources()) {
            if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(resource) && hasPermission(Manifest.permission.RECORD_AUDIO)
                    || PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(resource) && hasPermission(Manifest.permission.CAMERA)) {
                granted.add(resource);
            }
        }

        if (granted.isEmpty()) mediaRequest.deny();
        else mediaRequest.grant(granted.toArray(new String[0]));
        mediaRequest = null;
    }

    private boolean hasPermission(String permission) {
        return checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED;
    }

    void saveFile(String name, String mimeType, byte[] data) {
        fileToSave = data;
        var intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType(mimeType == null || mimeType.isEmpty() ? "application/octet-stream" : mimeType.split(";")[0])
                .putExtra(Intent.EXTRA_TITLE, name);
        try {
            startActivityForResult(intent, SAVE_FILE_RESULTCODE);
        } catch (ActivityNotFoundException ex) {
            fileToSave = null;
            Toast.makeText(this, R.string.file_save_failed, Toast.LENGTH_LONG).show();
        }
    }

    private void writeSavedFile(Uri destination) {
        var data = fileToSave;
        fileToSave = null;
        if (data == null || destination == null) return;

        new Thread(() -> {
            int message = R.string.file_saved;
            try (var os = getContentResolver().openOutputStream(destination)) {
                if (os == null) throw new IOException("No output stream");
                os.write(data);
            } catch (IOException | SecurityException ex) {
                Logger.e("Failed to save file", ex);
                message = R.string.file_save_failed;
            }
            var result = message;
            runOnUiThread(() -> Toast.makeText(this, result, Toast.LENGTH_SHORT).show());
        }).start();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent intent) {
        if (requestCode == SAVE_FILE_RESULTCODE) {
            writeSavedFile(resultCode == RESULT_OK && intent != null ? intent.getData() : null);
            return;
        }
        if (requestCode != FILECHOOSER_RESULTCODE || filePathCallback == null)
            return;

        if (resultCode != RESULT_OK || intent == null) {
            filePathCallback.onReceiveValue(null);
        } else {
            Uri[] uris;
            try {
                var clipData = intent.getClipData();
                if (clipData != null) { // multiple items
                    uris = new Uri[clipData.getItemCount()];
                    for (int i = 0; i < clipData.getItemCount(); i++) {
                        uris[i] = clipData.getItemAt(i).getUri();
                    }
                } else { // single item
                    uris = new Uri[] { intent.getData() };
                }
            } catch (Exception ex) {
                Logger.e("Error during file upload", ex);
                uris = null;
            }

            filePathCallback.onReceiveValue(uris);
        }
        filePathCallback = null;
    }

    private void applyWindowInsets() {
        var root = findViewById(R.id.root);
        root.setOnApplyWindowInsetsListener((view, insets) -> {
            int left, top, right, bottom;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                var bars = insets.getInsets(
                        WindowInsets.Type.systemBars()
                                | WindowInsets.Type.displayCutout()
                                | WindowInsets.Type.ime()
                );
                left = bars.left;
                top = bars.top;
                right = bars.right;
                bottom = bars.bottom;
            } else {
                left = insets.getSystemWindowInsetLeft();
                top = insets.getSystemWindowInsetTop();
                right = insets.getSystemWindowInsetRight();
                bottom = insets.getSystemWindowInsetBottom();
            }
            view.setPadding(left, top, right, bottom);
            return Build.VERSION.SDK_INT >= Build.VERSION_CODES.R
                    ? WindowInsets.CONSUMED
                    : insets.consumeSystemWindowInsets();
        });
    }

    private void applyUserAgent() {
        var s = wv.getSettings();
        s.setUserAgentString(
                AppSettings.isDesktopUiEnabled(this)
                        ? AppSettings.desktopUserAgent(defaultUserAgent)
                        : AppSettings.mobileUserAgent(defaultUserAgent)
        );
    }

    void openSettings() {
        var view = getLayoutInflater().inflate(R.layout.dialog_settings, null);

        Switch desktopUiSwitch = view.findViewById(R.id.desktop_ui_switch);
        desktopUiSwitch.setChecked(AppSettings.isDesktopUiEnabled(this));
        desktopUiSwitch.setOnCheckedChangeListener((buttonView, isChecked) -> {
            AppSettings.setDesktopUiEnabled(this, isChecked);
            applyUserAgent();
            wv.reload();
        });

        RadioGroup branchRadio = view.findViewById(R.id.branch_group);
        branchRadio.check(DiscordBranch.getRadioButtonId(this));

        final var dialog = new AlertDialog.Builder(this)
                .setTitle(R.string.settings)
                .setView(view)
                .setPositiveButton(android.R.string.ok, null)
                .show();

        branchRadio.setOnCheckedChangeListener((group, checkedId) -> {
            if (checkedId == DiscordBranch.getRadioButtonId(this)) return;

            DiscordBranch.setFromRadioButtonId(this, checkedId);
            Toast.makeText(this, R.string.switching_discord_branch, Toast.LENGTH_SHORT).show();
            wv.loadUrl(DiscordBranch.getWebUrl(this) + "channels/@me");
            dialog.dismiss();
        });
    }

    /** A plain text editor: RustCord's own one opens in a second window, which a WebView does not have. */
    void openQuickCssEditor(String css) {
        var editor = new EditText(this);
        editor.setText(css);
        editor.setHint(R.string.quick_css_hint);
        editor.setTypeface(Typeface.MONOSPACE);
        editor.setTextSize(13);
        editor.setGravity(Gravity.TOP);
        editor.setMinLines(10);
        editor.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_FLAG_MULTI_LINE | InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS);

        var box = new FrameLayout(this);
        var padding = Math.round(20 * getResources().getDisplayMetrics().density);
        box.setPadding(padding, padding / 2, padding, 0);
        box.addView(editor);

        new AlertDialog.Builder(this)
                .setTitle(R.string.quick_css)
                .setView(box)
                .setCancelable(false)
                .setPositiveButton(R.string.save, (dialog, which) -> wv.evaluateJavascript(
                        "RustCordNative.quickCss.set(" + JSONObject.quote(editor.getText().toString()) + ")", null))
                .setNegativeButton(android.R.string.cancel, null)
                .show();
    }

    void openUpdaterDialog() {
        UpdaterDialog.show(this, () -> {
            registerScripts();
            wv.reload();
        }, null);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);

        var url = intent.getData();
        if (!Utils.isDiscordUrl(url)) return;
        if (!pageLoaded) {
            startUrl = url;
            return;
        }

        // Any app or website can send a link here, so the path has to be quoted before it goes into code
        wv.evaluateJavascript("RustCord.Webpack.Common.NavigationRouter.transitionTo(" + JSONObject.quote(url.getPath()) + ")", null);
    }
}
