using System.Diagnostics;
using System.IO;
using System.Net.Http;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace HotelAurora;

enum EstadoAssinatura
{
    Pronto,
    SemLogin,
    NaoInstalado,
}

/// <summary>
/// Estado local de um provedor/assinatura de IA. Nunca armazena tokens, refresh tokens nem chaves de API.
/// </summary>
sealed record AssinaturaIA(
    string Id,
    string Nome,
    EstadoAssinatura Estado,
    bool Instalado,
    bool Conectado,
    string? CaminhoCli,
    string? Metodo,
    string? Plano,
    string? Conta,
    string? Origem,
    bool Expirado,
    string Resumo,
    string ComandoLogin,
    IReadOnlyList<string> ModelosSugeridos,
    string? OrigemModelos = null);

sealed record SaidaCli(int CodigoSaida, string Saida, string Erro);

sealed record EntradaCofre(string Alvo, string Texto);

/// <summary>Dependências de sistema injetáveis para testes determinísticos sem ler credenciais ou rede reais.</summary>
sealed record AmbienteAssinaturas(
    Func<string, string?> LerEnv,
    string Home,
    string AppData,
    string LocalAppData,
    Func<long> AgoraMs,
    Func<string, bool> ExisteArquivo,
    Func<string, string?> LerTexto,
    Func<string, string[]> ListarPastas,
    Func<string, DateTime> UltimaEscrita,
    Func<string, IReadOnlyList<EntradaCofre>> LerCofreWindows,
    Func<string, string[], SaidaCli?> RodarCli,
    Func<string, string?> ConsultarHttpLocal,
    Func<string, IReadOnlyDictionary<string, string>?, string?>? ConsultarHttp = null)
{
    static readonly HttpClient HttpLocal = new() { Timeout = TimeSpan.FromMilliseconds(800) };
    static readonly HttpClient HttpExterno = new() { Timeout = TimeSpan.FromSeconds(4) };

    static readonly string[] PrefixosPermitidos =
    [
        "http://127.0.0.1:",
        "http://localhost:",
        "https://models.dev/",
        "https://api.anthropic.com/",
        "https://api.openai.com/",
        "https://api.x.ai/",
        "https://api.moonshot.ai/",
        "https://generativelanguage.googleapis.com/",
    ];

    public static AmbienteAssinaturas Padrao { get; } = new(
        Environment.GetEnvironmentVariable,
        Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),
        Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData),
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        () => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
        File.Exists,
        LerTextoSeguro,
        ListarPastasSeguro,
        UltimaEscritaSeguro,
        Assinaturas.LerCofreWindowsNativo,
        Assinaturas.RodarCliNativo,
        url => ConsultarHttpNativo(url, null),
        ConsultarHttpNativo);

    static string? LerTextoSeguro(string caminho)
    {
        try
        {
            var info = new FileInfo(caminho);
            if (!info.Exists || info.Length > Assinaturas.LimiteArquivoTextoBytes) return null;
            return File.ReadAllText(caminho, Encoding.UTF8);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            return null;
        }
    }

    static string[] ListarPastasSeguro(string raiz)
    {
        try
        {
            return Directory.Exists(raiz) ? Directory.GetDirectories(raiz) : [];
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            return [];
        }
    }

    static DateTime UltimaEscritaSeguro(string pasta)
    {
        try { return Directory.GetLastWriteTimeUtc(pasta); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return DateTime.MinValue; }
    }

    static string? ConsultarHttpNativo(string url, IReadOnlyDictionary<string, string>? headers)
    {
        if (!PrefixosPermitidos.Any(p => url.StartsWith(p, StringComparison.OrdinalIgnoreCase)))
            return null;

        bool local = url.StartsWith("http://127.0.0.1:", StringComparison.OrdinalIgnoreCase) ||
                     url.StartsWith("http://localhost:", StringComparison.OrdinalIgnoreCase);
        var cliente = local ? HttpLocal : HttpExterno;

        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Get, url);
            req.Headers.TryAddWithoutValidation("User-Agent", "HotelAurora/1.0");
            req.Headers.TryAddWithoutValidation("Accept", "application/json");
            if (headers is not null)
            {
                foreach (var (k, v) in headers)
                    req.Headers.TryAddWithoutValidation(k, v);
            }
            using var resp = cliente.SendAsync(req).GetAwaiter().GetResult();
            if (!resp.IsSuccessStatusCode) return null;
            return resp.Content.ReadAsStringAsync().GetAwaiter().GetResult();
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or OperationCanceledException or IOException)
        {
            return null;
        }
    }
}

/// <summary>
/// Detecta assinaturas e servidores locais dos 11 provedores suportados pelo OpenBot e puxa
/// automaticamente os modelos mais recentes (caches locais, comandos das CLIs, APIs /v1/models e models.dev).
/// Nenhuma credencial das CLIs é copiada ou armazenada; a chave dos provedores por API é a que o jogador digita (Api.cs).
/// </summary>
static class Assinaturas
{
    internal const int LimiteBlobBytes = 256 * 1024;
    internal const int LimiteArquivoTextoBytes = 10 * 1024 * 1024;
    const uint CredTypeGeneric = 1;
    const int TimeoutCliMs = 6000;
    const int LimiteModelosPorProvedor = 20;
    static readonly TimeSpan ValidadeCacheCatalogo = TimeSpan.FromHours(6);
    static readonly string[] ExtensoesWindows = [".exe", ".cmd", ".bat"];

    static readonly Regex RegexAnsi = new(@"\x1B\[[0-9;]*[a-zA-Z]", RegexOptions.Compiled);
    static readonly Regex RegexModeloIgnorado = new(
        @"(embedding|whisper|tts|dall-e|moderation|realtime|audio-preview|transcribe|sora|imagen|veo|babbage|davinci|aqa|-image|image-gen|live-preview)",
        RegexOptions.IgnoreCase | RegexOptions.Compiled);

    public static IReadOnlyList<AssinaturaIA> DetectarTodas(
        AmbienteAssinaturas? amb = null,
        string? arquivoCacheModelos = null,
        bool forcarCatalogo = false)
    {
        var a = amb ?? AmbienteAssinaturas.Padrao;
        Func<AmbienteAssinaturas, AssinaturaIA>[] detectores =
        [
            DetectarClaude,
            DetectarCodex,
            DetectarAntigravity,
            DetectarGemini,
            DetectarGrok,
            DetectarCursor,
            DetectarOpenCode,
            DetectarCline,
            DetectarKimi,
            DetectarOllama,
            DetectarLmStudio,
        ];

        // Baixa/lê o catálogo público models.dev uma única vez em paralelo com a detecção das CLIs.
        var taskCatalogo = Task.Run(() => ObterCatalogoModelsDev(a, arquivoCacheModelos, forcarCatalogo));
        var tarefas = detectores.Select(fn => Task.Run(() => fn(a))).ToArray();

        var resultados = Task.WhenAll(tarefas).GetAwaiter().GetResult();
        var catalogoRemoto = taskCatalogo.GetAwaiter().GetResult();

        var enriquecidos = resultados.Concat(Apis.Detectar(Apis.ArquivoEm(a.AppData)))
            .Select(ia => EnriquecerModelos(ia, a, catalogoRemoto))
            .ToArray();

        return enriquecidos
            .Select((ia, idx) => (ia, idx))
            .OrderBy(x => x.ia.Estado switch
            {
                EstadoAssinatura.Pronto => 0,
                EstadoAssinatura.SemLogin => 1,
                _ => 2,
            })
            .ThenBy(x => x.idx)
            .Select(x => x.ia)
            .ToList();
    }

    public static AssinaturaIA AtualizarModelosProvedor(
        AssinaturaIA ia,
        AmbienteAssinaturas? amb = null,
        string? arquivoCacheModelos = null,
        bool forcarCatalogo = true)
    {
        var a = amb ?? AmbienteAssinaturas.Padrao;
        if (ia.Id == "ollama") return DetectarOllama(a);
        if (ia.Id == "lmstudio") return DetectarLmStudio(a);
        if (Apis.De(ia.Id) is not null) return Apis.Detectar(Apis.ArquivoEm(a.AppData)).FirstOrDefault(x => x.Id == ia.Id) ?? ia;

        var catalogo = ObterCatalogoModelsDev(a, arquivoCacheModelos, forcarCatalogo);
        return EnriquecerModelos(ia, a, catalogo);
    }

    static AssinaturaIA EnriquecerModelos(
        AssinaturaIA ia,
        AmbienteAssinaturas amb,
        IReadOnlyDictionary<string, List<string>>? catalogoRemoto)
    {
        if (Apis.SemFerramentas(ia.Id)) return ia;
        var (modelos, origem) = DescobrirModelosDoProvedor(ia.Id, ia.CaminhoCli, ia.Conectado, amb, catalogoRemoto);
        return ia with { ModelosSugeridos = modelos, OrigemModelos = origem };
    }

    public static string? AcharExecutavelProvedor(string id, AmbienteAssinaturas? amb = null)
    {
        var a = amb ?? AmbienteAssinaturas.Padrao;
        return id.Trim().ToLowerInvariant() switch
        {
            "claude" => AcharClaude(a),
            "codex" => AcharCodex(a),
            "antigravity" => AcharAntigravity(a),
            "gemini" => AcharGemini(a),
            "grok" => AcharGrok(a),
            "cursor" => AcharCursor(a),
            "opencode" => AcharOpenCode(a),
            "cline" => AcharCline(a),
            "kimi" => AcharKimi(a),
            "ollama" => AcharOllama(a),
            "lmstudio" => AcharLmStudio(a),
            _ => null,
        };
    }

    /// <summary>Pastas onde executáveis .exe de CLIs foram achados, para o servidor Node também enxergá-los no PATH.</summary>
    public static IReadOnlyList<string> PastasClis(AmbienteAssinaturas? amb = null)
    {
        var a = amb ?? AmbienteAssinaturas.Padrao;
        var pastas = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var id in new[] { "claude", "codex", "antigravity", "gemini", "grok", "cursor", "opencode", "cline", "kimi", "ollama", "lmstudio" })
        {
            var caminho = AcharExecutavelProvedor(id, a);
            if (caminho is null) continue;
            if (!string.Equals(Path.GetExtension(caminho), ".exe", StringComparison.OrdinalIgnoreCase)) continue;
            if (Path.GetDirectoryName(caminho) is { Length: > 0 } dir) pastas.Add(dir);
        }
        return [.. pastas];
    }

    public static string Resumir(IReadOnlyList<AssinaturaIA> lista)
    {
        if (lista.Count == 0) return "Nenhuma IA verificada.";
        var prontas = lista.Where(x => x.Estado == EstadoAssinatura.Pronto).ToList();
        if (prontas.Count == 0)
        {
            int instaladas = lista.Count(x => x.Instalado);
            return instaladas > 0
                ? $"Nenhuma IA pronta. {instaladas} {(instaladas == 1 ? "instalada" : "instaladas")} sem login."
                : "Nenhuma IA instalada ou conectada.";
        }

        string nomes = string.Join(", ", prontas.Select(x =>
            string.IsNullOrWhiteSpace(x.Plano) ? x.Nome : $"{x.Nome} ({x.Plano})"));
        string cabecalho = prontas.Count == 1 ? "1 IA pronta" : $"{prontas.Count} IAs prontas";
        return $"{cabecalho}: {nomes}";
    }

    public static async Task<bool> AbrirLoginAsync(AssinaturaIA ia)
    {
        if (string.IsNullOrWhiteSpace(ia.CaminhoCli)) return false;
        string[] args = ia.Id switch
        {
            "claude" => ["auth", "login", "--claudeai"],
            "codex" => ["login"],
            "antigravity" => ["login"],
            "gemini" => [],
            "grok" => ["login"],
            "cursor" => ["login"],
            "opencode" => ["auth", "login"],
            "cline" => ["auth"],
            "kimi" => ["login"],
            "ollama" => ["serve"],
            "lmstudio" => ["server", "start"],
            _ => [],
        };

        try
        {
            var inicio = MontarProcesso(ia.CaminhoCli, args, oculto: false);
            using var processo = Process.Start(inicio);
            if (processo is null) return false;
            if (ia.Id == "ollama")
            {
                await Task.Delay(1200);
                return true;
            }
            await processo.WaitForExitAsync();
            return processo.ExitCode == 0;
        }
        catch (Exception e) when (e is IOException or InvalidOperationException or System.ComponentModel.Win32Exception)
        {
            return false;
        }
    }

    // ---------- Descoberta dinâmica de modelos (zero listas hardcoded)

    internal static (IReadOnlyList<string> Modelos, string? Origem) DescobrirModelosDoProvedor(
        string id,
        string? cli,
        bool conectado,
        AmbienteAssinaturas amb,
        IReadOnlyDictionary<string, List<string>>? catalogoRemoto)
    {
        var modelos = new List<string>();
        var vistos = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        var origens = new List<string>();

        void Adicionar(IEnumerable<string> lista, string? origem)
        {
            int antes = modelos.Count;
            foreach (var item in lista)
            {
                string limpo = item.Trim();
                if (limpo.Length == 0 || !vistos.Add(limpo)) continue;
                modelos.Add(limpo);
                if (modelos.Count >= LimiteModelosPorProvedor) break;
            }
            if (modelos.Count > antes && !string.IsNullOrWhiteSpace(origem) && !origens.Contains(origem, StringComparer.OrdinalIgnoreCase))
                origens.Add(origem);
        }

        void AdicionarDoCatalogo(string chave)
        {
            if (catalogoRemoto is not null && catalogoRemoto.TryGetValue(chave, out var lista) && lista.Count > 0)
                Adicionar(lista, "models.dev");
        }

        switch (id)
        {
            case "codex":
            {
                string codexHomeEnv = amb.LerEnv("CODEX_HOME")?.Trim() ?? "";
                string codexHome = codexHomeEnv.Length > 0 ? codexHomeEnv : Path.Combine(amb.Home, ".codex");
                string? padraoConfig = LerModeloConfigToml(amb, Path.Combine(codexHome, "config.toml"));
                if (!string.IsNullOrWhiteSpace(padraoConfig)) Adicionar([padraoConfig], "config.toml");

                bool achouLista = false;
                var cacheCodex = LerModelsCacheCodex(amb, codexHome);
                if (cacheCodex.Count > 0)
                {
                    Adicionar(cacheCodex, "models_cache.json");
                    achouLista = true;
                }

                if (!achouLista && amb.LerEnv("OPENAI_API_KEY")?.Trim() is { Length: > 0 } key)
                {
                    var daApi = ConsultarModelosOpenAiCompat(
                        amb, "https://api.openai.com/v1/models",
                        new Dictionary<string, string> { ["Authorization"] = $"Bearer {key}" },
                        soPrefixosOpenAi: true);
                    if (daApi.Count > 0)
                    {
                        Adicionar(daApi, "api.openai.com");
                        achouLista = true;
                    }
                }

                if (!achouLista) AdicionarDoCatalogo("codex");
                break;
            }

            case "claude":
            {
                string configDirEnv = amb.LerEnv("CLAUDE_CONFIG_DIR")?.Trim() ?? "";
                string configDir = configDirEnv.Length > 0 ? configDirEnv : Path.Combine(amb.Home, ".claude");
                string? padraoSettings = LerCampoJson(amb, Path.Combine(configDir, "settings.json"), "model");
                if (!string.IsNullOrWhiteSpace(padraoSettings)) Adicionar([padraoSettings], "settings.json");

                if (amb.LerEnv("ANTHROPIC_API_KEY")?.Trim() is { Length: > 0 } key)
                {
                    var daApi = ConsultarModelosAnthropic(amb, key);
                    if (daApi.Count > 0) Adicionar(daApi, "api.anthropic.com");
                }

                AdicionarDoCatalogo("claude");
                break;
            }

            case "antigravity":
            {
                if (cli is not null && conectado)
                {
                    var daCli = ListarModelosViaCli(amb, cli, ["models"]);
                    if (daCli.Count > 0) Adicionar(daCli, "agy models");
                }
                if (modelos.Count == 0) AdicionarDoCatalogo("antigravity");
                break;
            }

            case "gemini":
            {
                string? padraoSettings = LerModeloSettingsGemini(amb, Path.Combine(amb.Home, ".gemini", "settings.json"));
                if (!string.IsNullOrWhiteSpace(padraoSettings)) Adicionar([padraoSettings], "settings.json");

                bool achouLista = false;
                if (cli is not null && conectado)
                {
                    var daCli = ListarModelosViaCli(amb, cli, ["models", "list"])
                        .Where(m => m.Contains("gemini", StringComparison.OrdinalIgnoreCase))
                        .ToList();
                    if (daCli.Count > 0)
                    {
                        Adicionar(daCli, "gemini models list");
                        achouLista = true;
                    }
                }

                string? key = amb.LerEnv("GEMINI_API_KEY")?.Trim();
                if (string.IsNullOrEmpty(key)) key = amb.LerEnv("GOOGLE_API_KEY")?.Trim();
                if (!achouLista && !string.IsNullOrEmpty(key))
                {
                    var daApi = ConsultarModelosGemini(amb, key);
                    if (daApi.Count > 0)
                    {
                        Adicionar(daApi, "generativelanguage.googleapis.com");
                        achouLista = true;
                    }
                }

                if (!achouLista) AdicionarDoCatalogo("gemini");
                break;
            }

            case "opencode":
            {
                if (cli is not null)
                {
                    var daCli = ListarModelosViaCli(amb, cli, ["models"], exigirBarra: true);
                    if (daCli.Count > 0) Adicionar(daCli, "opencode models");
                }
                if (modelos.Count == 0) AdicionarDoCatalogo("opencode");
                break;
            }

            case "cursor":
            {
                if (cli is not null && conectado)
                {
                    var daCli = ListarModelosViaCli(amb, cli, ["models"]);
                    if (daCli.Count == 0) daCli = ListarModelosViaCli(amb, cli, ["--list-models"]);
                    if (daCli.Count > 0) Adicionar(daCli, "cursor-agent models");
                }
                if (modelos.Count == 0) AdicionarDoCatalogo("cursor");
                break;
            }

            case "grok":
            {
                string? key = amb.LerEnv("XAI_API_KEY")?.Trim();
                if (string.IsNullOrEmpty(key)) key = amb.LerEnv("GROK_API_KEY")?.Trim();
                if (!string.IsNullOrEmpty(key))
                {
                    var daApi = ConsultarModelosOpenAiCompat(
                        amb, "https://api.x.ai/v1/models",
                        new Dictionary<string, string> { ["Authorization"] = $"Bearer {key}" },
                        soPrefixosOpenAi: false);
                    if (daApi.Count > 0) Adicionar(daApi, "api.x.ai");
                }
                if (modelos.Count == 0) AdicionarDoCatalogo("grok");
                break;
            }

            case "kimi":
            {
                string? key = amb.LerEnv("KIMI_API_KEY")?.Trim();
                if (string.IsNullOrEmpty(key)) key = amb.LerEnv("MOONSHOT_API_KEY")?.Trim();
                if (!string.IsNullOrEmpty(key))
                {
                    var daApi = ConsultarModelosOpenAiCompat(
                        amb, "https://api.moonshot.ai/v1/models",
                        new Dictionary<string, string> { ["Authorization"] = $"Bearer {key}" },
                        soPrefixosOpenAi: false);
                    if (daApi.Count > 0) Adicionar(daApi, "api.moonshot.ai");
                }
                if (modelos.Count == 0) AdicionarDoCatalogo("kimi");
                break;
            }

            case "cline":
                AdicionarDoCatalogo("cline");
                break;
        }

        string? origemFinal = origens.Count > 0 ? string.Join(" + ", origens) : null;
        return (modelos, origemFinal);
    }

    internal static Dictionary<string, List<string>>? ObterCatalogoModelsDev(
        AmbienteAssinaturas amb,
        string? arquivoCache,
        bool forcarAtualizacao)
    {
        // 1) Tenta cache local em disco (< 6h) se não forçado.
        if (!forcarAtualizacao && !string.IsNullOrWhiteSpace(arquivoCache) && File.Exists(arquivoCache))
        {
            try
            {
                var idade = DateTime.UtcNow - File.GetLastWriteTimeUtc(arquivoCache);
                if (idade < ValidadeCacheCatalogo)
                {
                    using var doc = JsonDocument.Parse(File.ReadAllText(arquivoCache, Encoding.UTF8));
                    if (doc.RootElement.TryGetProperty("provedores", out var provs) && provs.ValueKind == JsonValueKind.Object)
                    {
                        var doCache = new Dictionary<string, List<string>>(StringComparer.OrdinalIgnoreCase);
                        foreach (var p in provs.EnumerateObject())
                        {
                            if (p.Value.ValueKind != JsonValueKind.Array) continue;
                            doCache[p.Name] = [.. p.Value.EnumerateArray().Where(v => v.ValueKind == JsonValueKind.String).Select(v => v.GetString()!)];
                        }
                        if (doCache.Count > 0) return doCache;
                    }
                }
            }
            catch (Exception e) when (e is IOException or JsonException or UnauthorizedAccessException) { }
        }

        // 2) Baixa o catálogo aberto mais recente de https://models.dev/api.json.
        string? json = amb.ConsultarHttp?.Invoke("https://models.dev/api.json", null);
        var processado = string.IsNullOrWhiteSpace(json) ? null : ParseCatalogoModelsDev(json);
        if (processado is null || processado.Count == 0)
        {
            // Se falhou offline, ainda tenta ler cache antigo se existir.
            if (!string.IsNullOrWhiteSpace(arquivoCache) && File.Exists(arquivoCache))
            {
                try
                {
                    using var doc = JsonDocument.Parse(File.ReadAllText(arquivoCache, Encoding.UTF8));
                    if (doc.RootElement.TryGetProperty("provedores", out var provs) && provs.ValueKind == JsonValueKind.Object)
                    {
                        var antigo = new Dictionary<string, List<string>>(StringComparer.OrdinalIgnoreCase);
                        foreach (var p in provs.EnumerateObject())
                        {
                            if (p.Value.ValueKind != JsonValueKind.Array) continue;
                            antigo[p.Name] = [.. p.Value.EnumerateArray().Where(v => v.ValueKind == JsonValueKind.String).Select(v => v.GetString()!)];
                        }
                        if (antigo.Count > 0) return antigo;
                    }
                }
                catch (Exception e) when (e is IOException or JsonException or UnauthorizedAccessException) { }
            }
            return null;
        }

        // 3) Grava cache compacto em disco.
        if (!string.IsNullOrWhiteSpace(arquivoCache))
        {
            try
            {
                Directory.CreateDirectory(Path.GetDirectoryName(arquivoCache)!);
                var payload = new { atualizadoEm = DateTimeOffset.UtcNow, provedores = processado };
                File.WriteAllText(arquivoCache, JsonSerializer.Serialize(payload), Encoding.UTF8);
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
        }

        return processado;
    }

    internal static Dictionary<string, List<string>>? ParseCatalogoModelsDev(string json)
    {
        try
        {
            using var doc = JsonDocument.Parse(json);
            var root = doc.RootElement;
            if (root.ValueKind != JsonValueKind.Object) return null;

            // Suporta tanto formato raiz ({ "anthropic": { "models": ... } }) quanto { "providers": { ... } }.
            if (root.TryGetProperty("providers", out var wrapped) && wrapped.ValueKind == JsonValueKind.Object)
                root = wrapped;

            List<string> ExtrairTop(params string[] chavesProv)
            {
                var itens = new List<(string Id, string Data)>();
                foreach (var chave in chavesProv)
                {
                    if (!root.TryGetProperty(chave, out var provObj) || provObj.ValueKind != JsonValueKind.Object) continue;
                    if (!provObj.TryGetProperty("models", out var modelsObj) || modelsObj.ValueKind != JsonValueKind.Object) continue;

                    foreach (var prop in modelsObj.EnumerateObject())
                    {
                        var m = prop.Value;
                        if (m.ValueKind != JsonValueKind.Object) continue;
                        string id = TextoJson(m, "id") ?? prop.Name;
                        if (string.IsNullOrWhiteSpace(id) || RegexModeloIgnorado.IsMatch(id)) continue;

                        string? status = TextoJson(m, "status");
                        if (string.Equals(status, "deprecated", StringComparison.OrdinalIgnoreCase) ||
                            string.Equals(status, "retired", StringComparison.OrdinalIgnoreCase))
                            continue;

                        string data = TextoJson(m, "release_date") ?? TextoJson(m, "last_updated") ?? "0000-00-00";
                        itens.Add((id, data));
                    }
                }

                return [.. itens
                    .GroupBy(x => x.Id, StringComparer.OrdinalIgnoreCase)
                    .Select(g => g.OrderByDescending(x => x.Data, StringComparer.Ordinal).First())
                    .OrderByDescending(x => x.Data, StringComparer.Ordinal)
                    .ThenByDescending(x => x.Id, StringComparer.OrdinalIgnoreCase)
                    .Take(15)
                    .Select(x => x.Id)];
            }

            var claude = ExtrairTop("anthropic");
            var codex = ExtrairTop("openai");
            var gemini = ExtrairTop("google");
            var grok = ExtrairTop("xai");
            var kimi = ExtrairTop("moonshotai", "moonshot");

            var mapa = new Dictionary<string, List<string>>(StringComparer.OrdinalIgnoreCase);
            if (claude.Count > 0) mapa["claude"] = claude;
            if (codex.Count > 0) mapa["codex"] = codex;
            if (gemini.Count > 0) { mapa["gemini"] = gemini; mapa["antigravity"] = gemini; }
            if (grok.Count > 0) mapa["grok"] = grok;
            if (kimi.Count > 0) mapa["kimi"] = kimi;

            var openCode = new List<string>();
            openCode.AddRange(claude.Take(5).Select(m => $"anthropic/{m}"));
            openCode.AddRange(codex.Take(5).Select(m => $"openai/{m}"));
            openCode.AddRange(gemini.Take(5).Select(m => $"google/{m}"));
            if (openCode.Count > 0) mapa["opencode"] = openCode;

            var multi = claude.Take(5).Concat(codex.Take(5)).Concat(gemini.Take(5)).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
            if (multi.Count > 0)
            {
                mapa["cursor"] = multi;
                mapa["cline"] = multi;
            }

            return mapa;
        }
        catch (JsonException)
        {
            return null;
        }
    }

    static List<string> LerModelsCacheCodex(AmbienteAssinaturas amb, string codexHome)
    {
        var itens = new List<(string Slug, int Priority, int Ordem)>();
        var vistos = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        int ordem = 0;

        void ProcessarJson(string? json)
        {
            if (string.IsNullOrWhiteSpace(json)) return;
            try
            {
                using var doc = JsonDocument.Parse(json);
                var root = doc.RootElement;
                JsonElement arr = default;
                if (root.ValueKind == JsonValueKind.Array) arr = root;
                else if (root.ValueKind == JsonValueKind.Object && root.TryGetProperty("models", out var m) && m.ValueKind == JsonValueKind.Array) arr = m;
                else return;

                foreach (var item in arr.EnumerateArray())
                {
                    if (item.ValueKind != JsonValueKind.Object) continue;
                    string? vis = TextoJson(item, "visibility");
                    // Aceita somente "list" ou quando o campo visibility está ausente; ignora "hide"/internos.
                    if (!string.IsNullOrWhiteSpace(vis) && !string.Equals(vis, "list", StringComparison.OrdinalIgnoreCase)) continue;
                    string? slug = TextoJson(item, "slug") ?? TextoJson(item, "id");
                    if (string.IsNullOrWhiteSpace(slug) || !vistos.Add(slug)) continue;
                    int priority = item.TryGetProperty("priority", out var pr) && pr.ValueKind == JsonValueKind.Number && pr.TryGetInt32(out var pVal)
                        ? pVal
                        : int.MaxValue;
                    itens.Add((slug, priority, ordem++));
                }
            }
            catch (JsonException) { }
        }

        string arqUnico = Path.Combine(codexHome, "models_cache.json");
        if (amb.ExisteArquivo(arqUnico)) ProcessarJson(amb.LerTexto(arqUnico));

        string pastaCache = Path.Combine(codexHome, "models_cache");
        try
        {
            if (Directory.Exists(pastaCache))
            {
                foreach (var f in Directory.GetFiles(pastaCache, "*.json", SearchOption.AllDirectories))
                    ProcessarJson(amb.LerTexto(f));
            }
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }

        return [.. itens
            .OrderBy(x => x.Priority)
            .ThenBy(x => x.Ordem)
            .Select(x => x.Slug)];
    }

    static List<string> ConsultarModelosAnthropic(AmbienteAssinaturas amb, string apiKey)
    {
        string? json = amb.ConsultarHttp?.Invoke(
            "https://api.anthropic.com/v1/models",
            new Dictionary<string, string>
            {
                ["x-api-key"] = apiKey,
                ["anthropic-version"] = "2023-06-01",
            });
        if (string.IsNullOrWhiteSpace(json)) return [];
        try
        {
            using var doc = JsonDocument.Parse(json);
            if (!doc.RootElement.TryGetProperty("data", out var data) || data.ValueKind != JsonValueKind.Array) return [];
            return [.. data.EnumerateArray()
                .Where(x => x.ValueKind == JsonValueKind.Object)
                .Select(x => TextoJson(x, "id"))
                .Where(id => !string.IsNullOrWhiteSpace(id) && !RegexModeloIgnorado.IsMatch(id!))
                .Select(id => id!)
                .Take(LimiteModelosPorProvedor)];
        }
        catch (JsonException) { return []; }
    }

    static List<string> ConsultarModelosOpenAiCompat(
        AmbienteAssinaturas amb,
        string url,
        IReadOnlyDictionary<string, string> headers,
        bool soPrefixosOpenAi)
    {
        string? json = amb.ConsultarHttp?.Invoke(url, headers);
        if (string.IsNullOrWhiteSpace(json)) return [];
        try
        {
            using var doc = JsonDocument.Parse(json);
            if (!doc.RootElement.TryGetProperty("data", out var data) || data.ValueKind != JsonValueKind.Array) return [];
            var itens = new List<(string Id, long Created)>();
            foreach (var x in data.EnumerateArray())
            {
                if (x.ValueKind != JsonValueKind.Object) continue;
                string? id = TextoJson(x, "id");
                if (string.IsNullOrWhiteSpace(id) || RegexModeloIgnorado.IsMatch(id)) continue;
                if (soPrefixosOpenAi && !Regex.IsMatch(id, @"^(gpt-|o[134](-|$)|codex)", RegexOptions.IgnoreCase)) continue;
                long created = x.TryGetProperty("created", out var c) && c.ValueKind == JsonValueKind.Number && c.TryGetInt64(out var n) ? n : 0;
                itens.Add((id, created));
            }
            return [.. itens
                .OrderByDescending(i => i.Created)
                .ThenByDescending(i => i.Id, StringComparer.OrdinalIgnoreCase)
                .Select(i => i.Id)
                .Distinct(StringComparer.OrdinalIgnoreCase)
                .Take(LimiteModelosPorProvedor)];
        }
        catch (JsonException) { return []; }
    }

    static List<string> ConsultarModelosGemini(AmbienteAssinaturas amb, string apiKey)
    {
        string? json = amb.ConsultarHttp?.Invoke(
            "https://generativelanguage.googleapis.com/v1beta/models",
            new Dictionary<string, string> { ["x-goog-api-key"] = apiKey });
        if (string.IsNullOrWhiteSpace(json)) return [];
        try
        {
            using var doc = JsonDocument.Parse(json);
            if (!doc.RootElement.TryGetProperty("models", out var models) || models.ValueKind != JsonValueKind.Array) return [];
            var lista = new List<string>();
            foreach (var x in models.EnumerateArray())
            {
                if (x.ValueKind != JsonValueKind.Object) continue;
                string? nome = TextoJson(x, "name");
                if (string.IsNullOrWhiteSpace(nome)) continue;
                if (nome.StartsWith("models/", StringComparison.OrdinalIgnoreCase)) nome = nome[7..];
                if (!nome.Contains("gemini-", StringComparison.OrdinalIgnoreCase) || RegexModeloIgnorado.IsMatch(nome)) continue;
                if (x.TryGetProperty("supportedGenerationMethods", out var metodos) && metodos.ValueKind == JsonValueKind.Array)
                {
                    bool suporta = metodos.EnumerateArray().Any(m => string.Equals(m.GetString(), "generateContent", StringComparison.OrdinalIgnoreCase));
                    if (!suporta) continue;
                }
                lista.Add(nome);
            }
            return [.. lista.Distinct(StringComparer.OrdinalIgnoreCase).OrderByDescending(m => m, StringComparer.OrdinalIgnoreCase).Take(LimiteModelosPorProvedor)];
        }
        catch (JsonException) { return []; }
    }

    static List<string> ListarModelosViaCli(AmbienteAssinaturas amb, string cli, string[] args, bool exigirBarra = false)
    {
        var res = amb.RodarCli(cli, args);
        if (res is null || res.CodigoSaida != 0 || string.IsNullOrWhiteSpace(res.Saida)) return [];
        string limpo = RegexAnsi.Replace(res.Saida, "").Trim();
        if (limpo.Length == 0) return [];

        if (limpo.StartsWith('[') || limpo.StartsWith('{'))
        {
            try
            {
                using var doc = JsonDocument.Parse(limpo);
                var doJson = ExtrairModelosJsonGenerico(doc.RootElement);
                if (doJson.Count > 0) return doJson;
            }
            catch (JsonException) { }
        }

        var achados = new List<string>();
        var vistos = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var raw in limpo.Split('\n'))
        {
            string l = raw.Trim();
            if (l.Length == 0 || l.StartsWith('#') || l.StartsWith('-') && l.All(c => c is '-' or ' ' or '+')) continue;
            if (Regex.IsMatch(l, @"^(available|models?|usage|error|warning|name|id|model\s+id)\b[:\s]*$", RegexOptions.IgnoreCase)) continue;
            l = l.TrimStart('•', '*', '>', '✓', '✔', ' ', '\t');
            var m = Regex.Match(l, @"^([a-zA-Z0-9][a-zA-Z0-9._:/-]*)");
            if (!m.Success) continue;
            string token = m.Groups[1].Value.TrimEnd(':', ',');
            if (exigirBarra && !token.Contains('/')) continue;
            if (token.Length < 3 || token.EndsWith('.')) continue;
            if (Regex.IsMatch(token, @"^(id|name|model|models|provider|status|default|available|tip|note)$", RegexOptions.IgnoreCase)) continue;
            if (vistos.Add(token)) achados.Add(token);
            if (achados.Count >= LimiteModelosPorProvedor) break;
        }
        return achados;
    }

    static List<string> ExtrairModelosJsonGenerico(JsonElement el)
    {
        var lista = new List<string>();
        JsonElement arr = default;
        if (el.ValueKind == JsonValueKind.Array) arr = el;
        else if (el.ValueKind == JsonValueKind.Object)
        {
            if (el.TryGetProperty("models", out var m) && m.ValueKind == JsonValueKind.Array) arr = m;
            else if (el.TryGetProperty("data", out var d) && d.ValueKind == JsonValueKind.Array) arr = d;
            else return lista;
        }
        else return lista;

        foreach (var item in arr.EnumerateArray())
        {
            string? val = item.ValueKind switch
            {
                JsonValueKind.String => item.GetString(),
                JsonValueKind.Object => TextoJson(item, "id") ?? TextoJson(item, "slug") ?? TextoJson(item, "name"),
                _ => null,
            };
            if (!string.IsNullOrWhiteSpace(val)) lista.Add(val);
            if (lista.Count >= LimiteModelosPorProvedor) break;
        }
        return lista;
    }

    static string? LerModeloConfigToml(AmbienteAssinaturas amb, string caminho)
    {
        if (!amb.ExisteArquivo(caminho)) return null;
        string? conteudo = amb.LerTexto(caminho);
        if (string.IsNullOrWhiteSpace(conteudo)) return null;
        foreach (var bruta in conteudo.Split('\n'))
        {
            string linha = bruta.Trim();
            if (linha.Length == 0 || linha.StartsWith('#')) continue;
            if (linha.StartsWith('[')) break;
            var m = Regex.Match(linha, @"^model\s*=\s*[""']([^""']+)[""']", RegexOptions.IgnoreCase);
            if (m.Success) return m.Groups[1].Value.Trim();
        }
        return null;
    }

    static string? LerCampoJson(AmbienteAssinaturas amb, string caminho, string prop)
    {
        if (!amb.ExisteArquivo(caminho)) return null;
        string? conteudo = amb.LerTexto(caminho);
        if (string.IsNullOrWhiteSpace(conteudo)) return null;
        try
        {
            using var doc = JsonDocument.Parse(conteudo);
            return doc.RootElement.ValueKind == JsonValueKind.Object ? TextoJson(doc.RootElement, prop) : null;
        }
        catch (JsonException) { return null; }
    }

    static string? LerModeloSettingsGemini(AmbienteAssinaturas amb, string caminho)
    {
        if (!amb.ExisteArquivo(caminho)) return null;
        string? conteudo = amb.LerTexto(caminho);
        if (string.IsNullOrWhiteSpace(conteudo)) return null;
        try
        {
            using var doc = JsonDocument.Parse(conteudo);
            var root = doc.RootElement;
            if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("model", out var m)) return null;
            return m.ValueKind switch
            {
                JsonValueKind.String => m.GetString(),
                JsonValueKind.Object => TextoJson(m, "name"),
                _ => null,
            };
        }
        catch (JsonException) { return null; }
    }

    // ---------- 1. Claude Code

    public static AssinaturaIA DetectarClaude(AmbienteAssinaturas amb)
    {
        const string cmdLogin = "claude auth login --claudeai";
        string? cli = AcharClaude(amb);
        bool instalado = cli is not null;

        string configDirEnv = amb.LerEnv("CLAUDE_CONFIG_DIR")?.Trim() ?? "";
        string configDir = configDirEnv.Length > 0 ? configDirEnv : Path.Combine(amb.Home, ".claude");
        string? apiKey = amb.LerEnv("ANTHROPIC_API_KEY")?.Trim();
        string? oauthEnv = amb.LerEnv("CLAUDE_CODE_OAUTH_TOKEN")?.Trim();

        if (!string.IsNullOrEmpty(apiKey))
        {
            return new("claude", "Claude Code", instalado ? EstadoAssinatura.Pronto : EstadoAssinatura.NaoInstalado, instalado, true, cli,
                "api_key", "Chave de API", null, "ANTHROPIC_API_KEY", false,
                instalado ? "Conectado via chave de API (ANTHROPIC_API_KEY)." : "Chave de API (ANTHROPIC_API_KEY) encontrada, mas a CLI claude não está instalada.",
                cmdLogin, []);
        }

        if (!string.IsNullOrEmpty(oauthEnv))
        {
            return new("claude", "Claude Code", instalado ? EstadoAssinatura.Pronto : EstadoAssinatura.NaoInstalado, instalado, true, cli,
                "oauth_token", "Token OAuth", null, "CLAUDE_CODE_OAUTH_TOKEN", false,
                instalado ? "Conectado via CLAUDE_CODE_OAUTH_TOKEN." : "Token OAuth (CLAUDE_CODE_OAUTH_TOKEN) encontrado, mas a CLI claude não está instalada.",
                cmdLogin, []);
        }

        AssinaturaIA? local = LerCredencialClaudeLocal(amb, configDir, configDirEnv, cli, instalado, cmdLogin);
        if (local is { Conectado: true, Plano: not null })
            return local;

        if (cli is not null)
        {
            var status = ConsultarStatusClaude(amb, cli, local);
            if (status is not null) return status;
        }

        if (local is not null) return local;

        return instalado
            ? new("claude", "Claude Code", EstadoAssinatura.SemLogin, true, false, cli,
                null, null, null, null, false,
                "CLI encontrada, mas nenhuma assinatura conectada.", cmdLogin, [])
            : new("claude", "Claude Code", EstadoAssinatura.NaoInstalado, false, false, null,
                null, null, null, null, false,
                "CLI claude não encontrada neste computador.", cmdLogin, []);
    }

    static AssinaturaIA? LerCredencialClaudeLocal(
        AmbienteAssinaturas amb,
        string configDir,
        string configDirEnv,
        string? cli,
        bool instalado,
        string cmdLogin)
    {
        var candidatos = new List<(string Origem, string? Json)>();

        var alvosCofre = new List<string> { "Claude Code-credentials" };
        foreach (var caminho in new[] { configDir, configDirEnv }.Where(c => c.Length > 0).Distinct(StringComparer.Ordinal))
        {
            alvosCofre.Add($"Claude Code-credentials-{HashCurto(caminho)}");
            string semBarra = caminho.TrimEnd('\\', '/');
            if (semBarra != caminho && semBarra.Length > 0)
                alvosCofre.Add($"Claude Code-credentials-{HashCurto(semBarra)}");
        }

        var entradasCofre = amb.LerCofreWindows("Claude Code-credentials*");
        if (entradasCofre.Count > 0)
        {
            var ordenadas = configDirEnv.Length > 0
                ? entradasCofre.OrderByDescending(e => alvosCofre.IndexOf(e.Alvo) > 0 ? 2 : alvosCofre.Contains(e.Alvo, StringComparer.OrdinalIgnoreCase) ? 1 : 0)
                : entradasCofre.OrderByDescending(e => string.Equals(e.Alvo, "Claude Code-credentials", StringComparison.OrdinalIgnoreCase) ? 2 : alvosCofre.Contains(e.Alvo, StringComparer.OrdinalIgnoreCase) ? 1 : 0);

            foreach (var entrada in ordenadas)
            {
                if (!alvosCofre.Contains(entrada.Alvo, StringComparer.OrdinalIgnoreCase)) continue;
                candidatos.Add(("Windows Credential Manager", entrada.Texto));
            }
        }

        string arquivoCred = Path.Combine(configDir, ".credentials.json");
        if (amb.ExisteArquivo(arquivoCred))
            candidatos.Add((arquivoCred, amb.LerTexto(arquivoCred)));

        AssinaturaIA? expiradoEncontrado = null;
        foreach (var (origem, json) in candidatos)
        {
            if (string.IsNullOrWhiteSpace(json)) continue;
            var avaliado = AvaliarJsonClaude(json, origem, amb.AgoraMs(), cli, instalado, cmdLogin);
            if (avaliado is null) continue;
            if (avaliado.Conectado) return avaliado;
            expiradoEncontrado ??= avaliado;
        }
        return expiradoEncontrado;
    }

    static AssinaturaIA? AvaliarJsonClaude(string json, string origem, long agoraMs, string? cli, bool instalado, string cmdLogin)
    {
        try
        {
            using var doc = JsonDocument.Parse(json);
            var root = doc.RootElement;
            if (root.ValueKind != JsonValueKind.Object) return null;
            if (!root.TryGetProperty("claudeAiOauth", out var oauth) || oauth.ValueKind != JsonValueKind.Object) return null;

            string? accessToken = TextoJson(oauth, "accessToken");
            string? refreshToken = TextoJson(oauth, "refreshToken");
            bool temAccess = !string.IsNullOrWhiteSpace(accessToken);
            bool temRefresh = !string.IsNullOrWhiteSpace(refreshToken);
            if (!temAccess && !temRefresh) return null;

            long? expiresAtMs = LerTimestampMs(oauth, "expiresAt");
            bool expirado = expiresAtMs is long exp && exp <= agoraMs;

            string? subType = TextoJson(oauth, "subscriptionType");
            string? tier = TextoJson(oauth, "rateLimitTier");
            string? plano = FormatarPlanoClaude(subType, tier);

            if (expirado && !temRefresh)
            {
                return new("claude", "Claude Code", instalado ? EstadoAssinatura.SemLogin : EstadoAssinatura.NaoInstalado, instalado, false, cli,
                    "claude.ai", plano, null, origem, true,
                    instalado ? "Sessão do Claude expirada. Faça login novamente." : "Sessão do Claude expirada e CLI claude não está instalada.",
                    cmdLogin, []);
            }

            string resumo = !instalado
                ? $"Assinatura {plano ?? "Claude"} encontrada ({NomeOrigemCurto(origem)}), mas a CLI claude não está instalada."
                : plano is not null
                    ? $"Assinatura {plano} detectada ({NomeOrigemCurto(origem)})."
                    : $"Login Claude detectado ({NomeOrigemCurto(origem)}).";
            if (instalado && expirado && temRefresh) resumo += " Token será renovado automaticamente.";

            return new("claude", "Claude Code", instalado ? EstadoAssinatura.Pronto : EstadoAssinatura.NaoInstalado, instalado, true, cli,
                "claude.ai", plano, null, origem, false, resumo, cmdLogin, []);
        }
        catch (JsonException)
        {
            return null;
        }
    }

    static AssinaturaIA? ConsultarStatusClaude(AmbienteAssinaturas amb, string cli, AssinaturaIA? local)
    {
        const string cmdLogin = "claude auth login --claudeai";
        var res = amb.RodarCli(cli, ["auth", "status"]);
        if (res is null || string.IsNullOrWhiteSpace(res.Saida)) return null;

        try
        {
            string? json = ExtrairObjetoJson(res.Saida);
            if (json is null) return null;
            using var doc = JsonDocument.Parse(json);
            var root = doc.RootElement;
            if (root.ValueKind != JsonValueKind.Object) return null;

            bool logado = root.TryGetProperty("loggedIn", out var li) && li.ValueKind == JsonValueKind.True;
            string? metodo = TextoJson(root, "authMethod");
            string? email = TextoJson(root, "email");
            string? org = TextoJson(root, "orgName");
            string? subType = TextoJson(root, "subscriptionType");
            string? conta = !string.IsNullOrWhiteSpace(email) ? email : org;
            string? plano = FormatarPlanoClaude(subType, null) ?? local?.Plano;

            if (!logado && string.Equals(metodo, "none", StringComparison.OrdinalIgnoreCase))
            {
                return new("claude", "Claude Code", EstadoAssinatura.SemLogin, true, false, cli,
                    null, null, null, "claude auth status", local?.Expirado ?? false,
                    local?.Expirado == true ? "Sessão do Claude expirada. Faça login novamente." : "Nenhuma assinatura conectada.",
                    cmdLogin, []);
            }

            if (logado)
            {
                plano ??= metodo switch
                {
                    "api_key" or "api_key_helper" => "Chave de API",
                    "oauth_token" => "Token OAuth",
                    "third_party" => "Provedor externo",
                    _ => "Claude.ai",
                };
                string origem = local?.Origem ?? "claude auth status";
                string resumo = conta is not null
                    ? $"{plano} conectado ({conta})."
                    : $"{plano} conectado via {NomeOrigemCurto(origem)}.";
                return new("claude", "Claude Code", EstadoAssinatura.Pronto, true, true, cli,
                    metodo ?? local?.Metodo ?? "claude.ai", plano, conta, origem, false, resumo, cmdLogin, []);
            }
        }
        catch (JsonException) { }

        return null;
    }

    static string? FormatarPlanoClaude(string? subscriptionType, string? rateLimitTier)
    {
        if (!string.IsNullOrWhiteSpace(rateLimitTier))
        {
            if (rateLimitTier.Contains("max_20x", StringComparison.OrdinalIgnoreCase)) return "Claude Max 20x";
            if (rateLimitTier.Contains("max_5x", StringComparison.OrdinalIgnoreCase)) return "Claude Max 5x";
        }

        return subscriptionType?.Trim().ToLowerInvariant() switch
        {
            "pro" => "Claude Pro",
            "max" => "Claude Max",
            "team" => "Claude Team",
            "enterprise" => "Claude Enterprise",
            "free" => "Claude Free",
            { Length: > 0 } outro => $"Claude {char.ToUpperInvariant(outro[0])}{outro[1..]}",
            _ => null,
        };
    }

    // ---------- 2. Codex

    public static AssinaturaIA DetectarCodex(AmbienteAssinaturas amb)
    {
        const string cmdLogin = "codex login";
        string? cli = AcharCodex(amb);
        bool instalado = cli is not null;

        string codexHomeEnv = amb.LerEnv("CODEX_HOME")?.Trim() ?? "";
        string codexHome = codexHomeEnv.Length > 0 ? codexHomeEnv : Path.Combine(amb.Home, ".codex");
        string modoStore = LerModoStoreCodex(amb, codexHome);

        AssinaturaIA? local = modoStore == "ephemeral"
            ? null
            : LerCredencialCodexLocal(amb, codexHome, modoStore, cli, instalado, cmdLogin);
        if (local is { Conectado: true })
            return local;

        string? apiKey = amb.LerEnv("OPENAI_API_KEY")?.Trim();
        if (!string.IsNullOrEmpty(apiKey))
        {
            return new("codex", "Codex", instalado ? EstadoAssinatura.Pronto : EstadoAssinatura.NaoInstalado, instalado, true, cli,
                "api_key", "Chave de API", null, "OPENAI_API_KEY", false,
                instalado ? "Conectado via chave de API (OPENAI_API_KEY)." : "Chave de API (OPENAI_API_KEY) encontrada, mas a CLI codex não está instalada.",
                cmdLogin, []);
        }

        if (cli is not null)
        {
            var status = ConsultarStatusCodex(amb, cli, local);
            if (status is not null) return status;
        }

        if (local is not null) return local;

        return instalado
            ? new("codex", "Codex", EstadoAssinatura.SemLogin, true, false, cli,
                null, null, null, null, false,
                "CLI encontrada, mas nenhuma assinatura conectada.", cmdLogin, [])
            : new("codex", "Codex", EstadoAssinatura.NaoInstalado, false, false, null,
                null, null, null, null, false,
                "CLI codex não encontrada neste computador.", cmdLogin, []);
    }

    static string LerModoStoreCodex(AmbienteAssinaturas amb, string codexHome)
    {
        string configToml = Path.Combine(codexHome, "config.toml");
        if (!amb.ExisteArquivo(configToml)) return "file";
        string? conteudo = amb.LerTexto(configToml);
        if (string.IsNullOrWhiteSpace(conteudo)) return "file";

        foreach (var bruta in conteudo.Split('\n'))
        {
            string linha = bruta.Trim();
            if (linha.Length == 0 || linha.StartsWith('#')) continue;
            if (linha.StartsWith('[')) break;
            var m = Regex.Match(linha, @"^cli_auth_credentials_store\s*=\s*[""']?(file|keyring|auto|ephemeral)[""']?", RegexOptions.IgnoreCase);
            if (m.Success) return m.Groups[1].Value.ToLowerInvariant();
        }
        return "file";
    }

    static AssinaturaIA? LerCredencialCodexLocal(
        AmbienteAssinaturas amb,
        string codexHome,
        string modoStore,
        string? cli,
        bool instalado,
        string cmdLogin)
    {
        var candidatos = new List<(string Origem, string? Json)>();
        string authJson = Path.Combine(codexHome, "auth.json");

        void AdicionarArquivo()
        {
            if (amb.ExisteArquivo(authJson))
                candidatos.Add((authJson, amb.LerTexto(authJson)));
        }

        void AdicionarCofre()
        {
            foreach (var entrada in amb.LerCofreWindows("*Codex Auth"))
                candidatos.Add(("Windows Credential Manager", entrada.Texto));
        }

        if (modoStore is "keyring" or "auto")
        {
            AdicionarCofre();
            AdicionarArquivo();
        }
        else
        {
            AdicionarArquivo();
            AdicionarCofre();
        }

        AssinaturaIA? expiradoEncontrado = null;
        foreach (var (origem, json) in candidatos)
        {
            if (string.IsNullOrWhiteSpace(json)) continue;
            var avaliado = AvaliarJsonCodex(json, origem, amb.AgoraMs(), cli, instalado, cmdLogin);
            if (avaliado is null) continue;
            if (avaliado.Conectado) return avaliado;
            expiradoEncontrado ??= avaliado;
        }
        return expiradoEncontrado;
    }

    static AssinaturaIA? AvaliarJsonCodex(string json, string origem, long agoraMs, string? cli, bool instalado, string cmdLogin)
    {
        try
        {
            using var doc = JsonDocument.Parse(json);
            var root = doc.RootElement;
            if (root.ValueKind != JsonValueKind.Object) return null;

            string? authMode = TextoJson(root, "auth_mode");
            string? openaiKey = TextoJson(root, "OPENAI_API_KEY");

            if (root.TryGetProperty("tokens", out var tokens) && tokens.ValueKind == JsonValueKind.Object)
            {
                string? accessToken = TextoJson(tokens, "access_token");
                string? refreshToken = TextoJson(tokens, "refresh_token");
                string? idToken = TextoJson(tokens, "id_token");
                bool temAccess = !string.IsNullOrWhiteSpace(accessToken);
                bool temRefresh = !string.IsNullOrWhiteSpace(refreshToken);

                if (temAccess || temRefresh || !string.IsNullOrWhiteSpace(idToken))
                {
                    var claimsId = DecodificarPayloadJwt(idToken);
                    var claimsAccess = DecodificarPayloadJwt(accessToken);

                    long? expMs = claimsAccess.ExpMs ?? claimsId.ExpMs;
                    bool expirado = expMs is long exp && exp <= agoraMs;

                    string? plano = FormatarPlanoCodex(claimsId.PlanType ?? claimsAccess.PlanType);
                    string? conta = claimsId.Email ?? claimsAccess.Email;

                    if (expirado && !temRefresh)
                    {
                        return new("codex", "Codex", instalado ? EstadoAssinatura.SemLogin : EstadoAssinatura.NaoInstalado, instalado, false, cli,
                            authMode ?? "chatgpt", plano, conta, origem, true,
                            instalado ? "Sessão do Codex expirada. Faça login novamente." : "Sessão do Codex expirada e CLI codex não está instalada.",
                            cmdLogin, []);
                    }

                    string labelPlano = plano ?? "ChatGPT";
                    string resumo = !instalado
                        ? $"Assinatura {labelPlano} encontrada ({conta ?? NomeOrigemCurto(origem)}), mas a CLI codex não está instalada."
                        : conta is not null
                            ? $"Assinatura {labelPlano} detectada ({conta})."
                            : $"Assinatura {labelPlano} detectada ({NomeOrigemCurto(origem)}).";
                    if (instalado && expirado && temRefresh) resumo += " Token será renovado automaticamente.";

                    return new("codex", "Codex", instalado ? EstadoAssinatura.Pronto : EstadoAssinatura.NaoInstalado, instalado, true, cli,
                        authMode ?? "chatgpt", labelPlano, conta, origem, false, resumo, cmdLogin, []);
                }
            }

            if (!string.IsNullOrWhiteSpace(openaiKey))
            {
                return new("codex", "Codex", instalado ? EstadoAssinatura.Pronto : EstadoAssinatura.NaoInstalado, instalado, true, cli,
                    "api_key", "Chave de API", null, origem, false,
                    instalado ? $"Conectado via chave de API ({NomeOrigemCurto(origem)})." : $"Chave de API encontrada ({NomeOrigemCurto(origem)}), mas a CLI codex não está instalada.",
                    cmdLogin, []);
            }

            return null;
        }
        catch (JsonException)
        {
            return null;
        }
    }

    static AssinaturaIA? ConsultarStatusCodex(AmbienteAssinaturas amb, string cli, AssinaturaIA? local)
    {
        const string cmdLogin = "codex login";
        var res = amb.RodarCli(cli, ["login", "status"]);
        if (res is null) return null;

        string texto = $"{res.Saida}\n{res.Erro}".Trim();
        if (res.CodigoSaida == 0 && Regex.IsMatch(texto, @"logged\s+in", RegexOptions.IgnoreCase))
        {
            bool apiKey = Regex.IsMatch(texto, @"api\s*key", RegexOptions.IgnoreCase);
            string metodo = apiKey ? "api_key" : "chatgpt";
            string plano = apiKey ? "Chave de API" : local?.Plano ?? "ChatGPT";
            return new("codex", "Codex", EstadoAssinatura.Pronto, true, true, cli,
                metodo, plano, local?.Conta, "codex login status", false,
                $"{plano} conectado via codex login status.", cmdLogin, []);
        }

        if (Regex.IsMatch(texto, @"not\s+logged\s+in", RegexOptions.IgnoreCase))
        {
            return new("codex", "Codex", EstadoAssinatura.SemLogin, true, false, cli,
                null, null, null, "codex login status", local?.Expirado ?? false,
                local?.Expirado == true ? "Sessão do Codex expirada. Faça login novamente." : "Nenhuma assinatura conectada.",
                cmdLogin, []);
        }

        return null;
    }

    static string? FormatarPlanoCodex(string? planType) => planType?.Trim().ToLowerInvariant() switch
    {
        "free" => "ChatGPT Free",
        "plus" => "ChatGPT Plus",
        "pro" => "ChatGPT Pro",
        "team" => "ChatGPT Team",
        "business" => "ChatGPT Business",
        "enterprise" => "ChatGPT Enterprise",
        "edu" => "ChatGPT Edu",
        { Length: > 0 } outro => $"ChatGPT {char.ToUpperInvariant(outro[0])}{outro[1..]}",
        _ => null,
    };

    // ---------- 3. Antigravity (agy)

    public static AssinaturaIA DetectarAntigravity(AmbienteAssinaturas amb)
    {
        const string cmdLogin = "agy login";
        string? cli = AcharAntigravity(amb);
        bool instalado = cli is not null;

        string? adc = amb.LerEnv("AGY_ADC_AUTH")?.Trim();
        if (string.Equals(adc, "true", StringComparison.OrdinalIgnoreCase) || adc == "1")
        {
            return new("antigravity", "Antigravity", instalado ? EstadoAssinatura.Pronto : EstadoAssinatura.NaoInstalado, instalado, true, cli,
                "adc", "Google Cloud ADC", null, "AGY_ADC_AUTH", false,
                instalado ? "Conectado via Google Cloud ADC (AGY_ADC_AUTH)." : "AGY_ADC_AUTH ativo, mas a CLI agy não está instalada.",
                cmdLogin, []);
        }

        string? geminiKey = amb.LerEnv("GEMINI_API_KEY")?.Trim();
        if (!string.IsNullOrEmpty(geminiKey))
        {
            return new("antigravity", "Antigravity", instalado ? EstadoAssinatura.Pronto : EstadoAssinatura.NaoInstalado, instalado, true, cli,
                "api_key", "Gemini API Key", null, "GEMINI_API_KEY", false,
                instalado ? "Conectado via GEMINI_API_KEY." : "GEMINI_API_KEY encontrada, mas a CLI agy não está instalada.",
                cmdLogin, []);
        }

        var cofreAgy = amb.LerCofreWindows("*antigravity*").Concat(amb.LerCofreWindows("*agy*")).FirstOrDefault();
        if (cofreAgy is not null)
        {
            return new("antigravity", "Antigravity", instalado ? EstadoAssinatura.Pronto : EstadoAssinatura.NaoInstalado, instalado, true, cli,
                "oauth", "Conta Google", null, "Windows Credential Manager", false,
                instalado ? "Sessão Antigravity detectada (Windows Credential Manager)." : "Sessão Antigravity encontrada, mas a CLI agy não está instalada.",
                cmdLogin, []);
        }

        string? contaGemini = LerContaGoogleGemini(amb);
        string oauthGemini = Path.Combine(amb.Home, ".gemini", "oauth_creds.json");
        if (amb.ExisteArquivo(oauthGemini) && AvaliarOauthGemini(amb.LerTexto(oauthGemini), amb.AgoraMs()) is { Valido: true })
        {
            return new("antigravity", "Antigravity", instalado ? EstadoAssinatura.Pronto : EstadoAssinatura.NaoInstalado, instalado, true, cli,
                "oauth", "Conta Google", contaGemini, oauthGemini, false,
                instalado ? $"Sessão Google detectada ({contaGemini ?? NomeOrigemCurto(oauthGemini)})." : "Sessão Google encontrada, mas a CLI agy não está instalada.",
                cmdLogin, []);
        }

        if (cli is not null)
        {
            var res = amb.RodarCli(cli, ["login", "--status"]);
            if (res is not null)
            {
                string texto = $"{res.Saida}\n{res.Erro}".Trim();
                if (res.CodigoSaida == 0 && !Regex.IsMatch(texto, @"not\s+signed\s+in|not\s+logged\s+in", RegexOptions.IgnoreCase))
                {
                    var mEmail = Regex.Match(texto, @"[\w.+-]+@[\w.-]+\.\w+");
                    string? email = mEmail.Success ? mEmail.Value : contaGemini;
                    return new("antigravity", "Antigravity", EstadoAssinatura.Pronto, true, true, cli,
                        "oauth", "Google AI", email, "agy login --status", false,
                        email is not null ? $"Antigravity conectado ({email})." : "Antigravity conectado via agy login --status.",
                        cmdLogin, []);
                }
                if (res.CodigoSaida != 0 || Regex.IsMatch(texto, @"not\s+signed\s+in|not\s+logged\s+in", RegexOptions.IgnoreCase))
                {
                    return new("antigravity", "Antigravity", EstadoAssinatura.SemLogin, true, false, cli,
                        null, null, null, "agy login --status", false,
                        "CLI encontrada, mas nenhuma conta conectada.", cmdLogin, []);
                }
            }
        }

        return instalado
            ? new("antigravity", "Antigravity", EstadoAssinatura.SemLogin, true, false, cli,
                null, null, null, null, false,
                "CLI agy encontrada, mas nenhuma conta conectada.", cmdLogin, [])
            : new("antigravity", "Antigravity", EstadoAssinatura.NaoInstalado, false, false, null,
                null, null, null, null, false,
                "CLI agy não encontrada neste computador.", cmdLogin, []);
    }

    // ---------- 4. Gemini CLI

    public static AssinaturaIA DetectarGemini(AmbienteAssinaturas amb)
    {
        const string cmdLogin = "gemini";
        string? cli = AcharGemini(amb);
        bool instalado = cli is not null;

        foreach (var varKey in new[] { "GEMINI_API_KEY", "GOOGLE_API_KEY" })
        {
            if (!string.IsNullOrEmpty(amb.LerEnv(varKey)?.Trim()))
            {
                return new("gemini", "Gemini CLI", instalado ? EstadoAssinatura.Pronto : EstadoAssinatura.NaoInstalado, instalado, true, cli,
                    "api_key", "Chave de API", null, varKey, false,
                    instalado ? $"Conectado via {varKey}." : $"{varKey} encontrada, mas a CLI gemini não está instalada.",
                    cmdLogin, []);
            }
        }

        string oauthArq = Path.Combine(amb.Home, ".gemini", "oauth_creds.json");
        string? conta = LerContaGoogleGemini(amb);
        if (amb.ExisteArquivo(oauthArq))
        {
            var info = AvaliarOauthGemini(amb.LerTexto(oauthArq), amb.AgoraMs());
            if (info.Valido)
            {
                return new("gemini", "Gemini CLI", instalado ? EstadoAssinatura.Pronto : EstadoAssinatura.NaoInstalado, instalado, true, cli,
                    "oauth", "Conta Google", conta, oauthArq, false,
                    instalado ? $"Conta Google detectada ({conta ?? NomeOrigemCurto(oauthArq)})." : "Conta Google encontrada, mas a CLI gemini não está instalada.",
                    cmdLogin, []);
            }
            if (info.Expirado)
            {
                return new("gemini", "Gemini CLI", instalado ? EstadoAssinatura.SemLogin : EstadoAssinatura.NaoInstalado, instalado, false, cli,
                    "oauth", "Conta Google", conta, oauthArq, true,
                    instalado ? "Sessão Google expirada. Rode gemini para reconectar." : "Sessão Google expirada e CLI gemini não está instalada.",
                    cmdLogin, []);
            }
        }

        return instalado
            ? new("gemini", "Gemini CLI", EstadoAssinatura.SemLogin, true, false, cli,
                null, null, conta, null, false,
                "CLI encontrada, mas nenhuma conta Google conectada.", cmdLogin, [])
            : new("gemini", "Gemini CLI", EstadoAssinatura.NaoInstalado, false, false, null,
                null, null, null, null, false,
                "CLI gemini não encontrada neste computador.", cmdLogin, []);
    }

    static string? LerContaGoogleGemini(AmbienteAssinaturas amb)
    {
        string arq = Path.Combine(amb.Home, ".gemini", "google_accounts.json");
        return LerCampoJson(amb, arq, "active");
    }

    static (bool Valido, bool Expirado) AvaliarOauthGemini(string? json, long agoraMs)
    {
        if (string.IsNullOrWhiteSpace(json)) return (false, false);
        try
        {
            using var doc = JsonDocument.Parse(json);
            var root = doc.RootElement;
            if (root.ValueKind != JsonValueKind.Object) return (false, false);
            bool temAccess = !string.IsNullOrWhiteSpace(TextoJson(root, "access_token"));
            bool temRefresh = !string.IsNullOrWhiteSpace(TextoJson(root, "refresh_token"));
            if (!temAccess && !temRefresh) return (false, false);
            long? expMs = LerTimestampMs(root, "expiry_date");
            bool expirado = expMs is long e && e <= agoraMs;
            return expirado && !temRefresh ? (false, true) : (true, false);
        }
        catch (JsonException) { return (false, false); }
    }

    // ---------- 5. Grok CLI

    public static AssinaturaIA DetectarGrok(AmbienteAssinaturas amb)
    {
        const string cmdLogin = "grok login";
        string? cli = AcharGrok(amb);
        bool instalado = cli is not null;

        foreach (var varKey in new[] { "XAI_API_KEY", "GROK_API_KEY" })
        {
            if (!string.IsNullOrEmpty(amb.LerEnv(varKey)?.Trim()))
            {
                return new("grok", "Grok CLI", instalado ? EstadoAssinatura.Pronto : EstadoAssinatura.NaoInstalado, instalado, true, cli,
                    "api_key", "Chave xAI", null, varKey, false,
                    instalado ? $"Conectado via {varKey}." : $"{varKey} encontrada, mas a CLI grok não está instalada.",
                    cmdLogin, []);
            }
        }

        string pastaGrok = Path.Combine(amb.Home, ".grok");
        foreach (var nomeArq in new[] { "auth.json", "user-settings.json", "config.toml" })
        {
            string arq = Path.Combine(pastaGrok, nomeArq);
            if (!amb.ExisteArquivo(arq)) continue;
            string? conteudo = amb.LerTexto(arq);
            if (TemSegredoEmArquivo(conteudo, nomeArq.EndsWith(".toml", StringComparison.OrdinalIgnoreCase)))
            {
                return new("grok", "Grok CLI", instalado ? EstadoAssinatura.Pronto : EstadoAssinatura.NaoInstalado, instalado, true, cli,
                    "oauth", "Conta xAI", null, arq, false,
                    instalado ? $"Sessão Grok detectada ({nomeArq})." : $"Sessão Grok encontrada ({nomeArq}), mas a CLI grok não está instalada.",
                    cmdLogin, []);
            }
        }

        return instalado
            ? new("grok", "Grok CLI", EstadoAssinatura.SemLogin, true, false, cli,
                null, null, null, null, false,
                "CLI encontrada, mas nenhuma conta ou chave xAI configurada.", cmdLogin, [])
            : new("grok", "Grok CLI", EstadoAssinatura.NaoInstalado, false, false, null,
                null, null, null, null, false,
                "CLI grok não encontrada neste computador.", cmdLogin, []);
    }

    // ---------- 6. Cursor CLI

    public static AssinaturaIA DetectarCursor(AmbienteAssinaturas amb)
    {
        const string cmdLogin = "cursor-agent login";
        string? cli = AcharCursor(amb);
        bool instalado = cli is not null;

        if (!string.IsNullOrEmpty(amb.LerEnv("CURSOR_API_KEY")?.Trim()))
        {
            return new("cursor", "Cursor CLI", instalado ? EstadoAssinatura.Pronto : EstadoAssinatura.NaoInstalado, instalado, true, cli,
                "api_key", "Cursor API Key", null, "CURSOR_API_KEY", false,
                instalado ? "Conectado via CURSOR_API_KEY." : "CURSOR_API_KEY encontrada, mas cursor-agent não está instalado.",
                cmdLogin, []);
        }

        if (cli is not null)
        {
            var res = amb.RodarCli(cli, ["status"]);
            if (res is not null)
            {
                string texto = $"{res.Saida}\n{res.Erro}".Trim();
                bool deslogado = Regex.IsMatch(texto, @"not\s+logged\s+in|not\s+authenticated|please\s+login", RegexOptions.IgnoreCase);
                if (res.CodigoSaida == 0 && !deslogado && texto.Length > 0)
                {
                    var mEmail = Regex.Match(texto, @"[\w.+-]+@[\w.-]+\.\w+");
                    string? email = mEmail.Success ? mEmail.Value : null;
                    return new("cursor", "Cursor CLI", EstadoAssinatura.Pronto, true, true, cli,
                        "oauth", "Conta Cursor", email, "cursor-agent status", false,
                        email is not null ? $"Cursor conectado ({email})." : "Cursor conectado via cursor-agent status.",
                        cmdLogin, []);
                }
                return new("cursor", "Cursor CLI", EstadoAssinatura.SemLogin, true, false, cli,
                    null, null, null, "cursor-agent status", false,
                    "CLI encontrada, mas nenhuma conta Cursor conectada.", cmdLogin, []);
            }
        }

        return instalado
            ? new("cursor", "Cursor CLI", EstadoAssinatura.SemLogin, true, false, cli,
                null, null, null, null, false,
                "CLI cursor-agent encontrada, mas sem login confirmado.", cmdLogin, [])
            : new("cursor", "Cursor CLI", EstadoAssinatura.NaoInstalado, false, false, null,
                null, null, null, null, false,
                "CLI cursor-agent não encontrada neste computador.", cmdLogin, []);
    }

    // ---------- 7. OpenCode

    public static AssinaturaIA DetectarOpenCode(AmbienteAssinaturas amb)
    {
        const string cmdLogin = "opencode auth login";
        string? cli = AcharOpenCode(amb);
        bool instalado = cli is not null;

        var arquivos = new[]
        {
            Path.Combine(amb.Home, ".local", "share", "opencode", "auth.json"),
            amb.AppData.Length > 0 ? Path.Combine(amb.AppData, "opencode", "auth.json") : "",
        };

        foreach (var arq in arquivos.Where(a => a.Length > 0 && amb.ExisteArquivo(a)))
        {
            string? json = amb.LerTexto(arq);
            if (string.IsNullOrWhiteSpace(json)) continue;
            try
            {
                using var doc = JsonDocument.Parse(json);
                if (doc.RootElement.ValueKind != JsonValueKind.Object) continue;
                int qtd = doc.RootElement.EnumerateObject().Count();
                if (qtd > 0)
                {
                    string plano = qtd == 1 ? "1 provedor" : $"{qtd} provedores";
                    return new("opencode", "OpenCode", instalado ? EstadoAssinatura.Pronto : EstadoAssinatura.NaoInstalado, instalado, true, cli,
                        "auth_json", plano, null, arq, false,
                        instalado ? $"OpenCode configurado com {plano}." : $"Configuração do OpenCode ({plano}) encontrada, mas a CLI não está instalada.",
                        cmdLogin, []);
                }
            }
            catch (JsonException) { }
        }

        return instalado
            ? new("opencode", "OpenCode", EstadoAssinatura.SemLogin, true, false, cli,
                null, null, null, null, false,
                "CLI encontrada, mas sem provedores conectados em auth.json.", cmdLogin, [])
            : new("opencode", "OpenCode", EstadoAssinatura.NaoInstalado, false, false, null,
                null, null, null, null, false,
                "CLI opencode não encontrada neste computador.", cmdLogin, []);
    }

    // ---------- 8. Cline CLI

    public static AssinaturaIA DetectarCline(AmbienteAssinaturas amb)
    {
        const string cmdLogin = "cline auth";
        string? cli = AcharCline(amb);
        bool instalado = cli is not null;

        if (!string.IsNullOrEmpty(amb.LerEnv("CLINE_API_KEY")?.Trim()))
        {
            return new("cline", "Cline CLI", instalado ? EstadoAssinatura.Pronto : EstadoAssinatura.NaoInstalado, instalado, true, cli,
                "api_key", "Cline API Key", null, "CLINE_API_KEY", false,
                instalado ? "Conectado via CLINE_API_KEY." : "CLINE_API_KEY encontrada, mas a CLI cline não está instalada.",
                cmdLogin, []);
        }

        string pastaCline = Path.Combine(amb.Home, ".cline");
        foreach (var nomeArq in new[] { "auth.json", "secrets.json", "config.json" })
        {
            string arq = Path.Combine(pastaCline, nomeArq);
            if (!amb.ExisteArquivo(arq)) continue;
            if (TemSegredoEmArquivo(amb.LerTexto(arq), toml: false))
            {
                return new("cline", "Cline CLI", instalado ? EstadoAssinatura.Pronto : EstadoAssinatura.NaoInstalado, instalado, true, cli,
                    "oauth", "Conta Cline", null, arq, false,
                    instalado ? $"Credencial Cline detectada ({nomeArq})." : $"Credencial Cline encontrada ({nomeArq}), mas a CLI não está instalada.",
                    cmdLogin, []);
            }
        }

        return instalado
            ? new("cline", "Cline CLI", EstadoAssinatura.SemLogin, true, false, cli,
                null, null, null, null, false,
                "CLI encontrada, mas sem conta Cline conectada.", cmdLogin, [])
            : new("cline", "Cline CLI", EstadoAssinatura.NaoInstalado, false, false, null,
                null, null, null, null, false,
                "CLI cline não encontrada neste computador.", cmdLogin, []);
    }

    // ---------- 9. Kimi Code

    public static AssinaturaIA DetectarKimi(AmbienteAssinaturas amb)
    {
        const string cmdLogin = "kimi login";
        string? cli = AcharKimi(amb);
        bool instalado = cli is not null;

        foreach (var varKey in new[] { "KIMI_API_KEY", "MOONSHOT_API_KEY" })
        {
            if (!string.IsNullOrEmpty(amb.LerEnv(varKey)?.Trim()))
            {
                return new("kimi", "Kimi Code", instalado ? EstadoAssinatura.Pronto : EstadoAssinatura.NaoInstalado, instalado, true, cli,
                    "api_key", "Chave Kimi", null, varKey, false,
                    instalado ? $"Conectado via {varKey}." : $"{varKey} encontrada, mas a CLI kimi não está instalada.",
                    cmdLogin, []);
            }
        }

        string pastaKimi = Path.Combine(amb.Home, ".kimi");
        foreach (var nomeArq in new[] { "credentials.json", "kimi.json", "config.toml" })
        {
            string arq = Path.Combine(pastaKimi, nomeArq);
            if (!amb.ExisteArquivo(arq)) continue;
            if (TemSegredoEmArquivo(amb.LerTexto(arq), nomeArq.EndsWith(".toml", StringComparison.OrdinalIgnoreCase)))
            {
                return new("kimi", "Kimi Code", instalado ? EstadoAssinatura.Pronto : EstadoAssinatura.NaoInstalado, instalado, true, cli,
                    "oauth", "Conta Kimi", null, arq, false,
                    instalado ? $"Sessão Kimi detectada ({nomeArq})." : $"Sessão Kimi encontrada ({nomeArq}), mas a CLI não está instalada.",
                    cmdLogin, []);
            }
        }

        return instalado
            ? new("kimi", "Kimi Code", EstadoAssinatura.SemLogin, true, false, cli,
                null, null, null, null, false,
                "CLI encontrada, mas nenhuma conta Kimi conectada.", cmdLogin, [])
            : new("kimi", "Kimi Code", EstadoAssinatura.NaoInstalado, false, false, null,
                null, null, null, null, false,
                "CLI kimi não encontrada neste computador.", cmdLogin, []);
    }

    // ---------- 10. Ollama Local

    public static AssinaturaIA DetectarOllama(AmbienteAssinaturas amb)
    {
        const string cmdLogin = "ollama serve";
        const string urlBase = "http://127.0.0.1:11434";
        string? cli = AcharOllama(amb);
        bool instalado = cli is not null;

        string? resposta = amb.ConsultarHttpLocal($"{urlBase}/api/tags");
        if (!string.IsNullOrWhiteSpace(resposta))
        {
            var modelos = LerModelosArrayJson(resposta, "models", "name");
            string plano = modelos.Count == 0 ? "Local (ativo)" : modelos.Count == 1 ? "Local (1 modelo)" : $"Local ({modelos.Count} modelos)";
            return new("ollama", "Ollama Local", EstadoAssinatura.Pronto, true, true, cli,
                "local", plano, null, urlBase, false,
                modelos.Count > 0 ? $"Servidor Ollama ativo com {modelos.Count} {(modelos.Count == 1 ? "modelo" : "modelos")}." : "Servidor Ollama ativo (nenhum modelo baixado ainda).",
                cmdLogin, modelos, urlBase);
        }

        return instalado
            ? new("ollama", "Ollama Local", EstadoAssinatura.SemLogin, true, false, cli,
                "local", null, null, urlBase, false,
                "Servidor Ollama parado. Clique em Iniciar para ligar.", cmdLogin, [])
            : new("ollama", "Ollama Local", EstadoAssinatura.NaoInstalado, false, false, null,
                "local", null, null, null, false,
                "Ollama não encontrado neste computador.", cmdLogin, []);
    }

    // ---------- 11. LM Studio Local

    public static AssinaturaIA DetectarLmStudio(AmbienteAssinaturas amb)
    {
        const string cmdLogin = "lms server start";
        const string urlBase = "http://127.0.0.1:1234";
        string? cli = AcharLmStudio(amb);
        bool instalado = cli is not null;

        string? resposta = amb.ConsultarHttpLocal($"{urlBase}/v1/models");
        if (!string.IsNullOrWhiteSpace(resposta))
        {
            var modelos = LerModelosArrayJson(resposta, "data", "id");
            string plano = modelos.Count == 0 ? "Local (ativo)" : modelos.Count == 1 ? "Local (1 modelo)" : $"Local ({modelos.Count} modelos)";
            return new("lmstudio", "LM Studio Local", EstadoAssinatura.Pronto, true, true, cli,
                "local", plano, null, urlBase, false,
                modelos.Count > 0 ? $"Servidor LM Studio ativo com {modelos.Count} {(modelos.Count == 1 ? "modelo" : "modelos")}." : "Servidor LM Studio ativo (carregue um modelo).",
                cmdLogin, modelos, urlBase);
        }

        return instalado
            ? new("lmstudio", "LM Studio Local", EstadoAssinatura.SemLogin, true, false, cli,
                "local", null, null, urlBase, false,
                "Servidor LM Studio parado. Clique em Iniciar para ligar.", cmdLogin, [])
            : new("lmstudio", "LM Studio Local", EstadoAssinatura.NaoInstalado, false, false, null,
                "local", null, null, null, false,
                "LM Studio (lms) não encontrado neste computador.", cmdLogin, []);
    }

    static List<string> LerModelosArrayJson(string json, string propArray, string propNome)
    {
        var lista = new List<string>();
        try
        {
            using var doc = JsonDocument.Parse(json);
            if (doc.RootElement.ValueKind != JsonValueKind.Object) return lista;
            if (!doc.RootElement.TryGetProperty(propArray, out var arr) || arr.ValueKind != JsonValueKind.Array) return lista;
            foreach (var item in arr.EnumerateArray())
            {
                if (item.ValueKind != JsonValueKind.Object) continue;
                string? nome = TextoJson(item, propNome);
                if (!string.IsNullOrWhiteSpace(nome)) lista.Add(nome);
            }
        }
        catch (JsonException) { }
        return lista;
    }

    // ---------- Descoberta de binários CLI

    static string? AcharClaude(AmbienteAssinaturas amb) =>
        AcharPorPadrao(amb, "claude", ["HOTEL_CLAUDE_PATH", "OPENBOT_CLAUDE_PATH", "CLAUDE_PATH"],
            [
                Path.Combine(amb.Home, ".local", "bin"),
                amb.AppData.Length > 0 ? Path.Combine(amb.AppData, "npm") : "",
                amb.LocalAppData.Length > 0 ? Path.Combine(amb.LocalAppData, "Programs", "claude-code") : "",
                amb.LocalAppData.Length > 0 ? Path.Combine(amb.LocalAppData, "Programs", "claude") : "",
                amb.LocalAppData.Length > 0 ? Path.Combine(amb.LocalAppData, "Microsoft", "WinGet", "Links") : "",
                Path.Combine(amb.Home, ".claude", "local"),
            ]);

    static string? AcharCodex(AmbienteAssinaturas amb)
    {
        string? direto = AcharPorPadrao(amb, "codex", ["HOTEL_CODEX_PATH", "OPENBOT_CODEX_PATH", "CODEX_PATH"],
            [
                amb.AppData.Length > 0 ? Path.Combine(amb.AppData, "npm") : "",
                Path.Combine(amb.Home, ".local", "bin"),
                amb.LocalAppData.Length > 0 ? Path.Combine(amb.LocalAppData, "Programs", "codex") : "",
                amb.LocalAppData.Length > 0 ? Path.Combine(amb.LocalAppData, "Microsoft", "WinGet", "Links") : "",
            ]);
        if (direto is not null) return direto;

        var pastasExt = new List<(string Bin, DateTime Escrita)>();
        foreach (var ide in new[] { ".vscode", ".cursor", ".windsurf" })
        {
            string raizExt = Path.Combine(amb.Home, ide, "extensions");
            foreach (var dir in amb.ListarPastas(raizExt))
            {
                string nome = Path.GetFileName(dir);
                if (!nome.StartsWith("openai.chatgpt-", StringComparison.OrdinalIgnoreCase)) continue;
                string bin = Path.Combine(dir, "bin", "windows-x86_64");
                pastasExt.Add((bin, amb.UltimaEscrita(dir)));
            }
        }
        return ProcurarExecutavel(amb, "codex", pastasExt.OrderByDescending(p => p.Escrita).Select(p => p.Bin));
    }

    static string? AcharAntigravity(AmbienteAssinaturas amb) =>
        AcharPorPadrao(amb, "agy", ["HOTEL_ANTIGRAVITY_PATH", "OPENBOT_ANTIGRAVITY_PATH", "AGY_PATH"],
            [
                amb.LocalAppData.Length > 0 ? Path.Combine(amb.LocalAppData, "agy", "bin") : "",
                Path.Combine(amb.Home, ".local", "bin"),
                amb.AppData.Length > 0 ? Path.Combine(amb.AppData, "npm") : "",
                amb.LocalAppData.Length > 0 ? Path.Combine(amb.LocalAppData, "Programs", "antigravity") : "",
                amb.LocalAppData.Length > 0 ? Path.Combine(amb.LocalAppData, "Microsoft", "WinGet", "Links") : "",
            ]);

    static string? AcharGemini(AmbienteAssinaturas amb) =>
        AcharPorPadrao(amb, "gemini", ["GEMINI_PATH", "OPENBOT_GEMINI_PATH"],
            [
                amb.AppData.Length > 0 ? Path.Combine(amb.AppData, "npm") : "",
                Path.Combine(amb.Home, ".local", "bin"),
                amb.LocalAppData.Length > 0 ? Path.Combine(amb.LocalAppData, "Microsoft", "WinGet", "Links") : "",
            ]);

    static string? AcharGrok(AmbienteAssinaturas amb) =>
        AcharPorPadrao(amb, "grok", ["GROK_PATH", "OPENBOT_GROK_PATH"],
            [
                amb.AppData.Length > 0 ? Path.Combine(amb.AppData, "npm") : "",
                Path.Combine(amb.Home, ".local", "bin"),
                amb.LocalAppData.Length > 0 ? Path.Combine(amb.LocalAppData, "Microsoft", "WinGet", "Links") : "",
            ]);

    static string? AcharCursor(AmbienteAssinaturas amb) =>
        AcharPorPadrao(amb, "cursor-agent", ["CURSOR_AGENT_PATH", "OPENBOT_CURSOR_PATH"],
            [
                Path.Combine(amb.Home, ".local", "bin"),
                amb.LocalAppData.Length > 0 ? Path.Combine(amb.LocalAppData, "Programs", "cursor") : "",
                amb.AppData.Length > 0 ? Path.Combine(amb.AppData, "npm") : "",
            ]);

    static string? AcharOpenCode(AmbienteAssinaturas amb) =>
        AcharPorPadrao(amb, "opencode", ["OPENCODE_PATH", "OPENBOT_OPENCODE_PATH"],
            [
                Path.Combine(amb.Home, ".local", "bin"),
                amb.AppData.Length > 0 ? Path.Combine(amb.AppData, "npm") : "",
                Path.Combine(amb.Home, ".opencode", "bin"),
                amb.LocalAppData.Length > 0 ? Path.Combine(amb.LocalAppData, "Microsoft", "WinGet", "Links") : "",
            ]);

    static string? AcharCline(AmbienteAssinaturas amb) =>
        AcharPorPadrao(amb, "cline", ["CLINE_PATH", "OPENBOT_CLINE_PATH"],
            [
                amb.AppData.Length > 0 ? Path.Combine(amb.AppData, "npm") : "",
                Path.Combine(amb.Home, ".local", "bin"),
                amb.LocalAppData.Length > 0 ? Path.Combine(amb.LocalAppData, "Microsoft", "WinGet", "Links") : "",
            ]);

    static string? AcharKimi(AmbienteAssinaturas amb) =>
        AcharPorPadrao(amb, "kimi", ["KIMI_PATH", "OPENBOT_KIMI_PATH"],
            [
                Path.Combine(amb.Home, ".local", "bin"),
                amb.AppData.Length > 0 ? Path.Combine(amb.AppData, "npm") : "",
                amb.LocalAppData.Length > 0 ? Path.Combine(amb.LocalAppData, "Microsoft", "WinGet", "Links") : "",
            ]);

    static string? AcharOllama(AmbienteAssinaturas amb) =>
        AcharPorPadrao(amb, "ollama", ["OLLAMA_PATH", "OPENBOT_OLLAMA_PATH"],
            [
                amb.LocalAppData.Length > 0 ? Path.Combine(amb.LocalAppData, "Programs", "Ollama") : "",
            ]);

    static string? AcharLmStudio(AmbienteAssinaturas amb) =>
        AcharPorPadrao(amb, "lms", ["LMS_PATH", "OPENBOT_LMSTUDIO_PATH"],
            [
                Path.Combine(amb.Home, ".lmstudio", "bin"),
                amb.LocalAppData.Length > 0 ? Path.Combine(amb.LocalAppData, "Programs", "LM Studio") : "",
            ]);

    static string? AcharPorPadrao(AmbienteAssinaturas amb, string nomeBase, string[] varsEnv, string[] pastasExtras)
    {
        foreach (var varEnv in varsEnv)
        {
            string? explicito = amb.LerEnv(varEnv)?.Trim();
            if (!string.IsNullOrEmpty(explicito) && amb.ExisteArquivo(explicito)) return explicito;
        }
        var pastas = new List<string>();
        AdicionarPath(pastas, amb.LerEnv("PATH"));
        pastas.AddRange(pastasExtras.Where(p => p.Length > 0));
        return ProcurarExecutavel(amb, nomeBase, pastas);
    }

    static void AdicionarPath(List<string> pastas, string? pathEnv)
    {
        if (string.IsNullOrWhiteSpace(pathEnv)) return;
        foreach (var parte in pathEnv.Split(Path.PathSeparator, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
            pastas.Add(parte);
    }

    static string? ProcurarExecutavel(AmbienteAssinaturas amb, string nomeBase, IEnumerable<string> pastas)
    {
        string? fallbackScript = null;
        var vistas = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var pasta in pastas)
        {
            if (string.IsNullOrWhiteSpace(pasta) || !vistas.Add(pasta)) continue;
            foreach (var ext in ExtensoesWindows)
            {
                string candidato = Path.Combine(pasta, nomeBase + ext);
                if (!amb.ExisteArquivo(candidato)) continue;
                if (ext == ".exe") return candidato;
                fallbackScript ??= candidato;
            }
        }
        return fallbackScript;
    }

    // ---------- Windows Credential Manager (advapi32.dll)

    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct NativeCredential
    {
        public uint Flags;
        public uint Type;
        public IntPtr TargetName;
        public IntPtr Comment;
        public System.Runtime.InteropServices.ComTypes.FILETIME LastWritten;
        public uint CredentialBlobSize;
        public IntPtr CredentialBlob;
        public uint Persist;
        public uint AttributeCount;
        public IntPtr Attributes;
        public IntPtr TargetAlias;
        public IntPtr UserName;
    }

    [DllImport("advapi32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    static extern bool CredEnumerateW(string? filter, uint flags, out int count, out IntPtr pCredentials);

    [DllImport("advapi32.dll", SetLastError = true)]
    static extern void CredFree(IntPtr buffer);

    internal static IReadOnlyList<EntradaCofre> LerCofreWindowsNativo(string filtro)
    {
        if (!OperatingSystem.IsWindows()) return [];
        var resultados = new List<EntradaCofre>();
        bool comAsteriscoInicio = filtro.StartsWith('*');
        bool comAsteriscoFim = filtro.EndsWith('*') && filtro.Length > 1;
        string? filtroWin = comAsteriscoInicio ? null : filtro;
        string? termo = comAsteriscoInicio ? filtro.Trim('*') : null;
        bool modoContem = comAsteriscoInicio && comAsteriscoFim;

        IntPtr pCreds = IntPtr.Zero;
        try
        {
            if (!CredEnumerateW(filtroWin, 0, out int count, out pCreds) || pCreds == IntPtr.Zero || count <= 0)
                return resultados;

            int tamPtr = IntPtr.Size;
            for (int i = 0; i < count; i++)
            {
                IntPtr pCred = Marshal.ReadIntPtr(pCreds, i * tamPtr);
                if (pCred == IntPtr.Zero) continue;
                var entrada = ExtrairEntradaCofre(pCred, termo, modoContem);
                if (entrada is not null) resultados.Add(entrada);
            }
        }
        catch (Exception e) when (e is DllNotFoundException or EntryPointNotFoundException or AccessViolationException)
        {
            return [];
        }
        finally
        {
            if (pCreds != IntPtr.Zero) CredFree(pCreds);
        }
        return resultados;
    }

    static EntradaCofre? ExtrairEntradaCofre(IntPtr pCred, string? termo, bool modoContem)
    {
        var cred = Marshal.PtrToStructure<NativeCredential>(pCred);
        if (cred.Type != CredTypeGeneric) return null;

        string? alvo = Marshal.PtrToStringUni(cred.TargetName);
        if (string.IsNullOrEmpty(alvo)) return null;

        if (!string.IsNullOrEmpty(termo))
        {
            bool casa = modoContem
                ? alvo.Contains(termo, StringComparison.OrdinalIgnoreCase)
                : string.Equals(alvo, termo, StringComparison.OrdinalIgnoreCase) ||
                  alvo.EndsWith("." + termo, StringComparison.OrdinalIgnoreCase);
            if (!casa) return null;
        }

        if (cred.CredentialBlob == IntPtr.Zero || cred.CredentialBlobSize == 0 || cred.CredentialBlobSize > LimiteBlobBytes) return null;

        byte[] buffer = new byte[cred.CredentialBlobSize];
        try
        {
            Marshal.Copy(cred.CredentialBlob, buffer, 0, buffer.Length);
            string texto = DecodificarBlobCredencial(buffer);
            return texto.Length > 0 ? new EntradaCofre(alvo, texto) : null;
        }
        finally
        {
            Array.Clear(buffer, 0, buffer.Length);
        }
    }

    internal static string DecodificarBlobCredencial(byte[] bytes)
    {
        if (bytes.Length == 0) return "";
        string texto;
        if (bytes.Length >= 2 && bytes[0] == 0xFF && bytes[1] == 0xFE)
            texto = Encoding.Unicode.GetString(bytes, 2, bytes.Length - 2);
        else if (bytes.Length >= 3 && bytes[0] == 0xEF && bytes[1] == 0xBB && bytes[2] == 0xBF)
            texto = Encoding.UTF8.GetString(bytes, 3, bytes.Length - 3);
        else if (bytes.Length >= 2 && bytes.Length % 2 == 0 && bytes[1] == 0 && bytes[0] != 0)
            texto = Encoding.Unicode.GetString(bytes);
        else
            texto = Encoding.UTF8.GetString(bytes);

        return texto.Trim('\0', ' ', '\t', '\r', '\n');
    }

    // ---------- Execução de CLI (compartilhada com ExecutorAgente)

    internal static SaidaCli? RodarCliNativo(string caminho, string[] args)
    {
        try
        {
            var inicio = MontarProcesso(caminho, args, oculto: true);
            inicio.RedirectStandardOutput = true;
            inicio.RedirectStandardError = true;
            inicio.StandardOutputEncoding = Encoding.UTF8;
            inicio.StandardErrorEncoding = Encoding.UTF8;

            using var processo = Process.Start(inicio);
            if (processo is null) return null;

            var saidaTask = processo.StandardOutput.ReadToEndAsync();
            var erroTask = processo.StandardError.ReadToEndAsync();
            if (!processo.WaitForExit(TimeoutCliMs))
            {
                try { processo.Kill(entireProcessTree: true); } catch { }
                return null;
            }
            return new(processo.ExitCode, saidaTask.GetAwaiter().GetResult(), erroTask.GetAwaiter().GetResult());
        }
        catch (Exception e) when (e is IOException or InvalidOperationException or System.ComponentModel.Win32Exception)
        {
            return null;
        }
    }

    internal static ProcessStartInfo MontarProcesso(string caminho, string[] args, bool oculto)
    {
        string ext = Path.GetExtension(caminho);
        bool script = string.Equals(ext, ".cmd", StringComparison.OrdinalIgnoreCase) ||
                      string.Equals(ext, ".bat", StringComparison.OrdinalIgnoreCase);

        if (script)
        {
            string cmdArgs = string.Join(" ", args.Select(EscaparArgCmd));
            return new ProcessStartInfo("cmd.exe", $"/d /c \"\"{caminho}\" {cmdArgs}\"")
            {
                UseShellExecute = false,
                CreateNoWindow = oculto,
            };
        }

        var info = new ProcessStartInfo(caminho)
        {
            UseShellExecute = false,
            CreateNoWindow = oculto,
        };
        foreach (var arg in args) info.ArgumentList.Add(arg);
        return info;
    }

    static string EscaparArgCmd(string arg) =>
        arg.Contains(' ') || arg.Contains('"') ? $"\"{arg.Replace("\"", "\\\"")}\"" : arg;

    // ---------- Utilitários

    static bool TemSegredoEmArquivo(string? conteudo, bool toml)
    {
        if (string.IsNullOrWhiteSpace(conteudo)) return false;
        if (toml)
            return Regex.IsMatch(conteudo, @"(api_?key|token|auth_?token|secret)\s*=\s*[""'][^""']{4,}[""']", RegexOptions.IgnoreCase);
        try
        {
            using var doc = JsonDocument.Parse(conteudo);
            return doc.RootElement.ValueKind == JsonValueKind.Object && TemChaveJsonComValor(doc.RootElement);
        }
        catch (JsonException) { return false; }
    }

    static bool TemChaveJsonComValor(JsonElement obj)
    {
        foreach (var p in obj.EnumerateObject())
        {
            if (p.Value.ValueKind == JsonValueKind.String &&
                Regex.IsMatch(p.Name, @"token|key|secret|auth|cookie|session", RegexOptions.IgnoreCase) &&
                (p.Value.GetString()?.Trim().Length ?? 0) >= 4)
                return true;
            if (p.Value.ValueKind == JsonValueKind.Object && TemChaveJsonComValor(p.Value))
                return true;
        }
        return false;
    }

    static (string? PlanType, string? Email, long? ExpMs) DecodificarPayloadJwt(string? jwt)
    {
        if (string.IsNullOrWhiteSpace(jwt)) return default;
        var partes = jwt.Split('.');
        if (partes.Length < 2 || partes[1].Length == 0) return default;

        try
        {
            string b64 = partes[1].Replace('-', '+').Replace('_', '/');
            int pad = (4 - b64.Length % 4) % 4;
            if (pad > 0) b64 += new string('=', pad);

            byte[] bytes = Convert.FromBase64String(b64);
            try
            {
                using var doc = JsonDocument.Parse(bytes);
                var root = doc.RootElement;
                if (root.ValueKind != JsonValueKind.Object) return default;

                string? planType = null;
                string? email = TextoJson(root, "email");
                long? expMs = LerTimestampMs(root, "exp");

                if (root.TryGetProperty("https://api.openai.com/auth", out var auth) && auth.ValueKind == JsonValueKind.Object)
                {
                    planType = TextoJson(auth, "chatgpt_plan_type");
                    email ??= TextoJson(auth, "email");
                }
                return (planType, email, expMs);
            }
            finally
            {
                Array.Clear(bytes, 0, bytes.Length);
            }
        }
        catch (Exception e) when (e is FormatException or JsonException)
        {
            return default;
        }
    }

    internal static string HashCurto(string texto)
    {
        byte[] hash = SHA256.HashData(Encoding.UTF8.GetBytes(texto));
        return Convert.ToHexString(hash)[..8].ToLowerInvariant();
    }

    static string? TextoJson(JsonElement obj, string prop) =>
        obj.TryGetProperty(prop, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;

    static long? LerTimestampMs(JsonElement obj, string prop)
    {
        if (!obj.TryGetProperty(prop, out var v)) return null;
        if (v.ValueKind == JsonValueKind.Number && v.TryGetInt64(out long n))
            return n < 100_000_000_000L ? n * 1000L : n;
        if (v.ValueKind == JsonValueKind.String && DateTimeOffset.TryParse(v.GetString(), out var dt))
            return dt.ToUnixTimeMilliseconds();
        return null;
    }

    static string? ExtrairObjetoJson(string texto)
    {
        int i = texto.IndexOf('{');
        int f = texto.LastIndexOf('}');
        return i >= 0 && f > i ? texto[i..(f + 1)] : null;
    }

    static string NomeOrigemCurto(string origem) =>
        origem is "Windows Credential Manager" or "claude auth status" or "codex login status" or "agy login --status" or "cursor-agent status"
            ? origem
            : Path.GetFileName(origem);
}
