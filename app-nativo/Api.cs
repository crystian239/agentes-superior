using System.IO;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;

namespace HotelAurora;

/// <summary>Um serviço que fala o formato /chat/completions da OpenAI. Sem endereço, quem cadastra informa.</summary>
sealed record ProvedorApi(string Id, string Nome, string Endereco, string ModeloPadrao = "", string? EnderecoModelos = null);

/// <summary>O que o jogador cadastrou para um provedor.</summary>
sealed record ContaApi(string Chave, string Modelo, string Endereco);

// Provedores por API: a chave é do jogador e fica cifrada para o usuário do Windows, fora da pasta do projeto.
// Como Ollama e LM Studio, só conversam: não têm ferramentas de arquivo.
static class Apis
{
    public static readonly ProvedorApi[] Todos =
    [
        new("openrouter", "OpenRouter", "https://openrouter.ai/api/v1", "openrouter/auto"),
        new("opencodezen", "OpenCode Zen", "https://opencode.ai/inference/openai/v1", EnderecoModelos: "https://opencode.ai/inference/v1/models"),
        new("opencodego", "OpenCode Go", "https://opencode.ai/inference/go/openai/v1", EnderecoModelos: "https://opencode.ai/inference/go/v1/models"),
        new("openai", "OpenAI API", "https://api.openai.com/v1"),
        new("geminiapi", "Gemini API", "https://generativelanguage.googleapis.com/v1beta/openai"),
        new("groq", "Groq", "https://api.groq.com/openai/v1"),
        new("deepseek", "DeepSeek", "https://api.deepseek.com/v1"),
        new("mistral", "Mistral", "https://api.mistral.ai/v1"),
        new("apipropria", "Outra API", ""),
    ];

    static readonly HttpClient Http = new() { Timeout = TimeSpan.FromMinutes(5) };

    public static ProvedorApi? De(string id) => Todos.FirstOrDefault(p => p.Id == id);

    public static bool SemFerramentas(string provedor) => provedor is "ollama" or "lmstudio" || De(provedor) is not null;

    public static bool SuportaFerramentasNativas(string provedor) => SemFerramentas(provedor);

    public static string ArquivoEm(string appData) => Path.Combine(appData, "HotelAurora", "apis.dat");

    static string Arquivo => ArquivoEm(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData));

    public static Dictionary<string, ContaApi> Ler(string? arquivo = null)
    {
        try
        {
            var bytes = ProtectedData.Unprotect(File.ReadAllBytes(arquivo ?? Arquivo), null, DataProtectionScope.CurrentUser);
            return JsonSerializer.Deserialize<Dictionary<string, ContaApi>>(bytes) ?? [];
        }
        catch (Exception e) when (e is IOException or CryptographicException or UnauthorizedAccessException or JsonException) { return []; }
    }

    /// <summary>Grava ou, com conta nula, apaga.</summary>
    public static void Gravar(string id, ContaApi? conta, string? arquivo = null)
    {
        string destino = arquivo ?? Arquivo;
        var contas = Ler(destino);
        if (conta is null) contas.Remove(id); else contas[id] = conta;
        Directory.CreateDirectory(Path.GetDirectoryName(destino)!);
        File.WriteAllBytes(destino, ProtectedData.Protect(JsonSerializer.SerializeToUtf8Bytes(contas), null, DataProtectionScope.CurrentUser));
    }

    /// <summary>A chave vai no pedido: só https, ou http neste computador.</summary>
    public static bool EnderecoSeguro(string endereco) =>
        Uri.TryCreate(endereco, UriKind.Absolute, out var u) && (u.Scheme == Uri.UriSchemeHttps || u.Scheme == Uri.UriSchemeHttp && u.IsLoopback);

    static string Base(ProvedorApi p, ContaApi conta) => (p.Endereco.Length > 0 ? p.Endereco : conta.Endereco).TrimEnd('/');

    static void Autorizar(HttpRequestMessage pedido, ContaApi conta)
    {
        if (conta.Chave.Length > 0) pedido.Headers.Authorization = new AuthenticationHeaderValue("Bearer", conta.Chave);
    }

    public static async Task<string> ExecutarAsync(AgenteSala agente, string prompt, CancellationToken ct)
    {
        var p = De(agente.Provedor)!;
        var conta = Ler().GetValueOrDefault(p.Id) ?? throw new InvalidOperationException($"Falta a chave de {p.Nome}. Cadastre em Agentes, Provedores.");
        string modelo = agente.Modelo.Trim() is { Length: > 0 } escolhido ? escolhido : conta.Modelo.Trim() is { Length: > 0 } salvo ? salvo : p.ModeloPadrao;
        if (modelo.Length == 0) throw new InvalidOperationException($"Escolha o modelo de {agente.Nome} ao editar o agente.");
        using var pedido = new HttpRequestMessage(HttpMethod.Post, Base(p, conta) + "/chat/completions")
        {
            Content = JsonContent.Create(new { model = modelo, stream = false, messages = new[] { new { role = "user", content = prompt } } }),
        };
        Autorizar(pedido, conta);
        if (p.Id == "opencodego") pedido.Headers.Add("x-opencode-session", agente.Id);
        try
        {
            using var resposta = await Http.SendAsync(pedido, ct);
            return Resposta(p.Nome, (int)resposta.StatusCode, await resposta.Content.ReadAsStringAsync(ct));
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested) { throw new InvalidOperationException($"{p.Nome} demorou demais."); }
    }

    public static async Task<RespostaChatNativa> ExecutarChatNativoAsync(
        AgenteSala agente,
        RequisicaoChatNativa req,
        Action<string>? aoDeltaTexto,
        Action<string>? aoPasso,
        CancellationToken ct,
        string? baseOverride = null,
        string? chaveOverride = null,
        string? nomeOverride = null)
    {
        ProvedorApi? p = De(agente.Provedor);
        string nome = nomeOverride ?? p?.Nome ?? agente.Provedor;
        string baseUrl;
        ContaApi? conta = null;
        if (baseOverride is not null)
        {
            baseUrl = baseOverride.TrimEnd('/');
            conta = new ContaApi(chaveOverride ?? "", agente.Modelo.Trim(), baseUrl);
        }
        else
        {
            if (p is null) throw new InvalidOperationException($"Provedor de API desconhecido: {agente.Provedor}");
            conta = Ler().GetValueOrDefault(p.Id) ?? throw new InvalidOperationException($"Falta a chave de {p.Nome}. Cadastre em Agentes, Provedores.");
            baseUrl = Base(p, conta);
        }

        string modelo = agente.Modelo.Trim() is { Length: > 0 } escolhido ? escolhido : conta.Modelo.Trim() is { Length: > 0 } salvo ? salvo : (p?.ModeloPadrao ?? "");
        if (modelo.Length == 0) throw new InvalidOperationException($"Escolha o modelo de {agente.Nome} ao editar o agente.");

        var payload = new Dictionary<string, object?>
        {
            ["model"] = modelo,
            ["stream"] = req.UsarStream,
            ["messages"] = FerramentasNativas.SerializarMensagensOpenAi(req.Mensagens, req.UsarVisao),
        };
        if (req.UsarStream && req.UsarStreamOptions)
            payload["stream_options"] = new { include_usage = true };
        if (req.UsarFerramentas)
        {
            payload["tools"] = FerramentasNativas.DefinicoesOpenAi(incluirQuarto: true, incluirQuadro: true, incluirNavegador: true, incluirPlano: req.IncluirPlano);
            payload["tool_choice"] = "auto";
        }

        using var pedido = new HttpRequestMessage(HttpMethod.Post, baseUrl + "/chat/completions")
        {
            Content = JsonContent.Create(payload),
        };
        Autorizar(pedido, conta);
        if (p?.Id == "opencodego") pedido.Headers.Add("x-opencode-session", agente.Id);

        try
        {
            using var resposta = await Http.SendAsync(pedido, req.UsarStream ? HttpCompletionOption.ResponseHeadersRead : HttpCompletionOption.ResponseContentRead, ct);
            int status = (int)resposta.StatusCode;
            if (!resposta.IsSuccessStatusCode)
            {
                string errCorpo = await resposta.Content.ReadAsStringAsync(ct);
                string motivo = ExtrairMotivoErro(errCorpo, status);
                return new RespostaChatNativa("", [], 0, status, $"{nome} respondeu {status}: {motivo}");
            }

            if (req.UsarStream)
            {
                var estado = new LeitorStreamApi.EstadoStream();
                using var stream = await resposta.Content.ReadAsStreamAsync(ct);
                using var leitor = new StreamReader(stream, Encoding.UTF8);
                while (await leitor.ReadLineAsync(ct) is string linha)
                {
                    string? delta = LeitorStreamApi.ProcessarLinhaSse(linha, estado);
                    if (!string.IsNullOrEmpty(delta)) aoDeltaTexto?.Invoke(delta);
                }
                if (!string.IsNullOrEmpty(estado.Erro))
                    return new RespostaChatNativa("", [], estado.Tokens, 502, $"{nome}: {estado.Erro}");
                return new RespostaChatNativa(estado.Texto.ToString(), estado.ConstruirChamadas(), estado.Tokens, status);
            }
            else
            {
                string corpo = await resposta.Content.ReadAsStringAsync(ct);
                return LerRespostaOpenAiNativa(nome, status, corpo);
            }
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            throw new InvalidOperationException($"{nome} demorou demais.");
        }
    }

    internal static RespostaChatNativa LerRespostaOpenAiNativa(string nome, int codigo, string corpo)
    {
        try
        {
            using var doc = JsonDocument.Parse(corpo);
            var root = doc.RootElement;
            int tokens = (int)(root.Campo("usage")?.Num("total_tokens") ?? 0);
            if (!root.TryGetProperty("choices", out var choices) || choices.ValueKind != JsonValueKind.Array || choices.GetArrayLength() == 0)
                return new RespostaChatNativa("", [], tokens, codigo, $"{nome}: resposta sem texto.");
            var msg = choices[0].Campo("message") ?? default;
            string texto = "";
            if (msg.ValueKind == JsonValueKind.Object && msg.TryGetProperty("content", out var cont))
            {
                if (cont.ValueKind == JsonValueKind.String) texto = cont.GetString() ?? "";
                else if (cont.ValueKind == JsonValueKind.Array)
                    texto = string.Concat(cont.EnumerateArray().Where(x => x.Texto("type") == "text").Select(x => x.Texto("text")));
            }
            var chamadas = new List<ChamadaFerramenta>();
            if (msg.ValueKind == JsonValueKind.Object && msg.TryGetProperty("tool_calls", out var tcs) && tcs.ValueKind == JsonValueKind.Array)
            {
                int idx = 0;
                foreach (var tc in tcs.EnumerateArray())
                {
                    var fn = tc.Campo("function") ?? default;
                    string fnNome = fn.Texto("name") ?? "";
                    if (fnNome.Length == 0) continue;
                    string argsJson = fn.TryGetProperty("arguments", out var argsEl)
                        ? argsEl.ValueKind == JsonValueKind.String ? argsEl.GetString() ?? "{}" : argsEl.GetRawText()
                        : "{}";
                    chamadas.Add(new ChamadaFerramenta(tc.Texto("id") ?? $"call_{idx}", fnNome, argsJson));
                    idx++;
                }
            }
            return new RespostaChatNativa(texto, chamadas, tokens, codigo);
        }
        catch (JsonException)
        {
            return new RespostaChatNativa("", [], 0, codigo, $"{nome}: resposta inválida.");
        }
    }

    static string ExtrairMotivoErro(string corpo, int codigo)
    {
        try
        {
            using var doc = JsonDocument.Parse(corpo);
            var raiz = doc.RootElement;
            if (raiz.ValueKind == JsonValueKind.Object && raiz.TryGetProperty("error", out var erro))
            {
                string motivo = erro.ValueKind == JsonValueKind.String ? erro.GetString()!
                    : erro.ValueKind == JsonValueKind.Object ? erro.Texto("message") ?? "" : "";
                if (motivo.Length > 0) return motivo.Length > 200 ? motivo[..200] + "…" : motivo;
            }
        }
        catch (JsonException) { }
        return codigo is >= 200 and < 300 ? "resposta sem texto" : "sem explicação";
    }

    /// <summary>O texto da resposta, ou o motivo que o serviço deu para não responder.</summary>
    internal static string Resposta(string nome, int codigo, string corpo)
    {
        JsonElement raiz = default;
        try { using var doc = JsonDocument.Parse(corpo); raiz = doc.RootElement.Clone(); }
        catch (JsonException) { }
        bool objeto = raiz.ValueKind == JsonValueKind.Object;
        if (codigo is >= 200 and < 300 && objeto && raiz.TryGetProperty("choices", out var escolhas) && escolhas.ValueKind == JsonValueKind.Array && escolhas.GetArrayLength() > 0
            && escolhas[0].TryGetProperty("message", out var mensagem) && mensagem.TryGetProperty("content", out var conteudo))
        {
            if (conteudo.ValueKind == JsonValueKind.String) return conteudo.GetString()!;
            // Modelos de raciocínio podem devolver o texto em partes.
            if (conteudo.ValueKind == JsonValueKind.Array)
                return string.Concat(conteudo.EnumerateArray().Where(x => x.Texto("type") == "text").Select(x => x.Texto("text")));
        }
        string motivo = !objeto || !raiz.TryGetProperty("error", out var erro) ? ""
            : erro.ValueKind == JsonValueKind.String ? erro.GetString()! : erro.ValueKind == JsonValueKind.Object ? erro.Texto("message") ?? "" : "";
        if (motivo.Length == 0) motivo = codigo is >= 200 and < 300 ? "resposta sem texto" : "sem explicação";
        throw new InvalidOperationException($"{nome} respondeu {codigo}: {(motivo.Length > 200 ? motivo[..200] + "…" : motivo)}");
    }

    /// <summary>Modelos que o serviço anuncia; lista vazia se ele não disser.</summary>
    public static async Task<List<string>> ModelosAsync(ProvedorApi p, ContaApi conta)
    {
        try
        {
            using var limite = new CancellationTokenSource(TimeSpan.FromSeconds(5));
            using var pedido = new HttpRequestMessage(HttpMethod.Get, p.EnderecoModelos ?? Base(p, conta) + "/models");
            Autorizar(pedido, conta);
            using var resposta = await Http.SendAsync(pedido, limite.Token);
            if (!resposta.IsSuccessStatusCode) return [];
            using var doc = JsonDocument.Parse(await resposta.Content.ReadAsStringAsync(limite.Token));
            var raiz = doc.RootElement;
            var lista = raiz.ValueKind == JsonValueKind.Array ? raiz
                : raiz.TryGetProperty("data", out var dados) ? dados
                : raiz.TryGetProperty("models", out var modelos) ? modelos : default;
            if (lista.ValueKind != JsonValueKind.Array) return [];
            return [.. lista.EnumerateArray().Where(m => m.ValueKind == JsonValueKind.Object).Select(m => m.Texto("id") ?? "").Where(id => id.Length > 0).Distinct().Take(400)];
        }
        catch (Exception e) when (e is HttpRequestException or OperationCanceledException or JsonException or IOException or UriFormatException or InvalidOperationException) { return []; }
    }

    internal static List<string> FiltrarModelos(IEnumerable<string> modelos, string? filtro)
    {
        string f = (filtro ?? "").Trim();
        if (f.Length == 0) return [.. modelos];
        var termos = f.Split(' ', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        return [.. modelos.Where(m => termos.All(t => m.Contains(t, StringComparison.OrdinalIgnoreCase)))];
    }

    /// <summary>Os cadastrados, prontos para virar agente.</summary>
    public static IEnumerable<AssinaturaIA> Detectar(string arquivo) =>
        Ler(arquivo).Where(c => De(c.Key) is not null).AsParallel().AsOrdered().Select(c =>
        {
            var p = De(c.Key)!;
            var modelos = ModelosAsync(p, c.Value).GetAwaiter().GetResult();
            if (c.Value.Modelo.Length > 0 && !modelos.Contains(c.Value.Modelo)) modelos.Insert(0, c.Value.Modelo);
            return new AssinaturaIA(p.Id, p.Nome, EstadoAssinatura.Pronto, true, true, null, "chave de API", "por API", null,
                "Chave guardada neste computador", false, "Pago por uso na sua conta. Suporta ferramentas nativas (arquivos, quadro, quarto e visão).", "", modelos, "API do provedor");
        });
}

partial class Janela
{
    void EscolherProvedorApi() => Opcoes("Provedor por API", "Pago por uso, na sua conta do provedor. Esses agentes agora suportam ferramentas nativas (arquivos, quadro, quarto e visão quando o modelo aceitar).",
        [.. Apis.Todos.Select(p => (p.Nome, "#d8dede", (Action)(() => DialogoApi(p))))]);

    void OpcoesApi(ProvedorApi p) => Opcoes(p.Nome, "",
        ("Criar agente", "#b4e48b", () => AbrirDialogoAgente(provedorInicial: p.Id)),
        ("Trocar chave", "#e9e6dc", () => DialogoApi(p)),
        ("Remover chave", "#ffd0c4", () =>
        {
            if (!Confirmar("Remover chave", $"Remover a chave de {p.Nome}? Os agentes que usam esse provedor param de responder.")) return;
            Apis.Gravar(p.Id, null);
            assinaturas.RemoveAll(a => a.Id == p.Id);
            DesenharPainelAgentes();
        }));

    void DialogoApi(ProvedorApi p)
    {
        var atual = Apis.Ler().GetValueOrDefault(p.Id);
        var pilha = new StackPanel { Margin = new(16) };
        var janela = new Window
        {
            Owner = this, Title = p.Nome, Width = 420, SizeToContent = SizeToContent.Height, ResizeMode = ResizeMode.NoResize,
            WindowStartupLocation = WindowStartupLocation.CenterOwner, Background = CorHex("#e9e6dc"), FontFamily = new FontFamily("Verdana"), FontSize = 12, Content = pilha,
        };
        T Campo<T>(string rotulo, T campo) where T : Control
        {
            pilha.Children.Add(new Label { Content = rotulo, Target = campo, Padding = new(0, 6, 0, 2), FontWeight = FontWeights.Bold });
            pilha.Children.Add(campo);
            return campo;
        }
        var endereco = p.Endereco.Length == 0 ? Campo("Endereço da API (termina em /v1)", new TextBox { Text = atual?.Endereco ?? "" }) : null;
        var chave = Campo(atual is null ? "Chave da API" : "Chave da API (vazio mantém a atual)", new PasswordBox());
        pilha.Children.Add(new TextBlock { Text = "A chave fica cifrada neste Windows. Você escolhe os modelos ao criar cada agente.", FontSize = 11, Foreground = CorHex("#56666c"), TextWrapping = TextWrapping.Wrap, Margin = new(0, 8, 0, 12) });
        var ok = new Button { Content = "Salvar", IsDefault = true, Background = CorHex("#b4e48b") };
        var cancelar = new Button { Content = "Cancelar", IsCancel = true, Margin = new(0, 0, 8, 0) };
        pilha.Children.Add(new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, Children = { cancelar, ok } });
        ok.Click += (_, _) =>
        {
            string valor = chave.Password.Trim() is { Length: > 0 } nova ? nova : atual?.Chave ?? "";
            string onde = endereco?.Text.Trim() ?? "";
            if (endereco is not null && !Apis.EnderecoSeguro(onde)) { Dialogo.Show(janela, "Use um endereço https, ou http só neste computador.", p.Nome); return; }
            if (valor.Length == 0 && endereco is null) { chave.Focus(); return; }
            // Uma chave antiga não segue para um endereço novo.
            if (chave.Password.Trim().Length == 0 && atual is not null && atual.Endereco != onde) { Dialogo.Show(janela, "Mudou o endereço: digite a chave de novo.", p.Nome); return; }
            try { Apis.Gravar(p.Id, new(valor, atual?.Modelo ?? p.ModeloPadrao, onde)); }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException or CryptographicException) { Dialogo.Show(janela, $"Não consegui guardar a chave. {e.Message}", p.Nome); return; }
            janela.DialogResult = true;
        };
        janela.Loaded += (_, _) => chave.Focus();
        if (janela.ShowDialog() == true) _ = AtualizarAssinaturasAsync();
    }
}
