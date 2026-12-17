package com.fletbox.video.touch;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.text.InputType;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;

/**
 * A small in-app browser for video sites: browse, then hand the current page
 * URL back to the app with "Descargar". The app analyzes it with the same
 * extractor the rest of the downloader uses (NewPipe / yt-dlp), so the reader
 * never leaves the app to find a link.
 */
public class BrowserActivity extends Activity {

    public static final String EXTRA_URL = "url";
    public static final String RESULT_URL = "resultUrl";
    public static final String RESULT_MEDIA = "resultMedia";

    private static final int BRAND = Color.rgb(59, 130, 246);
    private static final int SURFACE = Color.rgb(18, 20, 24);
    private static final int INK = Color.rgb(243, 245, 248);
    private static final int MUTED = Color.rgb(163, 171, 184);

    private WebView webView;
    private EditText urlField;
    private Button grabButton;
    // Progressive media the page asked for, in load order (segments skipped).
    private final java.util.LinkedHashSet<String> mediaUrls = new java.util.LinkedHashSet<>();

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(SURFACE);

        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(24, 24, 24, 12);

        urlField = new EditText(this);
        urlField.setSingleLine(true);
        urlField.setTextColor(INK);
        urlField.setHintTextColor(MUTED);
        urlField.setHint("Pega o escribe el enlace");
        urlField.setInputType(InputType.TYPE_TEXT_VARIATION_URI);
        urlField.setImeOptions(EditorInfo.IME_ACTION_GO);
        urlField.setOnEditorActionListener((view, action, event) -> {
            load(urlField.getText().toString());
            return true;
        });
        bar.addView(urlField, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));

        Button go = pill("Ir");
        go.setOnClickListener((view) -> load(urlField.getText().toString()));
        bar.addView(go);

        Button grab = pill("Descargar");
        grabButton = grab;
        grab.setOnClickListener((view) -> {
            String url = webView.getUrl();
            Intent data = new Intent();
            data.putExtra(RESULT_URL, url == null ? urlField.getText().toString() : url);
            // What the page actually loaded beats the page URL: an embedded
            // player is often not extractable, its media URL is.
            String media = bestMedia();
            data.putExtra(RESULT_MEDIA, media == null ? "" : media);
            setResult(RESULT_OK, data);
            finish();
        });
        bar.addView(grab);
        root.addView(bar);

        webView = new WebView(this);
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setMediaPlaybackRequiresUserGesture(true);
        webView.setBackgroundColor(SURFACE);
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                if (!isFinishing()) urlField.setText(url);
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                // Read-only: the request is never modified, just noted.
                if (request.getUrl() != null) captureMedia(request.getUrl().toString());
                return null;
            }
        });
        webView.setWebChromeClient(new WebChromeClient());
        root.addView(webView, new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        setContentView(root);
        String start = getIntent().getStringExtra(EXTRA_URL);
        load(TextUtils.isEmpty(start) ? "https://www.youtube.com" : start);
    }

    private Button pill(String text) {
        Button button = new Button(this);
        button.setText(text);
        button.setTextColor(Color.WHITE);
        button.setAllCaps(false);
        GradientDrawable shape = new GradientDrawable();
        shape.setColor(BRAND);
        shape.setCornerRadius(999f);
        button.setBackground(shape);
        LinearLayout.LayoutParams params =
            new LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        params.leftMargin = 12;
        button.setLayoutParams(params);
        return button;
    }

    private void load(String input) {
        String url = String.valueOf(input == null ? "" : input).trim();
        if (url.isEmpty()) return;
        if (!url.startsWith("http://") && !url.startsWith("https://")) url = "https://" + url;
        urlField.setText(url);
        webView.loadUrl(url);
    }

    /** Keeps a whole-file media URL; segments and partial ranges are noise. */
    private void captureMedia(String url) {
        if (url == null || url.isEmpty()) return;
        String lower = url.toLowerCase(java.util.Locale.ROOT);
        if (lower.contains(".m4s") || lower.contains(".ts") || lower.contains("segment")) return;
        boolean media =
            lower.contains(".mp4") || lower.contains(".webm") || lower.contains(".m4a")
            || lower.contains(".mp3") || lower.contains(".ogg") || lower.contains(".m3u8")
            || (lower.contains("googlevideo.com") && lower.contains("mime=") && !lower.contains("range="));
        if (!media) return;
        if (mediaUrls.add(url) && grabButton != null) {
            grabButton.setText(mediaUrls.size() == 1 ? "Descargar (1 medio)" : "Descargar (" + mediaUrls.size() + " medios)");
        }
    }

    /** The last video file the page loaded, else the last audio/stream one. */
    private String bestMedia() {
        String best = null;
        for (String url : mediaUrls) {
            String lower = url.toLowerCase(java.util.Locale.ROOT);
            if (lower.contains("mime=video") || lower.contains(".mp4") || lower.contains(".webm")) best = url;
        }
        if (best != null) return best;
        for (String url : mediaUrls) best = url;
        return best;
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.canGoBack()) {
            webView.goBack();
            return;
        }
        super.onBackPressed();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) webView.destroy();
        super.onDestroy();
    }
}
