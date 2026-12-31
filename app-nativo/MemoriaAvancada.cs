using System.IO;
using System.Net.Http;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace HotelAurora;

enum IntencaoPedido
{
    ConversaSimples,
    ObraQuarto,
    CodigoOuWeb,
    Quadro,
    Reuniao,
    Organizacao,
}

/// <summary>
/// Utilitários sem dependência de WPF para busca híbrida PT-BR (radicais + sinônimos + embeddings opcionais),
/// classificação de intenção e orçamento dinâmico de contexto.
/// </summary>
static class MemoriaAvancada
{
    static readonly string[][] GruposSinonimos =
    [
        ["login", "autenticacao", "autenticar", "entrar", "senha", "conta", "acesso", "sessao", "auth"],
        ["erro", "bug", "falha", "quebrou", "quebrado", "problema", "excecao", "defeito", "crash"],
        ["arrumar", "corrigir", "consertar", "ajustar", "fix", "reparar", "resolver", "solucionar"],
        ["site", "pagina", "web", "html", "css", "layout", "frontend", "tela", "interface"],
        ["quarto", "sala", "ambiente", "decoracao", "decorar", "comodo", "espaco"],
        ["movel", "mobilia", "cadeira", "mesa", "sofa", "poltrona", "cama", "estante", "planta"],
        ["tarefa", "card", "cartao", "kanban", "demanda", "afazer", "pendencia", "atividade"],
        ["cor", "paleta", "tema", "estilo", "visual", "aparencia", "fonte"],
        ["teste", "testar", "validar", "verificar", "conferir", "qa", "checagem", "checar"],
        ["rapido", "performance", "desempenho", "lento", "otimizar", "velocidade", "agil"],
        ["reuniao", "alinhamento", "conversa", "debate", "encontro", "discussao", "pauta"],
        ["cafe", "bebida", "agua", "pausa", "descanso", "descansar", "intervalo", "relaxar"],
    ];

    static readonly string[] SufixosOrdenados =
    [
        "amentos", "imentos", "amento", "imento",
        "acoes", "icoes", "acao", "icao", "coes", "cao",
        "mente",
        "ando", "endo", "indo",
        "ados", "idos", "adas", "idas", "ado", "ido", "ada", "ida",
        "avel", "ivel",
        "ar", "er", "ir",
    ];

    static readonly Dictionary<string, string[]> MapaSinonimos = MontarMapaSinonimos();

    static Dictionary<string, string[]> MontarMapaSinonimos()
    {
        var mapa = new Dictionary<string, string[]>(StringComparer.Ordinal);
        foreach (var grupo in GruposSinonimos)
        {
            foreach (var palavra in grupo)
            {
                if (!mapa.TryGetValue(palavra, out var existentes))
                    mapa[palavra] = [.. grupo.Where(p => p != palavra)];
                else
                    mapa[palavra] = [.. existentes.Concat(grupo.Where(p => p != palavra)).Distinct(StringComparer.Ordinal)];
            }
        }
        return mapa;
    }

    /// <summary>Stemmer leve em português para aproximar flexões sem dependências externas.</summary>
    public static string RadicalPtBr(string termo)
    {
        string s = MemoriaAgente.Simples(termo);
        if (s.Length < 4) return s;

        foreach (var sufixo in SufixosOrdenados)
        {
            if (s.EndsWith(sufixo, StringComparison.Ordinal) && s.Length - sufixo.Length >= 3)
            {
                s = s[..^sufixo.Length];
                break;
            }
        }

        if (s.Length >= 4 && s.EndsWith('s') && !s.EndsWith("ss", StringComparison.Ordinal))
            s = s[..^1];
        if (s.Length >= 4 && (s.EndsWith('a') || s.EndsWith('o') || s.EndsWith('e')))
            s = s[..^1];

        return s;
    }

    /// <summary>Expande termos de consulta com radicais e sinônimos curados em PT-BR.</summary>
    public static List<(string Termo, double Peso)> ExpandirConsulta(IEnumerable<string> termos)
    {
        var pesos = new Dictionary<string, double>(StringComparer.Ordinal);

        void Registrar(string t, double peso)
        {
            if (t.Length < 2) return;
            if (!pesos.TryGetValue(t, out double atual) || peso > atual)
                pesos[t] = peso;
        }

        foreach (var bruto in termos)
        {
            string t = MemoriaAgente.Simples(bruto);
            if (t.Length < 2) continue;

            Registrar(t, 1.0);
            string rad = RadicalPtBr(t);
            if (rad != t) Registrar(rad, 0.8);

            if (MapaSinonimos.TryGetValue(t, out var sins))
            {
                foreach (var s in sins)
                {
                    Registrar(s, 0.65);
                    string radSin = RadicalPtBr(s);
                    if (radSin != s) Registrar(radSin, 0.55);
                }
            }
            else
            {
                foreach (var kv in MapaSinonimos)
                {
                    if (RadicalPtBr(kv.Key) == rad && rad.Length >= 4)
                    {
                        Registrar(kv.Key, 0.65);
                        foreach (var s in kv.Value)
                        {
                            Registrar(s, 0.65);
                            string radSin = RadicalPtBr(s);
                            if (radSin != s) Registrar(radSin, 0.55);
                        }
                        break;
                    }
                }
            }
        }

        return [.. pesos.Select(kv => (kv.Key, kv.Value))];
    }

    /// <summary>Classifica a intenção do pedido para ajustar o orçamento de instruções no prompt.</summary>
    public static IntencaoPedido ClassificarIntencao(string pedido)
    {
        string s = MemoriaAgente.Simples(pedido ?? "");
        if (s.StartsWith("[reuniao]", StringComparison.Ordinal)) return IntencaoPedido.Reuniao;
        if (s.StartsWith("[organiz", StringComparison.Ordinal)) return IntencaoPedido.Organizacao;

        if (Regex.IsMatch(s, @"\b(quarto|sala|movel|moveis|sofa|cadeira|mesa|parede|decora\w*|coloc\w*|teleporte|wired|piso|tapete|planta)\b"))
            return IntencaoPedido.ObraQuarto;

        if (Regex.IsMatch(s, @"\b(quadro|kanban|tarefa\w*|card\w*|cartao|anotac\w*|recado\w*|conclu\w*|checklist|pendenc\w*|backlog)\b"))
            return IntencaoPedido.Quadro;

        if (Regex.IsMatch(s, @"\b(codigo|site|pagina|html|css|js|javascript|python|node|csharp|dotnet|arquivo\w*|pasta|projeto|bug|erro|corrig\w*|arrum\w*|test\w*|playwright|navegador|pesquis\w*|busca\w*|relatori\w*|crie|cria|constru\w*|desenvolv\w*|implement\w*|api|json|banco|script|app|sistema)\b"))
            return IntencaoPedido.CodigoOuWeb;

        return IntencaoPedido.ConversaSimples;
    }

    /// <summary>Corta texto preservando a parte mais recente quando ultrapassa o limite.</summary>
    public static string AplicarOrcamentoTexto(string texto, int maxChars, bool manterFim = true)
    {
        if (string.IsNullOrEmpty(texto) || maxChars <= 0 || texto.Length <= maxChars)
            return texto ?? "";
        if (maxChars <= 2) return texto[..maxChars];
        return manterFim ? "…" + texto[^(maxChars - 1)..] : texto[..(maxChars - 1)] + "…";
    }
}

/// <summary>
/// Cache leve em disco de vetores de embedding (SHA-256 -> float[]) com integração opcional ao Ollama local.
/// </summary>
sealed class IndiceVetorial
{
    static readonly HttpClient HttpOllama = new() { Timeout = TimeSpan.FromMilliseconds(1500) };
    static readonly string[] ModelosPreferidos = ["nomic-embed-text", "mxbai-embed-large", "all-minilm"];

    readonly string caminhoCache;
    readonly Lock trava = new();
    Dictionary<string, float[]>? cache;
    bool sujo;

    public IndiceVetorial(string caminhoCache)
    {
        this.caminhoCache = caminhoCache;
    }

    public static string HashTexto(string texto) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(texto ?? "")));

    public static double SimilaridadeCosseno(float[]? a, float[]? b)
    {
        if (a is null || b is null || a.Length == 0 || a.Length != b.Length) return 0;
        double dot = 0, na = 0, nb = 0;
        for (int i = 0; i < a.Length; i++)
        {
            dot += a[i] * b[i];
            na += a[i] * a[i];
            nb += b[i] * b[i];
        }
        double denom = Math.Sqrt(na) * Math.Sqrt(nb);
        return denom <= 1e-12 ? 0 : dot / denom;
    }

    void GarantirCache()
    {
        if (cache is not null) return;
        try
        {
            if (File.Exists(caminhoCache))
                cache = JsonSerializer.Deserialize<Dictionary<string, float[]>>(File.ReadAllText(caminhoCache, Encoding.UTF8)) ?? [];
            else
                cache = [];
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or JsonException)
        {
            cache = [];
        }
    }

    public async Task<float[]?> ObterVetorAsync(string texto, Func<string, CancellationToken, Task<float[]?>> embedder, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(texto)) return null;
        string hash = HashTexto(texto);
        lock (trava)
        {
            GarantirCache();
            if (cache!.TryGetValue(hash, out var salvo)) return salvo;
        }

        float[]? gerado;
        try { gerado = await embedder(texto, ct); }
        catch (Exception) when (!ct.IsCancellationRequested) { return null; }

        if (gerado is null || gerado.Length == 0) return null;
        lock (trava)
        {
            GarantirCache();
            cache![hash] = gerado;
            sujo = true;
        }
        return gerado;
    }

    public void Salvar()
    {
        Dictionary<string, float[]>? copia = null;
        lock (trava)
        {
            if (!sujo || cache is null) return;
            copia = new Dictionary<string, float[]>(cache);
            sujo = false;
        }
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(caminhoCache)!);
            string tmp = $"{caminhoCache}.{Guid.NewGuid():N}.tmp";
            File.WriteAllText(tmp, JsonSerializer.Serialize(copia), Encoding.UTF8);
            File.Move(tmp, caminhoCache, overwrite: true);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
    }

    /// <summary>Tenta gerar embedding via Ollama local se algum modelo conhecido de embedding estiver instalado.</summary>
    public static async Task<float[]?> EmbedOllamaAsync(string texto, CancellationToken ct)
    {
        try
        {
            using var limite = CancellationTokenSource.CreateLinkedTokenSource(ct);
            limite.CancelAfter(TimeSpan.FromMilliseconds(1500));

            string tags = await HttpOllama.GetStringAsync("http://127.0.0.1:11434/api/tags", limite.Token);
            using var docTags = JsonDocument.Parse(tags);
            if (!docTags.RootElement.TryGetProperty("models", out var models) || models.ValueKind != JsonValueKind.Array)
                return null;

            var disponiveis = models.EnumerateArray()
                .Select(m => m.Texto("name") ?? "")
                .Where(n => n.Length > 0)
                .ToList();
            string? escolhido = ModelosPreferidos.Select(p => disponiveis.FirstOrDefault(d => d.StartsWith(p, StringComparison.OrdinalIgnoreCase))).FirstOrDefault(x => x is not null);
            if (escolhido is null) return null;

            using var resp = await HttpOllama.PostAsJsonAsync("http://127.0.0.1:11434/api/embed", new { model = escolhido, input = texto }, limite.Token);
            if (resp.IsSuccessStatusCode)
            {
                using var doc = JsonDocument.Parse(await resp.Content.ReadAsStringAsync(limite.Token));
                if (doc.RootElement.TryGetProperty("embeddings", out var embs) && embs.ValueKind == JsonValueKind.Array && embs.GetArrayLength() > 0)
                    return LerVetor(embs[0]);
            }

            using var respAntiga = await HttpOllama.PostAsJsonAsync("http://127.0.0.1:11434/api/embeddings", new { model = escolhido, prompt = texto }, limite.Token);
            if (!respAntiga.IsSuccessStatusCode) return null;
            using var docAntiga = JsonDocument.Parse(await respAntiga.Content.ReadAsStringAsync(limite.Token));
            return docAntiga.RootElement.TryGetProperty("embedding", out var emb) ? LerVetor(emb) : null;
        }
        catch (Exception) when (!ct.IsCancellationRequested)
        {
            return null;
        }
    }

    static float[]? LerVetor(JsonElement el)
    {
        if (el.ValueKind != JsonValueKind.Array || el.GetArrayLength() == 0) return null;
        var v = new float[el.GetArrayLength()];
        int i = 0;
        foreach (var item in el.EnumerateArray())
        {
            if (item.ValueKind != JsonValueKind.Number) return null;
            v[i++] = (float)item.GetDouble();
        }
        return v;
    }
}
