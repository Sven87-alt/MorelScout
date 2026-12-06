package app.morelscout.android;

import android.content.Context;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;

final class AcceptanceSite {
    static final boolean LOCAL = false;

    static WebResourceResponse intercept(Context context, WebResourceRequest request) {
        return null;
    }
}
