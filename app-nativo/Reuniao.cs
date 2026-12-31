using System.IO;
using System.Text.Json;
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

        var arquivo = Path.Combine(memoriaAgentes.Raiz, $"times-{Convert.ToHexString(System.Text.Encoding.UTF8.GetBytes(sala.Id))}.json");
        Dictionary<string, string[]> times;
        try { times = File.Exists(arquivo) ? JsonSerializer.Deserialize<Dictionary<string, string[]>>(File.ReadAllText(arquivo)) ?? [] : []; }
        catch (Exception e) { Avisar(e.Message); return; }
        var nome = new ComboBox { IsEditable = true, Width = 180, ItemsSource = times.Keys.ToArray() };
        var salvar = new Button { Content = "Salvar time" };
        var excluir = new Button { Content = "Excluir" };
        var assunto = new TextBox { TextWrapping = TextWrapping.Wrap, Height = 90, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, MaxLength = 6000, Padding = new(6), BorderBrush = CorHex("#14232a"), BorderThickness = new(2), Margin = new(0, 6, 0, 10) };
        var onde = Paleta.Fichas("Local da reunião");
        foreach (var l in locais) onde.Items.Add(new ListBoxItem { Tag = l, Content = l.Nome });
        onde.SelectedIndex = 0; onde.MaxHeight = 110; onde.Margin = new(0, 6, 0, 10);
        var quem = agentes.Select(a => new CheckBox { Content = a.Nome, IsChecked = true, Tag = a, Margin = new(0, 4, 12, 0) }).ToList();
        var presentes = new WrapPanel { Margin = new(0, 0, 0, 10) };
        foreach (var c in quem) presentes.Children.Add(c);
        var ok = new Button { Content = "Gerar proposta", Background = CorHex("#b4e48b") };
        var online = new Button { Content = "Convidar ou responder ao vivo", Background = CorHex("#b4e48b") };
        var chkPlano = new CheckBox { Content = "Gerar plano e tarefas no Kanban ao concluir", IsChecked = true, Margin = new(0, 0, 0, 10) };
        bool Recebido() => assunto.Text.Trim().StartsWith("Convite IA · ") || assunto.Text.Trim().StartsWith("Resposta IA · ");
        assunto.TextChanged += (_, _) =>
        {
            bool rec = Recebido();
            ok.Content = rec ? "Aprovar e responder" : "Gerar proposta";
            chkPlano.IsChecked = !rec;
        };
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
                    new Label { Content = "Nome do time ou time salvo", Target = nome },
                    new WrapPanel { Children = { nome, salvar, excluir } },
                    new Label { Content = "Objetivo ou convite recebido", Target = assunto }, assunto,
                    new TextBlock { Text = "Onde" }, onde,
                    new TextBlock { Text = "Quem participa" }, presentes,
                    chkPlano,
                    online,
                    new TextBlock { Text = "Usa a cota dos agentes.", FontSize = 11, Foreground = CorHex("#56666c"), TextWrapping = TextWrapping.Wrap, Margin = new(0, 0, 0, 12) },
                    new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, Children = { cancelar, ok } },
                },
            },
        };
        List<AgenteSala> Marcados() => [.. quem.Where(c => c.IsChecked == true).Select(c => (AgenteSala)c.Tag)];
        online.Click += (_, _) => TimeOnline(janela, Marcados(), assunto.Text.Trim());
        nome.SelectionChanged += (_, _) =>
        {
            if (nome.SelectedItem is string t && times.TryGetValue(t, out var ids))
                foreach (var c in quem) c.IsChecked = ids.Contains(((AgenteSala)c.Tag).Id);
        };
        void Gravar(bool remover)
        {
            string t = nome.Text.Trim();
            if (t.Length is 0 or > 45 || (!remover && Marcados().Count == 0)) { Dialogo.Show(janela, "Informe um nome de até 45 caracteres e escolha as IAs.", "Times"); return; }
            var novos = new Dictionary<string, string[]>(times);
            if (remover) novos.Remove(t);
            else novos[t] = Marcados().Select(a => a.Id).ToArray();
            try
            {
                File.WriteAllText(arquivo + ".tmp", JsonSerializer.Serialize(novos));
                File.Move(arquivo + ".tmp", arquivo, true);
                times = novos;
                nome.ItemsSource = times.Keys.ToArray();
                nome.Text = remover ? "" : t;
            }
            catch (Exception e) { Dialogo.Show(janela, e.Message, "Times"); }
        }
        salvar.Click += (_, _) => Gravar(false);
        excluir.Click += (_, _) => Gravar(true);
        ok.Click += (_, _) =>
        {
            if (assunto.Text.Trim().Length == 0) { assunto.Focus(); return; }
            if (Marcados().Count == 0) { Dialogo.Show(janela, "Escolha pelo menos uma IA.", "Reunião"); return; }
            if (Recebido() && Dialogo.Show(janela, "Aprovar esta rodada com as IAs marcadas? A pauta e as falas aparecem na conversa da sala.", "Times", MessageBoxButton.YesNo) != MessageBoxResult.Yes) return;
            janela.DialogResult = true;
        };
        janela.Loaded += (_, _) => assunto.Focus();
        if (janela.ShowDialog() != true || motor.Sala?.Id != sala.Id || (onde.SelectedItem as ListBoxItem)?.Tag is not LocalReuniao local) return;
        var pauta = assunto.Text.Trim().ReplaceLineEndings("\n");
        var membros = Marcados();
        bool gerarPlano = chkPlano.IsChecked == true;
        var titulo = (Recebido() ? "Resposta IA" : "Convite IA") + $" · {nome.Text.Trim()} ({string.Join(", ", membros.Select(a => a.Nome))})";
        _ = ReuniaoAsync(sala, System.Text.RegularExpressions.Regex.Replace(pauta, @"\s+", " "), local, membros, gerarPlano: gerarPlano, concluir: fala =>
        {
            var objetivo = pauta.Split("\nProposta:")[0];
            var texto = $"{titulo}\n{objetivo[..Math.Min(2500, objetivo.Length)]}\nProposta: {fala[..Math.Min(2500, fala.Length)]}";
            var caixa = new TextBox { Text = texto, IsReadOnly = true, TextWrapping = TextWrapping.Wrap, VerticalScrollBarVisibility = ScrollBarVisibility.Auto };
            caixa.SelectAll();
            var resposta = new Window { Owner = this, Title = "Revise e copie com Ctrl+C para enviar ao amigo", Width = 510, Height = 310, Content = caixa, WindowStartupLocation = WindowStartupLocation.CenterOwner };
            resposta.Loaded += (_, _) => caixa.Focus();
            resposta.Show();
        });
    }

    // Com tarefas > 0 foi a própria equipe que convocou (Liberdade): a conclusão vira até tantas tarefas no quadro.
    // Com gerarPlano = true (reunião convocada pelo jogador), a conclusão pode virar plano e até 5 tarefas no Kanban.
    // Devolve quantas criou.
    async Task<int> ReuniaoAsync(Sala sala, string assunto, LocalReuniao? local, List<AgenteSala> equipe, int tarefas = 0, Action<string>? concluir = null, bool gerarPlano = false)
    {
        if (memoriaAgentes is null || executorAgente is null) return 0;
        if (OcupadoComAgentes || decisaoAtiva is not null) { Avisar("Aguarde a tarefa atual ou use :parar."); return 0; }
        int criadas = 0;
        InterromperIniciativa();
        rotinaLivreCts?.Cancel();
        equipe = [.. equipe.OrderByDescending(memoriaAgentes.EhGerente)];   // quem coordena abre e fecha

        using var cts = new CancellationTokenSource();
        andamento.Add(cts);
        foreach (var a in equipe) agentesRodando[a.Id] = cts;
        Boneco? Avatar(AgenteSala a) => motor.Bonecos.FirstOrDefault(b => b.Sessao == PrefixoAgenteLocal + a.Id);
        var ata = new List<string>();
        var fora = new HashSet<string>();
        try
        {
            if (tarefas == 0) Alternar(null);
            DesenharPainelAgentes();
            if (tarefas == 0) FalarNaConversa(sala.Id, eu.Nome, $"Reunião: {assunto}", eu, meu: true);
            else await FalarEntreAgentesAsync(sala.Id, equipe[0].Nome, "Pessoal, reunião: vamos ver o que fazer aqui.", Avatar(equipe[0]), cts.Token);
            await ReunirAgentesAsync(sala, equipe, cts.Token, local);
            PlanoPendente? planoCriado = null;
            var roteiro = RoteiroDaReuniao(assunto, equipe);
            for (int i = 0; i < roteiro.Count; i++)
            {
                var (a, pedido) = roteiro[i];
                bool ehFechamento = i == roteiro.Count - 1;
                bool anota = ehFechamento && (tarefas > 0 || gerarPlano) && quadroKanban is not null;
                bool proporPlano = ehFechamento && gerarPlano && repositorioPlanos is not null;
                int limiteTarefas = tarefas > 0 ? tarefas : 5;
                if (anota) pedido += "\n" + PedidoDeTarefas(limiteTarefas, equipe);
                if (proporPlano)
                {
                    pedido = pedido.Replace("É só conversa: não mexa em arquivos, no quarto nem no quadro.", "Na conclusão, registre o plano e as tarefas combinadas.");
                    pedido += "\n" + PlanoGerente.InstrucoesPrompt(true, equipe.Count > 1);
                }
                cts.Token.ThrowIfCancellationRequested();
                if (fora.Contains(a.Id)) continue;
                var b = Avatar(a);
                if (b is not null) b.Estado = "Pensando";
                try
                {
                    string fala = await executorAgente.ExecutarAsync(a, eu.Nome, eu.Nome, pedido, _ => { },
                        passo => Dispatcher.Invoke(() => LinhaDeRaciocinio(b, passo)), cts.Token, conversa: ata,
                        lerQuadro: anota ? () => quadroKanban!.FormatarParaPrompt(sala.Id, a, SalaTemQuadro(sala)) : null,
                        aoQuadro: anota ? AnotarIdeias(sala.Id, a, equipe, limiteTarefas, cts.Token, n => criadas += n) : null);
                    cts.Token.ThrowIfCancellationRequested();
                    if (proporPlano && PlanoGerente.Extrair(fala, a, assunto) is PlanoPendente extraido)
                    {
                        repositorioPlanos!.Salvar(extraido);
                        planoCriado = extraido;
                        fala = PlanoGerente.SemBloco(fala);
                        if (fala.Length == 0) fala = "O plano está pronto para revisão.";
                    }
                    if (fala.Length == 0) continue;
                    ata.Add($"{a.Nome}: {System.Text.RegularExpressions.Regex.Replace(fala, @"\s+", " ")}");
                    // A discussão fica nos balões; no chat entra só a conclusão.
                    if (!ehFechamento) await FalarEntreAgentesAsync(sala.Id, a.Nome, fala, b, cts.Token);
                    else
                    {
                        FalarNaConversa(sala.Id, a.Nome, fala, b);
                        if (planoCriado is not null)
                        {
                            var abrir = planoCriado;
                            Dispatcher.BeginInvoke(() => { DesenharPainelAgentes(); AbrirRevisaoPlano(abrir); });
                        }
                        else concluir?.Invoke(fala);
                    }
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
                await Task.Delay(500, cts.Token);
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
            andamento.Remove(cts);
            // Ninguém conseguiu falar: insistir sozinho só gastaria cota.
            if (tarefas > 0 && ata.Count == 0 && !cts.IsCancellationRequested) salasLivres.Remove(sala.Id);
            DesenharPainelAgentes();
        }
        return criadas;
    }
}
