package site.rustcord.android;

import android.graphics.Bitmap;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.IOException;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.HashMap;

public class AppWebViewClient extends WebViewClient {
    private final MainActivity activity;

    public AppWebViewClient(MainActivity activity) {
        this.activity = activity;
    }

    @Override
    public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
        // Embedded frames, such as captchas, load in place
        if (!request.isForMainFrame() || Utils.isDiscordUrl(request.getUrl())) return false;

        // Discord's site tries to switch to the official app by itself. Only leave when the user tapped something.
        if (request.hasGesture()) activity.openExternally(request.getUrl());
        else Logger.i("Stopped the page from opening " + request.getUrl().getScheme() + "://" + request.getUrl().getHost());
        return true;
    }

    @Override
    public void onPageStarted(WebView view, String url, Bitmap favicon) {
        activity.injectScriptsIfNeeded();
    }

    @Override
    public void onPageFinished(WebView view, String url) {
        view.setVisibility(View.VISIBLE);
        super.onPageFinished(view, url);
    }

    @Override
    public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
        // Android stops the page when memory runs low. Without this, the whole app would crash.
        Logger.w("The page was stopped by Android, starting it again");
        activity.recreate();
        return true;
    }

    @Override
    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
        if (!"GET".equals(req.getMethod())) return null;

        var url = req.getUrl();
        var path = url.getPath();
        var isDiscordPage = req.isForMainFrame() && Utils.isDiscordUrl(url);
        // Hosts like raw.githubusercontent.com send themes as plain text, which browsers refuse to use as CSS
        var isTheme = "https".equals(url.getScheme()) && !Utils.isDiscordUrl(url) && path != null && path.endsWith(".css");
        if (!isDiscordPage && !isTheme) return null;

        try {
            return doFetch(req, isDiscordPage);
        } catch (IOException | IllegalArgumentException ex) {
            Logger.e("Error during shouldInterceptRequest", ex);
            return null;
        }
    }

    private WebResourceResponse doFetch(WebResourceRequest req, boolean isDiscordPage) throws IOException {
        var url = req.getUrl().toString();
        var cookies = CookieManager.getInstance();

        var conn = (HttpURLConnection) new URL(url).openConnection();
        conn.setConnectTimeout(15000);
        conn.setReadTimeout(30000);
        // Let the WebView follow redirects itself, so the address it shows stays right
        conn.setInstanceFollowRedirects(!isDiscordPage);
        for (var h : req.getRequestHeaders().entrySet()) {
            // Left out so that HttpURLConnection asks for and unpacks gzip itself
            if (!"Accept-Encoding".equalsIgnoreCase(h.getKey())) conn.setRequestProperty(h.getKey(), h.getValue());
        }
        if (isDiscordPage) {
            var cookie = cookies.getCookie(url);
            if (cookie != null) conn.setRequestProperty("Cookie", cookie);
        }

        var code = conn.getResponseCode();
        if (code < 200 || code >= 300) {
            conn.disconnect();
            return null;
        }

        var headers = new HashMap<String, String>();
        for (var header : conn.getHeaderFields().entrySet()) {
            var name = header.getKey();
            if (name == null) continue; // the status line

            if ("Set-Cookie".equalsIgnoreCase(name)) {
                if (isDiscordPage) for (var cookie : header.getValue()) cookies.setCookie(url, cookie);
            } else if (!name.toLowerCase(java.util.Locale.ROOT).startsWith("content-security-policy")
                    && !"Content-Type".equalsIgnoreCase(name)) {
                headers.put(name, header.getValue().get(0));
            }
        }

        var contentType = isDiscordPage ? conn.getContentType() : "text/css";
        var mimeType = contentType == null ? "text/html" : contentType.split(";")[0].trim();
        headers.put("Content-Type", mimeType + "; charset=utf-8");

        var message = conn.getResponseMessage();
        if (message == null || message.isEmpty()) message = "OK";

        return new WebResourceResponse(mimeType, "utf-8", code, message, headers, conn.getInputStream());
    }
}
