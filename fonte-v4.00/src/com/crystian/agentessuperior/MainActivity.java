package com.crystian.agentessuperior;

import android.app.Activity;
import android.app.DownloadManager;
import android.os.Environment;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.pm.PackageManager;
import android.os.Build;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.ContentValues;
import android.content.Intent;
import android.media.MediaScannerConnection;
import android.provider.MediaStore;
import android.graphics.Color;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.net.Uri;
import android.os.Bundle;
import android.content.pm.ActivityInfo;
import android.view.View;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebViewClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.widget.Toast;

import org.json.JSONObject;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.security.MessageDigest;
import java.util.HashMap;
import java.util.Map;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Iterator;

public class MainActivity extends Activity {
    private WebView web;
    private ValueCallback<Uri[]> fileCallback;
    private View customView;
    private WebChromeClient.CustomViewCallback customCallback;
    private String pendingSaveContent;
    private byte[] pendingPhotoBytes;
    private String pendingPhotoName;
    private boolean paginaCarregada = false;
    private boolean abrirChatPendente = false;
    private final android.os.Handler otaHandler = new android.os.Handler(android.os.Looper.getMainLooper());
    private volatile boolean otaVerificando = false;
    private long otaUltimaVerificacao = 0;
    private static final String OTA_BASE =
        "https://xrnasaatjalabztqsgpx.supabase.co/storage/v1/object/public/equipe/atualizacao/";

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        criarCanalNotificacoes();
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#070B06"));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setAllowFileAccess(true);
        s.setAllowUniversalAccessFromFileURLs(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        // Ao instalar por cima, o cache do WebView guardava a folha de
        // sprites antiga (mesmo endereco) e as pernas do Thor/Doutor
        // Destino nao davam passos no celular. Versao nova = cache
        // limpo uma vez; dados/contas (localStorage) nao sao tocados.
        try {
            int versaoAtual = getPackageManager()
                    .getPackageInfo(getPackageName(), 0).versionCode;
            android.content.SharedPreferences prefs =
                    getSharedPreferences("app", MODE_PRIVATE);
            int codigoOta = prefs.getInt("otaCodigo", 0);
            if (prefs.getInt("versaoCache", 0) != versaoAtual
                    || prefs.getInt("versaoCacheOta", 0) != codigoOta) {
                web.clearCache(true);
                prefs.edit().putInt("versaoCache", versaoAtual)
                        .putInt("versaoCacheOta", codigoOta).apply();
            }
        } catch (Exception e) { }
        // Mundo Nitro: os arquivos do motor (.nitro, configuracao, gamedata)
        // moram dentro do APK e sao servidos daqui com o tipo certo
        // (application/octet-stream), sem servidor e sem internet.
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                paginaCarregada = true;
                if (abrirChatPendente) abrirConversa();
            }
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                // Hotel Aurora (joguinho do @Bakeend, v3.83): o jogo usa
                // modulos ES (script type=module), que o WebView bloqueia
                // em file:// por CORS (origem null) -- foi o "jogo nem
                // abriu" da v3.82, tela preta. Servido daqui em
                // https://hotel.local, os modulos carregam da mesma
                // origem e os dados locais vem do aparelho (OTA ou APK).
                if (uri != null && "hotel.local".equals(uri.getHost())) {
                    return servirHotel(uri.getPath());
                }
                // O CDN dos moveis/roupas nao manda
                // Access-Control-Allow-Origin, entao o fetch dos .nitro
                // seria bloqueado; o Android busca e entrega com a
                // permissao, guardando em cache para o celular fraco.
                if (uri != null && "cdn.habboassets.com".equals(uri.getHost())) {
                    return servirCdnHotel(uri);
                }
                if (uri != null && "nitro.local".equals(uri.getHost())) {
                    String caminho = uri.getPath();
                    // Telão do cinema: página do player oficial de trailers.
                    // Servida por https://nitro.local para o YouTube aceitar
                    // o trailer incorporado (de file:// ele recusa).
                    if ("/telao.html".equals(caminho)) {
                        try {
                            InputStream in = abrirArquivoApp("telao.html");
                            WebResourceResponse resp = new WebResourceResponse(
                                    "text/html", "utf-8", in);
                            java.util.Map<String, String> cab = new java.util.HashMap<>();
                            cab.put("Access-Control-Allow-Origin", "*");
                            cab.put("Cache-Control", "no-store");
                            resp.setResponseHeaders(cab);
                            return resp;
                        } catch (Exception e) {
                            return new WebResourceResponse("text/plain", "utf-8",
                                    new java.io.ByteArrayInputStream(new byte[0]));
                        }
                    }
                    if (caminho != null && caminho.startsWith("/mundo/")) {
                        String arquivo = "mundo/" + caminho.substring("/mundo/".length());
                        String tipo = arquivo.endsWith(".nitro") ? "application/octet-stream"
                                : arquivo.endsWith(".json") ? "application/json"
                                : arquivo.endsWith(".js") ? "text/javascript"
                                : arquivo.endsWith(".png") ? "image/png"
                                : arquivo.endsWith(".mp3") ? "audio/mpeg"
                                : "application/octet-stream";
                        try {
                            InputStream in = abrirArquivoApp(arquivo);
                            WebResourceResponse resp = new WebResourceResponse(tipo, null, in);
                            java.util.Map<String, String> cab = new java.util.HashMap<>();
                            cab.put("Access-Control-Allow-Origin", "*");
                            cab.put("Cache-Control", "no-store");
                            resp.setResponseHeaders(cab);
                            return resp;
                        } catch (Exception e) {
                            return new WebResourceResponse("text/plain", "utf-8",
                                    new java.io.ByteArrayInputStream(new byte[0]));
                        }
                    }
                }
                return super.shouldInterceptRequest(view, request);
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                // Tela cheia nativa do mundo: deita o celular e mostra o
                // palco inteiro; sair volta para em pé (sensor livre).
                customView = view;
                customCallback = callback;
                FrameLayout decor = (FrameLayout) getWindow().getDecorView();
                decor.addView(view, new FrameLayout.LayoutParams(
                        FrameLayout.LayoutParams.MATCH_PARENT,
                        FrameLayout.LayoutParams.MATCH_PARENT));
                web.setVisibility(View.GONE);
                getWindow().addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
                setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
            }
            @Override
            public void onHideCustomView() {
                if (customView != null) {
                    FrameLayout decor = (FrameLayout) getWindow().getDecorView();
                    decor.removeView(customView);
                    customView = null;
                }
                web.setVisibility(View.VISIBLE);
                getWindow().clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
                setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_FULL_SENSOR);
                if (customCallback != null) customCallback.onCustomViewHidden();
                customCallback = null;
            }
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb,
                                             FileChooserParams params) {
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");
                i.putExtra(Intent.EXTRA_MIME_TYPES,
                        new String[]{"image/*", "video/*", "audio/*", "application/pdf", "*/*"});
                try {
                    startActivityForResult(Intent.createChooser(i, "Escolher foto, vídeo ou arquivo"), 43);
                    return true;
                } catch (Exception e) {
                    fileCallback = null;
                    return false;
                }
            }
        });
        web.addJavascriptInterface(new Bridge(), "Android");
        setContentView(web);
        if (getIntent() != null && getIntent().getBooleanExtra("abrirChat", false))
            abrirChatPendente = true;
        web.loadUrl(urlInicial());
        // Atualizacao automatica: confere ao abrir e a cada 5 minutos.
        otaHandler.postDelayed(() -> verificarAtualizacaoAutomatica(false), 4000);
        otaHandler.postDelayed(new Runnable() {
            @Override public void run() {
                verificarAtualizacaoAutomatica(false);
                otaHandler.postDelayed(this, 5 * 60 * 1000);
            }
        }, 5 * 60 * 1000);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (intent != null && intent.getBooleanExtra("abrirChat", false))
            abrirConversa();
    }

    private void abrirConversa() {
        abrirChatPendente = true;
        if (web != null && paginaCarregada) {
            abrirChatPendente = false;
            web.evaluateJavascript(
                "if(window.go)go('chat');", null);
        }
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions,
                                           int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == 72 && pendingPhotoBytes != null) {
            byte[] dados = pendingPhotoBytes;
            String nome = pendingPhotoName;
            pendingPhotoBytes = null;
            pendingPhotoName = null;
            if (grantResults.length > 0
                    && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                salvarFotoPngBytes(dados, nome);
            } else {
                Toast.makeText(this,
                        "Sem permissão de armazenamento não consegui salvar a foto na galeria.",
                        Toast.LENGTH_LONG).show();
            }
        }
    }

    // v3.93: foto da Camera Aurora (PNG gerado pelo jogo) salva direto
    // na GALERIA (pedido do Crystian: nao Downloads). Android 10+:
    // MediaStore Images em Pictures/Agentes Superior, sem permissao,
    // aparece como album "Agentes Superior". Android 9-: pasta publica
    // Pictures/Agentes Superior com a permissao antiga, pedida na hora,
    // e scan para a galeria enxergar.
    private void salvarFotoPngBytes(final byte[] dados, final String nome) {
        new Thread(() -> {
            try {
                if (Build.VERSION.SDK_INT >= 29) {
                    ContentValues valores = new ContentValues();
                    valores.put(MediaStore.MediaColumns.DISPLAY_NAME, nome);
                    valores.put(MediaStore.MediaColumns.MIME_TYPE, "image/png");
                    valores.put(MediaStore.Images.Media.DATE_TAKEN,
                            System.currentTimeMillis());
                    valores.put(MediaStore.MediaColumns.RELATIVE_PATH,
                            Environment.DIRECTORY_PICTURES + "/Agentes Superior");
                    valores.put(MediaStore.MediaColumns.IS_PENDING, 1);
                    Uri destino = getContentResolver().insert(
                            MediaStore.Images.Media.EXTERNAL_CONTENT_URI, valores);
                    if (destino == null) throw new Exception("MediaStore recusou o arquivo");
                    try (OutputStream os = getContentResolver().openOutputStream(destino)) {
                        if (os == null) throw new Exception("sem escrita na galeria");
                        os.write(dados);
                    }
                    valores.clear();
                    valores.put(MediaStore.MediaColumns.IS_PENDING, 0);
                    getContentResolver().update(destino, valores, null, null);
                } else {
                    File pasta = new File(
                            Environment.getExternalStoragePublicDirectory(
                                    Environment.DIRECTORY_PICTURES),
                            "Agentes Superior");
                    if (!pasta.exists() && !pasta.mkdirs())
                        throw new Exception("sem acesso a pasta Pictures");
                    File arquivo = new File(pasta, nome);
                    try (FileOutputStream out = new FileOutputStream(arquivo)) {
                        out.write(dados);
                    }
                    MediaScannerConnection.scanFile(this,
                            new String[]{arquivo.getAbsolutePath()},
                            new String[]{"image/png"}, null);
                }
                runOnUiThread(() -> Toast.makeText(this,
                        "Foto salva na galeria (álbum Agentes Superior): " + nome,
                        Toast.LENGTH_LONG).show());
            } catch (Exception e) {
                runOnUiThread(() -> Toast.makeText(this,
                        "Não consegui salvar a foto: " + e.getMessage(),
                        Toast.LENGTH_LONG).show());
            }
        }).start();
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == 44 && resultCode == RESULT_OK && data != null
                && data.getData() != null && pendingSaveContent != null) {
            try (OutputStream os = getContentResolver().openOutputStream(data.getData())) {
                os.write(pendingSaveContent.getBytes(StandardCharsets.UTF_8));
                Toast.makeText(this, "Arquivo salvo", Toast.LENGTH_SHORT).show();
            } catch (Exception e) {
                Toast.makeText(this, "Não consegui salvar o arquivo: " + e.getMessage(), Toast.LENGTH_LONG).show();
            }
            pendingSaveContent = null;
        }
        if (requestCode == 43 && fileCallback != null) {
            Uri[] result = null;
            if (resultCode == RESULT_OK && data != null && data.getData() != null)
                result = new Uri[]{data.getData()};
            fileCallback.onReceiveValue(result);
            fileCallback = null;
        }
    }

    private void criarCanalNotificacoes() {
        try {
            if (Build.VERSION.SDK_INT >= 26) {
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm != null && nm.getNotificationChannel("mundo") == null) {
                    NotificationChannel canal = new NotificationChannel(
                            "mundo", "Mundo da equipe", NotificationManager.IMPORTANCE_DEFAULT);
                    canal.setDescription("Visitas, trocas, amigos e avisos do mundo");
                    nm.createNotificationChannel(canal);
                }
                if (nm != null && nm.getNotificationChannel("sala") == null) {
                    NotificationChannel canal = new NotificationChannel(
                            "sala", "Mensagens da equipe", NotificationManager.IMPORTANCE_HIGH);
                    canal.setDescription("Mensagem nova na Sala da Equipe");
                    nm.createNotificationChannel(canal);
                }
            }
        } catch (Exception e) { }
    }

    private void mostrarNotificacao(String titulo, String texto) {
        mostrarNotificacao(titulo, texto, null, false);
    }

    private void mostrarNotificacao(String titulo, String texto, String idMensagem, boolean conversa) {
        runOnUiThread(() -> {
            try {
                NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm == null) return;
                if (Build.VERSION.SDK_INT >= 33
                        && checkSelfPermission("android.permission.POST_NOTIFICATIONS")
                                != PackageManager.PERMISSION_GRANTED) return;
                Intent abrir = new Intent(MainActivity.this, MainActivity.class);
                abrir.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                if (conversa) abrir.putExtra("abrirChat", true);
                int flags = PendingIntent.FLAG_UPDATE_CURRENT;
                if (Build.VERSION.SDK_INT >= 23) flags |= PendingIntent.FLAG_IMMUTABLE;
                int id = idMensagem == null
                        ? (int) (System.currentTimeMillis() % 100000)
                        : Math.abs(idMensagem.hashCode() % 100000) + 1000;
                PendingIntent pi = PendingIntent.getActivity(MainActivity.this, id, abrir, flags);
                Notification.Builder b = Build.VERSION.SDK_INT >= 26
                        ? new Notification.Builder(MainActivity.this, conversa ? "sala" : "mundo")
                        : new Notification.Builder(MainActivity.this);
                Notification n = b
                        .setSmallIcon(android.R.drawable.ic_dialog_info)
                        .setContentTitle(titulo == null ? "Agentes Superior" : titulo)
                        .setContentText(texto == null ? "" : texto)
                        .setStyle(new Notification.BigTextStyle().bigText(texto == null ? "" : texto))
                        .setContentIntent(pi)
                        .setPriority(Notification.PRIORITY_HIGH)
                        .setAutoCancel(true)
                        .build();
                nm.notify(id, n);
            } catch (Exception e) { }
        });
    }


    // ===== Atualizacao automatica (sem baixar APK a cada alteracao) =====
    // O manifesto publicado no Supabase lista cada arquivo das telas/
    // codigo/mundo com seu resumo (SHA-256). O aplicativo baixa so os
    // arquivos que mudaram, confere o resumo de cada um e so troca a
    // copia inteira quando tudo chegou certo. Se algo falhar, mantem a
    // versao atual e tenta depois: nunca quebra nem apaga dados.
    private File otaDir() { return new File(getFilesDir(), "ota"); }
    private File otaAtualDir() { return new File(otaDir(), "atual"); }

    private String urlInicial() {
        // APK mais novo que a copia da atualizacao automatica (ex.:
        // instalou o APK da v3.83 por cima da v3.82 baixada): vale o
        // APK, senao a tela velha escondia a correcao nova.
        int ota = getSharedPreferences("app", MODE_PRIVATE).getInt("otaCodigo", 0);
        File index = new File(otaAtualDir(), "index.html");
        if (ota >= codigoNativo() && index.exists() && index.length() > 0)
            return Uri.fromFile(index).toString();
        return "file:///android_asset/index.html";
    }

    private InputStream abrirArquivoApp(String caminho) throws Exception {
        int ota = getSharedPreferences("app", MODE_PRIVATE).getInt("otaCodigo", 0);
        File atualizado = new File(otaAtualDir(), caminho);
        if (ota >= codigoNativo() && atualizado.exists() && atualizado.length() > 0)
            return new FileInputStream(atualizado);
        return getAssets().open(caminho);
    }

    // ===== Hotel Aurora: ponte nativa (v3.83) =====
    private String tipoArquivo(String caminho) {
        String c = caminho.toLowerCase();
        if (c.endsWith(".html")) return "text/html";
        if (c.endsWith(".js")) return "text/javascript";
        if (c.endsWith(".css")) return "text/css";
        if (c.endsWith(".json")) return "application/json";
        if (c.endsWith(".png")) return "image/png";
        if (c.endsWith(".jpg") || c.endsWith(".jpeg")) return "image/jpeg";
        if (c.endsWith(".gif")) return "image/gif";
        if (c.endsWith(".svg")) return "image/svg+xml";
        if (c.endsWith(".mp3")) return "audio/mpeg";
        if (c.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    private WebResourceResponse respostaHotel(String tipo, InputStream in) {
        boolean texto = tipo.startsWith("text/") || tipo.equals("application/json");
        WebResourceResponse resp = new WebResourceResponse(
                tipo, texto ? "utf-8" : null, in);
        java.util.Map<String, String> cab = new java.util.HashMap<>();
        cab.put("Access-Control-Allow-Origin", "*");
        cab.put("Cache-Control", "no-store");
        resp.setResponseHeaders(cab);
        return resp;
    }

    private WebResourceResponse servirHotel(String caminho) {
        try {
            if (caminho == null || caminho.equals("/")) caminho = "/index.html";
            if (caminho.contains("..")) throw new Exception("caminho invalido");
            String arquivo = "hotel" + caminho;
            // Dados do jogo (moveis/figura/dancas/efeitos) vem do APK
            // primeiro: copia OTA incompleta nunca esconde os dados
            // locais (print 29/12 23:07, "servidor esta rodando?").
            if (caminho.startsWith("/dados/")) {
                try {
                    return respostaHotel(tipoArquivo(arquivo),
                            getAssets().open(arquivo));
                } catch (Exception e) { /* cai para OTA/APK abaixo */ }
            }
            return respostaHotel(tipoArquivo(arquivo), abrirArquivoApp(arquivo));
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                    new java.util.HashMap<String, String>(),
                    new java.io.ByteArrayInputStream(new byte[0]));
        }
    }

    private WebResourceResponse servirCdnHotel(Uri uri) {
        String url = uri.toString();
        String tipo = tipoArquivo(uri.getPath() == null ? "" : uri.getPath());
        try {
            File pasta = new File(getCacheDir(), "hotel-cdn");
            pasta.mkdirs();
            File cache = new File(pasta, sha256(url.getBytes(StandardCharsets.UTF_8)));
            if (!cache.exists() || cache.length() == 0) {
                byte[] dados = baixarBytes(url);
                File tmp = new File(pasta, cache.getName() + ".tmp");
                try (FileOutputStream out = new FileOutputStream(tmp)) {
                    out.write(dados);
                }
                if (!tmp.renameTo(cache)) { tmp.delete(); }
            }
            WebResourceResponse resp = new WebResourceResponse(
                    tipo, null, new FileInputStream(cache));
            java.util.Map<String, String> cab = new java.util.HashMap<>();
            cab.put("Access-Control-Allow-Origin", "*");
            cab.put("Cache-Control", "public, max-age=31536000, immutable");
            resp.setResponseHeaders(cab);
            return resp;
        } catch (Exception e) {
            return new WebResourceResponse("text/plain", "utf-8", 502, "Bad Gateway",
                    new java.util.HashMap<String, String>(),
                    new java.io.ByteArrayInputStream(new byte[0]));
        }
    }

    private int codigoNativo() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
        } catch (Exception e) { return 0; }
    }

    private String versaoNativa() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
        } catch (Exception e) { return ""; }
    }

    private String versaoAtualApp() {
        String v = getSharedPreferences("app", MODE_PRIVATE).getString("otaVersao", "");
        return (v == null || v.isEmpty()) ? versaoNativa() : v;
    }

    private int codigoAtualApp() {
        int ota = getSharedPreferences("app", MODE_PRIVATE).getInt("otaCodigo", 0);
        return Math.max(ota, codigoNativo());
    }

    private byte[] baixarBytes(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setConnectTimeout(20000);
        c.setReadTimeout(60000);
        c.setRequestProperty("Cache-Control", "no-cache");
        if (c.getResponseCode() != 200)
            throw new Exception("HTTP " + c.getResponseCode());
        try (InputStream in = c.getInputStream();
             java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream()) {
            byte[] buf = new byte[65536];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            return out.toByteArray();
        }
    }

    private String sha256(byte[] dados) throws Exception {
        byte[] h = MessageDigest.getInstance("SHA-256").digest(dados);
        StringBuilder sb = new StringBuilder();
        for (byte b : h) sb.append(String.format("%02x", b));
        return sb.toString();
    }

    private Map<String, String> hashesBase() {
        Map<String, String> mapa = new HashMap<>();
        try (InputStream in = getAssets().open("manifesto-base.json")) {
            java.io.ByteArrayOutputStream out = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[65536]; int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            JSONObject arquivos = new JSONObject(
                new String(out.toByteArray(), StandardCharsets.UTF_8))
                .getJSONObject("arquivos");
            Iterator<String> it = arquivos.keys();
            while (it.hasNext()) {
                String k = it.next();
                mapa.put(k, arquivos.getJSONObject(k).getString("sha256"));
            }
        } catch (Exception e) { }
        return mapa;
    }

    private Map<String, String> hashesAtuais() {
        Map<String, String> mapa = new HashMap<>();
        File f = new File(otaDir(), "hashes.json");
        if (!f.exists()) return mapa;
        try {
            byte[] dados = new byte[(int) f.length()];
            try (FileInputStream in = new FileInputStream(f)) {
                int lido = 0;
                while (lido < dados.length) {
                    int n = in.read(dados, lido, dados.length - lido);
                    if (n < 0) break;
                    lido += n;
                }
            }
            JSONObject o = new JSONObject(new String(dados, StandardCharsets.UTF_8));
            Iterator<String> it = o.keys();
            while (it.hasNext()) { String k = it.next(); mapa.put(k, o.getString(k)); }
        } catch (Exception e) { }
        return mapa;
    }

    private void apagarRecursivo(File f) {
        if (f == null || !f.exists()) return;
        if (f.isDirectory()) {
            File[] filhos = f.listFiles();
            if (filhos != null) for (File filho : filhos) apagarRecursivo(filho);
        }
        f.delete();
    }

    private void copiar(InputStream in, File destino) throws Exception {
        destino.getParentFile().mkdirs();
        try (FileOutputStream out = new FileOutputStream(destino)) {
            byte[] buf = new byte[65536]; int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
        }
    }

    private void avisoOta(String msg) {
        runOnUiThread(() -> Toast.makeText(this, msg, Toast.LENGTH_LONG).show());
    }

    private void verificarAtualizacaoAutomatica(boolean manual) {
        long agora = System.currentTimeMillis();
        if (otaVerificando) return;
        if (!manual && agora - otaUltimaVerificacao < 60 * 1000) return;
        otaUltimaVerificacao = agora;
        otaVerificando = true;
        new Thread(() -> {
            try {
                String texto = new String(
                    baixarBytes(OTA_BASE + "manifesto.json?t=" + agora),
                    StandardCharsets.UTF_8);
                JSONObject manifesto = new JSONObject(texto);
                int codigo = manifesto.getInt("codigo");
                String versao = manifesto.optString("versao", "");
                int nativoMinimo = manifesto.optInt("nativoMinimo", 0);
                if (codigo <= codigoAtualApp()) {
                    if (manual) avisoOta("Você já está na versão mais nova (v"
                            + versaoAtualApp() + ") ✅");
                    return;
                }
                if (nativoMinimo > codigoNativo()) {
                    avisoOta("A versão v" + versao + " muda parte do Android e "
                            + "precisa de um APK novo desta vez. Peça ao Muse Principal.");
                    return;
                }
                JSONObject arquivos = manifesto.getJSONObject("arquivos");
                Map<String, String> base = hashesBase();
                Map<String, String> atuais = hashesAtuais();
                File nova = new File(otaDir(), "nova");
                apagarRecursivo(nova);
                nova.mkdirs();
                JSONObject novosHashes = new JSONObject();
                Iterator<String> it = arquivos.keys();
                while (it.hasNext()) {
                    String caminho = it.next();
                    if (caminho.contains("..")) throw new Exception("caminho inválido");
                    JSONObject info = arquivos.getJSONObject(caminho);
                    String hash = info.getString("sha256");
                    long tamanho = info.optLong("tamanho", -1);
                    novosHashes.put(caminho, hash);
                    File destino = new File(nova, caminho);
                    File jaTem = new File(otaAtualDir(), caminho);
                    if (hash.equals(atuais.get(caminho)) && jaTem.exists()) {
                        copiar(new FileInputStream(jaTem), destino);
                    } else if (hash.equals(base.get(caminho))) {
                        copiar(getAssets().open(caminho), destino);
                    } else {
                        byte[] dados = baixarBytes(OTA_BASE + "arquivos/"
                                + Uri.encode(caminho, "/") + "?t=" + agora);
                        if (tamanho >= 0 && dados.length != tamanho)
                            throw new Exception("tamanho errado em " + caminho);
                        if (!sha256(dados).equals(hash))
                            throw new Exception("resumo errado em " + caminho);
                        destino.getParentFile().mkdirs();
                        try (FileOutputStream out = new FileOutputStream(destino)) {
                            out.write(dados);
                        }
                    }
                }
                File indexNovo = new File(nova, "index.html");
                if (!indexNovo.exists() || indexNovo.length() == 0)
                    throw new Exception("atualização sem tela inicial");
                // Troca inteira de uma vez: atual -> anterior, nova -> atual.
                File anterior = new File(otaDir(), "anterior");
                apagarRecursivo(anterior);
                if (otaAtualDir().exists() && !otaAtualDir().renameTo(anterior))
                    throw new Exception("não consegui guardar a versão anterior");
                if (!nova.renameTo(otaAtualDir())) {
                    anterior.renameTo(otaAtualDir());
                    throw new Exception("não consegui aplicar a atualização");
                }
                apagarRecursivo(anterior);
                try (FileOutputStream out = new FileOutputStream(
                        new File(otaDir(), "hashes.json"))) {
                    out.write(novosHashes.toString().getBytes(StandardCharsets.UTF_8));
                }
                getSharedPreferences("app", MODE_PRIVATE).edit()
                        .putInt("otaCodigo", codigo)
                        .putString("otaVersao", versao).apply();
                avisoOta("Atualizado para a versão v" + versao + " ✅");
                runOnUiThread(() -> { web.clearCache(true); web.loadUrl(urlInicial()); });
            } catch (Exception e) {
                // Falhou: mantem a versao atual, sem quebrar nem apagar nada.
                apagarRecursivo(new File(otaDir(), "nova"));
                if (manual) avisoOta("Não consegui verificar a atualização agora. "
                        + "Você continua na versão v" + versaoAtualApp()
                        + " e eu tento de novo depois.");
            } finally {
                otaVerificando = false;
            }
        }).start();
    }

    @Override
    protected void onResume() {
        super.onResume();
        verificarAtualizacaoAutomatica(false);
    }

    @Override
    public void onBackPressed() {
        if (web != null && web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    public class Bridge {
        /** Abre a conta no processo/sessao isolados do slot (plataforma+slot). */
        @JavascriptInterface
        public void openAccount(String platform, int slot, String title) {
            String cls = "com.crystian.agentessuperior.Slot_" + platform + "_"
                    + String.format("%02d", slot);
            try {
                Intent i = new Intent(MainActivity.this, Class.forName(cls));
                i.putExtra("platform", platform);
                i.putExtra("slot", slot);
                i.putExtra("title", title);
                startActivity(i);
            } catch (Exception e) {
                toast("Não consegui abrir a conta deste espaço. Detalhe técnico: " + e.getMessage());
            }
        }

        @JavascriptInterface
        public void copyText(String text) {
            runOnUiThread(() -> {
                ClipboardManager cm = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                cm.setPrimaryClip(ClipData.newPlainText("Agentes Superior", text));
            });
        }

        @JavascriptInterface
        public void notify(String titulo, String texto) {
            mostrarNotificacao(titulo, texto);
        }

        @JavascriptInterface
        public void notifyChat(String titulo, String texto, String idMensagem) {
            mostrarNotificacao(titulo, texto, idMensagem, true);
        }

        @JavascriptInterface
        public boolean notificacoesPermitidas() {
            if (Build.VERSION.SDK_INT < 33) return true;
            return checkSelfPermission("android.permission.POST_NOTIFICATIONS")
                    == PackageManager.PERMISSION_GRANTED;
        }

        @JavascriptInterface
        public void pedirNotificacoes() {
            runOnUiThread(() -> {
                criarCanalNotificacoes();
                if (Build.VERSION.SDK_INT >= 33
                        && checkSelfPermission("android.permission.POST_NOTIFICATIONS")
                                != PackageManager.PERMISSION_GRANTED) {
                    requestPermissions(
                            new String[]{"android.permission.POST_NOTIFICATIONS"}, 71);
                } else {
                    Toast.makeText(MainActivity.this,
                            "Notificações já permitidas neste celular",
                            Toast.LENGTH_SHORT).show();
                }
            });
        }

        @JavascriptInterface
        public void toast(String msg) {
            runOnUiThread(() -> Toast.makeText(MainActivity.this, msg, Toast.LENGTH_SHORT).show());
        }

        @JavascriptInterface
        public void openExternal(String url) {
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
            } catch (Exception e) {
                toast("Não consegui abrir esse endereço. Detalhe técnico: " + e.getMessage());
            }
        }


        /** Baixar imagem/video no dispositivo (pasta Downloads). v3.80 */
        @JavascriptInterface
        public void baixarArquivo(String url, String nome) {
            try {
                DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
                req.setTitle(nome);
                req.setDescription("Agentes Superior");
                req.setNotificationVisibility(
                    DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, nome);
                dm.enqueue(req);
                toast("Baixando " + nome + "... veja na pasta Downloads do celular");
            } catch (Exception e) {
                toast("Não consegui baixar. Detalhe técnico: " + e.getMessage());
            }
        }

        /** Foto PNG da Camera Aurora -> galeria Pictures/Agentes Superior. v3.93 */
        @JavascriptInterface
        public boolean salvarFotoPng(String base64, String nome) {
            try {
                String limpo = base64 == null ? "" : base64.trim();
                int virgula = limpo.indexOf(',');
                if (virgula >= 0) limpo = limpo.substring(virgula + 1);
                byte[] dados = Base64.decode(limpo, Base64.DEFAULT);
                // PNG de verdade e tamanho sao: nada de arquivo estranho.
                if (dados.length < 8 || dados.length > 20 * 1024 * 1024
                        || (dados[0] & 0xFF) != 0x89 || dados[1] != 'P'
                        || dados[2] != 'N' || dados[3] != 'G')
                    throw new Exception("a foto nao veio como PNG valido");
                String seguro = nome == null ? "" : nome.replaceAll("[^A-Za-z0-9._-]", "-");
                if (!seguro.toLowerCase().endsWith(".png"))
                    seguro = "aurora-foto-" + System.currentTimeMillis() + ".png";
                if (Build.VERSION.SDK_INT < 29
                        && checkSelfPermission("android.permission.WRITE_EXTERNAL_STORAGE")
                                != PackageManager.PERMISSION_GRANTED) {
                    pendingPhotoBytes = dados;
                    pendingPhotoName = seguro;
                    runOnUiThread(() -> requestPermissions(
                            new String[]{"android.permission.WRITE_EXTERNAL_STORAGE"}, 72));
                    return true;
                }
                salvarFotoPngBytes(dados, seguro);
                return true;
            } catch (Exception e) {
                toast("Não consegui salvar a foto: " + e.getMessage());
                return false;
            }
        }

        /** Reserva v3.90: canvas sujo (CDN sem CORS) nao vira PNG no
         *  JavaScript; o Android captura a previa direto da tela. */
        @JavascriptInterface
        public void capturarFotoTela(int x, int y, int largura, int altura,
                                     String nome) {
            runOnUiThread(() -> {
                try {
                    if (web == null || web.getWidth() == 0)
                        throw new Exception("tela do jogo nao encontrada");
                    Bitmap tela = Bitmap.createBitmap(web.getWidth(),
                            web.getHeight(), Bitmap.Config.ARGB_8888);
                    web.draw(new Canvas(tela));
                    int cx = Math.max(0, Math.min(x, tela.getWidth() - 1));
                    int cy = Math.max(0, Math.min(y, tela.getHeight() - 1));
                    int cw = Math.max(1, Math.min(largura, tela.getWidth() - cx));
                    int ch = Math.max(1, Math.min(altura, tela.getHeight() - cy));
                    Bitmap recorte = Bitmap.createBitmap(tela, cx, cy, cw, ch);
                    java.io.ByteArrayOutputStream saida =
                            new java.io.ByteArrayOutputStream();
                    recorte.compress(Bitmap.CompressFormat.PNG, 100, saida);
                    String seguro = nome == null ? "" :
                            nome.replaceAll("[^A-Za-z0-9._-]", "-");
                    if (!seguro.toLowerCase().endsWith(".png"))
                        seguro = "aurora-foto-" + System.currentTimeMillis() + ".png";
                    salvarFotoPngBytes(saida.toByteArray(), seguro);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this,
                            "Não consegui baixar a foto: " + e.getMessage(),
                            Toast.LENGTH_LONG).show();
                }
            });
        }

        /** Virar o celular: deitado para jogar, em pé ou sensor livre. */
        @JavascriptInterface
        public void setOrientation(String modo) {
            runOnUiThread(() -> {
                if ("deitado".equals(modo))
                    setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
                else if ("empe".equals(modo))
                    setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_PORTRAIT);
                else
                    setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_FULL_SENSOR);
            });
        }

        /** Joguinho em tela cheia: paisagem + barras do sistema escondidas. v3.85 */
        @JavascriptInterface
        public void telaCheiaJogo(boolean ligar) {
            runOnUiThread(() -> {
                View decor = getWindow().getDecorView();
                if (ligar) {
                    getWindow().addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
                    decor.setSystemUiVisibility(
                        View.SYSTEM_UI_FLAG_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                        | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                        | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                        | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
                    setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);
                } else {
                    getWindow().clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);
                    decor.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
                    setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_FULL_SENSOR);
                }
            });
        }

        /** Salvar arquivo (exportar o mundo) onde o dono escolher. */
        @JavascriptInterface
        public void saveTextFile(String name, String content) {
            pendingSaveContent = content;
            Intent i = new Intent(Intent.ACTION_CREATE_DOCUMENT);
            i.addCategory(Intent.CATEGORY_OPENABLE);
            i.setType("application/json");
            i.putExtra(Intent.EXTRA_TITLE, name);
            try {
                startActivityForResult(i, 44);
            } catch (Exception e) {
                toast("Não consegui abrir o salvamento: " + e.getMessage());
            }
        }


        /** Versao que esta rodando (APK ou atualizacao automatica). */
        @JavascriptInterface
        public String versaoOta() { return versaoAtualApp(); }
        @JavascriptInterface
        public int codigoNativoApp() { return codigoNativo(); }

        /** Botao Verificar atualizacao agora, nos Ajustes. */
        @JavascriptInterface
        public void verificarAtualizacao() {
            verificarAtualizacaoAutomatica(true);
        }

        /** Copia dos dados do aparelho, para nao perder nada ao atualizar. */
        @JavascriptInterface
        public void salvarCopiaDados(String json) {
            try (FileOutputStream out = new FileOutputStream(
                    new File(getFilesDir(), "copia-dados.json"))) {
                out.write(json.getBytes(StandardCharsets.UTF_8));
            } catch (Exception e) { }
        }

        @JavascriptInterface
        public String lerCopiaDados() {
            File f = new File(getFilesDir(), "copia-dados.json");
            if (!f.exists()) return "";
            try {
                byte[] dados = new byte[(int) f.length()];
                try (FileInputStream in = new FileInputStream(f)) {
                    int lido = 0;
                    while (lido < dados.length) {
                        int n = in.read(dados, lido, dados.length - lido);
                        if (n < 0) break;
                        lido += n;
                    }
                }
                return new String(dados, StandardCharsets.UTF_8);
            } catch (Exception e) { return ""; }
        }

        /** POST direto para a API oficial (chave do dono fica no aparelho). */
        @JavascriptInterface
        public void httpPost(int id, String url, String headersJson, String body) {
            httpRequest(id, "POST", url, headersJson, body);
        }

        /** GET/POST para a sala da equipe (Ambiente da Equipe) e APIs oficiais. */
        @JavascriptInterface
        public void httpRequest(final int id, final String method, final String url,
                                final String headersJson, final String body) {
            new Thread(() -> {
                int status = 0;
                String text = "";
                boolean ok = false;
                try {
                    HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                    c.setRequestMethod(method);
                    c.setConnectTimeout(30000);
                    c.setReadTimeout(120000);
                    JSONObject h = new JSONObject(headersJson);
                    Iterator<String> keys = h.keys();
                    while (keys.hasNext()) {
                        String k = keys.next();
                        c.setRequestProperty(k, h.getString(k));
                    }
                    if ("POST".equals(method)) {
                        c.setDoOutput(true);
                        try (OutputStream os = c.getOutputStream()) {
                            os.write(body.getBytes(StandardCharsets.UTF_8));
                        }
                    }
                    status = c.getResponseCode();
                    ok = status >= 200 && status < 300;
                    InputStream in = ok ? c.getInputStream() : c.getErrorStream();
                    if (in != null) {
                        StringBuilder sb = new StringBuilder();
                        try (BufferedReader r = new BufferedReader(
                                new InputStreamReader(in, StandardCharsets.UTF_8))) {
                            String line;
                            while ((line = r.readLine()) != null) sb.append(line);
                        }
                        text = sb.toString();
                    }
                } catch (Exception e) {
                    text = String.valueOf(e.getMessage());
                }
                final String b64 = Base64.encodeToString(
                        text.getBytes(StandardCharsets.UTF_8), Base64.NO_WRAP);
                final boolean fok = ok;
                final int fstatus = status;
                runOnUiThread(() -> web.evaluateJavascript(
                        "window.__httpCb(" + id + "," + fok + "," + fstatus + ",'" + b64 + "')", null));
            }).start();
        }
    }
}
