package app.morelscout.android;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.os.Message;
import android.provider.MediaStore;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.CookieManager;
import android.webkit.GeolocationPermissions;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.SslErrorHandler;
import android.webkit.ServiceWorkerController;
import android.webkit.ServiceWorkerWebSettings;
import android.webkit.WebResourceError;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;

public final class LauncherActivity extends Activity {
    private static final int LOCATION = 1;
    private static final int FILE = 2;
    static final int EXPORT = 3;
    private static final int CAPTURE_FLAGS =
            Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;

    private FrameLayout content;
    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    private File capture;
    private Uri captureUri;
    private boolean allowsMultiple;
    private boolean fileRequestInProgress;
    private boolean backPending;
    private AlertDialog loadError;
    private long lastRendererFailure;
    private GeolocationPermissions.Callback locationCallback;
    private String locationOrigin;
    private View fullScreen;
    private WebChromeClient.CustomViewCallback fullScreenCallback;
    private JournalExport journalExport;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
        content = new FrameLayout(this);
        content.setBackgroundColor(Color.rgb(16, 35, 25));
        content.setOnApplyWindowInsetsListener((view, insets) -> {
            if (Build.VERSION.SDK_INT >= 30) {
                android.graphics.Insets safe = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return WindowInsets.CONSUMED;
            }
            return insets;
        });
        setContentView(content);
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::goBack);
        }
        cleanOldCaptures();
        fileRequestInProgress = state != null && state.getBoolean("fileRequestInProgress");
        if (state != null && state.getString("capture") != null) {
            capture = new File(captureDirectory(), state.getString("capture"));
            captureUri = captureUri(capture);
        }
        journalExport = new JournalExport(this, state);
        createWebView(state);
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void createWebView(Bundle state) {
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(16, 35, 25));
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setGeolocationEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(true);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        if (Build.VERSION.SDK_INT >= 26) settings.setSafeBrowsingEnabled(true);
        ServiceWorkerWebSettings worker = ServiceWorkerController.getInstance().getServiceWorkerWebSettings();
        worker.setAllowContentAccess(false);
        worker.setAllowFileAccess(false);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.setWebViewClient(new SiteClient());
        web.setWebChromeClient(new SiteChrome());
        web.setDownloadListener((url, agent, disposition, mime, length) -> journalExport.start(web, url, mime));
        content.addView(web, new FrameLayout.LayoutParams(-1, -1));
        Bundle history = state == null ? null : state.getBundle("history");
        if (history == null || web.restoreState(history) == null) openEntry(getIntent());
    }

    private void openEntry(Intent intent) {
        String url = intent.getDataString();
        web.loadUrl(NavigationPolicy.appPage(url) ? url : NavigationPolicy.HOME);
    }

    private final class SiteClient extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            return AcceptanceSite.intercept(LauncherActivity.this, request);
        }

        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (!request.isForMainFrame()) {
                return !NavigationPolicy.allowedFrame(request.getUrl().toString());
            }
            String url = request.getUrl().toString();
            if (NavigationPolicy.appPage(url)) return false;
            if (request.hasGesture() && NavigationPolicy.appPage(view.getUrl())) openExternal(url);
            return true;
        }

        @Override public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
            if (!NavigationPolicy.appPage(url)) view.stopLoading();
        }

        @Override public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame() && NavigationPolicy.appPage(request.getUrl().toString())) {
                showLoadError(request.getUrl().toString());
            }
        }

        @Override public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
            handler.cancel();
            if (error.getUrl().equals(view.getUrl()) && NavigationPolicy.appPage(error.getUrl())) {
                showLoadError(error.getUrl());
            }
        }

        @Override public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            hideFullScreen();
            completeLocation(false);
            finishFile(null);
            content.removeView(view);
            journalExport.cancelRead();
            view.destroy();
            web = null;
            backPending = false;
            long now = android.os.SystemClock.elapsedRealtime();
            if (lastRendererFailure != 0 && now - lastRendererFailure < 10000) {
                finish();
            } else {
                lastRendererFailure = now;
                createWebView(null);
            }
            return true;
        }
    }

    private void showLoadError(String url) {
        if (isFinishing() || loadError != null) return;
        loadError = new AlertDialog.Builder(this)
                .setMessage("MorelScout konnte nicht geladen werden.")
                .setPositiveButton("Erneut versuchen", (dialog, button) -> web.loadUrl(url))
                .setNegativeButton(android.R.string.cancel, null)
                .create();
        loadError.setOnDismissListener(dialog -> loadError = null);
        loadError.show();
    }

    private final class SiteChrome extends WebChromeClient {
        @Override public boolean onConsoleMessage(android.webkit.ConsoleMessage message) {
            if (AcceptanceSite.LOCAL && message.messageLevel() == android.webkit.ConsoleMessage.MessageLevel.ERROR) {
                android.util.Log.w("MorelScoutAcceptance", message.sourceId() + ":" + message.lineNumber()
                        + " " + message.message());
                return true;
            }
            return super.onConsoleMessage(message);
        }

        @Override public void onPermissionRequest(PermissionRequest request) {
            request.deny();
        }

        @Override public void onGeolocationPermissionsShowPrompt(String origin,
                GeolocationPermissions.Callback callback) {
            completeLocation(false);
            if (!NavigationPolicy.appOrigin(origin) || !NavigationPolicy.appPage(web.getUrl())) {
                callback.invoke(origin, false, false);
                return;
            }
            if (hasLocation()) {
                callback.invoke(origin, true, false);
                return;
            }
            locationOrigin = origin;
            locationCallback = callback;
            requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION}, LOCATION);
        }

        @Override public void onGeolocationPermissionsHidePrompt() {
            completeLocation(false);
        }

        @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                                   FileChooserParams params) {
            if (!NavigationPolicy.appPage(view.getUrl()) || fileCallback != null || fileRequestInProgress) {
                callback.onReceiveValue(null);
                return true;
            }
            chooseFile(callback, params);
            return true;
        }

        @Override public boolean onCreateWindow(WebView view, boolean dialog, boolean userGesture,
                                                Message result) {
            if (!userGesture || !NavigationPolicy.appPage(view.getUrl())) return false;
            WebView popup = new WebView(LauncherActivity.this);
            popup.getSettings().setAllowFileAccess(false);
            popup.getSettings().setAllowContentAccess(false);
            Runnable dispose = () -> {
                if (popup.getTag() == null) {
                    popup.setTag(Boolean.TRUE);
                    popup.destroy();
                }
            };
            popup.setWebViewClient(new WebViewClient() {
                @Override public boolean shouldOverrideUrlLoading(WebView child, WebResourceRequest request) {
                    if (!request.isForMainFrame()) return true;
                    String url = request.getUrl().toString();
                    if (NavigationPolicy.appPage(url)) web.loadUrl(url);
                    else openExternal(url);
                    content.post(dispose);
                    return true;
                }
            });
            ((WebView.WebViewTransport) result.obj).setWebView(popup);
            result.sendToTarget();
            content.postDelayed(dispose, 3000);
            return true;
        }

        @Override public void onShowCustomView(View view, CustomViewCallback callback) {
            if (fullScreen != null || !NavigationPolicy.appPage(web.getUrl())) {
                callback.onCustomViewHidden();
                return;
            }
            fullScreen = view;
            fullScreenCallback = callback;
            web.setVisibility(View.GONE);
            content.addView(view, new FrameLayout.LayoutParams(-1, -1));
            if (Build.VERSION.SDK_INT >= 30) {
                getWindow().getInsetsController().hide(WindowInsets.Type.systemBars());
                getWindow().getInsetsController().setSystemBarsBehavior(
                        android.view.WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            } else {
                content.setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY);
            }
        }

        @Override public void onHideCustomView() {
            hideFullScreen();
        }
    }

    private void hideFullScreen() {
        if (fullScreen == null) return;
        content.removeView(fullScreen);
        fullScreen = null;
        web.setVisibility(View.VISIBLE);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().getInsetsController().show(WindowInsets.Type.systemBars());
        } else {
            content.setSystemUiVisibility(0);
        }
        fullScreenCallback.onCustomViewHidden();
        fullScreenCallback = null;
    }

    private void openExternal(String url) {
        if (AcceptanceSite.LOCAL) return;
        boolean contact = NavigationPolicy.contactDraft(url);
        if (!contact && NavigationPolicy.https(url) == null) return;
        Intent intent = new Intent(contact ? Intent.ACTION_SENDTO : Intent.ACTION_VIEW, Uri.parse(url));
        if (!contact) intent.addCategory(Intent.CATEGORY_BROWSABLE);
        try {
            startActivity(intent);
        } catch (ActivityNotFoundException ignored) {
            notifyUser(contact ? "Keine E-Mail-App verfügbar." : "Kein Browser verfügbar.");
        }
    }

    private boolean hasLocation() {
        return checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED
                || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED;
    }

    private void completeLocation(boolean granted) {
        if (locationCallback == null) return;
        GeolocationPermissions.Callback callback = locationCallback;
        locationCallback = null;
        callback.invoke(locationOrigin, granted && NavigationPolicy.appPage(web.getUrl()), false);
        locationOrigin = null;
    }

    @Override public void onRequestPermissionsResult(int code, String[] permissions, int[] results) {
        super.onRequestPermissionsResult(code, permissions, results);
        if (code == LOCATION) completeLocation(hasLocation());
    }

    private void chooseFile(ValueCallback<Uri[]> callback, WebChromeClient.FileChooserParams params) {
        fileCallback = callback;
        allowsMultiple = params.getMode() == WebChromeClient.FileChooserParams.MODE_OPEN_MULTIPLE;
        Set<String> types = new LinkedHashSet<>();
        for (String type : params.getAcceptTypes()) {
            for (String value : type.split(",")) {
                String mime = value.trim().toLowerCase(Locale.ROOT);
                if (mime.equals(".json")) mime = "application/json";
                if (mime.matches("[a-z0-9.+-]+/[a-z0-9.+*-]+")) types.add(mime);
            }
        }
        Intent picker = new Intent(Intent.ACTION_GET_CONTENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType(types.size() == 1 ? types.iterator().next() : "*/*")
                .putExtra(Intent.EXTRA_ALLOW_MULTIPLE, allowsMultiple);
        if (types.size() > 1) picker.putExtra(Intent.EXTRA_MIME_TYPES, types.toArray(new String[0]));

        boolean images = types.stream().anyMatch(type -> type.startsWith("image/"));
        Intent camera = new Intent(MediaStore.ACTION_IMAGE_CAPTURE);
        if (!images || camera.resolveActivity(getPackageManager()) == null) {
            launchPicker(picker);
            return;
        }
        if (params.isCaptureEnabled()) {
            launchCamera(camera);
            return;
        }
        new AlertDialog.Builder(this).setItems(new String[]{"Kamera", "Fotos auswählen"},
                (dialog, selected) -> {
                    if (selected == 0) launchCamera(camera);
                    else launchPicker(picker);
                }).setOnCancelListener(dialog -> finishFile(null)).show();
    }

    private File captureDirectory() {
        return new File(getCacheDir(), "captures");
    }

    private Uri captureUri(File file) {
        return Uri.parse("content://" + getPackageName() + ".capture/" + file.getName());
    }

    private void cleanOldCaptures() {
        File[] files = captureDirectory().listFiles();
        if (files == null) return;
        long cutoff = System.currentTimeMillis() - 24 * 60 * 60 * 1000;
        for (File file : files) {
            if (file.lastModified() < cutoff) file.delete();
        }
    }

    private void launchCamera(Intent camera) {
        try {
            File directory = captureDirectory();
            if (!directory.isDirectory() && !directory.mkdirs()) throw new IOException("Capture directory");
            capture = File.createTempFile("photo-", ".jpg", directory);
            captureUri = captureUri(capture);
            camera.putExtra(MediaStore.EXTRA_OUTPUT, captureUri);
            camera.setClipData(ClipData.newRawUri("MorelScout", captureUri));
            camera.addFlags(CAPTURE_FLAGS);
            launchPicker(camera);
        } catch (IOException error) {
            finishFile(null);
            notifyUser("Die Kamera konnte nicht geöffnet werden.");
        }
    }

    private void launchPicker(Intent intent) {
        try {
            startActivityForResult(intent, FILE);
            fileRequestInProgress = true;
        } catch (ActivityNotFoundException | SecurityException error) {
            finishFile(null);
            notifyUser("Keine passende App für die Dateiauswahl verfügbar.");
        }
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request == EXPORT) {
            journalExport.finish(result == RESULT_OK && data != null ? data.getData() : null);
            return;
        }
        if (request != FILE) return;
        fileRequestInProgress = false;
        Uri[] selected = null;
        if (fileCallback != null && result == RESULT_OK) {
            if (capture != null && capture.length() > 0) selected = new Uri[]{captureUri};
            else if (capture == null && data != null) selected = selectedFiles(data);
        }
        finishFile(selected);
    }

    private Uri[] selectedFiles(Intent data) {
        ArrayList<Uri> files = new ArrayList<>();
        ClipData clips = data.getClipData();
        if (clips != null) {
            int count = allowsMultiple ? clips.getItemCount() : Math.min(1, clips.getItemCount());
            for (int index = 0; index < count; index++) addSelected(files, clips.getItemAt(index).getUri());
        } else {
            addSelected(files, data.getData());
        }
        return files.isEmpty() ? null : files.toArray(new Uri[0]);
    }

    private void addSelected(ArrayList<Uri> files, Uri uri) {
        if (uri == null || !"content".equals(uri.getScheme()) || uri.getAuthority() == null
                || uri.getAuthority().startsWith(getPackageName() + ".")) return;
        try (android.content.res.AssetFileDescriptor descriptor =
                     getContentResolver().openAssetFileDescriptor(uri, "r")) {
            if (descriptor != null && !files.contains(uri)) files.add(uri);
        } catch (IOException | RuntimeException ignored) {
            // A provider can return an expired or unreadable URI.
        }
    }

    private void finishFile(Uri[] result) {
        if (captureUri != null) {
            revokeUriPermission(captureUri, CAPTURE_FLAGS);
            if (result == null && capture != null) capture.delete();
        }
        capture = null;
        captureUri = null;
        ValueCallback<Uri[]> callback = fileCallback;
        fileCallback = null;
        if (callback != null) callback.onReceiveValue(result);
    }

    void notifyUser(String message) {
        Toast.makeText(this, message, Toast.LENGTH_LONG).show();
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        Bundle history = new Bundle();
        if (web != null) web.saveState(history);
        state.putBundle("history", history);
        state.putBoolean("fileRequestInProgress", fileRequestInProgress);
        if (capture != null) state.putString("capture", capture.getName());
        journalExport.save(state);
    }

    @Override protected void onResume() {
        super.onResume();
        if (web != null) web.onResume();
    }

    @Override protected void onPause() {
        if (web != null) web.onPause();
        super.onPause();
    }

    @Override protected void onDestroy() {
        completeLocation(false);
        finishFile(null);
        hideFullScreen();
        journalExport.cancelRead();
        if (loadError != null) loadError.dismiss();
        if (web != null) {
            content.removeView(web);
            web.destroy();
        }
        super.onDestroy();
    }

    @Override public void onConfigurationChanged(Configuration configuration) {
        super.onConfigurationChanged(configuration);
        content.requestApplyInsets();
    }

    @SuppressWarnings("deprecation")
    @Override public void onBackPressed() {
        goBack();
    }

    private void goBack() {
        if (fullScreen != null) {
            hideFullScreen();
            return;
        }
        if (backPending) return;
        WebView current = web;
        if (current == null || !NavigationPolicy.appPage(current.getUrl())) {
            navigateBack(current);
            return;
        }

        // MorelScout's full-screen radar uses a modal dialog rather than the Fullscreen API.
        backPending = true;
        current.evaluateJavascript("(()=>{const open=document.querySelectorAll('dialog[open]');"
                + "const d=open[open.length-1];if(!d)return false;"
                + "if(typeof d.requestClose==='function')d.requestClose();"
                + "else if(d.dispatchEvent(new Event('cancel',{cancelable:true})))d.close();"
                + "return true})()", handled -> {
            backPending = false;
            if (web == current && !isDestroyed() && !isFinishing() && !"true".equals(handled)) {
                navigateBack(current);
            }
        });
    }

    private void navigateBack(WebView current) {
        if (current != null && current.canGoBack()) current.goBack();
        else finish();
    }
}
