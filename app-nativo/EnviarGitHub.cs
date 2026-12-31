using System.ComponentModel;
using System.Diagnostics;
using System.IO;
using System.Text;
using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Controls;

namespace HotelAurora;

/// <summary>Envia uma pasta ao GitHub com o git e o login que a pessoa já tem. O programa não vê senha nem token.</summary>
static class GitHub
{
    internal sealed record Situacao(bool Repositorio, string? Ramo, string? Origem, List<string> Arquivos, int Pendentes, List<string> Segredos);

    public static bool EnderecoValido(string endereco) =>
        Regex.IsMatch(endereco, @"\Ahttps://github\.com/[A-Za-z0-9][A-Za-z0-9-]{0,38}/(?!\.{1,2}(\.git)?/?\z)[A-Za-z0-9._-]{1,100}/?\z");

    public static bool ArquivoSegredo(string caminho)
    {
        string nome = caminho.Replace('\\', '/').Split('/')[^1].ToLowerInvariant();
        return nome == ".env" || nome.StartsWith(".env.") && !(nome.EndsWith(".example") || nome.EndsWith(".sample") || nome.EndsWith(".template"))
            || nome.EndsWith(".pem") || nome.EndsWith(".key") || nome == "id_rsa"
            || nome.StartsWith("credentials") && nome.EndsWith(".json")
            || nome.Contains("senha") || nome.Contains("token") || nome.Contains("password");
    }

    /// <summary>Saída de "git status --porcelain -z": "XY caminho" separados por zero; renomeado traz o nome antigo logo depois.</summary>
    public static List<(string Status, string Caminho)> LerStatus(string saida)
    {
        var lista = new List<(string, string)>();
        var partes = saida.Split('\0', StringSplitOptions.RemoveEmptyEntries);
        for (int i = 0; i < partes.Length; i++)
        {
            if (partes[i].Length < 4) continue;
            string status = partes[i][..2];
            lista.Add((status, partes[i][3..]));
            if (status.Contains('R') || status.Contains('C')) i++;
        }
        return lista;
    }

    public static string Explicar(string erro)
    {
        bool Tem(string trecho) => erro.Contains(trecho, StringComparison.OrdinalIgnoreCase);
        if (Tem("Authentication failed") || Tem("could not read Username") || Tem("terminal prompts disabled") || Tem("Permission denied") || Tem("error: 403"))
            return "O git não conseguiu entrar no GitHub com o seu login. Faça um \"git push\" uma vez no terminal para entrar e confira se a conta pode escrever nesse repositório.";
        if (Tem("fetch first") || Tem("non-fast-forward")) return "O GitHub tem mudanças que esta pasta não tem. Baixe antes (git pull) e tente de novo.";
        if (Tem("Repository not found")) return "Repositório não encontrado. Confira o endereço e se ele já foi criado no GitHub.";
        if (Tem("Could not resolve host") || Tem("unable to access")) return "Não deu para chegar ao GitHub. Confira a internet.";
        if (Tem("tell me who you are") || Tem("empty ident")) return "O git não sabe o seu nome e e-mail. Configure uma vez: git config --global user.name e user.email.";
        if (Tem("dubious ownership")) return "O git não confia nesta pasta porque ela é de outro usuário do Windows (safe.directory).";
        var linhas = erro.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        return "O git respondeu: " + (linhas.Length == 0 ? "erro sem mensagem" : string.Join(" ", linhas.TakeLast(3)));
    }

    public static async Task<(int Codigo, string Saida, string Erro)> Rodar(string pasta, int segundos, params string[] argumentos)
    {
        if (!Directory.Exists(pasta)) throw new InvalidOperationException("A pasta não está disponível.");
        var inicio = new ProcessStartInfo("git")
        {
            WorkingDirectory = pasta, UseShellExecute = false, CreateNoWindow = true, RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
            StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8,
        };
        foreach (var a in (string[])["-c", "core.quotepath=false", .. argumentos]) inicio.ArgumentList.Add(a);
        inicio.Environment["GIT_TERMINAL_PROMPT"] = "0";
        inicio.Environment["LC_ALL"] = "C";   // as mensagens em inglês são as que Explicar reconhece
        Process processo;
        try { processo = Process.Start(inicio)!; }
        catch (Win32Exception) { throw new InvalidOperationException("O git não está instalado neste computador (git-scm.com)."); }
        using (processo)
        {
            processo.StandardInput.Close();
            using var limite = new CancellationTokenSource(TimeSpan.FromSeconds(segundos));
            var saida = processo.StandardOutput.ReadToEndAsync(limite.Token);
            var erro = processo.StandardError.ReadToEndAsync(limite.Token);
            try
            {
                await processo.WaitForExitAsync(limite.Token);
                return (processo.ExitCode, await saida, await erro);
            }
            catch (OperationCanceledException)
            {
                try { processo.Kill(entireProcessTree: true); } catch (InvalidOperationException) { }
                throw new InvalidOperationException("O git demorou demais e foi interrompido.");
            }
        }
    }

    static async Task<string> Exigir(string pasta, int segundos, params string[] argumentos)
    {
        var r = await Rodar(pasta, segundos, argumentos);
        return r.Codigo == 0 ? r.Saida : throw new InvalidOperationException(Explicar(r.Erro.Length > 0 ? r.Erro : r.Saida));
    }

    public static async Task<Situacao> Ler(string pasta)
    {
        var dentro = await Rodar(pasta, 30, "rev-parse", "--is-inside-work-tree");
        if (dentro.Codigo != 0)
            return dentro.Erro.Contains("not a git repository", StringComparison.OrdinalIgnoreCase) ? new(false, null, null, [], 0, []) : throw new InvalidOperationException(Explicar(dentro.Erro));
        // Numa subpasta, "git add -A" levaria o repositório inteiro.
        if ((await Exigir(pasta, 30, "rev-parse", "--show-prefix")).Trim().Length > 0)
            throw new InvalidOperationException("Esta pasta fica dentro de outro repositório git. Vincule ao quarto a pasta principal dele.");
        var ramo = await Rodar(pasta, 30, "symbolic-ref", "--quiet", "--short", "HEAD");
        var origem = await Rodar(pasta, 30, "remote", "get-url", "--push", "origin");
        var status = LerStatus(await Exigir(pasta, 60, "status", "--porcelain", "-z", "--untracked-files=all"));
        int pendentes = 0; string[] jaGravados = [];
        if ((await Rodar(pasta, 30, "rev-parse", "--verify", "-q", "HEAD")).Codigo == 0)
        {
            pendentes = int.Parse((await Exigir(pasta, 30, "rev-list", "--count", "HEAD", "--not", "--remotes=origin")).Trim());
            jaGravados = (await Exigir(pasta, 60, "log", "HEAD", "-m", "--name-only", "--pretty=format:", "--not", "--remotes=origin")).Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
        }
        return new(true, ramo.Codigo == 0 ? ramo.Saida.Trim() : null, origem.Codigo == 0 ? origem.Saida.Trim() : null,
            [.. status.Select(s => s.Caminho)], pendentes,
            [.. status.Where(s => !s.Status.Contains('D')).Select(s => s.Caminho).Concat(jaGravados).Where(ArquivoSegredo).Distinct()]);
    }

    /// <summary>Cria o repositório se preciso e aponta o "origin". O endereço é conferido antes, por quem chama.</summary>
    public static async Task Ligar(string pasta, string endereco)
    {
        if (!(await Ler(pasta)).Repositorio) await Exigir(pasta, 30, "init", "-b", "main");
        await Exigir(pasta, 30, "remote", "add", "origin", endereco);
    }

    /// <summary>Grava o que mudou e envia. "confirmados" é a lista que a pessoa viu: se mudou, não envia.</summary>
    public static async Task Enviar(string pasta, string mensagem, IReadOnlyList<string> confirmados)
    {
        var s = await Ler(pasta);
        if (s.Origem is null) throw new InvalidOperationException("Ligue a pasta a um repositório do GitHub primeiro.");
        if (s.Ramo is null) throw new InvalidOperationException("O repositório está sem ramo atual (HEAD solto). Escolha um ramo no git.");
        if (s.Segredos.Count > 0) throw new InvalidOperationException("Não envio arquivos com cara de segredo: " + string.Join(", ", s.Segredos));
        if (!s.Arquivos.SequenceEqual(confirmados)) throw new InvalidOperationException("Os arquivos mudaram desde a conferência. Confira a lista e envie de novo.");
        if (s.Arquivos.Count > 0)
        {
            if (string.IsNullOrWhiteSpace(mensagem)) throw new InvalidOperationException("Escreva a mensagem do envio.");
            await Exigir(pasta, 120, "add", "-A");
            await Exigir(pasta, 120, "commit", "-m", mensagem.Trim());
        }
        else if (s.Pendentes == 0) throw new InvalidOperationException("Não há nada novo para enviar.");
        // O nome completo do ramo impede que um "+" no começo vire envio forçado.
        await Exigir(pasta, 180, "push", "-u", "origin", $"refs/heads/{s.Ramo}:refs/heads/{s.Ramo}");
    }
}

partial class Janela
{
    void AbrirEnvioGitHub(string pasta)
    {
        GitHub.Situacao? situacao = null;
        var cabecalho = new TextBlock { TextWrapping = TextWrapping.Wrap, Margin = new(0, 0, 0, 8) };
        var lista = Nomeado(new ListBox { Height = 180 }, "Arquivos alterados");
        var endereco = Nomeado(new TextBox { MaxLength = 200, Width = 300, Margin = new(0, 0, 8, 0) }, "Endereço do repositório no GitHub");
        endereco.ToolTip = "https://github.com/dono/repositorio";
        var ligar = new Button { Content = "Ligar ao GitHub" };
        var semOrigem = new StackPanel { Margin = new(0, 8, 0, 0), Children = {
            new TextBlock { Text = "Cole o endereço https do repositório no GitHub:", Margin = new(0, 0, 0, 4) },
            new StackPanel { Orientation = Orientation.Horizontal, Children = { endereco, ligar } } } };
        var mensagem = Nomeado(new TextBox { MaxLength = 200, Margin = new(0, 4, 0, 0) }, "Mensagem do envio");
        var atualizar = new Button { Content = "Atualizar", Margin = new(0, 0, 8, 0) };
        var enviar = new Button { Content = "Enviar", Background = CorHex("#b4e48b") };
        var estado = LinhaDeEstado();
        var janela = JanelaSolta("Enviar para o GitHub", 480, new StackPanel
        {
            Margin = new(16),
            Children =
            {
                cabecalho, lista, semOrigem,
                new TextBlock { Text = "Mensagem do envio", Margin = new(0, 8, 0, 0) }, mensagem,
                new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, Margin = new(0, 12, 0, 0), Children = { atualizar, enviar } },
                estado,
            },
        });
        // Um endereço antigo pode trazer a senha dentro dele.
        static string SemSenha(string url) => Regex.Replace(url, @"(?<=://)[^/@]*@", "");

        async Task Fazer(Func<Task> acao)
        {
            atualizar.IsEnabled = enviar.IsEnabled = ligar.IsEnabled = false;
            try
            {
                // Fora da thread da interface: um git lento não trava a janela.
                await Task.Run(acao);
            }
            catch (Exception e) when (e is InvalidOperationException or System.IO.IOException or UnauthorizedAccessException) { estado.Text = e.Message; }
            try { situacao = await Task.Run(() => GitHub.Ler(pasta)); }
            catch (Exception e) when (e is InvalidOperationException or System.IO.IOException or UnauthorizedAccessException) { situacao = null; estado.Text = e.Message; }
            atualizar.IsEnabled = ligar.IsEnabled = true;
            lista.ItemsSource = situacao?.Arquivos;
            var s = situacao;
            cabecalho.Text = $"Pasta: {pasta}\n" + (s is null ? "" : !s.Repositorio ? "Esta pasta ainda não é um repositório git."
                : $"Ramo: {s.Ramo ?? "nenhum"}\nRepositório: {(s.Origem is null ? "nenhum" : SemSenha(s.Origem))}\n{s.Arquivos.Count} arquivo(s) alterado(s), {s.Pendentes} commit(s) por enviar.");
            semOrigem.Visibility = s is not null && s.Origem is null ? Visibility.Visible : Visibility.Collapsed;
            enviar.IsEnabled = s is { Origem: not null, Ramo: not null, Segredos.Count: 0 } && (s.Arquivos.Count > 0 || s.Pendentes > 0);
            if (s is { Segredos.Count: > 0 }) estado.Text = "Há arquivos com cara de segredo; tire-os da pasta ou ponha no .gitignore: " + string.Join(", ", s.Segredos);
        }

        atualizar.Click += async (_, _) => { estado.Text = ""; await Fazer(() => Task.CompletedTask); };
        ligar.Click += async (_, _) =>
        {
            string url = endereco.Text.Trim();
            if (!GitHub.EnderecoValido(url)) { estado.Text = "Use um endereço como https://github.com/dono/repositorio."; return; }
            estado.Text = "";
            await Fazer(() => GitHub.Ligar(pasta, url));
        };
        enviar.Click += async (_, _) =>
        {
            if (situacao is not { Origem: string origem, Ramo: string ramo } s) return;
            string texto = mensagem.Text.Trim();
            if (s.Arquivos.Count > 0 && texto.Length == 0) { estado.Text = "Escreva a mensagem do envio."; mensagem.Focus(); return; }
            string extra = s.Pendentes > 0 ? $" Vão junto {s.Pendentes} commit(s) que ainda não foram enviados." : "";
            if (Dialogo.Show(janela, $"Enviar {s.Arquivos.Count} arquivo(s) para {SemSenha(origem)}, no ramo {ramo}?{extra}", "Enviar para o GitHub", MessageBoxButton.YesNo) != MessageBoxResult.Yes) return;
            estado.Text = "Enviando…";
            await Fazer(async () =>
            {
                await GitHub.Enviar(pasta, texto, s.Arquivos);
                Dispatcher.Invoke(() => { estado.Text = "Enviado."; mensagem.Clear(); });
            });
        };
        _ = Fazer(() => Task.CompletedTask);
        janela.ShowDialog();
    }
}
