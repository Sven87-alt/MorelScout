package app.morelscout.android;

import android.app.Activity;
import android.app.Instrumentation;
import android.content.Intent;
import android.content.IntentFilter;
import android.net.Uri;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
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

/** Exercises both the isolated acceptance APK and the read-only Pages smoke build. */
public final class WebViewSmoke extends Instrumentation {
    @Override public void onCreate(Bundle arguments) {
        super.onCreate(arguments);
        start();
    }

    @Override public void onStart() {
        Bundle result = new Bundle();
        Activity activity = null;
        StringBuilder checks = new StringBuilder();
        int code = Activity.RESULT_CANCELED;
        try {
            boolean local = getTargetContext().getPackageName().endsWith(".webviewtest");
            String origin = local ? "https://appassets.androidplatform.net" : "https://sven87-alt.github.io";
            if (local && getTargetContext().checkSelfPermission(android.Manifest.permission.INTERNET) == 0) {
                throw new AssertionError("Acceptance APK has Internet permission");
            }
            activity = startActivitySync(new Intent(getTargetContext(), LauncherActivity.class)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    .setAction(Intent.ACTION_VIEW)
                    .setData(android.net.Uri.parse(origin + "/MorelScout/#start")));
            AtomicReference<WebView> view = new AtomicReference<>();
            Activity launched = activity;
            runOnMainSync(() -> view.set(findWebView(launched.findViewById(android.R.id.content))));
            WebView web = view.get();
            if (web == null) throw new AssertionError("Native WebView missing");
            waitFor(web, "location.origin === '" + origin + "' && "
                    + "document.readyState === 'complete' && !!document.querySelector('#start')", 60);
            if (local) {
                waitFor(web, "document.querySelector('main').hasAttribute('data-routed')", 30);
                evaluate(web, "fetch('https://example.invalid/').then(r=>window.__blocked=r.status===403)");
                waitFor(web, "window.__blocked === true", 10);
            } else {
                evaluate(web, "navigator.serviceWorker.ready.then(r=>window.__morelWorker=!!r.active)");
                waitFor(web, "window.__morelWorker === true", 90);
            }
            evaluate(web, "window.__smokeBeforeReload=true; localStorage.setItem('__morelscout_android_smoke__','ok'); location.reload()");
            waitFor(web, "!window.__smokeBeforeReload && document.readyState === 'complete' && !!document.querySelector('#start') && "
                    + "localStorage.getItem('__morelscout_android_smoke__') === 'ok'", 60);
            evaluate(web, "localStorage.removeItem('__morelscout_android_smoke__')");
            boolean passed = true;
            if (local) {
                passed = check(checks, "GPS permission and emulated fix", () -> testLocation(web));
                android.view.accessibility.AccessibilityNodeInfo window = getUiAutomation().getRootInActiveWindow();
                if (window != null && window.getPackageName().toString().contains("permissioncontroller")) injectBack();
            }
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
            checks.append("PASS: site, local storage, route navigation and Android Back\n");
            if (local) {
                boolean account = check(checks, "offline login and session refresh", () -> testLocalAccount(web));
                passed &= account;
                if (account) {
                    passed &= check(checks, "native JSON import and export", () -> testJournal(web));
                    passed &= check(checks, "gallery and offline JPEG upload", () -> testGallery(web));
                    passed &= check(checks, "camera output and offline JPEG upload", () -> testCamera(web));
                    passed &= check(checks, "offline logout", () -> {
                        tapRoute(web, "profil");
                        waitFor(web, "!!document.querySelector('#profile-account-footer button.secondary')", 10);
                        tapControl(web, "document.querySelector('#profile-account-footer button.secondary')");
                        waitFor(web, "localStorage.getItem('morelscout-member-refresh') === null", 15);
                    });
                }
            }
            result.putString("stream", "\n" + checks + "MorelScout WebView smoke: " + (passed ? "PASS" : "FAIL") + "\n");
            if (passed) code = Activity.RESULT_OK;
        } catch (Throwable failure) {
            android.view.accessibility.AccessibilityNodeInfo window = getUiAutomation().getRootInActiveWindow();
            result.putString("stream", "\n" + checks + "MorelScout WebView smoke: FAIL\nActive window: "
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

    @FunctionalInterface
    private interface Check {
        void run() throws Exception;
    }

    private static boolean check(StringBuilder checks, String label, Check task) {
        try {
            task.run();
            checks.append("PASS: ").append(label).append('\n');
            return true;
        } catch (Exception | AssertionError failure) {
            checks.append("FAIL: ").append(label).append('\n')
                    .append(android.util.Log.getStackTraceString(failure)).append('\n');
            return false;
        }
    }

    private void testLocation(WebView web) throws Exception {
        android.accessibilityservice.AccessibilityServiceInfo info = getUiAutomation().getServiceInfo();
        info.flags |= android.accessibilityservice.AccessibilityServiceInfo.FLAG_REPORT_VIEW_IDS;
        getUiAutomation().setServiceInfo(info);
        evaluate(web, "navigator.geolocation.getCurrentPosition(p=>window.__fix=p.coords.latitude,"
                + "e=>window.__gpsError=e.code,{maximumAge:0,timeout:25000,enableHighAccuracy:true})");
        clickSystemControl("permission_allow_foreground_only_button", "While using the app");
        waitFor(web, "Math.abs(window.__fix-50.1109)<0.02", 30);
    }

    private void testGallery(WebView web) throws Exception {
        Uri galleryUri = Uri.parse("content://morelscout.acceptance.documents/photo.jpg");
        ActivityMonitor gallery = documentMonitor(Intent.ACTION_GET_CONTENT, galleryUri);
        try {
            preparePhotoInput(web, "gallery");
            tapControl(web, "document.getElementById('__photoProbe')");
            clickSystemControl(null, "Fotos auswählen");
            awaitPhoto(web, "gallery");
            if (gallery.getHits() != 1) throw new AssertionError("Native gallery picker was not opened");
        } finally {
            removeMonitor(gallery);
        }
    }

    @android.annotation.TargetApi(33)
    private void testCamera(WebView web) throws Exception {
        java.util.concurrent.atomic.AtomicBoolean wroteCapture = new java.util.concurrent.atomic.AtomicBoolean();
        ActivityMonitor camera = new ActivityMonitor() {
            @Override public ActivityResult onStartActivity(Intent intent) {
                if (!android.provider.MediaStore.ACTION_IMAGE_CAPTURE.equals(intent.getAction())) return null;
                Uri output = intent.getParcelableExtra(android.provider.MediaStore.EXTRA_OUTPUT, Uri.class);
                try (java.io.OutputStream image = getTargetContext().getContentResolver().openOutputStream(output)) {
                    AcceptanceDocuments.writePhoto(image);
                    wroteCapture.set(true);
                    return new ActivityResult(Activity.RESULT_OK, null);
                } catch (java.io.IOException error) {
                    throw new AssertionError(error);
                }
            }
        };
        addMonitor(camera);
        try {
            preparePhotoInput(web, "camera");
            tapControl(web, "document.getElementById('__photoProbe')");
            clickSystemControl(null, "Kamera");
            awaitPhoto(web, "camera");
            if (!wroteCapture.get()) throw new AssertionError("Native camera intent did not receive an output URI");
        } finally {
            removeMonitor(camera);
        }
    }

    private void awaitPhoto(WebView web, String source) throws InterruptedException {
        waitFor(web, "!!window.__photoResult", 15);
        String result = evaluate(web, "window.__photoResult");
        if (!result.equals(org.json.JSONObject.quote(source))) {
            throw new AssertionError("Photo result: " + result);
        }
    }

    private void preparePhotoInput(WebView web, String source) throws Exception {
        evaluate(web, "(()=>{document.getElementById('__photoProbe')?.remove();window.__photoResult=null;"
                + "const input=document.createElement('input'); input.id='__photoProbe';"
                + "input.type='file';input.accept='image/jpeg';document.body.appendChild(input);"
                + "input.oncancel=()=>window.__photoResult='file chooser cancelled';"
                + "input.onchange=async()=>{try{const file=input.files[0];"
                + "if(!file||!file.size)throw Error('empty returned file');"
                + "const marker=new Uint8Array(await file.slice(0,2).arrayBuffer());"
                + "if(marker[0]!==255||marker[1]!==216)throw Error('file is not JPEG');"
                + "const path='/__acceptance/storage/v1/object/forum-photos/fixture/" + source + ".jpg';"
                + "const res=await fetch(path,{method:'POST',headers:{Authorization:'Bearer offline-access'},body:file});"
                + "if(!res.ok)throw Error('upload HTTP '+res.status+' for '+file.type);"
                + "window.__photoResult='" + source + "'}catch(e){window.__photoResult=e.message}}})()");
    }

    private void clickSystemControl(String idSuffix, String label) {
        long end = SystemClock.elapsedRealtime() + 12000;
        do {
            android.view.accessibility.AccessibilityNodeInfo root = getUiAutomation().getRootInActiveWindow();
            if (root != null) {
                if (clickMatchingNode(root, idSuffix, label)) return;
            }
            SystemClock.sleep(250);
        } while (SystemClock.elapsedRealtime() < end);
        throw new AssertionError("Android control was not available: " + idSuffix + " " + label);
    }

    private boolean clickMatchingNode(android.view.accessibility.AccessibilityNodeInfo node,
                                      String idSuffix, String label) {
        if (node == null) return false;
        String id = node.getViewIdResourceName();
        CharSequence text = node.getText();
        boolean matches = idSuffix != null && id != null && id.endsWith(":id/" + idSuffix)
                || label != null && text != null && label.equalsIgnoreCase(text.toString());
        if (matches) {
            for (android.view.accessibility.AccessibilityNodeInfo item = node;
                 item != null; item = item.getParent()) {
                if (item.isEnabled() && item.isClickable()
                        && item.performAction(android.view.accessibility.AccessibilityNodeInfo.ACTION_CLICK)) return true;
            }
        }
        for (int i = 0; i < node.getChildCount(); i++) {
            if (clickMatchingNode(node.getChild(i), idSuffix, label)) return true;
        }
        return false;
    }

    private void testLocalAccount(WebView web) throws Exception {
        tapRoute(web, "profil");
        waitFor(web, "!!document.querySelector('#member-account input[type=email]')", 10);
        evaluate(web, "(()=>{const f=document.querySelector('#member-account form');"
                + "f.querySelector('input[type=email]').value='abnahme@morelscout.invalid';"
                + "f.querySelector('input[type=password]').value='MorelScout-Test-36';f.requestSubmit()})()");
        waitFor(web, "localStorage.getItem('morelscout-member-refresh') === 'offline-refresh'", 15);
        evaluate(web, "window.__reloading=true;location.reload()");
        waitFor(web, "!window.__reloading && Number(localStorage.getItem('morelscout-test-fixtures.refreshes')) >= 1", 25);
    }

    private void testJournal(WebView web) throws Exception {
        tapRoute(web, "fundbuch");
        waitFor(web, "document.getElementById('journal-member-invite')?.hidden === true", 15);
        Uri sample = Uri.parse("content://morelscout.acceptance.documents/import.json");
        ActivityMonitor importer = documentMonitor(Intent.ACTION_GET_CONTENT, sample);
        try {
            tapControl(web, "document.getElementById('restore')");
            waitFor(web, "Array.from(document.querySelectorAll('#entries .card')).some("
                    + "card=>card.textContent.includes('Android-Importprobe'))", 20);
            if (importer.getHits() != 1) throw new AssertionError("Native JSON picker was not opened");
        } finally {
            removeMonitor(importer);
        }
        Uri exported = Uri.parse("content://morelscout.acceptance.documents/export.json");
        ActivityMonitor exporter = documentMonitor(Intent.ACTION_CREATE_DOCUMENT, exported);
        try {
            tapControl(web, "document.getElementById('backup')");
            long deadline = SystemClock.elapsedRealtime() + 20000;
            do {
                try (InputStream input = getContext().getContentResolver().openInputStream(exported)) {
                    if (input != null) {
                        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                        byte[] buffer = new byte[4096];
                        int n;
                        while ((n = input.read(buffer)) != -1) bytes.write(buffer, 0, n);
                        String contents = new String(bytes.toByteArray(), StandardCharsets.UTF_8);
                        if (!contents.isEmpty()) {
                            org.json.JSONObject bundle = new org.json.JSONObject(contents);
                            if (bundle.getJSONArray("entries").getJSONObject(0).getString("id").equals("android-import")
                                    && exporter.getHits() == 1) return;
                        }
                    }
                } catch (java.io.FileNotFoundException | org.json.JSONException ignored) {
                    // The native export copies the file asynchronously.
                }
                SystemClock.sleep(250);
            } while (SystemClock.elapsedRealtime() < deadline);
            throw new AssertionError("Native document export did not write the imported entry; picker hits: "
                    + exporter.getHits());
        } finally {
            removeMonitor(exporter);
        }
    }

    private ActivityMonitor documentMonitor(String action, Uri result) throws Exception {
        IntentFilter filter = new IntentFilter(action);
        filter.addCategory(Intent.CATEGORY_OPENABLE);
        filter.addDataType("*/*");
        return addMonitor(filter, new ActivityResult(Activity.RESULT_OK,
                new Intent().setData(result).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION
                        | Intent.FLAG_GRANT_WRITE_URI_PERMISSION)), true);
    }

    private void tapControl(WebView web, String element) throws InterruptedException {
        evaluate(web, "(()=>{const target=" + element + ";const button=document.createElement('button');"
                + "button.id='__morelControlProbe';button.textContent='Accept';"
                + "button.style.cssText='position:fixed;inset:0;display:block;z-index:2147483647';"
                + "button.onclick=()=>{button.remove();target.click()};document.body.appendChild(button)})()");
        tapCenter(web);
    }

    private void tapRoute(WebView web, String section) throws InterruptedException {
        // Chromium can skip script-only history entries on a browser Back action.
        evaluate(web, "(()=>{const a=document.createElement('a');a.id='__morelRouteProbe';"
                + "a.href='#" + section + "';a.textContent='Navigate';"
                + "a.style.cssText='position:fixed;inset:0;display:block;z-index:2147483647';"
                + "document.body.appendChild(a)})()");
        tapCenter(web);
        waitFor(web, "location.hash === '#" + section + "'", 10);
        evaluate(web, "document.getElementById('__morelRouteProbe')?.remove()");
    }

    private void tapCenter(WebView web) {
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
            if ("true".equals(evaluate(web, script, 4000))) return;
            SystemClock.sleep(250);
        } while (SystemClock.elapsedRealtime() < end);
        throw new AssertionError("Timed out: " + script + "; page: " + evaluate(web, "location.href", 4000));
    }

    private String evaluate(WebView web, String script) throws InterruptedException {
        String value = evaluate(web, script, 20000);
        if (value == null) throw new AssertionError("WebView callback timed out: " + script);
        return value;
    }

    private String evaluate(WebView web, String script, long timeoutMs) throws InterruptedException {
        CountDownLatch callback = new CountDownLatch(1);
        AtomicReference<String> result = new AtomicReference<>();
        runOnMainSync(() -> web.evaluateJavascript(script, value -> {
            result.set(value);
            callback.countDown();
        }));
        return callback.await(timeoutMs, TimeUnit.MILLISECONDS) ? result.get() : null;
    }
}
