package dev.mugil.app;

import android.Manifest;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.provider.Settings;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {

    private static final int REQUEST_LEGACY_STORAGE = 7001;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);

        WebView webView = getBridge().getWebView();
        webView.setBackgroundColor(Color.parseColor("#0A0E14"));
        webView.addJavascriptInterface(new StorageBridge(), "MugilAndroid");

        // Exported files fall back to the system browser when Web Share is not
        // available in the WebView.
        webView.setDownloadListener((url, userAgent, contentDisposition, mimetype, contentLength) -> {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
            } catch (Exception ignored) {
                // Nothing else we can do without a browser installed.
            }
        });

        // Hardware / gesture back closes in-app overlays before leaving Mugil.
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                webView.evaluateJavascript(
                    "(window.__mugilMobileBack && window.__mugilMobileBack()) ? '1' : '0'",
                    value -> {
                        if (!"\"1\"".equals(value)) {
                            finish();
                        }
                    }
                );
            }
        });
    }

    /** Storage status + permission request bridge for the mobile UI. */
    private class StorageBridge {

        private boolean hasAllFilesAccess() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                return Environment.isExternalStorageManager();
            }
            return (
                ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.WRITE_EXTERNAL_STORAGE) ==
                PackageManager.PERMISSION_GRANTED
            );
        }

        @JavascriptInterface
        public String getStorageStatus() {
            try {
                JSONObject out = new JSONObject();
                int sdk = Build.VERSION.SDK_INT;
                out.put("sdkInt", sdk);
                out.put("allFiles", hasAllFilesAccess());
                out.put("limited", true);
                File docs = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS);
                File shared = new File(docs, "Mugil");
                out.put("storageRoot", shared.getAbsolutePath());
                File appRoot = new File(getFilesDir(), "home/projects");
                out.put("appStorageRoot", appRoot.getAbsolutePath());
                out.put("packageName", getPackageName());
                return out.toString();
            } catch (Exception err) {
                return "{\"allFiles\":false,\"storageRoot\":\"\"}";
            }
        }

        @JavascriptInterface
        public void requestAllFilesAccess() {
            runOnUiThread(() -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    try {
                        Intent intent = new Intent(
                            Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION,
                            Uri.parse("package:" + getPackageName())
                        );
                        startActivity(intent);
                    } catch (Exception err) {
                        try {
                            startActivity(new Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION));
                        } catch (Exception ignored) {
                            // Settings screen unavailable on this device.
                        }
                    }
                } else {
                    ActivityCompat.requestPermissions(
                        MainActivity.this,
                        new String[] {
                            Manifest.permission.READ_EXTERNAL_STORAGE,
                            Manifest.permission.WRITE_EXTERNAL_STORAGE,
                        },
                        REQUEST_LEGACY_STORAGE
                    );
                }
            });
        }
    }
}
