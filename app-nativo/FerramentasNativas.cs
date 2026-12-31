using System.Collections.Concurrent;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Net.Http;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace HotelAurora;

sealed class MensagemChatApi
{
    public string Role { get; set; } = "user";
    public string? Content { get; set; }
    public string? ToolCallId { get; set; }
    public string? Name { get; set; }
    public List<ChamadaFerramenta>? ToolCalls { get; set; }
    public string? ImagemBase64 { get; set; }
}

sealed record ChamadaFerramenta(string Id, string Nome, string ArgumentosJson);

sealed record RequisicaoChatNativa(
    List<MensagemChatApi> Mensagens,
    bool UsarFerramentas,
    bool UsarStream,
    bool UsarVisao,
    bool UsarStreamOptions = true,
    bool IncluirPlano = false);

sealed record RespostaChatNativa(
    string Texto,
    List<ChamadaFerramenta> Chamadas,
    int Tokens,
    int CodigoHttp = 200,
    string? Erro = null);

sealed class CapacidadesModelo
{
    public bool SuportaVisao { get; set; } = true;
    public bool SuportaStreamOptions { get; set; } = true;
    public bool SuportaTools { get; set; } = true;
    public bool SuportaStream { get; set; } = true;
}

sealed class ContextoFerramentas
{
    public required string PastaBase { get; init; }
    public Func<string, string?>? AoQuadro { get; init; }
    public Func<string?, Task<JsonElement>>? Construir { get; init; }
    public Func<string, string, CancellationToken, Task<(bool Passou, string Log)>>? TestarNavegador { get; init; }
    public Func<string, CancellationToken, Task<string>>? BuscarWeb { get; init; }
    public Func<string, CancellationToken, Task<string>>? LerUrl { get; init; }
    public Func<string, string, CancellationToken, Task<string>>? RodarTeste { get; init; }
    public NivelAutonomia Autonomia { get; init; } = NivelAutonomia.Equilibrado;
    public Func<string, string, Task<bool>>? ConfirmarAcaoSensivel { get; init; }
    public int ChamadasExecutadas { get; set; }
    public bool PermitirProporPlano { get; init; }
    public string? BlocoPlanoGerado { get; set; }
    public List<string> MarcasMemoria { get; } = [];
}

/// <summary>
/// Persiste histórico estruturado (user/assistant) para APIs, Ollama e LM Studio.
/// </summary>
sealed class SessaoChatApi
{
    const int MaxMensagens = 20;
    const int MaxCharsMensagem = 4000;
    static readonly JsonSerializerOptions JsonOpts = new() { WriteIndented = true };

    public string Caminho { get; }

    public SessaoChatApi(string pastaAgente)
    {
        Caminho = Path.Combine(pastaAgente, "sessao-api.json");
    }

    public List<MensagemChatApi> Carregar()
    {
        try
        {
            if (!File.Exists(Caminho)) return [];
            var lista = JsonSerializer.Deserialize<List<MensagemChatApi>>(File.ReadAllText(Caminho, Encoding.UTF8)) ?? [];
            return [.. lista.Where(m => m.Role is "user" or "assistant" && !string.IsNullOrWhiteSpace(m.Content)).TakeLast(MaxMensagens)];
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or JsonException)
        {
            return [];
        }
    }

    public void RegistrarTurno(string mensagemUsuario, string respostaAssistente)
    {
        try
        {
            var lista = Carregar();
            lista.Add(new MensagemChatApi { Role = "user", Content = Truncar(mensagemUsuario) });
            if (!string.IsNullOrWhiteSpace(respostaAssistente))
                lista.Add(new MensagemChatApi { Role = "assistant", Content = Truncar(respostaAssistente) });
            if (lista.Count > MaxMensagens)
                lista = [.. lista.TakeLast(MaxMensagens)];
            Directory.CreateDirectory(Path.GetDirectoryName(Caminho)!);
            string tmp = $"{Caminho}.{Guid.NewGuid():N}.tmp";
            File.WriteAllText(tmp, JsonSerializer.Serialize(lista, JsonOpts), Encoding.UTF8);
            File.Move(tmp, Caminho, overwrite: true);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
    }

    public void Limpar()
    {
        try { if (File.Exists(Caminho)) File.Delete(Caminho); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
    }

    static string Truncar(string s) => s.Length <= MaxCharsMensagem ? s : s[..MaxCharsMensagem] + "…";
}

/// <summary>
/// Acumula fragmentos SSE (OpenAI /chat/completions) e NDJSON (Ollama /api/chat).
/// </summary>
static class LeitorStreamApi
{
    public sealed class FragmentoTool
    {
        public string Id { get; set; } = "";
        public string Nome { get; set; } = "";
        public StringBuilder Argumentos { get; } = new();
    }

    public sealed class EstadoStream
    {
        public StringBuilder Texto { get; } = new();
        public Dictionary<int, FragmentoTool> Tools { get; } = [];
        public int Tokens { get; set; }
        public bool Concluido { get; set; }
        public string? Erro { get; set; }

        public List<ChamadaFerramenta> ConstruirChamadas() =>
            [.. Tools.OrderBy(kv => kv.Key)
                .Select(kv => new ChamadaFerramenta(
                    string.IsNullOrWhiteSpace(kv.Value.Id) ? $"call_{kv.Key}" : kv.Value.Id,
                    kv.Value.Nome,
                    kv.Value.Argumentos.Length == 0 ? "{}" : kv.Value.Argumentos.ToString()))
                .Where(c => c.Nome.Length > 0)];
    }

    public static string? ProcessarLinhaSse(string linha, EstadoStream estado)
    {
        if (string.IsNullOrWhiteSpace(linha)) return null;
        string s = linha.Trim();
        if (!s.StartsWith("data:", StringComparison.OrdinalIgnoreCase)) return null;
        string payload = s[5..].Trim();
        if (payload == "[DONE]") { estado.Concluido = true; return null; }
        if (payload.Length == 0 || !payload.StartsWith('{')) return null;

        try
        {
            using var doc = JsonDocument.Parse(payload);
            var root = doc.RootElement;
            if (root.TryGetProperty("error", out var erroEl))
            {
                estado.Erro = erroEl.ValueKind == JsonValueKind.Object ? erroEl.Texto("message") ?? erroEl.GetRawText() : erroEl.ToString();
                return null;
            }
            if (root.TryGetProperty("usage", out var usage) && usage.ValueKind == JsonValueKind.Object)
            {
                int total = (int)(usage.Num("total_tokens") ?? 0);
                if (total > 0) estado.Tokens = total;
            }
            if (!root.TryGetProperty("choices", out var choices) || choices.ValueKind != JsonValueKind.Array || choices.GetArrayLength() == 0)
                return null;

            var choice = choices[0];
            string? deltaTexto = null;
            if (choice.TryGetProperty("delta", out var delta) && delta.ValueKind == JsonValueKind.Object)
            {
                if (delta.TryGetProperty("content", out var contentEl) && contentEl.ValueKind == JsonValueKind.String)
                {
                    deltaTexto = contentEl.GetString();
                    if (!string.IsNullOrEmpty(deltaTexto)) estado.Texto.Append(deltaTexto);
                }
                if (delta.TryGetProperty("tool_calls", out var tcs) && tcs.ValueKind == JsonValueKind.Array)
                {
                    foreach (var tc in tcs.EnumerateArray())
                    {
                        int idx = tc.Int("index", 0);
                        if (!estado.Tools.TryGetValue(idx, out var frag))
                            estado.Tools[idx] = frag = new FragmentoTool();
                        if (tc.Texto("id") is { Length: > 0 } id) frag.Id = id;
                        if (tc.TryGetProperty("function", out var fn) && fn.ValueKind == JsonValueKind.Object)
                        {
                            if (fn.Texto("name") is { Length: > 0 } nome) frag.Nome = nome;
                            if (fn.Texto("arguments") is { Length: > 0 } args) frag.Argumentos.Append(args);
                        }
                    }
                }
            }
            return deltaTexto;
        }
        catch (JsonException) { return null; }
    }

    public static string? ProcessarLinhaOllama(string linha, EstadoStream estado)
    {
        if (string.IsNullOrWhiteSpace(linha)) return null;
        string s = linha.Trim();
        if (!s.StartsWith('{')) return null;

        try
        {
            using var doc = JsonDocument.Parse(s);
            var root = doc.RootElement;
            if (root.Texto("error") is { Length: > 0 } err)
            {
                estado.Erro = err;
                return null;
            }
            string? deltaTexto = null;
            if (root.TryGetProperty("message", out var msg) && msg.ValueKind == JsonValueKind.Object)
            {
                if (msg.Texto("content") is { Length: > 0 } c)
                {
                    deltaTexto = c;
                    estado.Texto.Append(c);
                }
                if (msg.TryGetProperty("tool_calls", out var tcs) && tcs.ValueKind == JsonValueKind.Array)
                {
                    int i = estado.Tools.Count;
                    foreach (var tc in tcs.EnumerateArray())
                    {
                        if (tc.TryGetProperty("function", out var fn) && fn.ValueKind == JsonValueKind.Object)
                        {
                            string nome = fn.Texto("name") ?? "";
                            if (nome.Length == 0) continue;
                            string argsJson = fn.TryGetProperty("arguments", out var argsEl)
                                ? argsEl.ValueKind == JsonValueKind.String ? argsEl.GetString() ?? "{}" : argsEl.GetRawText()
                                : "{}";
                            var frag = new FragmentoTool { Id = tc.Texto("id") ?? $"ollama_{i}", Nome = nome };
                            frag.Argumentos.Append(argsJson);
                            estado.Tools[i++] = frag;
                        }
                    }
                }
            }
            if (root.Campo("done")?.ValueKind == JsonValueKind.True)
            {
                estado.Concluido = true;
                int promptTokens = (int)(root.Num("prompt_eval_count") ?? 0);
                int evalTokens = (int)(root.Num("eval_count") ?? 0);
                if (promptTokens + evalTokens > 0) estado.Tokens = promptTokens + evalTokens;
            }
            return deltaTexto;
        }
        catch (JsonException) { return null; }
    }
}

/// <summary>
/// Motor nativo de ferramentas (Tool Calling) para APIs compatíveis com OpenAI, Ollama e LM Studio.
/// Todas as operações de arquivo ficam confinadas à pasta base do pedido.
/// </summary>
static class FerramentasNativas
{
    public const int MaxRodadasFerramentas = 12;
    const int MaxArquivosLista = 200;
    const int MaxBytesLeitura = 32 * 1024;
    const int MaxLinhasLeitura = 300;
    const int MaxBytesEscrita = 256 * 1024;
    const int MaxOcorrenciasBusca = 50;

    static readonly HashSet<string> PastasIgnoradas = new(StringComparer.OrdinalIgnoreCase)
    {
        ".git", "node_modules", "bin", "obj", "__pycache__",
    };

    static readonly ConcurrentDictionary<string, CapacidadesModelo> CacheCapacidades = new(StringComparer.OrdinalIgnoreCase);

    public static CapacidadesModelo ObterCapacidades(string chave) =>
        CacheCapacidades.GetOrAdd(chave, _ => new CapacidadesModelo());

    public static void ResetarCapacidades(string chave) => CacheCapacidades.TryRemove(chave, out _);

    /// <summary>Resolve um caminho relativo garantindo confinamento estrito à pastaBase.</summary>
    public static string ResolverSeguro(string pastaBase, string? relativo)
    {
        string raiz = Path.GetFullPath(pastaBase).TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar);
        string limpo = (relativo ?? "").Trim();
        if (limpo.Length == 0 || limpo == ".") return raiz;

        if (Path.IsPathRooted(limpo))
            throw new UnauthorizedAccessException("Caminho absoluto não é permitido; use caminho relativo.");

        var partes = limpo.Replace('\\', '/').Split('/', StringSplitOptions.RemoveEmptyEntries);
        if (partes.Any(p => p == ".." || p.Equals(".git", StringComparison.OrdinalIgnoreCase)))
            throw new UnauthorizedAccessException("Acesso fora da pasta do projeto ou a .git bloqueado.");

        string alvo = Path.GetFullPath(Path.Combine(raiz, limpo.Replace('/', Path.DirectorySeparatorChar)));
        if (!alvo.StartsWith(raiz + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase) &&
            !string.Equals(alvo, raiz, StringComparison.OrdinalIgnoreCase))
            throw new UnauthorizedAccessException("Caminho fora da pasta permitida.");

        // Bloqueia symlinks/junctions em qualquer segmento existente dentro da pasta base.
        string atual = raiz;
        foreach (string parte in partes)
        {
            atual = Path.Combine(atual, parte);
            if (!File.Exists(atual) && !Directory.Exists(atual)) break;
            var attrs = File.GetAttributes(atual);
            if (attrs.HasFlag(FileAttributes.ReparsePoint))
                throw new UnauthorizedAccessException("Links simbólicos não são permitidos.");
        }

        return alvo;
    }

    /// <summary>Separa o prompt completo em instrução de sistema estável e fala atual do usuário.</summary>
    public static (string System, string User) SepararSystemUser(string promptCompleto)
    {
        if (string.IsNullOrEmpty(promptCompleto)) return ("", "");
        var matches = Regex.Matches(promptCompleto, @"(?m)^\[[^\r\n]+\]\s*$");
        Match? ultimo = matches.Count > 0 ? matches[^1] : null;
        if (ultimo is null || ultimo.Index == 0)
            return ("Você é um agente prestativo e objetivo do Hotel Aurora.", promptCompleto.Trim());
        string sys = promptCompleto[..ultimo.Index].Trim();
        string usr = promptCompleto[ultimo.Index..].Trim();
        return (sys.Length > 0 ? sys : "Você é um agente prestativo e objetivo do Hotel Aurora.", usr);
    }

    public static object[] DefinicoesOpenAi(bool incluirQuarto, bool incluirQuadro, bool incluirNavegador, bool incluirPlano = false)
    {
        var lista = new List<object>
        {
            Tool("listar_arquivos", "Lista arquivos e pastas dentro da pasta de trabalho.", new
            {
                type = "object",
                properties = new
                {
                    caminho = new { type = "string", description = "Subpasta relativa (opcional)." },
                    filtro = new { type = "string", description = "Padrão de nome, ex.: *.html (opcional)." },
                },
            }),
            Tool("ler_arquivo", "Lê um arquivo UTF-8 com numeração de linhas.", new
            {
                type = "object",
                properties = new
                {
                    caminho = new { type = "string", description = "Caminho relativo do arquivo." },
                    inicio_linha = new { type = "integer", description = "Linha inicial (1-based, opcional)." },
                    fim_linha = new { type = "integer", description = "Linha final (inclusiva, opcional)." },
                },
                required = new[] { "caminho" },
            }),
            Tool("escrever_arquivo", "Cria ou sobrescreve um arquivo UTF-8 na pasta de trabalho.", new
            {
                type = "object",
                properties = new
                {
                    caminho = new { type = "string", description = "Caminho relativo do arquivo." },
                    conteudo = new { type = "string", description = "Conteúdo completo do arquivo." },
                },
                required = new[] { "caminho", "conteudo" },
            }),
            Tool("editar_arquivo", "Substitui um trecho exato de texto em um arquivo existente.", new
            {
                type = "object",
                properties = new
                {
                    caminho = new { type = "string", description = "Caminho relativo do arquivo." },
                    buscar = new { type = "string", description = "Trecho exato a substituir." },
                    substituir = new { type = "string", description = "Novo texto." },
                    todas = new { type = "boolean", description = "Substituir todas as ocorrências (padrão false)." },
                },
                required = new[] { "caminho", "buscar", "substituir" },
            }),
            Tool("buscar_texto", "Busca texto (case-insensitive) em arquivos da pasta de trabalho.", new
            {
                type = "object",
                properties = new
                {
                    termo = new { type = "string", description = "Texto a procurar." },
                    caminho = new { type = "string", description = "Subpasta relativa (opcional)." },
                },
                required = new[] { "termo" },
            }),
            Tool("salvar_memoria", "Salva, corrige ou esquece um fato na memória do agente ou da sala.", new
            {
                type = "object",
                properties = new
                {
                    acao = new { type = "string", description = "adicionar, corrigir, esquecer ou adicionar_sala." },
                    texto = new { type = "string", description = "Fato curto e completo." },
                    linha = new { type = "integer", description = "Número da linha para corrigir ou esquecer." },
                },
                required = new[] { "acao" },
            }),
        };

        if (incluirQuadro)
        {
            lista.Add(Tool("atualizar_quadro", "Executa operações JSON no Quadro de Recados/Kanban.", new
            {
                type = "object",
                properties = new
                {
                    operacoes_json = new { type = "string", description = "Objeto ou array JSON de operações do quadro." },
                },
                required = new[] { "operacoes_json" },
            }));
        }

        if (incluirQuarto)
        {
            lista.Add(Tool("agir_no_quarto", "Executa ações JSON de construção/decoração no quarto.", new
            {
                type = "object",
                properties = new
                {
                    operacoes_json = new { type = "string", description = "Lista JSON de ações do quarto." },
                },
                required = new[] { "operacoes_json" },
            }));
        }

        if (incluirNavegador)
        {
            lista.Add(Tool("testar_navegador", "Testa uma página HTML local com Playwright no Edge sem janela.", new
            {
                type = "object",
                properties = new
                {
                    caminho_html = new { type = "string", description = "Caminho relativo do HTML, ex.: index.html." },
                },
                required = new[] { "caminho_html" },
            }));
        }

        if (incluirPlano)
        {
            lista.Add(Tool("propor_plano", "Propõe um plano estruturado para o chefe revisar e aprovar antes de executar um pedido grande.", new
            {
                type = "object",
                properties = new
                {
                    plano_json = new { type = "string", description = "Objeto JSON com titulo, resumo, etapas (array) e riscos (array)." },
                },
                required = new[] { "plano_json" },
            }));
        }

        lista.Add(Tool("buscar_web", "Pesquisa na web e retorna títulos, URLs e trechos relevantes.", new
        {
            type = "object",
            properties = new
            {
                consulta = new { type = "string", description = "Termos da pesquisa." },
            },
            required = new[] { "consulta" },
        }));

        lista.Add(Tool("ler_url", "Baixa uma página web pública (http/https) e extrai o texto principal.", new
        {
            type = "object",
            properties = new
            {
                url = new { type = "string", description = "Endereço HTTP/HTTPS público." },
            },
            required = new[] { "url" },
        }));

        lista.Add(Tool("rodar_teste", "Executa comando de teste seguro da allowlist (node --test, npm test, python -m unittest, pytest, dotnet test/build) na pasta de trabalho.", new
        {
            type = "object",
            properties = new
            {
                comando = new { type = "string", description = "Comando permitido, ex.: node --test test.mjs" },
            },
            required = new[] { "comando" },
        }));

        return [.. lista];

        static object Tool(string name, string description, object parameters) =>
            new { type = "function", function = new { name, description, parameters } };
    }

    public static object SerializarMensagensOpenAi(IReadOnlyList<MensagemChatApi> mensagens, bool usarVisao)
    {
        var lista = new List<object>(mensagens.Count);
        foreach (var m in mensagens)
        {
            if (m.Role == "tool")
            {
                lista.Add(new { role = "tool", tool_call_id = m.ToolCallId ?? "call_0", name = m.Name ?? "tool", content = m.Content ?? "" });
                continue;
            }
            if (m.Role == "assistant" && m.ToolCalls is { Count: > 0 })
            {
                lista.Add(new
                {
                    role = "assistant",
                    content = string.IsNullOrEmpty(m.Content) ? null : m.Content,
                    tool_calls = m.ToolCalls.Select(tc => new
                    {
                        id = tc.Id,
                        type = "function",
                        function = new { name = tc.Nome, arguments = tc.ArgumentosJson },
                    }).ToArray(),
                });
                continue;
            }
            if (m.Role == "user" && usarVisao && !string.IsNullOrEmpty(m.ImagemBase64))
            {
                lista.Add(new
                {
                    role = "user",
                    content = new object[]
                    {
                        new { type = "text", text = m.Content ?? "" },
                        new { type = "image_url", image_url = new { url = $"data:image/png;base64,{m.ImagemBase64}" } },
                    },
                });
                continue;
            }
            lista.Add(new { role = m.Role, content = m.Content ?? "" });
        }
        return lista;
    }

    public static object SerializarMensagensOllama(IReadOnlyList<MensagemChatApi> mensagens, bool usarVisao)
    {
        var lista = new List<object>(mensagens.Count);
        foreach (var m in mensagens)
        {
            if (m.Role == "tool")
            {
                lista.Add(new { role = "tool", content = m.Content ?? "" });
                continue;
            }
            if (m.Role == "assistant" && m.ToolCalls is { Count: > 0 })
            {
                lista.Add(new
                {
                    role = "assistant",
                    content = m.Content ?? "",
                    tool_calls = m.ToolCalls.Select(tc =>
                    {
                        object argsObj = new { };
                        try { argsObj = JsonSerializer.Deserialize<JsonElement>(tc.ArgumentosJson); }
                        catch (JsonException) { }
                        return new { function = new { name = tc.Nome, arguments = argsObj } };
                    }).ToArray(),
                });
                continue;
            }
            if (m.Role == "user" && usarVisao && !string.IsNullOrEmpty(m.ImagemBase64))
            {
                lista.Add(new { role = "user", content = m.Content ?? "", images = new[] { m.ImagemBase64 } });
                continue;
            }
            lista.Add(new { role = m.Role, content = m.Content ?? "" });
        }
        return lista;
    }

    public static async Task<string> ExecutarFerramentaAsync(ChamadaFerramenta chamada, ContextoFerramentas ctx, CancellationToken ct)
    {
        JsonElement args = default;
        try
        {
            using var doc = JsonDocument.Parse(string.IsNullOrWhiteSpace(chamada.ArgumentosJson) ? "{}" : chamada.ArgumentosJson);
            args = doc.RootElement.Clone();
        }
        catch (JsonException e)
        {
            return $"Erro: argumentos JSON inválidos ({e.Message}).";
        }

        try
        {
            ctx.ChamadasExecutadas++;
            bool sensivel = chamada.Nome is "escrever_arquivo" or "editar_arquivo" or "agir_no_quarto" or "atualizar_quadro" or "rodar_teste";
            if (sensivel && ctx.Autonomia == NivelAutonomia.Supervisionado && ctx.ConfirmarAcaoSensivel is not null)
            {
                string resumo = chamada.Nome switch
                {
                    "escrever_arquivo" or "editar_arquivo" => args.Texto("caminho") ?? chamada.Nome,
                    "rodar_teste" => args.Texto("comando") ?? chamada.Nome,
                    _ => chamada.Nome,
                };
                if (!await ctx.ConfirmarAcaoSensivel(chamada.Nome, resumo))
                    return "Ação recusada pelo chefe. Pergunte como ele prefere prosseguir.";
            }

            return chamada.Nome switch
            {
                "listar_arquivos" => ListarArquivos(ctx.PastaBase, args.Texto("caminho"), args.Texto("filtro")),
                "ler_arquivo" => LerArquivo(ctx.PastaBase, args.Texto("caminho") ?? "", args.Num("inicio_linha"), args.Num("fim_linha")),
                "escrever_arquivo" => EscreverArquivo(ctx.PastaBase, args.Texto("caminho") ?? "", args.Texto("conteudo") ?? ""),
                "editar_arquivo" => EditarArquivo(ctx.PastaBase, args.Texto("caminho") ?? "", args.Texto("buscar") ?? "", args.Texto("substituir") ?? "", args.Campo("todas")?.ValueKind == JsonValueKind.True),
                "buscar_texto" => BuscarTexto(ctx.PastaBase, args.Texto("termo") ?? "", args.Texto("caminho")),
                "salvar_memoria" => SalvarMemoria(ctx, args.Texto("acao") ?? "", args.Texto("texto") ?? "", args.Num("linha")),
                "atualizar_quadro" => AtualizarQuadro(ctx, args.Texto("operacoes_json") ?? ""),
                "agir_no_quarto" => await AgirNoQuartoAsync(ctx, args.Texto("operacoes_json") ?? ""),
                "testar_navegador" => await TestarNavegadorAsync(ctx, args.Texto("caminho_html") ?? "", ct),
                "propor_plano" => ProporPlano(ctx, args.Texto("plano_json") ?? ""),
                "buscar_web" => await (ctx.BuscarWeb ?? BuscarWebPadraoAsync)(args.Texto("consulta") ?? "", ct),
                "ler_url" => await (ctx.LerUrl ?? LerUrlPadraoAsync)(args.Texto("url") ?? "", ct),
                "rodar_teste" => await (ctx.RodarTeste ?? RodarTestePadraoAsync)(ctx.PastaBase, args.Texto("comando") ?? "", ct),
                _ => $"Erro: ferramenta desconhecida '{chamada.Nome}'.",
            };
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or ArgumentException or InvalidOperationException)
        {
            return $"Erro: {e.Message}";
        }
    }

    static string ListarArquivos(string pastaBase, string? subpasta, string? filtro)
    {
        string dir = ResolverSeguro(pastaBase, subpasta);
        if (!Directory.Exists(dir)) return $"Erro: pasta não encontrada: {subpasta}.";
        string padrao = string.IsNullOrWhiteSpace(filtro) ? "*" : filtro.Trim();
        var itens = new List<string>();
        var fila = new Queue<string>([dir]);
        while (fila.TryDequeue(out var atual) && itens.Count < MaxArquivosLista)
        {
            foreach (var entry in new DirectoryInfo(atual).EnumerateFileSystemInfos("*", new EnumerationOptions { IgnoreInaccessible = true, AttributesToSkip = FileAttributes.ReparsePoint | FileAttributes.System }))
            {
                if (PastasIgnoradas.Contains(entry.Name)) continue;
                string rel = Path.GetRelativePath(pastaBase, entry.FullName).Replace('\\', '/');
                if (entry is DirectoryInfo)
                {
                    fila.Enqueue(entry.FullName);
                    if (padrao == "*") itens.Add(rel + "/");
                }
                else if (padrao == "*" || CombinaFiltro(entry.Name, padrao))
                {
                    itens.Add(rel);
                }
                if (itens.Count >= MaxArquivosLista) break;
            }
        }
        return itens.Count == 0 ? "(nenhum arquivo encontrado)" : string.Join('\n', itens.OrderBy(x => x, StringComparer.OrdinalIgnoreCase));
    }

    static bool CombinaFiltro(string nome, string filtro)
    {
        string regex = "^" + Regex.Escape(filtro).Replace("\\*", ".*").Replace("\\?", ".") + "$";
        return Regex.IsMatch(nome, regex, RegexOptions.IgnoreCase);
    }

    static string LerArquivo(string pastaBase, string caminho, double? inicioOpt, double? fimOpt)
    {
        if (string.IsNullOrWhiteSpace(caminho)) return "Erro: informe o caminho.";
        string alvo = ResolverSeguro(pastaBase, caminho);
        if (!File.Exists(alvo)) return $"Erro: arquivo não encontrado: {caminho}.";
        var info = new FileInfo(alvo);
        if (info.Length > 2 * 1024 * 1024) return "Erro: arquivo grande demais para leitura direta.";

        var linhas = File.ReadAllLines(alvo, Encoding.UTF8);
        int inicio = Math.Max(1, (int)(inicioOpt ?? 1));
        int fim = Math.Min(linhas.Length, (int)(fimOpt ?? (inicio + MaxLinhasLeitura - 1)));
        if (fim - inicio + 1 > MaxLinhasLeitura) fim = inicio + MaxLinhasLeitura - 1;
        if (inicio > linhas.Length) return $"({caminho}: {linhas.Length} linhas; início {inicio} além do fim)";

        var sb = new StringBuilder();
        for (int i = inicio; i <= fim; i++)
        {
            string l = $"{i}: {linhas[i - 1]}";
            if (sb.Length + l.Length + 1 > MaxBytesLeitura)
            {
                sb.AppendLine("… (truncado pelo limite de 32 KB)");
                break;
            }
            sb.AppendLine(l);
        }
        return sb.ToString().TrimEnd();
    }

    static string EscreverArquivo(string pastaBase, string caminho, string conteudo)
    {
        if (string.IsNullOrWhiteSpace(caminho)) return "Erro: informe o caminho.";
        if (Encoding.UTF8.GetByteCount(conteudo) > MaxBytesEscrita)
            return "Erro: conteúdo excede o limite de 256 KB.";
        string alvo = ResolverSeguro(pastaBase, caminho);
        string? pai = Path.GetDirectoryName(alvo);
        if (!string.IsNullOrEmpty(pai)) Directory.CreateDirectory(pai);
        File.WriteAllText(alvo, conteudo, new UTF8Encoding(false));
        return $"Arquivo salvo: {caminho} ({conteudo.Length} caracteres).";
    }

    static string EditarArquivo(string pastaBase, string caminho, string buscar, string substituir, bool todas)
    {
        if (string.IsNullOrWhiteSpace(caminho) || string.IsNullOrEmpty(buscar))
            return "Erro: informe caminho e texto a buscar.";
        string alvo = ResolverSeguro(pastaBase, caminho);
        if (!File.Exists(alvo)) return $"Erro: arquivo não encontrado: {caminho}.";
        string atual = File.ReadAllText(alvo, Encoding.UTF8);

        int primeiro = atual.IndexOf(buscar, StringComparison.Ordinal);
        if (primeiro < 0) return $"Erro: trecho não encontrado em {caminho}.";
        int segundo = atual.IndexOf(buscar, primeiro + Math.Max(1, buscar.Length), StringComparison.Ordinal);
        if (!todas && segundo >= 0)
            return $"Erro: trecho aparece mais de uma vez em {caminho}. Informe mais contexto ou use todas=true.";

        string novo = todas ? atual.Replace(buscar, substituir, StringComparison.Ordinal)
            : string.Concat(atual.AsSpan(0, primeiro), substituir, atual.AsSpan(primeiro + buscar.Length));
        if (Encoding.UTF8.GetByteCount(novo) > MaxBytesEscrita)
            return "Erro: arquivo resultante excede 256 KB.";
        File.WriteAllText(alvo, novo, new UTF8Encoding(false));
        return $"Arquivo editado: {caminho}.";
    }

    static string BuscarTexto(string pastaBase, string termo, string? subpasta)
    {
        if (string.IsNullOrWhiteSpace(termo)) return "Erro: informe o termo de busca.";
        string dir = ResolverSeguro(pastaBase, subpasta);
        if (!Directory.Exists(dir)) return $"Erro: pasta não encontrada: {subpasta}.";

        var achados = new List<string>();
        var fila = new Queue<string>([dir]);
        while (fila.TryDequeue(out var atual) && achados.Count < MaxOcorrenciasBusca)
        {
            foreach (var entry in new DirectoryInfo(atual).EnumerateFileSystemInfos("*", new EnumerationOptions { IgnoreInaccessible = true, AttributesToSkip = FileAttributes.ReparsePoint | FileAttributes.System }))
            {
                if (PastasIgnoradas.Contains(entry.Name)) continue;
                if (entry is DirectoryInfo) { fila.Enqueue(entry.FullName); continue; }
                var fi = (FileInfo)entry;
                if (fi.Length > 512 * 1024) continue;
                string rel = Path.GetRelativePath(pastaBase, fi.FullName).Replace('\\', '/');
                try
                {
                    string[] linhas = File.ReadAllLines(fi.FullName, Encoding.UTF8);
                    for (int i = 0; i < linhas.Length && achados.Count < MaxOcorrenciasBusca; i++)
                    {
                        if (linhas[i].Contains(termo, StringComparison.OrdinalIgnoreCase))
                        {
                            string trecho = linhas[i].Trim();
                            if (trecho.Length > 140) trecho = trecho[..140] + "…";
                            achados.Add($"{rel}:{i + 1}: {trecho}");
                        }
                    }
                }
                catch (Exception e) when (e is IOException or UnauthorizedAccessException or DecoderFallbackException) { }
            }
        }
        return achados.Count == 0 ? "(nenhuma ocorrência)" : string.Join('\n', achados);
    }

    static string SalvarMemoria(ContextoFerramentas ctx, string acao, string texto, double? linhaOpt)
    {
        string a = MemoriaAgente.Simples(acao);
        string limpo = texto.Trim();
        int linha = (int)(linhaOpt ?? 0);
        string marca = a switch
        {
            "adicionar" when limpo.Length >= 3 => $"[MEMORIA: {limpo}]",
            "adicionar_sala" when limpo.Length >= 3 => $"[MEMORIA_SALA: {limpo}]",
            "corrigir" when linha > 0 && limpo.Length >= 3 => $"[CORRIGIR {linha}: {limpo}]",
            "esquecer" when linha > 0 => $"[ESQUECER {linha}]",
            _ => "",
        };
        if (marca.Length == 0) return "Erro: parâmetros inválidos para salvar_memoria.";
        ctx.MarcasMemoria.Add(marca);
        return $"Registrado para memória: {marca}";
    }

    static string AtualizarQuadro(ContextoFerramentas ctx, string operacoesJson)
    {
        if (ctx.AoQuadro is null) return "Erro: quadro indisponível neste contexto.";
        if (string.IsNullOrWhiteSpace(operacoesJson)) return "Erro: operacoes_json vazio.";
        string bloco = $"[QUADRO]\n{operacoesJson}\n[/QUADRO]";
        return ctx.AoQuadro(bloco) ?? "Nenhuma alteração aplicada ao quadro (verifique o JSON ou se já foi aplicada).";
    }

    static async Task<string> AgirNoQuartoAsync(ContextoFerramentas ctx, string operacoesJson)
    {
        if (ctx.Construir is null) return "Erro: ações do quarto indisponíveis neste contexto.";
        if (string.IsNullOrWhiteSpace(operacoesJson)) return "Erro: operacoes_json vazio.";
        string bloco = $"[QUARTO]\n{operacoesJson}\n[/QUARTO]";
        var r = await ctx.Construir(bloco);
        string? retorno = r.Texto("retorno") ?? r.Texto("fala") ?? r.Texto("contexto");
        return string.IsNullOrWhiteSpace(retorno) ? "Ação executada no quarto." : retorno;
    }

    static readonly HttpClient HttpWeb = new() { Timeout = TimeSpan.FromSeconds(15) };

    public static bool UrlPublicaSegura(string? url, out Uri? uri)
    {
        uri = null;
        if (string.IsNullOrWhiteSpace(url)) return false;
        if (!Uri.TryCreate(url.Trim(), UriKind.Absolute, out var u)) return false;
        if (u.Scheme is not ("http" or "https")) return false;
        if (u.UserInfo.Length > 0) return false;
        string host = u.Host.Trim().ToLowerInvariant();
        if (host.Length == 0 || host == "localhost" || host.EndsWith(".local") || host.EndsWith(".internal") || u.IsLoopback)
            return false;

        if (IPAddress.TryParse(host, out var ip))
        {
            if (IPAddress.IsLoopback(ip)) return false;
            var b = ip.GetAddressBytes();
            if (ip.AddressFamily == System.Net.Sockets.AddressFamily.InterNetwork && b.Length == 4)
            {
                if (b[0] == 10 || b[0] == 127 || b[0] == 0) return false;
                if (b[0] == 172 && b[1] is >= 16 and <= 31) return false;
                if (b[0] == 192 && b[1] == 168) return false;
                if (b[0] == 169 && b[1] == 254) return false;
            }
            if (ip.IsIPv6LinkLocal || ip.IsIPv6SiteLocal || ip.IsIPv6Multicast) return false;
        }

        uri = u;
        return true;
    }

    public static string ExtrairTextoHtml(string? html, int maxChars = 12000)
    {
        if (string.IsNullOrWhiteSpace(html)) return "";
        string s = Regex.Replace(html, @"<!--[\s\S]*?-->", " ");
        s = Regex.Replace(s, @"<(script|style|noscript|svg)[^>]*>[\s\S]*?</\1>", " ", RegexOptions.IgnoreCase);
        s = Regex.Replace(s, @"<(br|p|div|li|tr|h[1-6])\b[^>]*>", "\n", RegexOptions.IgnoreCase);
        s = Regex.Replace(s, @"<[^>]+>", " ");
        s = WebUtility.HtmlDecode(s);
        s = Regex.Replace(s, @"[ \t]+", " ");
        s = Regex.Replace(s, @"\n{3,}", "\n\n").Trim();
        return s.Length <= maxChars ? s : s[..maxChars].TrimEnd() + "\n… (truncado)";
    }

    public static List<(string Titulo, string Url, string Trecho)> ExtrairResultadosDuckDuckGo(string? html, int limite = 6)
    {
        var lista = new List<(string, string, string)>();
        if (string.IsNullOrWhiteSpace(html)) return lista;
        var links = Regex.Matches(html, @"<a[^>]*class=""[^""]*result__a[^""]*""[^>]*href=""([^""]+)""[^>]*>([\s\S]*?)</a>", RegexOptions.IgnoreCase);
        var snippets = Regex.Matches(html, @"<a[^>]*class=""[^""]*result__snippet[^""]*""[^>]*>([\s\S]*?)</a>|<div[^>]*class=""[^""]*result__snippet[^""]*""[^>]*>([\s\S]*?)</div>", RegexOptions.IgnoreCase);
        for (int i = 0; i < links.Count && lista.Count < limite; i++)
        {
            string rawHref = WebUtility.HtmlDecode(links[i].Groups[1].Value);
            string url = rawHref;
            var uddg = Regex.Match(rawHref, @"[?&]uddg=([^&]+)");
            if (uddg.Success) url = Uri.UnescapeDataString(uddg.Groups[1].Value);
            if (!UrlPublicaSegura(url, out _)) continue;
            string titulo = ExtrairTextoHtml(links[i].Groups[2].Value, 200);
            string trecho = i < snippets.Count
                ? ExtrairTextoHtml(snippets[i].Groups[1].Success ? snippets[i].Groups[1].Value : snippets[i].Groups[2].Value, 300)
                : "";
            if (titulo.Length > 0) lista.Add((titulo, url, trecho));
        }
        return lista;
    }

    static async Task<string> BuscarWebPadraoAsync(string consulta, CancellationToken ct)
    {
        string q = (consulta ?? "").Trim();
        if (q.Length < 2) return "Erro: informe uma consulta de pesquisa.";
        try
        {
            string url = $"https://html.duckduckgo.com/html/?q={Uri.EscapeDataString(q)}";
            using var req = new HttpRequestMessage(HttpMethod.Get, url);
            req.Headers.UserAgent.ParseAdd("HotelAurora/1.0");
            using var resp = await HttpWeb.SendAsync(req, ct);
            if (!resp.IsSuccessStatusCode) return $"Erro na busca web: HTTP {(int)resp.StatusCode}.";
            string html = await resp.Content.ReadAsStringAsync(ct);
            var itens = ExtrairResultadosDuckDuckGo(html, 6);
            if (itens.Count == 0) return "Nenhum resultado encontrado.";
            return string.Join("\n\n", itens.Select((r, i) => $"{i + 1}. {r.Titulo}\n   {r.Url}{(r.Trecho.Length > 0 ? $"\n   {r.Trecho}" : "")}"));
        }
        catch (Exception e) when (e is HttpRequestException or OperationCanceledException or InvalidOperationException)
        {
            return $"Erro ao buscar na web: {e.Message}";
        }
    }

    static async Task<string> LerUrlPadraoAsync(string url, CancellationToken ct)
    {
        if (!UrlPublicaSegura(url, out var uri) || uri is null)
            return "Erro: URL inválida ou endereço privado/local bloqueado.";
        try
        {
            using var req = new HttpRequestMessage(HttpMethod.Get, uri);
            req.Headers.UserAgent.ParseAdd("HotelAurora/1.0");
            using var resp = await HttpWeb.SendAsync(req, ct);
            if (!resp.IsSuccessStatusCode) return $"Erro ao ler URL: HTTP {(int)resp.StatusCode}.";
            string html = await resp.Content.ReadAsStringAsync(ct);
            string texto = ExtrairTextoHtml(html, 12000);
            return texto.Length == 0 ? "(página sem texto legível)" : $"Fonte: {uri}\n\n{texto}";
        }
        catch (Exception e) when (e is HttpRequestException or OperationCanceledException or InvalidOperationException)
        {
            return $"Erro ao ler URL: {e.Message}";
        }
    }

    public static bool ValidarComandoTeste(string? comando, out string executavel, out string[] argumentos, out string? erro)
    {
        executavel = "";
        argumentos = [];
        erro = null;
        string cmd = (comando ?? "").Trim();
        if (cmd.Length == 0) { erro = "Informe o comando de teste."; return false; }
        if (Regex.IsMatch(cmd, @"[;&|`$><\r\n]")) { erro = "Caracteres de shell não são permitidos."; return false; }
        if (cmd.Contains("..")) { erro = "Caminho com '..' não é permitido no comando de teste."; return false; }

        var partes = cmd.Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        if (partes.Length == 0) { erro = "Comando vazio."; return false; }

        string p0 = partes[0].ToLowerInvariant();
        string p1 = partes.Length > 1 ? partes[1].ToLowerInvariant() : "";
        bool ok =
            (p0 == "node" && p1 == "--test") ||
            (p0 == "npm" && p1 == "test") ||
            (p0 is "python" or "python3" && p1 == "-m" && partes.Length >= 3 && partes[2].Equals("unittest", StringComparison.OrdinalIgnoreCase)) ||
            (p0 == "pytest") ||
            (p0 == "dotnet" && p1 is "test" or "build");

        if (!ok)
        {
            erro = "Comando fora da allowlist (permitidos: node --test, npm test, python -m unittest, pytest, dotnet test/build).";
            return false;
        }

        executavel = partes[0];
        argumentos = partes.Skip(1).ToArray();
        return true;
    }

    static async Task<string> RodarTestePadraoAsync(string pastaBase, string comando, CancellationToken ct)
    {
        if (!ValidarComandoTeste(comando, out var exe, out var args, out var erro))
            return $"Erro: {erro}";

        var inicio = new ProcessStartInfo(exe)
        {
            WorkingDirectory = pastaBase,
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            StandardOutputEncoding = Encoding.UTF8,
            StandardErrorEncoding = Encoding.UTF8,
        };
        foreach (string a in args) inicio.ArgumentList.Add(a);

        using var limite = CancellationTokenSource.CreateLinkedTokenSource(ct);
        limite.CancelAfter(TimeSpan.FromSeconds(60));
        try
        {
            using var p = Process.Start(inicio) ?? throw new IOException($"Não foi possível iniciar '{exe}'.");
            var saidaTask = p.StandardOutput.ReadToEndAsync(limite.Token);
            var erroTask = p.StandardError.ReadToEndAsync(limite.Token);
            await p.WaitForExitAsync(limite.Token);
            string log = $"{await saidaTask}\n{await erroTask}".Trim();
            if (log.Length > 16_000) log = "…\n" + log[^16_000..];
            return $"Saída ({p.ExitCode}):\n{log}";
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            return "Erro: comando de teste excedeu 60 segundos.";
        }
        catch (System.ComponentModel.Win32Exception e)
        {
            return $"Erro ao iniciar '{exe}': {e.Message}";
        }
    }

    static string ProporPlano(ContextoFerramentas ctx, string planoJson)
    {
        if (!ctx.PermitirProporPlano) return "Erro: propor_plano indisponível neste turno.";
        string limpo = planoJson.Trim();
        if (limpo.Length < 10) return "Erro: plano_json vazio ou curto demais.";
        ctx.BlocoPlanoGerado = $"[PLANO]\n{limpo}\n[/PLANO]";
        return "Plano registrado para revisão do chefe. Encerre a resposta avisando o chefe para revisar e aprovar.";
    }

    static async Task<string> TestarNavegadorAsync(ContextoFerramentas ctx, string caminhoHtml, CancellationToken ct)
    {
        if (string.IsNullOrWhiteSpace(caminhoHtml)) return "Erro: informe caminho_html.";
        string alvo = ResolverSeguro(ctx.PastaBase, caminhoHtml);
        if (!File.Exists(alvo)) return $"Erro: arquivo HTML não encontrado: {caminhoHtml}.";
        string rel = Path.GetRelativePath(ctx.PastaBase, alvo).Replace('\\', '/');
        var runner = ctx.TestarNavegador ?? Navegador.TestarAsync;
        var (ok, log) = await runner(ctx.PastaBase, rel, ct);
        return (ok ? "PASSOU\n" : "FALHOU\n") + log;
    }

    /// <summary>
    /// Executa o loop agêntico completo com ferramentas nativas, streaming, visão e fallback automático de capacidades.
    /// </summary>
    public static async Task<(string RespostaFinal, int Tokens)> ExecutarLoopAsync(
        string chaveCapacidade,
        string promptCompleto,
        SessaoChatApi? sessao,
        ContextoFerramentas ctx,
        Func<RequisicaoChatNativa, CancellationToken, Task<RespostaChatNativa>> enviar,
        string? caminhoImagem = null,
        Action<string>? aoPasso = null,
        Action<string>? aoPensar = null,
        CancellationToken ct = default,
        int maxRodadas = MaxRodadasFerramentas)
    {
        var caps = ObterCapacidades(chaveCapacidade);
        var (systemPrompt, userPrompt) = SepararSystemUser(promptCompleto);

        var mensagens = new List<MensagemChatApi>();
        if (systemPrompt.Length > 0)
            mensagens.Add(new MensagemChatApi { Role = "system", Content = systemPrompt });

        if (sessao is not null)
            mensagens.AddRange(sessao.Carregar());

        string? imgBase64 = null;
        if (!string.IsNullOrEmpty(caminhoImagem) && File.Exists(caminhoImagem) && caps.SuportaVisao)
        {
            try
            {
                var fi = new FileInfo(caminhoImagem);
                if (fi.Length is > 0 and <= 4 * 1024 * 1024)
                    imgBase64 = Convert.ToBase64String(await File.ReadAllBytesAsync(caminhoImagem, ct));
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
        }

        mensagens.Add(new MensagemChatApi { Role = "user", Content = userPrompt, ImagemBase64 = imgBase64 });

        int ultimoTokens = 0;
        string textoFinal = "";
        for (int rodada = 1; rodada <= maxRodadas; rodada++)
        {
            ct.ThrowIfCancellationRequested();
            var resp = await EnviarComFallbackAsync(caps, mensagens, enviar, ctx.PermitirProporPlano, ct);
            if (resp.Tokens > 0) ultimoTokens = resp.Tokens;

            if (resp.Chamadas.Count == 0)
            {
                textoFinal = resp.Texto ?? "";
                break;
            }

            if (!string.IsNullOrWhiteSpace(resp.Texto))
                aoPensar?.Invoke(resp.Texto);

            mensagens.Add(new MensagemChatApi
            {
                Role = "assistant",
                Content = resp.Texto,
                ToolCalls = resp.Chamadas,
            });

            foreach (var chamada in resp.Chamadas)
            {
                ct.ThrowIfCancellationRequested();
                aoPasso?.Invoke($"Usando {chamada.Nome}…");
                string resultado = await ExecutarFerramentaAsync(chamada, ctx, ct);
                mensagens.Add(new MensagemChatApi
                {
                    Role = "tool",
                    ToolCallId = chamada.Id,
                    Name = chamada.Nome,
                    Content = resultado,
                });
                if (ctx.BlocoPlanoGerado is not null)
                {
                    textoFinal = string.IsNullOrWhiteSpace(resp.Texto)
                        ? "Preparei um plano para esse pedido. Revise e me diga se aprova para começarmos."
                        : resp.Texto;
                    break;
                }
            }

            if (ctx.BlocoPlanoGerado is not null)
                break;

            if (rodada == maxRodadas)
                textoFinal = string.IsNullOrWhiteSpace(resp.Texto) ? $"Parei depois de {maxRodadas} etapas de ferramenta." : resp.Texto;
        }

        if (ctx.BlocoPlanoGerado is not null)
            textoFinal = $"{textoFinal.TrimEnd()}\n{ctx.BlocoPlanoGerado}";

        if (ctx.MarcasMemoria.Count > 0)
            textoFinal = $"{textoFinal.TrimEnd()}\n{string.Join('\n', ctx.MarcasMemoria)}";

        sessao?.RegistrarTurno(userPrompt, textoFinal);
        return (textoFinal, ultimoTokens);
    }

    static async Task<RespostaChatNativa> EnviarComFallbackAsync(
        CapacidadesModelo caps,
        List<MensagemChatApi> mensagens,
        Func<RequisicaoChatNativa, CancellationToken, Task<RespostaChatNativa>> enviar,
        bool incluirPlano,
        CancellationToken ct)
    {
        for (int tentativa = 0; tentativa < 5; tentativa++)
        {
            bool temImg = mensagens.Any(m => !string.IsNullOrEmpty(m.ImagemBase64));
            var req = new RequisicaoChatNativa(
                mensagens,
                UsarFerramentas: caps.SuportaTools,
                UsarStream: caps.SuportaStream,
                UsarVisao: caps.SuportaVisao && temImg,
                UsarStreamOptions: caps.SuportaStreamOptions && caps.SuportaStream,
                IncluirPlano: incluirPlano);

            var resp = await enviar(req, ct);
            if (resp.CodigoHttp is >= 200 and < 300 && resp.Erro is null)
                return resp;

            // Só faz fallback em erros de compatibilidade de recurso (400/415/422/501).
            bool ehErroRecurso = resp.CodigoHttp is 400 or 415 or 422 or 501;
            if (!ehErroRecurso)
                throw new InvalidOperationException(resp.Erro ?? $"Erro HTTP {resp.CodigoHttp}");

            if (req.UsarVisao) { caps.SuportaVisao = false; continue; }
            if (req.UsarStreamOptions) { caps.SuportaStreamOptions = false; continue; }
            if (req.UsarFerramentas) { caps.SuportaTools = false; continue; }
            if (req.UsarStream) { caps.SuportaStream = false; continue; }

            throw new InvalidOperationException(resp.Erro ?? $"Erro HTTP {resp.CodigoHttp}");
        }
        throw new InvalidOperationException("Não foi possível negociar parâmetros compatíveis com o modelo.");
    }
}
