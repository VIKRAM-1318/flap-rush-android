package com.vikram.flaprush;

import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.ViewGroup;
import android.view.ViewParent;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import androidx.activity.OnBackPressedCallback;
import androidx.annotation.NonNull;
import androidx.annotation.Nullable;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.FileProvider;
import androidx.webkit.WebViewAssetLoader;

import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/**
 * Single-activity host for the Flap Rush offline arcade game.
 *
 * Bundled assets are served through WebViewAssetLoader on the local-only
 * origin https://appassets.androidplatform.net/assets/. External navigation
 * and subresource fetches are blocked and no network permissions are declared.
 */
public class MainActivity extends AppCompatActivity {

    private static final String ASSET_HOST = "appassets.androidplatform.net";
    private static final String ASSET_ORIGIN = "https://" + ASSET_HOST;
    private static final String ENTRY_URL = ASSET_ORIGIN + "/assets/index.html";
    private static final int MAX_SHARE_TEXT_LEN = 512;
    private static final int MAX_CERT_BASE64_LEN = 2 * 1024 * 1024;
    private static final byte[] PNG_MAGIC = new byte[]{
            (byte) 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A
    };
    private static final Set<String> ALLOWED_UPI_IDS = new HashSet<>(Arrays.asList(
            "9182861548@ibl",
            "9182861548-2@ybl"
    ));

    private WebView webView;
    private WebViewAssetLoader assetLoader;
    private AudioManager audioManager;
    private AudioFocusRequest audioFocusRequest;

    private final AudioManager.OnAudioFocusChangeListener audioFocusListener = focusChange -> {
        if (focusChange == AudioManager.AUDIOFOCUS_LOSS
                || focusChange == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT) {
            runOnUiThread(() -> notifyJs("window.__onAndroidPause && window.__onAndroidPause()"));
        }
    };

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        setContentView(R.layout.activity_main);
        webView = findViewById(R.id.webView);
        audioManager = (AudioManager) getSystemService(Context.AUDIO_SERVICE);

        assetLoader = new WebViewAssetLoader.Builder()
                .addPathHandler("/assets/", new WebViewAssetLoader.AssetsPathHandler(this))
                .build();

        configureWebView(webView);
        webView.addJavascriptInterface(new FlapBridge(), "FlapBridge");

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (webView == null) {
                    finish();
                    return;
                }
                webView.evaluateJavascript(
                        "(function(){return window.__onAndroidBack ? window.__onAndroidBack() : false;})()",
                        result -> {
                            if (!"true".equals(result)) {
                                setEnabled(false);
                                getOnBackPressedDispatcher().onBackPressed();
                            }
                        }
                );
            }
        });

        if (savedInstanceState == null) {
            webView.loadUrl(ENTRY_URL);
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void configureWebView(@NonNull WebView view) {
        WebSettings settings = view.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(false);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(true);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setSupportZoom(false);
        settings.setGeolocationEnabled(false);

        view.setOverScrollMode(View.OVER_SCROLL_NEVER);
        view.setWebViewClient(new WebViewClient() {
            @Nullable
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView wv, WebResourceRequest request) {
                Uri url = request != null ? request.getUrl() : null;
                if (url == null
                        || !"https".equalsIgnoreCase(url.getScheme())
                        || !ASSET_HOST.equalsIgnoreCase(url.getHost())) {
                    return new WebResourceResponse(
                            "text/plain",
                            "UTF-8",
                            403,
                            "Forbidden",
                            null,
                            new ByteArrayInputStream(new byte[0])
                    );
                }
                return assetLoader.shouldInterceptRequest(url);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView wv, WebResourceRequest request) {
                Uri url = request != null ? request.getUrl() : null;
                String urlStr = url != null ? url.toString() : "";
                return !urlStr.startsWith(ASSET_ORIGIN + "/assets/");
            }

            @Override
            public void onReceivedError(WebView wv, WebResourceRequest request, WebResourceError error) {
                super.onReceivedError(wv, request, error);
            }

            @Override
            public boolean onRenderProcessGone(WebView wv, RenderProcessGoneDetail detail) {
                if (wv == webView) {
                    detachAndDestroyWebView();
                }
                recreate();
                return true;
            }
        });
    }

    private void detachAndDestroyWebView() {
        if (webView == null) return;
        webView.removeJavascriptInterface("FlapBridge");
        ViewParent parent = webView.getParent();
        if (parent instanceof ViewGroup) {
            ((ViewGroup) parent).removeView(webView);
        }
        webView.destroy();
        webView = null;
    }

    @Override
    protected void onResume() {
        super.onResume();
        enterImmersiveMode();
        requestGameAudioFocus();
        if (webView != null) {
            webView.onResume();
            notifyJs("window.__onAndroidResume && window.__onAndroidResume()");
        }
    }

    @Override
    protected void onPause() {
        getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        if (webView != null) {
            notifyJs("window.__onAndroidPause && window.__onAndroidPause()");
            webView.onPause();
        }
        abandonGameAudioFocus();
        super.onPause();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            enterImmersiveMode();
        }
    }

    @Override
    protected void onDestroy() {
        abandonGameAudioFocus();
        detachAndDestroyWebView();
        super.onDestroy();
    }

    private void notifyJs(String script) {
        if (webView != null) {
            webView.evaluateJavascript(script, null);
        }
    }

    @SuppressWarnings("deprecation")
    private void requestGameAudioFocus() {
        if (audioManager == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            if (audioFocusRequest == null) {
                AudioAttributes attrs = new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_GAME)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build();
                audioFocusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                        .setAudioAttributes(attrs)
                        .setOnAudioFocusChangeListener(audioFocusListener)
                        .build();
            }
            audioManager.requestAudioFocus(audioFocusRequest);
        } else {
            audioManager.requestAudioFocus(
                    audioFocusListener,
                    AudioManager.STREAM_MUSIC,
                    AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK
            );
        }
    }

    @SuppressWarnings("deprecation")
    private void abandonGameAudioFocus() {
        if (audioManager == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && audioFocusRequest != null) {
            audioManager.abandonAudioFocusRequest(audioFocusRequest);
        } else {
            audioManager.abandonAudioFocus(audioFocusListener);
        }
    }

    @SuppressWarnings("deprecation")
    private void enterImmersiveMode() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController controller = getWindow().getInsetsController();
            if (controller != null) {
                controller.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                controller.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            View decor = getWindow().getDecorView();
            decor.setSystemUiVisibility(
                    View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                            | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            | View.SYSTEM_UI_FLAG_FULLSCREEN);
        }
    }

    private static boolean isValidPng(byte[] bytes) {
        if (bytes == null || bytes.length < PNG_MAGIC.length) return false;
        for (int i = 0; i < PNG_MAGIC.length; i++) {
            if (bytes[i] != PNG_MAGIC[i]) return false;
        }
        return true;
    }

    private static String sanitizePngFilename(String rawName) {
        String name = rawName != null ? new File(rawName).getName() : "flap-rush-share.png";
        String cleaned = name.replaceAll("[^a-zA-Z0-9._-]", "_").replaceAll("^\\.+", "");
        if (cleaned.isEmpty()) cleaned = "flap-rush-share.png";
        if (!cleaned.endsWith(".png")) cleaned = cleaned + ".png";
        return cleaned;
    }

    /**
     * Minimal, validated bridge for wake lock, haptics, sharing, and allowlisted UPI intents.
     */
    private final class FlapBridge {

        @JavascriptInterface
        public void setKeepScreenOn(boolean keepOn) {
            runOnUiThread(() -> {
                if (keepOn) {
                    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                } else {
                    getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            });
        }

        @JavascriptInterface
        public void haptic(int style) {
            runOnUiThread(() -> {
                if (webView == null) return;
                int constant = HapticFeedbackConstants.KEYBOARD_TAP;
                if (style == 1) {
                    constant = HapticFeedbackConstants.CLOCK_TICK;
                } else if (style >= 2 && Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    constant = HapticFeedbackConstants.REJECT;
                }
                webView.performHapticFeedback(constant, HapticFeedbackConstants.FLAG_IGNORE_GLOBAL_SETTING);
            });
        }

        @JavascriptInterface
        public void shareText(String title, String text) {
            if (text == null || text.trim().isEmpty()) return;
            String safeText = text.length() > MAX_SHARE_TEXT_LEN ? text.substring(0, MAX_SHARE_TEXT_LEN) : text;
            String safeTitle = (title != null && !title.trim().isEmpty()) ? title : getString(R.string.app_name);
            runOnUiThread(() -> {
                try {
                    Intent intent = new Intent(Intent.ACTION_SEND);
                    intent.setType("text/plain");
                    intent.putExtra(Intent.EXTRA_SUBJECT, safeTitle);
                    intent.putExtra(Intent.EXTRA_TEXT, safeText);
                    startActivity(Intent.createChooser(intent, safeTitle));
                } catch (ActivityNotFoundException ignored) {
                }
            });
        }

        @JavascriptInterface
        public void shareCertificateImage(String dataUrl, String filename, String title, String text) {
            if (dataUrl == null || !dataUrl.startsWith("data:image/png;base64,")) return;
            String base64 = dataUrl.substring("data:image/png;base64,".length());
            if (base64.length() > MAX_CERT_BASE64_LEN) return;

            byte[] pngBytes;
            try {
                pngBytes = Base64.decode(base64, Base64.DEFAULT);
            } catch (IllegalArgumentException e) {
                return;
            }
            if (!isValidPng(pngBytes)) return;

            File certDir = new File(getCacheDir(), "certificates");
            if (!certDir.exists() && !certDir.mkdirs()) return;

            // Prune prior cached PNGs so repeated shares do not accumulate files
            File[] oldFiles = certDir.listFiles();
            if (oldFiles != null) {
                for (File old : oldFiles) {
                    if (old.isFile()) {
                        //noinspection ResultOfMethodCallIgnored
                        old.delete();
                    }
                }
            }

            File outFile = new File(certDir, sanitizePngFilename(filename));
            try (FileOutputStream fos = new FileOutputStream(outFile)) {
                fos.write(pngBytes);
            } catch (IOException e) {
                return;
            }

            String safeTitle = (title != null && !title.trim().isEmpty()) ? title : "Flap Rush";
            String safeText = text != null ? text.substring(0, Math.min(text.length(), MAX_SHARE_TEXT_LEN)) : "";
            runOnUiThread(() -> {
                try {
                    Uri contentUri = FileProvider.getUriForFile(
                            MainActivity.this,
                            getPackageName() + ".fileprovider",
                            outFile
                    );
                    Intent intent = new Intent(Intent.ACTION_SEND);
                    intent.setType("image/png");
                    intent.putExtra(Intent.EXTRA_STREAM, contentUri);
                    intent.putExtra(Intent.EXTRA_SUBJECT, safeTitle);
                    intent.putExtra(Intent.EXTRA_TEXT, safeText);
                    intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    startActivity(Intent.createChooser(intent, safeTitle));
                } catch (ActivityNotFoundException ignored) {
                }
            });
        }

        @JavascriptInterface
        public boolean openUpiIntent(String upiUri) {
            if (upiUri == null || upiUri.length() > 256) return false;
            Uri parsed = Uri.parse(upiUri);
            if (!"upi".equalsIgnoreCase(parsed.getScheme()) || !"pay".equalsIgnoreCase(parsed.getHost())) {
                return false;
            }
            String pa = parsed.getQueryParameter("pa");
            if (pa == null || !ALLOWED_UPI_IDS.contains(pa)) {
                return false;
            }
            String am = parsed.getQueryParameter("am");
            if (am != null && !am.matches("^\\d{1,6}(\\.\\d{1,2})?$")) {
                return false;
            }
            Intent intent = new Intent(Intent.ACTION_VIEW, parsed);
            if (intent.resolveActivity(getPackageManager()) == null) {
                return false;
            }
            runOnUiThread(() -> {
                try {
                    startActivity(Intent.createChooser(intent, "Pay with UPI"));
                } catch (ActivityNotFoundException ignored) {
                }
            });
            return true;
        }
    }
}
