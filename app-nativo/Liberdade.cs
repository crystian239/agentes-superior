using System.Windows.Controls;

namespace HotelAurora;

// Liberdade: com o botão ligado, os agentes do quarto se reúnem, criam as próprias tarefas no Kanban, escolhem quem faz e executam.
// shortcut: vale só até fechar o app e até MaxIdeiasPorVez tarefas ou rodadas sem ideia, para não gastar a cota sozinho.
partial class Janela
{
    const int MaxIdeiasPorVez = 10;
    static readonly TimeSpan EntreIdeias = TimeSpan.FromMinutes(10), EntreTarefas = TimeSpan.FromSeconds(20);

    readonly Dictionary<string, int> salasLivres = [];   // sala -> quantas tarefas ainda podem criar
    readonly HashSet<(string Sala, int Id)> jaTentadas = [];
    DateTime proximaAcaoLivre, proximaIdeia;

    Button BotaoLiberdade(string salaId)
    {
        bool livre = salasLivres.ContainsKey(salaId);
        var botao = new Button
        {
            Content = livre ? "Liberdade: ligada" : "Liberdade: desligada",
            Background = CorHex(livre ? "#e1f7cd" : "#e9e6dc"),
            Margin = new(0, 0, 0, 8),
            ToolTip = "Os agentes se reúnem, criam tarefas no Kanban, escolhem quem faz e executam. Usa a cota deles. Parar desliga.",
        };
        botao.Click += (_, _) =>
        {
            if (!salasLivres.Remove(salaId))
            {
                salasLivres[salaId] = MaxIdeiasPorVez;
                proximaAcaoLivre = proximaIdeia = DateTime.UtcNow;
                Avisar("Liberdade ligada: os agentes vão se reunir e cuidar do quarto por conta própria. Mande parar para desligar.", 7);
            }
            DesenharPainelAgentes();
        };
        return botao;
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
        var agentes = memoriaAgentes.ListarDaSala(sala.Id).OrderByDescending(memoriaAgentes.EhGerente).ToList();
        if (agentes.Count == 0) return;
        proximaAcaoLivre = DateTime.UtcNow + EntreTarefas;

        try
        {
            // Só o que os próprios agentes criaram; o que foi interrompido ou falhou não é refeito.
            var pendente = quadroKanban.Carregar(sala.Id).Tarefas
                .Where(t => t.Coluna == ColunaKanban.AFazer && !jaTentadas.Contains((sala.Id, t.Id)) && agentes.Any(a => a.Nome == t.Autor))
                .Where(t => !t.Comentarios.Any(c => c.Texto is "Execução interrompida." or "Não foi possível concluir automaticamente."))
                .OrderBy(t => RepositorioQuadro.PesoPrioridade(t.Prioridade)).ThenBy(t => t.Id)
                .FirstOrDefault();
            if (pendente is not null)
            {
                jaTentadas.Add((sala.Id, pendente.Id));
                await ExecutarFilaTarefasAsync(sala.Id, [pendente], automatico: true);
            }
            else if (restantes <= 0)
            {
                salasLivres.Remove(sala.Id);
                Avisar("Liberdade desligada: chegou ao limite desta vez. Ligue de novo para continuar.", 7);
                DesenharPainelAgentes();
            }
            else if (DateTime.UtcNow >= proximaIdeia)
            {
                proximaIdeia = DateTime.UtcNow + EntreIdeias;
                int limite = Math.Min(2, restantes);
                // Em dois ou mais, decidem numa reunião; sozinho, pensa e anota.
                int criadas = agentes.Count > 1
                    ? await ReuniaoAsync(sala, $"vocês estão livres para decidir o que é melhor fazer neste quarto. Móveis: {MoveisDaSala(sala)}.", null, [.. agentes], limite)
                    : await TerIdeiasAsync(sala, agentes, limite);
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
        Não repita nada que já esteja no quadro, inclusive o que já foi concluído, e não faça o trabalho agora. Se nada valer a pena, não crie nada.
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
    async Task<int> TerIdeiasAsync(Sala sala, IReadOnlyList<AgenteSala> agentes, int limite)
    {
        if (quadroKanban is null || memoriaAgentes is null || executorAgente is null) return 0;
        var lider = agentes[0];
        int criadas = 0;

        InterromperIniciativa();
        rotinaLivreCts?.Cancel();
        using var cts = new CancellationTokenSource();
        conversaAtivaCts = cts;
        agentesRodando[lider.Id] = cts;
        var b = motor.Bonecos.FirstOrDefault(x => x.Sessao == PrefixoAgenteLocal + lider.Id);
        DesenharPainelAgentes();
        try
        {
            await IrAteQuadroAsync(lider, "Pensando no quarto", cts.Token);
            string pedido = $"[Liberdade] O chefe deixou você decidir o que é melhor para este quarto. Móveis: {MoveisDaSala(sala)}.\n"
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
            if (conversaAtivaCts == cts) conversaAtivaCts = null;
            if (b is not null && !agentesRodando.ContainsKey(lider.Id)) b.Estado = b.Recado = null;
            DesenharPainelAgentes();
        }
        return criadas;
    }
}
