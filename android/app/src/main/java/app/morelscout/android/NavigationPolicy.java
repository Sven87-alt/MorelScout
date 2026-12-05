package app.morelscout.android;

import java.net.URI;
import java.net.URISyntaxException;

final class NavigationPolicy {
    static final String HOST = "sven87-alt.github.io";
    static final String ORIGIN = "https://" + HOST;
    static final String HOME = ORIGIN + "/MorelScout/";

    private NavigationPolicy() {}

    static URI https(String value) {
        if (value == null) return null;
        try {
            URI uri = new URI(value);
            if ("https".equalsIgnoreCase(uri.getScheme()) && uri.getHost() != null
                    && uri.getRawUserInfo() == null) return uri;
        } catch (URISyntaxException ignored) {
            // Invalid input is rejected.
        }
        return null;
    }

    static boolean allowedFrame(String value) {
        return "about:blank".equals(value) || "about:srcdoc".equals(value) || https(value) != null;
    }

    static boolean appPage(String value) {
        URI uri = https(value);
        if (!appHost(uri)) return false;
        String path = uri.getPath();
        return path.startsWith("/MorelScout/") && !path.contains("\\")
                && !path.contains("/../") && !path.endsWith("/..")
                && !path.contains("/./") && !path.endsWith("/.")
                && !uri.getRawPath().contains("%");
    }

    static boolean appOrigin(String value) {
        URI uri = https(value);
        return appHost(uri) && (uri.getPath().isEmpty() || "/".equals(uri.getPath()))
                && uri.getRawQuery() == null && uri.getRawFragment() == null;
    }

    private static boolean appHost(URI uri) {
        return uri != null && HOST.equalsIgnoreCase(uri.getHost())
                && (uri.getPort() == -1 || uri.getPort() == 443);
    }
}
