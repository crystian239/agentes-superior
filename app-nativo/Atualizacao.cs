using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Net.Http;
using System.Reflection;
using System.Text;
using System.Text.Json;

namespace HotelAurora;

sealed record ReleaseDisponivel(string Tag, Version Versao, string PaginaUrl, string? ExecutavelUrl, string Notas, string NotasCompletas = "");

/// <summary>Verifica e aplica atualizações publicadas nas Releases do GitHub.</summary>
static class Atualizacao
{
    public const string Repositorio = "crystian239/agentes-superior";
    const string UrlUltimaRelease = $"https://api.github.com/repos/{Repositorio}/releases/latest";
    const string NomeExecutavel = "HotelAurora.exe";
    const string NomePacote = "pacote.zip";

    static readonly HttpClient Http = CriarHttp();

    static HttpClient CriarHttp()
    {
        var c = new HttpClient { Timeout = TimeSpan.FromSeconds(15) };
        c.DefaultRequestHeaders.UserAgent.ParseAdd("HotelAurora/1.0");
        c.DefaultRequestHeaders.Accept.ParseAdd("application/vnd.github+json");
        return c;
    }

    public static Version VersaoAtual()
    {
        var v = Assembly.GetExecutingAssembly().GetName().Version;
        if (v is null) return new Version(1, 0, 0);
        return Normalizar(v);
    }

    static Version Normalizar(Version v) =>
        new(Math.Max(0, v.Major), Math.Max(0, v.Minor), Math.Max(0, v.Build));

    public static Version? LerVersao(string? tag)
    {
        if (string.IsNullOrWhiteSpace(tag)) return null;
        string limpa = tag.Trim().TrimStart('v', 'V');
        int corte = limpa.IndexOfAny(['-', '+']);
        if (corte >= 0) limpa = limpa[..corte];
        return Version.TryParse(limpa, out var v) ? Normalizar(v) : null;
    }

    public static bool EhMaisNova(string? tag, Version atual) =>
        LerVersao(tag) is Version nova && nova > Normalizar(atual);

    /// <summary>Devolve a release mais recente se for mais nova que a versão atual; caso contrário, nulo.</summary>
    public static async Task<ReleaseDisponivel?> VerificarAsync(CancellationToken ct = default)
    {
        try
        {
            using var resp = await Http.GetAsync(UrlUltimaRelease, ct);
            if (!resp.IsSuccessStatusCode) return null;
            using var doc = await JsonDocument.ParseAsync(await resp.Content.ReadAsStreamAsync(ct), cancellationToken: ct);
            var root = doc.RootElement;
            if (root.TryGetProperty("draft", out var d) && d.ValueKind == JsonValueKind.True) return null;
            if (root.TryGetProperty("prerelease", out var p) && p.ValueKind == JsonValueKind.True) return null;

            string? tag = root.Texto("tag_name");
            if (LerVersao(tag) is not Version nova || nova <= VersaoAtual()) return null;

            string pagina = root.Texto("html_url") ?? $"https://github.com/{Repositorio}/releases/latest";
            string? exeUrl = null;
            if (root.TryGetProperty("assets", out var assets) && assets.ValueKind == JsonValueKind.Array)
            {
                string? fallbackExe = null;
                foreach (var a in assets.EnumerateArray())
                {
                    string? nome = a.Texto("name");
                    if (string.Equals(nome, NomePacote, StringComparison.OrdinalIgnoreCase))
                    {
                        exeUrl = a.Texto("browser_download_url");
                        break;
                    }
                    if (string.Equals(nome, NomeExecutavel, StringComparison.OrdinalIgnoreCase))
                        fallbackExe = a.Texto("browser_download_url");
                }
                exeUrl ??= fallbackExe;
            }

            string corpo = root.Texto("body") ?? "";
            string notas = ResumirNotas(corpo);
            return new ReleaseDisponivel(tag!, nova, pagina, exeUrl, notas, corpo.Trim());
        }
        catch (Exception e) when (e is HttpRequestException or TaskCanceledException or JsonException)
        {
            return null;
        }
    }

    static string ResumirNotas(string? corpo)
    {
        if (string.IsNullOrWhiteSpace(corpo)) return "";
        var linhas = corpo.Split(['\r', '\n'], StringSplitOptions.RemoveEmptyEntries)
            .Select(l => l.Trim())
            .Where(l => l.Length > 0 && !l.StartsWith('#'))
            .Take(6);
        string texto = string.Join('\n', linhas);
        return texto.Length > 420 ? texto[..420] + "…" : texto;
    }

    public static bool PodeSubstituirExecutavel()
    {
        string? exe = Environment.ProcessPath;
        return !string.IsNullOrWhiteSpace(exe)
            && Path.GetFileName(exe).Equals(NomeExecutavel, StringComparison.OrdinalIgnoreCase)
            && File.Exists(exe);
    }

    /// <summary>Baixa o novo executável reportando progresso e agenda a troca após fechar o processo atual.</summary>
    public static async Task BaixarEAplicarAsync(ReleaseDisponivel release, IProgress<(long Baixado, long? Total)>? progresso = null, CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(release.ExecutavelUrl))
            throw new InvalidOperationException("Esta release não contém o pacote de atualização (pacote.zip).");
        string? destino = Environment.ProcessPath;
        if (string.IsNullOrWhiteSpace(destino) || !PodeSubstituirExecutavel())
            throw new InvalidOperationException("A atualização automática só funciona ao abrir o HotelAurora.exe publicado.");

        string pastaDestino = Path.GetDirectoryName(destino)!;
        bool ehZip = release.ExecutavelUrl.EndsWith(".zip", StringComparison.OrdinalIgnoreCase);
        string pastaTemp = Path.Combine(Path.GetTempPath(), "HotelAurora-update");
        if (Directory.Exists(pastaTemp)) Directory.Delete(pastaTemp, true);
        Directory.CreateDirectory(pastaTemp);
        string arquivoBaixado = Path.Combine(pastaTemp, ehZip ? NomePacote : $"{NomeExecutavel}.novo");

        using (var downloadHttp = new HttpClient { Timeout = TimeSpan.FromMinutes(10) })
        {
            downloadHttp.DefaultRequestHeaders.UserAgent.ParseAdd("HotelAurora/1.0");
            using var resp = await downloadHttp.GetAsync(release.ExecutavelUrl, HttpCompletionOption.ResponseHeadersRead, ct);
            resp.EnsureSuccessStatusCode();
            long? total = resp.Content.Headers.ContentLength;
            long baixado = 0;
            var buffer = new byte[64 * 1024];
            await using var entrada = await resp.Content.ReadAsStreamAsync(ct);
            await using var saida = File.Create(arquivoBaixado);
            int lidos;
            while ((lidos = await entrada.ReadAsync(buffer, ct)) > 0)
            {
                await saida.WriteAsync(buffer.AsMemory(0, lidos), ct);
                baixado += lidos;
                progresso?.Report((baixado, total));
            }
        }

        if (new FileInfo(arquivoBaixado).Length < 1024)
            throw new InvalidOperationException("O arquivo baixado parece inválido ou vazio.");

        int pid = Environment.ProcessId;
        string script = Path.Combine(pastaTemp, "aplicar.cmd");
        string destinoEsc = destino.Replace("\"", "\"\"");
        string pastaDestinoEsc = pastaDestino.Replace("\"", "\"\"");
        string copiarCmd;
        if (ehZip)
        {
            string pastaExtraida = Path.Combine(pastaTemp, "extraido");
            ZipFile.ExtractToDirectory(arquivoBaixado, pastaExtraida, true);
            string extraidaEsc = pastaExtraida.Replace("\"", "\"\"");
            copiarCmd = $"""
                xcopy /e /y /i /q "{extraidaEsc}\*" "{pastaDestinoEsc}\" >NUL
                if errorlevel 1 (
                  timeout /t 1 /nobreak >NUL
                  xcopy /e /y /i /q "{extraidaEsc}\*" "{pastaDestinoEsc}\" >NUL
                )
                """;
        }
        else
        {
            string novoEsc = arquivoBaixado.Replace("\"", "\"\"");
            copiarCmd = $"""
                copy /y "{novoEsc}" "{destinoEsc}" >NUL
                if errorlevel 1 (
                  timeout /t 1 /nobreak >NUL
                  copy /y "{novoEsc}" "{destinoEsc}" >NUL
                )
                """;
        }

        string conteudo = $"""
            @echo off
            setlocal
            :espera
            tasklist /FI "PID eq {pid}" 2>NUL | find /I "{pid}" >NUL
            if not errorlevel 1 (
              timeout /t 1 /nobreak >NUL
              goto espera
            )
            {copiarCmd}
            start "" "{destinoEsc}"
            rmdir /s /q "{pastaTemp.Replace("\"", "\"\"")}" >NUL 2>&1
            """;
        File.WriteAllText(script, conteudo, Encoding.Default);

        Process.Start(new ProcessStartInfo("cmd.exe", $"/c \"{script}\"")
        {
            UseShellExecute = false,
            CreateNoWindow = true,
            WindowStyle = ProcessWindowStyle.Hidden,
        });
    }

    public static void AbrirPagina(ReleaseDisponivel release)
    {
        Process.Start(new ProcessStartInfo(release.PaginaUrl) { UseShellExecute = true });
    }
}
