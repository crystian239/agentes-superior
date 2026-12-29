using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;

namespace HotelAurora;

/// <summary>Onde dá para se reunir: o que todos encaram e, em ordem de preferência, onde cada um fica.</summary>
sealed record LocalReuniao(string Nome, int X, int Y, int Largura, int Fundo, List<(int X, int Y)> Vagas);

// Reunião convocada pelo jogador: os agentes vão ao lugar escolhido, debatem entre si e um deles fecha com a conclusão. Só conversa.
partial class Janela
{
    // Casas em volta, as mais perto primeiro: para quem não couber nas cadeiras.
    static IEnumerable<(int X, int Y)> EmVolta(Sala sala, int x, int y, int largura, int fundo) =>
        from i in Enumerable.Range(x - 2, largura + 4)
        from j in Enumerable.Range(y - 2, fundo + 4)
        where (i < x || i >= x + largura || j < y || j >= y + fundo) && sala.Apoio(i, j)?.Base is "std" or "sit"
        orderby Math.Max(Math.Max(x - i, i - (x + largura - 1)), Math.Max(y - j, j - (y + fundo - 1))), Math.Abs(i - x) + Math.Abs(j - y)
        select (i, j);

    static LocalReuniao Lugar(Sala sala, string nome, IReadOnlyCollection<(int X, int Y)> casas, IEnumerable<(int X, int Y)> preferidas)
    {
        int x = casas.Min(c => c.X), y = casas.Min(c => c.Y);
        int largura = casas.Max(c => c.X) - x + 1, fundo = casas.Max(c => c.Y) - y + 1;
        return new(nome, x, y, largura, fundo, [.. preferidas.Concat(EmVolta(sala, x, y, largura, fundo)).Distinct()]);
    }

    // Mesas com pelo menos duas cadeiras (a com mais cadeiras primeiro) e a frente do quadro.
    List<LocalReuniao> LocaisDeReuniao(Sala sala)
    {
        var cadeiras = sala.Moveis.Where(c => c.Lado is null && sala.Info(c).Senta).SelectMany(sala.Lugares).Select(l => l[0]).ToList();
        var locais = sala.Moveis
            .Where(m => m.Lado is null && EhMesa(sala.Info(m)))
            .Select(m => (Mesa: m, Casas: sala.Casas(m).ToList()))
            .Select(m => (m.Mesa, m.Casas, Vagas: cadeiras.Where(p => Adjacente(m.Casas, p, aceitarDiagonal: true)).ToList()))
            .Where(m => m.Vagas.Count >= 2)
            .OrderByDescending(m => m.Vagas.Count)
            .Select((m, i) => Lugar(sala, $"{i + 1}. {sala.Info(m.Mesa).Nome}", m.Casas, m.Vagas))
            .ToList();
        if (AcharQuadroNaSala(sala) is { Lado: null } quadro)
            locais.Add(Lugar(sala, "Em frente ao quadro", sala.Casas(quadro).ToList(), RepositorioQuadro.PosicoesFrente(sala, quadro)));
        return locais;
    }

    /// <summary>Quem fala e o que se pede a cada um: uma opinião de cada, uma rodada de debate e a conclusão do primeiro.</summary>
    internal static List<(AgenteSala Quem, string Pedido)> RoteiroDaReuniao(string assunto, IReadOnlyList<AgenteSala> equipe)
    {
        string presentes = string.Join(", ", equipe.Select(a => string.IsNullOrWhiteSpace(a.Cargo) ? a.Nome : $"{a.Nome} ({a.Cargo.Trim()})"));
        string regra = $"[Reunião] Assunto do chefe: {assunto}\nPresentes: {presentes}. Todos estão ouvindo, então não chame ninguém com @. É só conversa: não mexa em arquivos, no quarto nem no quadro. Responda em até 3 frases.\n";
        return
        [
            .. equipe.Select(a => (a, regra + "Dê a sua opinião e uma proposta concreta.")),
            .. equipe.Select(a => (a, regra + "Responda ao que os colegas disseram, pelo nome: concorde, discorde com o motivo ou melhore uma ideia.")),
            (equipe[0], regra + "Feche a reunião: o que ficou decidido, o que ficou em aberto e quem faz o quê."),
        ];
    }

    void AbrirDialogoReuniao()
    {
        if (motor?.Sala is not Sala sala || memoriaAgentes is null) return;
        var agentes = memoriaAgentes.ListarDaSala(sala.Id);
        var locais = LocaisDeReuniao(sala);
        locais.Add(Lugar(sala, "Onde eu estou", [eu.Casa], []));

        var assunto = new TextBox { TextWrapping = TextWrapping.Wrap, MinHeight = 80, MaxLength = 980, Padding = new(6), BorderBrush = CorHex("#14232a"), BorderThickness = new(2), Margin = new(0, 6, 0, 10) };
        var onde = Paleta.Fichas("Local da reunião");
        foreach (var l in locais) onde.Items.Add(new ListBoxItem { Tag = l, Content = l.Nome });
        onde.SelectedIndex = 0; onde.MaxHeight = 110; onde.Margin = new(0, 6, 0, 10);
        var quem = agentes.Select(a => new CheckBox { Content = a.Nome, IsChecked = true, Tag = a, Margin = new(0, 4, 12, 0) }).ToList();
        var presentes = new WrapPanel { Margin = new(0, 0, 0, 10) };
        foreach (var c in quem) presentes.Children.Add(c);
        var ok = new Button { Content = "Convocar", IsDefault = true, Background = CorHex("#b4e48b") };
        var cancelar = new Button { Content = "Cancelar", IsCancel = true, Margin = new(0, 0, 8, 0) };
        var janela = new Window
        {
            Owner = this, Title = "Convocar reunião", Width = 420, SizeToContent = SizeToContent.Height, ResizeMode = ResizeMode.NoResize,
            WindowStartupLocation = WindowStartupLocation.CenterOwner, Background = CorHex("#e9e6dc"), FontFamily = new FontFamily("Verdana"), FontSize = 12,
            Content = new StackPanel
            {
                Margin = new(16),
                Children =
                {
                    new Label { Content = "Sobre o que vão debater?", Target = assunto, Padding = new(0) }, assunto,
                    new TextBlock { Text = "Onde" }, onde,
                    new TextBlock { Text = "Quem participa" }, presentes,
                    new TextBlock { Text = "Usa a cota dos agentes. Cada um fala duas vezes e um fecha a reunião.", FontSize = 11, Foreground = CorHex("#56666c"), TextWrapping = TextWrapping.Wrap, Margin = new(0, 0, 0, 12) },
                    new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, Children = { cancelar, ok } },
                },
            },
        };
        List<AgenteSala> Marcados() => [.. quem.Where(c => c.IsChecked == true).Select(c => (AgenteSala)c.Tag)];
        ok.Click += (_, _) =>
        {
            if (assunto.Text.Trim().Length == 0) { assunto.Focus(); return; }
            if (Marcados().Count < 2) { Dialogo.Show(janela, "Escolha pelo menos dois agentes.", "Reunião"); return; }
            janela.DialogResult = true;
        };
        janela.Loaded += (_, _) => assunto.Focus();
        if (janela.ShowDialog() != true || motor.Sala?.Id != sala.Id || (onde.SelectedItem as ListBoxItem)?.Tag is not LocalReuniao local) return;
        _ = ReuniaoAsync(sala, System.Text.RegularExpressions.Regex.Replace(assunto.Text, @"\s+", " ").Trim(), local, Marcados());
    }

    // Com tarefas > 0 foi a própria equipe que convocou (Liberdade): a conclusão vira até tantas tarefas no quadro.
    // Devolve quantas criou.
    async Task<int> ReuniaoAsync(Sala sala, string assunto, LocalReuniao? local, List<AgenteSala> equipe, int tarefas = 0)
    {
        if (memoriaAgentes is null || executorAgente is null) return 0;
        if (OcupadoComAgentes || decisaoAtiva is not null) { Avisar("Aguarde a tarefa atual ou use :parar."); return 0; }
        int criadas = 0;
        InterromperIniciativa();
        rotinaLivreCts?.Cancel();
        equipe = [.. equipe.OrderByDescending(memoriaAgentes.EhGerente)];   // quem coordena abre e fecha

        using var cts = new CancellationTokenSource();
        conversaAtivaCts = cts;
        foreach (var a in equipe) agentesRodando[a.Id] = cts;
        Boneco? Avatar(AgenteSala a) => motor.Bonecos.FirstOrDefault(b => b.Sessao == PrefixoAgenteLocal + a.Id);
        var ata = new List<string>();
        var fora = new HashSet<string>();
        try
        {
            if (tarefas == 0) Alternar(null);
            DesenharPainelAgentes();
            if (tarefas == 0) FalarNaConversa(sala.Id, eu.Nome, $"Reunião: {assunto}", eu, meu: true);
            else FalarNaConversa(sala.Id, equipe[0].Nome, "Pessoal, reunião: vamos ver o que fazer aqui.", Avatar(equipe[0]));
            await ReunirAgentesAsync(sala, equipe, cts.Token, local);
            var roteiro = RoteiroDaReuniao(assunto, equipe);
            for (int i = 0; i < roteiro.Count; i++)
            {
                var (a, pedido) = roteiro[i];
                bool anota = tarefas > 0 && i == roteiro.Count - 1 && quadroKanban is not null;
                if (anota) pedido += "\n" + PedidoDeTarefas(tarefas, equipe);
                cts.Token.ThrowIfCancellationRequested();
                if (fora.Contains(a.Id)) continue;
                var b = Avatar(a);
                if (b is not null) b.Estado = "Pensando";
                try
                {
                    string fala = await executorAgente.ExecutarAsync(a, eu.Nome, eu.Nome, pedido, _ => { },
                        passo => Dispatcher.Invoke(() => LinhaDeRaciocinio(b, passo)), cts.Token, conversa: ata,
                        lerQuadro: anota ? () => quadroKanban!.FormatarParaPrompt(sala.Id, a, SalaTemQuadro(sala)) : null,
                        aoQuadro: anota ? AnotarIdeias(sala.Id, a, equipe, tarefas, cts.Token, n => criadas += n) : null);
                    cts.Token.ThrowIfCancellationRequested();
                    if (fala.Length == 0) continue;
                    ata.Add($"{a.Nome}: {System.Text.RegularExpressions.Regex.Replace(fala, @"\s+", " ")}");
                    FalarNaConversa(sala.Id, a.Nome, fala, b);
                }
                catch (Exception e) when (e is not OperationCanceledException)
                {
                    if (cts.IsCancellationRequested) throw new OperationCanceledException(cts.Token);
                    fora.Add(a.Id);
                    Avisar($"{a.Nome} saiu da reunião. {e.Message}", 8);
                }
                finally
                {
                    if (b is not null) { b.Recado = null; b.Estado = "Em reunião"; }
                }
                await Task.Delay(1500, cts.Token);   // tempo de ler o balão
            }
        }
        catch (OperationCanceledException) { }
        finally
        {
            foreach (var a in equipe)
            {
                if (agentesRodando.GetValueOrDefault(a.Id) == cts) agentesRodando.Remove(a.Id);
                if (!agentesRodando.ContainsKey(a.Id) && Avatar(a) is Boneco b) b.Estado = b.Recado = null;
            }
            if (conversaAtivaCts == cts) conversaAtivaCts = null;
            // Ninguém conseguiu falar: insistir sozinho só gastaria cota.
            if (tarefas > 0 && ata.Count == 0 && !cts.IsCancellationRequested) salasLivres.Remove(sala.Id);
            DesenharPainelAgentes();
        }
        return criadas;
    }
}
