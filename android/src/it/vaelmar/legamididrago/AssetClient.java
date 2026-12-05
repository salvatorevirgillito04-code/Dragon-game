package it.vaelmar.legamididrago;

import android.content.res.AssetManager;
import android.net.Uri;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.InputStream;

/** Serve gli asset del gioco da un'origine https finta, così le texture sono "della stessa origine" per WebGL. */
public class AssetClient extends WebViewClient {
    private final AssetManager assets;
    private final String host;

    public AssetClient(AssetManager assets, String host) {
        this.assets = assets;
        this.host = host;
    }

    static String mime(String p) {
        if (p.endsWith(".html")) return "text/html";
        if (p.endsWith(".js")) return "application/javascript";
        if (p.endsWith(".css")) return "text/css";
        if (p.endsWith(".jpg") || p.endsWith(".jpeg")) return "image/jpeg";
        if (p.endsWith(".png")) return "image/png";
        if (p.endsWith(".webp")) return "image/webp";
        if (p.endsWith(".json")) return "application/json";
        return "application/octet-stream";
    }

    @Override
    public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
        Uri u = req.getUrl();
        if (!host.equals(u.getHost())) return null;
        String path = u.getPath();
        if (path == null || path.contains("..")) return null;
        String type = mime(path);
        String enc = type.startsWith("text") || type.endsWith("javascript") || type.endsWith("json") ? "utf-8" : null;
        try {
            InputStream in = assets.open(path.substring(1));
            return new WebResourceResponse(type, enc, in);
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, null);
        }
    }
}
