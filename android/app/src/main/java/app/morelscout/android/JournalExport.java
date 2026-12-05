package app.morelscout.android;

import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.util.Base64;
import android.webkit.WebView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.UUID;

final class JournalExport {
    private static final int LIMIT = 8_000_000;
    private static final int CHUNK = 64_000;
    private final LauncherActivity activity;
    private File pending;
    private boolean selectingDestination;

    JournalExport(LauncherActivity activity, Bundle state) {
        this.activity = activity;
        String name = state == null ? null : state.getString("journalExport");
        if (name != null && name.matches("journal-[a-zA-Z0-9-]+\\.json")) {
            pending = new File(activity.getCacheDir(), name);
            selectingDestination = true;
        }
        File[] cache = activity.getCacheDir().listFiles((dir, file) -> file.startsWith("journal-"));
        if (cache != null) {
            for (File file : cache) {
                if (!file.equals(pending) && file.lastModified() < System.currentTimeMillis() - 86_400_000L) {
                    file.delete();
                }
            }
        }
    }

    void start(WebView web, String url, String mime) {
        if (pending != null || url == null || !url.startsWith("blob:" + NavigationPolicy.ORIGIN + "/")
                || !"application/json".equalsIgnoreCase(mime) || !NavigationPolicy.appPage(web.getUrl())) return;
        try {
            pending = File.createTempFile("journal-", ".json", activity.getCacheDir());
            String key = JSONObject.quote("morelScoutExport" + UUID.randomUUID());
            String script = "(()=>{const key=" + key + ";const s={};window[key]=s;"
                    + "fetch(" + JSONObject.quote(url) + ").then(r=>r.blob()).then(b=>{"
                    + "if(b.size>" + LIMIT + ")throw Error();const reader=new FileReader();"
                    + "reader.onerror=()=>s.error=true;reader.onload=()=>s.data=reader.result.split(',')[1];"
                    + "reader.readAsDataURL(b)}).catch(()=>s.error=true)})()";
            File file = pending;
            web.evaluateJavascript(script, ignored -> readChunk(web, key, file, 0, 0));
        } catch (IOException error) {
            fail();
        }
    }

    private void readChunk(WebView web, String key, File file, int offset, int attempts) {
        if (file == null || file != pending || activity.isDestroyed()) return;
        if (!NavigationPolicy.appPage(web.getUrl()) || attempts >= 100) {
            fail();
            return;
        }
        String script = "(()=>{const s=window[" + key + "];if(!s||s.error)return ['error'];"
                + "if(s.data===undefined)return ['wait'];const end=" + (offset + CHUNK) + ";"
                + "const part=s.data.slice(" + offset + ",end);const done=end>=s.data.length;"
                + "if(done)delete window[" + key + "];return [done?'done':'more',part]})()";
        web.evaluateJavascript(script, value -> {
            if (file != pending || activity.isDestroyed()) return;
            try {
                JSONArray result = new JSONArray(value);
                String status = result.getString(0);
                if ("wait".equals(status)) {
                    web.postDelayed(() -> readChunk(web, key, file, offset, attempts + 1), 50);
                    return;
                }
                if (!"more".equals(status) && !"done".equals(status)) throw new IOException("Backup data");
                String part = result.getString(1);
                byte[] bytes = Base64.decode(part, Base64.DEFAULT);
                if (part.length() > CHUNK || bytes.length + file.length() > LIMIT) throw new IOException("Size");
                try (OutputStream output = new FileOutputStream(file, true)) {
                    output.write(bytes);
                }
                if ("done".equals(status)) {
                    Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                            .addCategory(Intent.CATEGORY_OPENABLE)
                            .setType("application/json")
                            .putExtra(Intent.EXTRA_TITLE, "morelscout-fundbuch.json");
                    activity.startActivityForResult(save, LauncherActivity.EXPORT);
                    selectingDestination = true;
                } else {
                    if (part.length() != CHUNK) throw new IOException("Incomplete chunk");
                    readChunk(web, key, file, offset + CHUNK, 0);
                }
            } catch (Exception error) {
                fail();
            }
        });
    }

    void finish(Uri destination) {
        File file = pending;
        pending = null;
        selectingDestination = false;
        if (file == null) return;
        if (destination == null) {
            file.delete();
            return;
        }
        new Thread(() -> {
            if (!"content".equals(destination.getScheme())) {
                file.delete();
                activity.runOnUiThread(() -> activity.notifyUser("Das Fundbuch konnte nicht gespeichert werden."));
                return;
            }
            try (InputStream input = new java.io.FileInputStream(file);
                 OutputStream output = activity.getContentResolver().openOutputStream(destination, "w")) {
                if (output == null) throw new IOException("No output");
                byte[] buffer = new byte[32768];
                int count;
                while ((count = input.read(buffer)) != -1) output.write(buffer, 0, count);
            } catch (IOException | RuntimeException error) {
                activity.runOnUiThread(() -> activity.notifyUser("Das Fundbuch konnte nicht gespeichert werden."));
            } finally {
                file.delete();
            }
        }, "MorelScout journal export").start();
    }

    void save(Bundle state) {
        if (selectingDestination && pending != null) state.putString("journalExport", pending.getName());
    }

    void cancelRead() {
        if (!selectingDestination) finish(null);
    }

    private void fail() {
        finish(null);
        activity.notifyUser("Das Fundbuch konnte nicht exportiert werden. Maximale Dateigröße: 8 MB.");
    }
}
