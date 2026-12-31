package com.crystian.agentessuperior;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import java.util.HashMap;
import java.util.Map;

/**
 * Tela de uma conta. Cada (plataforma, slot) roda em processo proprio
 * (android:process no manifesto) e chama WebView.setDataDirectorySuffix
 * ANTES de criar a WebView: cookies/armazenamento ficam isolados por slot,
 * entao contas diferentes da mesma plataforma nao deslogam uma a outra.
 * O login e feito so na pagina oficial; o app nunca pede nem guarda senha.
 */
public class AccountActivity extends Activity {
    private static final Map<String, String> URLS = new HashMap<>();
    static {
        URLS.put("muse", "https://muse.ai");
        URLS.put("claude", "https://claude.ai");
        URLS.put("gemini", "https://gemini.google.com");
        URLS.put("chatgpt", "https://chatgpt.com");
    }

    private WebView web;
    private ProgressBar progress;
    private ValueCallback<Uri[]> fileCallback;
    private String homeUrl;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        String platform = getIntent().getStringExtra("platform");
        int slot = getIntent().getIntExtra("slot", 1);
        String title = getIntent().getStringExtra("title");
        if (platform == null) platform = "muse";
        homeUrl = URLS.containsKey(platform) ? URLS.get(platform) : URLS.get("muse");

        // Isolamento real da sessao deste slot (antes de qualquer WebView).
        try {
            WebView.setDataDirectorySuffix(platform + "_" + slot);
        } catch (IllegalStateException ignored) {
            // Processo reutilizado com o mesmo sufixo: sessao ja e a deste slot.
        }

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#070B06"));

        // Barra superior
        LinearLayout bar = new LinearLayout(this);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setPadding(dp(2), 0, dp(2), 0);
        bar.setBackgroundColor(Color.parseColor("#10160E"));

        Button back = barButton("‹");
        back.setContentDescription("Voltar");
        back.setOnClickListener(v -> {
            if (web != null && web.canGoBack()) web.goBack(); else finish();
        });
        TextView titleView = new TextView(this);
        titleView.setText((title != null ? title : platform) + " · espaço " + slot);
        titleView.setTextColor(Color.WHITE);
        titleView.setTextSize(14);
        titleView.setTypeface(null, android.graphics.Typeface.BOLD);
        titleView.setPadding(dp(4), 0, dp(4), 0);
        // Uma linha so, horizontal: se o nome for grande, corta com reticencias.
        // Sem isso o titulo era espremido pelos botoes e quebrava letra por letra.
        titleView.setSingleLine(true);
        titleView.setMaxLines(1);
        titleView.setEllipsize(android.text.TextUtils.TruncateAt.END);
        LinearLayout.LayoutParams tp = new LinearLayout.LayoutParams(0,
                LinearLayout.LayoutParams.WRAP_CONTENT, 1f);
        titleView.setLayoutParams(tp);

        Button reload = barButton("↻");
        reload.setContentDescription("Recarregar a página");
        reload.setOnClickListener(v -> { if (web != null) web.reload(); });
        Button home = barButton("⌂");
        home.setContentDescription("Ir para o início da plataforma");
        home.setOnClickListener(v -> { if (web != null) loadInPortuguese(homeUrl); });
        Button external = barButton("↗");
        external.setContentDescription("Abrir no navegador");
        external.setOnClickListener(v -> {
            String u = (web != null && web.getUrl() != null) ? web.getUrl() : homeUrl;
            startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(u)));
            Toast.makeText(this, "Abrindo no navegador (lá a conta é separada da deste espaço)",
                    Toast.LENGTH_SHORT).show();
        });
        bar.addView(back); bar.addView(titleView); bar.addView(home);
        bar.addView(reload); bar.addView(external);
        // Barra compacta e fixa: 56dp de altura, nunca metade da tela.
        root.addView(bar, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(56)));

        // Aviso honesto sobre login
        final TextView note = new TextView(this);
        note.setText("Entre só na página oficial — o aplicativo nunca pede sua senha. "
                + "Se o Google bloquear aqui, entre com endereço e senha. Toque para fechar.");
        note.setTextColor(Color.parseColor("#CFDCC2"));
        note.setTextSize(11);
        note.setMaxLines(3);
        note.setPadding(dp(12), dp(6), dp(12), dp(6));
        note.setBackgroundColor(Color.parseColor("#16220F"));
        note.setOnClickListener(v -> note.setVisibility(View.GONE));
        root.addView(note);

        progress = new ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal);
        progress.setMax(100);
        root.addView(progress, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, dp(3)));

        web = new WebView(this);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setMediaPlaybackRequiresUserGesture(false);
        String ua = s.getUserAgentString();
        if (ua != null) s.setUserAgentString(ua.replace("; wv", ""));
        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        cm.setAcceptThirdPartyCookies(web, true);

        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                String scheme = req.getUrl().getScheme();
                if ("http".equals(scheme) || "https".equals(scheme)) return false;
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, req.getUrl()));
                } catch (Exception ignored) { }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int p) {
                progress.setProgress(p);
                progress.setVisibility(p >= 100 ? View.GONE : View.VISIBLE);
            }
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb,
                                             FileChooserParams params) {
                fileCallback = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                try {
                    startActivityForResult(Intent.createChooser(i, "Escolher arquivo"), 42);
                    return true;
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
            }
        });
        web.setDownloadListener((url, ua2, cd, mime, len) -> {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
            } catch (Exception e) {
                Toast.makeText(this, "Não consegui abrir o arquivo para baixar", Toast.LENGTH_SHORT).show();
            }
        });

        root.addView(web, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f));
        setContentView(root);
        loadInPortuguese(homeUrl);
    }

    /** Abre a pagina pedindo portugues brasileiro; quem decide o idioma
     *  final e a plataforma (e a conta), entao nao e garantia. */
    private void loadInPortuguese(String url) {
        Map<String, String> headers = new HashMap<>();
        headers.put("Accept-Language", "pt-BR,pt;q=0.9,en;q=0.5");
        web.loadUrl(url, headers);
    }

    private Button barButton(String text) {
        Button b = new Button(this);
        b.setText(text);
        b.setTextColor(Color.parseColor("#A6F750"));
        b.setTextSize(19);
        b.setBackgroundColor(Color.TRANSPARENT);
        // Tamanho fixo de toque. Sem isto o botao usa a largura minima larga
        // do tema do Android, espreme o titulo ate ele quebrar letra por
        // letra na vertical e empurra a pagina para a metade de baixo.
        b.setPadding(0, 0, 0, 0);
        b.setMinWidth(0);
        b.setMinimumWidth(0);
        b.setMinHeight(0);
        b.setMinimumHeight(0);
        b.setLayoutParams(new LinearLayout.LayoutParams(dp(48), dp(48)));
        return b;
    }

    private int dp(int v) {
        return (int) (v * getResources().getDisplayMetrics().density);
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == 42 && fileCallback != null) {
            Uri[] result = null;
            if (resultCode == RESULT_OK && data != null && data.getData() != null) {
                result = new Uri[]{data.getData()};
            }
            fileCallback.onReceiveValue(result);
            fileCallback = null;
        }
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onPause() {
        super.onPause();
        CookieManager.getInstance().flush();
    }
}
