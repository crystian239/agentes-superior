using System.Windows.Controls;

namespace HotelAurora;

// Liberdade: com o botão ligado, os agentes do quarto se reúnem, criam as próprias tarefas no Kanban, escolhem quem faz e executam.
// shortcut: vale só até fechar o app e até MaxIdeiasPorVez tarefas ou rodadas sem ideia, para não gastar a cota sozinho.
partial class Janela
{
    const int MaxIdeiasPorVez = 10;
    static readonly TimeSpan EntreIdeias = TimeSpan.FromMinutes(10), EntreTarefas = TimeSpan.FromSeconds(20);

    readonly Dictionary<string, int> salasLivres = [];   // sala -> quantas tarefas ainda podem criar
    readonly Dictionary<string, int> temaLivreIdx = [];  // sala -> próximo tema de iniciativa
    readonly HashSet<(string Sala, int Id)> jaTentadas = [];
    DateTime proximaAcaoLivre, proximaIdeia;

    static readonly string[] TemasLiberdade =
    [
        "Melhoria no projeto ou código: revisar arquivos, encontrar um bug ou dívida técnica pequena e corrigir.",
        "Nova ideia útil: propor e implementar uma melhoria pequena e concreta para o projeto ou para o quarto.",
        "Qualidade e testes: verificar o que falta testar, validar bordas ou reforçar verificações existentes.",
        "Documentação e memória: atualizar notas técnicas, decisões da equipe, guia de uso ou checklist.",
        "Ambiente e ergonomia do quarto: melhorar fluxo até o quadro, mesa e porta, ou aprimorar áreas de descanso e lazer.",
        "Automação e interações: criar ou melhorar regras WIRED, sinais, organização de móveis ou rotinas úteis da equipe.",
    ];

    string ProximoTemaLiberdade(string salaId)
    {
        int i = temaLivreIdx.GetValueOrDefault(salaId);
        temaLivreIdx[salaId] = (i + 1) % TemasLiberdade.Length;
        return TemasLiberdade[i];
    }

    void AlternarLiberdade(string salaId)
    {
        if (!salasLivres.Remove(salaId))
        {
            salasLivres[salaId] = MaxIdeiasPorVez;
            proximaAcaoLivre = proximaIdeia = DateTime.UtcNow;
            Avisar("Liberdade ligada.");
        }
        DesenharPainelAgentes();
    }

    Button BotaoLiberdade(string salaId)
    {
        bool livre = salasLivres.ContainsKey(salaId);
        var botao = new Button
        {
            Content = livre ? "Liberdade: ligada" : "Liberdade: desligada",
            Background = CorHex(livre ? "#e1f7cd" : "#e9e6dc"),
            Margin = new(0, 0, 0, 4),
            ToolTip = "Os agentes criam e fazem tarefas sozinhos. Usa a cota deles.",
        };
        botao.Click += (_, _) => AlternarLiberdade(salaId);
        return botao;
    }

    Button BotaoMissaoSala(string salaId)
    {
        string missao = quadroKanban?.Carregar(salaId).MissaoSala ?? "";
        var botao = new Button
        {
            Content = missao.Length == 0 ? "Definir missão da sala" : "Editar missão da sala",
            Background = CorHex(missao.Length == 0 ? "#e9e6dc" : "#dff2f8"),
            FontSize = 11,
            Margin = new(0, 0, 0, 8),
            ToolTip = missao.Length == 0 ? "Define um objetivo contínuo para orientar os agentes no modo Liberdade." : missao,
        };
        botao.Click += (_, _) => AbrirDialogoMissaoSala(salaId);
        return botao;
    }

    void AbrirDialogoMissaoSala(string salaId)
    {
        if (quadroKanban is null) return;
        string atual = quadroKanban.Carregar(salaId).MissaoSala;
        var campo = new System.Windows.Controls.TextBox
        {
            Text = atual,
            AcceptsReturn = true,
            TextWrapping = System.Windows.TextWrapping.Wrap,
            Height = 90,
            MaxLength = 600,
            Padding = new(6),
            BorderBrush = CorHex("#14232a"),
            BorderThickness = new(2),
            Margin = new(0, 6, 0, 10),
        };
        var ok = new Button { Content = "Salvar", IsDefault = true, Background = CorHex("#b4e48b") };
        var limpar = new Button { Content = "Limpar", Margin = new(0, 0, 8, 0) };
        var cancelar = new Button { Content = "Cancelar", IsCancel = true, Margin = new(0, 0, 8, 0) };
        var janela = new System.Windows.Window
        {
            Owner = this,
            Title = "Missão da sala",
            Width = 420,
            SizeToContent = System.Windows.SizeToContent.Height,
            ResizeMode = System.Windows.ResizeMode.NoResize,
            WindowStartupLocation = System.Windows.WindowStartupLocation.CenterOwner,
            Background = CorHex("#e9e6dc"),
            FontFamily = new System.Windows.Media.FontFamily("Verdana"),
            FontSize = 12,
            Content = new StackPanel
            {
                Margin = new(16),
                Children =
                {
                    new TextBlock { Text = "Objetivo contínuo da equipe neste quarto (orienta o modo Liberdade e as tarefas).", TextWrapping = System.Windows.TextWrapping.Wrap },
                    campo,
                    new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = System.Windows.HorizontalAlignment.Right, Children = { limpar, cancelar, ok } },
                },
            },
        };
        limpar.Click += (_, _) => campo.Clear();
        ok.Click += (_, _) => janela.DialogResult = true;
        janela.Loaded += (_, _) => campo.Focus();
        if (janela.ShowDialog() != true) return;
        quadroKanban.DefinirMissao(salaId, eu.Nome, campo.Text);
        DesenharPainelAgentes();
        Avisar(campo.Text.Trim().Length == 0 ? "Missão da sala removida." : "Missão da sala salva.");
    }

    // Parar um agente também tira a liberdade do quarto, para ele não recomeçar sozinho.
    void PararAgente(AgenteSala ag)
    {
        salasLivres.Remove(ag.SalaId);
        if (agentesRodando.TryGetValue(ag.Id, out var cts)) cts.Cancel();
        DesenharPainelAgentes();
    }

    async void PulsoLiberdade()
    {
        if (motor?.Sala is not Sala sala || !salasLivres.TryGetValue(sala.Id, out int restantes) || quadroKanban is null || memoriaAgentes is null) return;
        if (DateTime.UtcNow < proximaAcaoLivre || OcupadoComAgentes || decisaoAtiva is not null || emPv.Count > 0 || fila.Count > 0) return;
        if (janelaQuadro?.Editando == true || !string.IsNullOrWhiteSpace(Fala.Text)) return;
        if (controladorConsumo?.LiberdadeExcedeuLimite() == true)
        {
            salasLivres.Remove(sala.Id);
            Avisar("Liberdade desligada: limite diário de tokens atingido.", 8);
            DesenharPainelAgentes();
            return;
        }
        var agentes = memoriaAgentes.ListarDaSala(sala.Id).OrderByDescending(memoriaAgentes.EhGerente).ToList();
        if (agentes.Count == 0) return;
        proximaAcaoLivre = DateTime.UtcNow + EntreTarefas;

        try
        {
            var dadosQuadro = quadroKanban.Carregar(sala.Id);
            foreach (int idTentado in dadosQuadro.TarefasTentadasLiberdade)
                jaTentadas.Add((sala.Id, idTentado));

            // Só o que os próprios agentes criaram; o que foi interrompido ou falhou não é refeito.
            var pendente = dadosQuadro.Tarefas
                .Where(t => t.Coluna == ColunaKanban.AFazer && !jaTentadas.Contains((sala.Id, t.Id)) && agentes.Any(a => a.Nome == t.Autor))
                .Where(t => !t.Comentarios.Any(c => c.Texto is "Execução interrompida." or "Não foi possível concluir automaticamente."))
                .OrderBy(t => RepositorioQuadro.PesoPrioridade(t.Prioridade)).ThenBy(t => t.Id)
                .FirstOrDefault();
            if (pendente is not null)
            {
                jaTentadas.Add((sala.Id, pendente.Id));
                quadroKanban.RegistrarTentativaLiberdade(sala.Id, pendente.Id);
                await ExecutarFilaTarefasAsync(sala.Id, [pendente], automatico: true);
            }
            else if (restantes <= 0)
            {
                salasLivres.Remove(sala.Id);
                Avisar("Liberdade desligada: chegou ao limite desta vez.", 7);
                DesenharPainelAgentes();
            }
            else if (DateTime.UtcNow >= proximaIdeia)
            {
                proximaIdeia = DateTime.UtcNow + EntreIdeias;
                int limite = Math.Min(2, restantes);
                string missao = dadosQuadro.MissaoSala;
                var memSala = memoriaAgentes.LinhasMemoriaSala(sala.Id);
                string tema = ProximoTemaLiberdade(sala.Id);
                string pasta = memoriaAgentes.PastaVinculada(eu.Nome, sala.Id) is { Length: > 0 } p ? $" Pasta do projeto vinculada: {p}." : "";
                string contextoExtra = $" Foco desta rodada: {tema}{pasta}"
                    + (missao.Length > 0 ? $" Missão da sala: {missao}." : "")
                    + (memSala.Count > 0 ? $" Decisões da equipe: {string.Join("; ", memSala.Take(5))}." : "");
                // Em dois ou mais, decidem numa reunião; sozinho, pensa e anota.
                int criadas = agentes.Count > 1
                    ? await ReuniaoAsync(sala, $"vocês têm autonomia para agir agora e melhorar o trabalho da equipe ou o quarto.{contextoExtra} Móveis no quarto: {MoveisDaSala(sala)}.", null, [.. agentes], limite)
                    : await TerIdeiasAsync(sala, agentes, limite, contextoExtra);
                if (salasLivres.ContainsKey(sala.Id)) salasLivres[sala.Id] -= Math.Max(1, criadas);
            }
        }
        catch (Exception e)
        {
            salasLivres.Remove(sala.Id);
            Avisar($"Liberdade desligada. {e.Message}", 8);
            DesenharPainelAgentes();
        }
    }

    static string MoveisDaSala(Sala sala) => string.Join(", ", sala.Moveis.GroupBy(m => sala.Info(m).Nome).Select(g => $"{g.Count()}x {g.Key}").Take(60));

    static string PedidoDeTarefas(int limite, IReadOnlyList<AgenteSala> equipe) => $"""
        Exceção ao não mexer: crie no máximo {limite} tarefa(s) nova(s), concretas e úteis, num bloco [QUADRO] com criar_tarefa (titulo, descricao, prioridade, responsavel).
        Em responsavel, o apelido de quem deve fazer: {string.Join(", ", equipe.Select(a => string.IsNullOrWhiteSpace(a.Cargo) ? a.Apelido : $"{a.Apelido} ({a.Cargo.Trim()})"))}.
        Não repita nada que já esteja no quadro, inclusive o que já foi concluído, e não faça o trabalho agora. Escolha pelo menos 1 ação concreta, pequena e útil que realmente agregue valor (evite responder que "não surgiu tarefa nova").
        """;

    // Só entra tarefa nova no quadro, e já marcada como vista: quem executa é a Liberdade, não o vigia.
    Func<string, string?> AnotarIdeias(string salaId, AgenteSala autor, IReadOnlyList<AgenteSala> equipe, int limite, CancellationToken ct, Action<int> criou)
    {
        var aplicados = new HashSet<string>();
        int criadas = 0;
        return texto =>
        {
            if (ct.IsCancellationRequested || quadroKanban is null) return null;
            var res = quadroKanban.AplicarBlocos(salaId, autor.Nome, texto, equipe, aplicados, soNovas: limite - criadas);
            criadas += res.TarefasAlteradas.Count;
            criou(res.TarefasAlteradas.Count);
            quadroKanban.MarcarTarefasVistas(salaId, [.. quadroKanban.Carregar(salaId).Tarefas.Where(t => res.TarefasAlteradas.Contains(t.Id))]);
            return res.Alterou ? "Quadro: " + string.Join("; ", res.Resumos) : null;
        };
    }

    // Um agente só: olha o quarto e o quadro e anota o que acha que vale a pena.
    async Task<int> TerIdeiasAsync(Sala sala, IReadOnlyList<AgenteSala> agentes, int limite, string contextoExtra = "")
    {
        if (quadroKanban is null || memoriaAgentes is null || executorAgente is null) return 0;
        var lider = agentes[0];
        int criadas = 0;

        InterromperIniciativa();
        rotinaLivreCts?.Cancel();
        using var cts = new CancellationTokenSource();
        andamento.Add(cts);
        agentesRodando[lider.Id] = cts;
        var b = motor.Bonecos.FirstOrDefault(x => x.Sessao == PrefixoAgenteLocal + lider.Id);
        DesenharPainelAgentes();
        try
        {
            await IrAteQuadroAsync(lider, "Pensando no quarto", cts.Token);
            string pedido = $"[Liberdade] O chefe deixou você decidir o que é melhor para este quarto.{contextoExtra} Móveis: {MoveisDaSala(sala)}.\n"
                + PedidoDeTarefas(limite, agentes) + "\nNão chame ninguém com @. Responda em 1 ou 2 frases.";
            string fala = await executorAgente.ExecutarAsync(lider, eu.Nome, eu.Nome, pedido, _ => { },
                passo => Dispatcher.Invoke(() => LinhaDeRaciocinio(b, passo)), cts.Token,
                lerQuadro: () => quadroKanban.FormatarParaPrompt(sala.Id, lider, SalaTemQuadro(sala)),
                aoQuadro: AnotarIdeias(sala.Id, lider, agentes, limite, cts.Token, n => criadas += n));
            cts.Token.ThrowIfCancellationRequested();
            if (criadas > 0 && fala.Length > 0) FalarNaConversa(sala.Id, lider.Nome, fala, b);
        }
        catch (OperationCanceledException) { }
        finally
        {
            if (agentesRodando.GetValueOrDefault(lider.Id) == cts) agentesRodando.Remove(lider.Id);
            andamento.Remove(cts);
            if (b is not null && !agentesRodando.ContainsKey(lider.Id)) b.Estado = b.Recado = null;
            DesenharPainelAgentes();
        }
        return criadas;
    }
}
