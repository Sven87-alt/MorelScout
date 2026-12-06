package app.morelscout.android;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;

import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;

public final class AcceptanceDocuments extends ContentProvider {
    @Override public boolean onCreate() {
        File input = new File(getContext().getCacheDir(), "import.json");
        try (FileOutputStream stream = new FileOutputStream(input)) {
            stream.write(("{\"version\":1,\"entries\":[{\"id\":\"android-import\","
                    + "\"lat\":50.1109,\"lon\":8.6821,\"kind\":\"Morchel\","
                    + "\"notes\":\"Android-Importprobe\",\"date\":\"2026-04-15\",\"count\":1}]}")
                    .getBytes(StandardCharsets.UTF_8));
            try (FileOutputStream photo = new FileOutputStream(new File(getContext().getCacheDir(), "photo.jpg"))) {
                writePhoto(photo);
            }
            return true;
        } catch (IOException error) {
            return false;
        }
    }

    private File file(Uri uri) {
        String name = uri.getLastPathSegment();
        if (!"import.json".equals(name) && !"export.json".equals(name) && !"photo.jpg".equals(name)) {
            throw new IllegalArgumentException("Invalid fixture URI");
        }
        return new File(getContext().getCacheDir(), name);
    }

    @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        return ParcelFileDescriptor.open(file(uri), ParcelFileDescriptor.parseMode(mode));
    }

    @Override public String getType(Uri uri) {
        return file(uri).getName().endsWith(".jpg") ? "image/jpeg" : "application/json";
    }

    @Override public Cursor query(Uri uri, String[] projection, String selection, String[] args, String order) {
        File file = file(uri);
        String[] columns = projection != null ? projection :
                new String[]{OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE};
        MatrixCursor cursor = new MatrixCursor(columns);
        MatrixCursor.RowBuilder row = cursor.newRow();
        for (String column : columns) {
            if (OpenableColumns.DISPLAY_NAME.equals(column)) row.add(file.getName());
            else if (OpenableColumns.SIZE.equals(column)) row.add(file.length());
            else row.add(null);
        }
        return cursor;
    }

    static void writePhoto(java.io.OutputStream output) {
        android.graphics.Bitmap image = android.graphics.Bitmap.createBitmap(24, 24,
                android.graphics.Bitmap.Config.ARGB_8888);
        image.eraseColor(android.graphics.Color.GREEN);
        try {
            if (!image.compress(android.graphics.Bitmap.CompressFormat.JPEG, 85, output)) {
                throw new AssertionError("Could not encode synthetic photo");
            }
        } finally {
            image.recycle();
        }
    }

    @Override public Uri insert(Uri uri, ContentValues values) {
        throw new UnsupportedOperationException();
    }

    @Override public int update(Uri uri, ContentValues values, String selection, String[] args) {
        throw new UnsupportedOperationException();
    }

    @Override public int delete(Uri uri, String selection, String[] args) {
        throw new UnsupportedOperationException();
    }
}
