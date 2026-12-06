package app.morelscout.android;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.os.Bundle;
import android.os.SystemClock;
import android.view.InputDevice;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewGroup;
import android.webkit.WebView;

import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicReference;

/** Read-only smoke test of the deployed Pages application inside the real Android WebView. */
public final class WebViewSmoke extends Instrumentation {
    @Override public void onCreate(Bundle arguments) {
        super.onCreate(arguments);
        start();
    }

    @Override public void onStart() {
        Bundle result = new Bundle();
        Activity activity = null;
        int code = Activity.RESULT_CANCELED;
        try {
            activity = startActivitySync(new Intent(getTargetContext(), LauncherActivity.class)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    .setAction(Intent.ACTION_VIEW)
                    .setData(android.net.Uri.parse("https://sven87-alt.github.io/MorelScout/#start")));
            AtomicReference<WebView> view = new AtomicReference<>();
            Activity launched = activity;
            runOnMainSync(() -> view.set(findWebView(launched.findViewById(android.R.id.content))));
            WebView web = view.get();
            if (web == null) throw new AssertionError("Native WebView missing");
            waitFor(web, "location.origin === 'https://sven87-alt.github.io' && "
                    + "document.readyState === 'complete' && !!document.querySelector('#start')", 60);
            evaluate(web, "navigator.serviceWorker.ready.then(r=>window.__morelWorker=!!r.active)");
            waitFor(web, "window.__morelWorker === true", 90);
            evaluate(web, "window.__smokeBeforeReload=true; localStorage.setItem('__morelscout_android_smoke__','ok'); location.reload()");
            waitFor(web, "!window.__smokeBeforeReload && document.readyState === 'complete' && !!document.querySelector('#start') && "
                    + "localStorage.getItem('__morelscout_android_smoke__') === 'ok'", 60);
            evaluate(web, "localStorage.removeItem('__morelscout_android_smoke__')");
            evaluate(web, "navigator.geolocation.getCurrentPosition(p=>window.__morelGps=p.coords.latitude,"
                    + "e=>window.__morelGpsError=e.code,{maximumAge:0,timeout:25000,enableHighAccuracy:true})");
            waitFor(web, "Math.abs(window.__morelGps-49.12)<0.02", 35);
            for (String section : new String[]{"radar", "fundbuch", "community", "profil", "arten", "wissen"}) {
                tapRoute(web, section);
                waitFor(web, visible(section), 15);
                if (section.equals("radar")) {
                    evaluate(web, "document.getElementById('radar-fullscreen').click()");
                    waitFor(web, "document.getElementById('radar-map-modal').open", 15);
                    injectBack();
                    waitFor(web, visible("radar") + " && !document.getElementById('radar-map-modal').open", 15);
                }
            }
            AtomicReference<Boolean> canGoBack = new AtomicReference<>();
            runOnMainSync(() -> canGoBack.set(web.canGoBack()));
            if (!Boolean.TRUE.equals(canGoBack.get())) {
                throw new AssertionError("No native back history after six user-activated routes");
            }
            injectBack();
            waitFor(web, visible("arten"), 15);
            result.putString("stream", "\nMorelScout WebView smoke: PASS\n");
            code = Activity.RESULT_OK;
        } catch (Throwable failure) {
            android.view.accessibility.AccessibilityNodeInfo window = getUiAutomation().getRootInActiveWindow();
            result.putString("stream", "\nMorelScout WebView smoke: FAIL\nActive window: "
                    + (window == null ? "(none)" : window.getPackageName()) + "\n"
                    + android.util.Log.getStackTraceString(failure));
        } finally {
            if (activity != null) {
                Activity launched = activity;
                runOnMainSync(launched::finish);
            }
            finish(code, result);
        }
    }

    private void tapRoute(WebView web, String section) throws InterruptedException {
        // Chromium can skip script-only history entries on a browser Back action.
        evaluate(web, "(()=>{const a=document.createElement('a');a.id='__morelRouteProbe';"
                + "a.href='#" + section + "';a.textContent='Navigate';"
                + "a.style.cssText='position:fixed;inset:0;display:block;z-index:2147483647';"
                + "document.body.appendChild(a)})()");
        int[] point = new int[2];
        runOnMainSync(() -> {
            web.getLocationOnScreen(point);
            point[0] += web.getWidth() / 2;
            point[1] += web.getHeight() / 2;
        });
        long downTime = SystemClock.uptimeMillis();
        for (int action : new int[]{MotionEvent.ACTION_DOWN, MotionEvent.ACTION_UP}) {
            MotionEvent event = MotionEvent.obtain(downTime, SystemClock.uptimeMillis(),
                    action, point[0], point[1], 0);
            event.setSource(InputDevice.SOURCE_TOUCHSCREEN);
            try {
                if (!getUiAutomation().injectInputEvent(event, true)) {
                    throw new AssertionError("Android did not accept navigation touch");
                }
            } finally {
                event.recycle();
            }
        }
        waitFor(web, "location.hash === '#" + section + "'", 10);
        evaluate(web, "document.getElementById('__morelRouteProbe')?.remove()");
    }

    private void injectBack() {
        long downTime = SystemClock.uptimeMillis();
        for (int action : new int[]{KeyEvent.ACTION_DOWN, KeyEvent.ACTION_UP}) {
            KeyEvent event = new KeyEvent(downTime, SystemClock.uptimeMillis(), action,
                    KeyEvent.KEYCODE_BACK, 0, 0, android.view.KeyCharacterMap.VIRTUAL_KEYBOARD,
                    0, KeyEvent.FLAG_FROM_SYSTEM, InputDevice.SOURCE_KEYBOARD);
            if (!getUiAutomation().injectInputEvent(event, true)) {
                throw new AssertionError("Android did not accept Back input");
            }
        }
    }

    private static String visible(String section) {
        return "location.hash === '#" + section + "' && "
                + "!!document.getElementById('" + section + "')?.getClientRects().length";
    }

    private static WebView findWebView(View view) {
        if (view instanceof WebView) return (WebView) view;
        if (view instanceof ViewGroup) {
            ViewGroup group = (ViewGroup) view;
            for (int i = 0; i < group.getChildCount(); i++) {
                WebView match = findWebView(group.getChildAt(i));
                if (match != null) return match;
            }
        }
        return null;
    }

    private void waitFor(WebView web, String script, int timeoutSeconds) throws InterruptedException {
        long end = SystemClock.elapsedRealtime() + timeoutSeconds * 1000L;
        do {
            if ("true".equals(evaluate(web, script))) return;
            SystemClock.sleep(250);
        } while (SystemClock.elapsedRealtime() < end);
        throw new AssertionError("Timed out: " + script + "; page: " + evaluate(web, "location.href"));
    }

    private String evaluate(WebView web, String script) throws InterruptedException {
        CountDownLatch callback = new CountDownLatch(1);
        AtomicReference<String> result = new AtomicReference<>();
        runOnMainSync(() -> web.evaluateJavascript(script, value -> {
            result.set(value);
            callback.countDown();
        }));
        if (!callback.await(8, TimeUnit.SECONDS)) throw new AssertionError("WebView callback timed out");
        return result.get();
    }
}
