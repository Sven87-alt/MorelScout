package app.morelscout.android;

import android.content.Context;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.URI;
import java.util.Collections;
import java.util.Locale;

final class AcceptanceSite {
    static final boolean LOCAL = true;

    static WebResourceResponse intercept(Context context, WebResourceRequest request) {
        String url = request.getUrl().toString();
        if (!"GET".equals(request.getMethod()) || !NavigationPolicy.appPage(url)) {
            return error(403, "Forbidden");
        }
        String path = URI.create(url).getPath().substring("/MorelScout/".length());
        if (path.isEmpty()) path = "index.html";
        if (!path.matches("[A-Za-z0-9_./-]+")) return error(404, "Not Found");
        String lower = path.toLowerCase(Locale.ROOT);
        String mime = "application/octet-stream";
        if (lower.endsWith(".html")) mime = "text/html";
        else if (lower.endsWith(".js")) mime = "application/javascript";
        else if (lower.endsWith(".css")) mime = "text/css";
        else if (lower.endsWith(".json") || lower.endsWith(".webmanifest")) mime = "application/json";
        else if (lower.endsWith(".svg")) mime = "image/svg+xml";
        else if (lower.endsWith(".png")) mime = "image/png";
        else if (lower.endsWith(".webp")) mime = "image/webp";
        else if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) mime = "image/jpeg";
        try {
            return new WebResourceResponse(mime, "UTF-8", context.getAssets().open("site/" + path));
        } catch (IOException ignored) {
            if (lower.endsWith(".js")) android.util.Log.w("MorelScoutAcceptance", "Missing script: " + path);
            return error(404, "Not Found");
        }
    }

    private static WebResourceResponse error(int code, String message) {
        return new WebResourceResponse("text/plain", "UTF-8", code, message,
                Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
    }
}
