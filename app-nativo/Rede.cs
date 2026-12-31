using System.Diagnostics;
using System.IO;
using System.Net.Http;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace HotelAurora;

/// <summary>Liga o servidor do hotel escondido e o desliga junto com o app.</summary>
sealed class Servidor : IDisposable
{
    readonly Process processo;
    readonly StringBuilder avisos = new();
    readonly TaskCompletionSource<string?> pronto = new(TaskCreationOptions.RunContinuationsAsynchronously);

    /// <summary>A pasta do projeto: a do .exe ou, durante o desenvolvimento, uma acima dela.</summary>
    public static string? Pasta()
    {
        for (var d = new DirectoryInfo(AppContext.BaseDirectory); d is not null; d = d.Parent) if (File.Exists(Path.Combine(d.FullName, "servidor.mjs"))) return d.FullName;
        return null;
    }

    public Servidor(string pasta, IEnumerable<string>? pastasExtrasPath = null)
    {
        var inicio = new ProcessStartInfo("node", "--env-file-if-exists=.env servidor.mjs")
        {
            WorkingDirectory = pasta, UseShellExecute = false, CreateNoWindow = true, RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
            StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8,
        };
        // O servidor sai quando esta ligação se fecha, mesmo se este programa for encerrado à força.
        inicio.Environment["HOTEL_JANELA"] = "1";
        if (pastasExtrasPath is not null)
        {
            string atual = inicio.Environment.TryGetValue("PATH", out var p) && p is not null ? p : Environment.GetEnvironmentVariable("PATH") ?? "";
            var partes = atual.Split(Path.PathSeparator, StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries).ToList();
            var vistas = new HashSet<string>(partes, StringComparer.OrdinalIgnoreCase);
            bool mudou = false;
            foreach (var extra in pastasExtrasPath)
            {
                if (!string.IsNullOrWhiteSpace(extra) && vistas.Add(extra)) { partes.Add(extra); mudou = true; }
            }
            if (mudou) inicio.Environment["PATH"] = string.Join(Path.PathSeparator, partes);
        }
        processo = new Process { StartInfo = inicio, EnableRaisingEvents = true };
        processo.OutputDataReceived += (_, e) => { if (Regex.Match(e.Data ?? "", @"^Motor em (http://\S+)") is { Success: true } m) pronto.TrySetResult(m.Groups[1].Value); };
        processo.ErrorDataReceived += (_, e) => { if (e.Data is not null) lock (avisos) avisos.AppendLine(e.Data); };
        processo.Exited += (_, _) => { processo.WaitForExit(); pronto.TrySetResult(null); };
        processo.Start();
        processo.BeginOutputReadLine(); processo.BeginErrorReadLine();
    }

    public async Task<string> Endereco()
    {
        // A primeira vez baixa os dados do hotel e pode demorar.
        await Task.WhenAny(pronto.Task, Task.Delay(TimeSpan.FromMinutes(2)));
        if (pronto.Task.IsCompleted && await pronto.Task is string endereco) return endereco;
        string texto; lock (avisos) texto = avisos.ToString();
        // Hotel já ligado por outro programa (npm run dev): usa esse.
        if (Regex.Match(texto, @"^A porta (\d+) já está em uso", RegexOptions.Multiline) is { Success: true } m) return $"http://127.0.0.1:{m.Groups[1].Value}";
        throw new InvalidOperationException("O hotel não ligou.\n\n" + (texto.Length > 600 ? texto[^600..] : texto));
    }

    public void Dispose()
    {
        if (processo.HasExited) return;
        processo.StandardInput.Close();
        if (!processo.WaitForExit(4000)) processo.Kill();
    }
}

/// <summary>Conversa com o servidor: conta, salas, chat e presença.</summary>
sealed class Rede(string endereco, string arquivoSessao)
{
    readonly HttpClient http = new() { BaseAddress = new Uri(endereco), Timeout = Timeout.InfiniteTimeSpan };
    CancellationTokenSource? conexao;
    public string? Chave { get; private set; }
    public string? Id { get; private set; }
    public string Endereco => endereco;
    public event Action<JsonElement>? Chegou;
    public event Action? Caiu;

    public Task<byte[]> Baixar(string caminho) => http.GetByteArrayAsync(caminho);
    public async Task<JsonElement> Dados(string nome) => await http.GetFromJsonAsync<JsonElement>($"/dados/{nome}.json");

    // ---------- Sessão, guardada cifrada para este usuário do Windows

    public string? Token
    {
        get => http.DefaultRequestHeaders.Authorization?.Parameter;
        set
        {
            http.DefaultRequestHeaders.Authorization = value is null ? null : new AuthenticationHeaderValue("Bearer", value);
            if (value is null) File.Delete(arquivoSessao);
            else File.WriteAllBytes(arquivoSessao, ProtectedData.Protect(Encoding.UTF8.GetBytes(value), null, DataProtectionScope.CurrentUser));
        }
    }

    public void Lembrar()
    {
        try { Token = Encoding.UTF8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(arquivoSessao), null, DataProtectionScope.CurrentUser)); }
        catch (Exception e) when (e is IOException or CryptographicException or UnauthorizedAccessException) { }
    }

    // ---------- Pedidos

    /// <summary>Código da resposta (0 sem conexão) e o conteúdo, se veio algum.</summary>
    public async Task<(int Codigo, JsonElement Corpo)> Pedir(string caminho, object? corpo = null)
    {
        try
        {
            using var limite = new CancellationTokenSource(TimeSpan.FromSeconds(30));
            using var r = corpo is null ? await http.GetAsync(caminho, limite.Token)
                : await http.PostAsync(caminho, new StringContent(JsonSerializer.Serialize(corpo), new MediaTypeHeaderValue("application/json")), limite.Token);
            var texto = await r.Content.ReadAsStringAsync(limite.Token);
            JsonElement j = default;
            if (texto.Length > 0) try { j = JsonDocument.Parse(texto).RootElement; } catch (JsonException) { }
            return ((int)r.StatusCode, j);
        }
        catch (Exception e) when (e is HttpRequestException or OperationCanceledException or IOException) { return (0, default); }
    }

    /// <summary>Abre o chat da sala e fica nele, religando se cair, até entrar em outra.</summary>
    public async void EntrarNoChat(string sala, Func<Boneco> eu)
    {
        Sair();
        var fim = (conexao = new CancellationTokenSource()).Token;
        while (!fim.IsCancellationRequested)
        {
            try
            {
                var b = eu();
                using var r = await http.GetAsync($"/chat?app=1&troca=1&sala={Uri.EscapeDataString(sala)}&figura={Uri.EscapeDataString(b.Figura)}&lema={Uri.EscapeDataString(b.Lema)}&x={b.Casa.X}&y={b.Casa.Y}&dir={b.Dir}",
                    HttpCompletionOption.ResponseHeadersRead, fim);
                r.EnsureSuccessStatusCode();
                using var leitor = new StreamReader(await r.Content.ReadAsStreamAsync(fim));
                while (await leitor.ReadLineAsync(fim) is string linha)
                {
                    if (!linha.StartsWith("data: ")) continue;
                    var m = JsonDocument.Parse(linha[6..]).RootElement;
                    if (m.Texto("chave") is string chave) (Chave, Id) = (chave, m.Texto("id"));
                    if (!fim.IsCancellationRequested) Chegou?.Invoke(m);
                }
            }
            catch (Exception e) when (e is HttpRequestException or IOException or JsonException or OperationCanceledException) { }
            if (fim.IsCancellationRequested) return;
            Chave = null; Caiu?.Invoke();
            try { await Task.Delay(3000, fim); } catch (OperationCanceledException) { }
        }
    }

    public void Sair() { conexao?.Cancel(); Chave = null; }

    /// <summary>Conta aos outros como e onde o seu boneco está. Com destino, eles o veem andar até lá.</summary>
    public void EnviarBoneco(Boneco a, (int X, int Y)? destino = null)
    {
        if (Chave is null) return;
        var corpo = new Dictionary<string, object?>
        {
            ["chave"] = Chave, ["figura"] = a.Figura, ["lema"] = a.Lema, ["x"] = a.Casa.X, ["y"] = a.Casa.Y, ["z"] = a.Z, ["dir"] = a.Dir, ["base"] = a.Base,
            ["noChao"] = a.NoChao, ["dormindo"] = a.Dormindo, ["danca"] = a.Danca, ["gesto"] = a.Gesto, ["aceno"] = a.Aceno, ["handitem"] = a.Item, ["bebendo"] = a.Bebendo,
        };
        if (destino is (int x, int y)) corpo["destino"] = new[] { x, y };
        _ = Pedir("/presenca", corpo);
    }
}
