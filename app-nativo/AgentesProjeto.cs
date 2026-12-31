using System.Diagnostics;
using System.IO;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;

namespace HotelAurora;

partial class Janela
{
    readonly Dictionary<string, ProjetoEquipe> projetos = [];
    ProjetoEquipe? projetoAtivo;

    string Vinculo(string salaId) => memoriaAgentes!.CaminhoVinculo(eu.Nome, salaId);

    string? EscolherPasta(string salaId)
    {
        if (Dialogo.EscolherPasta(this, "Pasta do quarto") is not string escolhida || motor.Sala?.Id != salaId) return null;
        string arquivo = Vinculo(salaId);
        Directory.CreateDirectory(Path.GetDirectoryName(arquivo)!);
        string novo = arquivo + ".tmp";
        File.WriteAllText(novo, escolhida);
        File.Move(novo, arquivo, overwrite: true);
        projetos.Remove(salaId);
        DesenharPainelAgentes();
        return escolhida;
    }

    void MostrarProjeto(string salaId)
    {
        string? pasta = null;
        try { pasta = memoriaAgentes!.PastaVinculada(eu.Nome, salaId); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { Avisar("Não foi possível ler a pasta vinculada."); }

        var linha = new DockPanel { LastChildFill = false, Margin = new(0, 0, 0, 8) };
        Button Botao(Dock lado, string titulo, string cor, Action acao)
        {
            var b = new Button { Content = titulo, Background = CorHex(cor), FontSize = 11, Padding = new(10, 5, 10, 5) };
            b.Click += (_, _) => acao();
            DockPanel.SetDock(b, lado);
            linha.Children.Add(b);
            return b;
        }
        if (projetoAtivo is null) Botao(Dock.Right, "Novo projeto", "#e9e6dc", () => PedirProjeto(salaId, ajuste: false));
        string nomePasta = pasta is null ? "Vincular pasta" : $"Pasta: {(Path.GetFileName(Path.TrimEndingDirectorySeparator(pasta)) is { Length: > 0 } n ? n : pasta)}";
        Botao(Dock.Left, nomePasta, "#e9e6dc", () => AbrirOpcoesPasta(salaId, pasta)).ToolTip = pasta;
        ListaIAs.Children.Add(linha);

        if (projetos.TryGetValue(salaId, out var projeto))
            ListaIAs.Children.Add(Cartao("Projeto", "#d8dede", projeto.Estado, $"Gerente: @{projeto.Gerente.Apelido}", () => AbrirOpcoesProjeto(salaId, projeto)));
    }

    static void Abrir(string caminho)
    {
        if (!Directory.Exists(caminho)) throw new IOException("Pasta indisponível. Verifique o vínculo do quarto.");
        Process.Start(new ProcessStartInfo(caminho) { UseShellExecute = true });
    }

    bool OcupadoComAgentes => EmConversa || agentesRodando.Count > 0 || projetoAtivo is not null;

    void AbrirOpcoesPasta(string salaId, string? pasta)
    {
        if (pasta is null)
        {
            if (OcupadoComAgentes) Avisar("Aguarde a tarefa atual ou use :parar.");
            else EscolherPasta(salaId);
            return;
        }
        var itens = new List<(string, string, Action)> { ("Abrir", "#b4e48b", () => Abrir(pasta)) };
        if (!OcupadoComAgentes)
        {
            itens.Add(("Enviar para o GitHub", "#dff2f8", () => AbrirEnvioGitHub(pasta)));
            itens.Add(("Trocar", "#e9e6dc", () => EscolherPasta(salaId)));
            itens.Add(("Desvincular", "#ffd2d2", () =>
            {
                if (!Confirmar("Desvincular", "Desvincular a pasta deste quarto? Os arquivos continuam no disco.")) return;
                File.Delete(Vinculo(salaId));
                projetos.Remove(salaId);
                DesenharPainelAgentes();
            }));
        }
        Opcoes("Pasta do quarto", pasta, [.. itens]);
    }

    void AbrirOpcoesProjeto(string salaId, ProjetoEquipe projeto)
    {
        var itens = new List<(string, string, Action)> { ("Ver entrega", "#e9e6dc", () => Abrir(projeto.Pasta)) };
        if (projeto.Aguardando)
            itens.Add(("Aprovar", "#b4e48b", () =>
            {
                if (!Confirmar("Aprovar", "Aprovar esta entrega?")) return;
                projeto.Aprovar(); DesenharPainelAgentes(); Avisar("Entrega aprovada.");
            }));
        if (projetoAtivo is null && projeto.Arquivos.Count > 0)
            itens.Add(("Pedir ajustes", "#e9e6dc", () => PedirProjeto(salaId, ajuste: true)));
        Opcoes("Projeto", $"{projeto.Estado}, gerente @{projeto.Gerente.Apelido}", [.. itens]);
    }

    async void PedirProjeto(string salaId, bool ajuste)
    {
        if (memoriaAgentes is null) return;
        if (memoriaAgentes.ListarDaSala(salaId).Count < 2) { Avisar("Adicione ao menos dois agentes na sala."); return; }
        var campo = new TextBox { AcceptsReturn = false, TextWrapping = TextWrapping.Wrap, MinHeight = 80, MaxLength = 980, Padding = new(6), BorderBrush = CorHex("#14232a"), BorderThickness = new(2), Margin = new(0, 6, 0, 6) };
        var ok = new Button { Content = "Começar", IsDefault = true, Background = CorHex("#b4e48b") };
        var cancelar = new Button { Content = "Cancelar", IsCancel = true, Margin = new(0, 0, 8, 0) };
        var pergunta = new Label { Content = ajuste ? "O que mudar?" : "O que a equipe vai fazer?", Target = campo, Padding = new(0) };
        var janela = new Window
        {
            Owner = this, Title = ajuste ? "Pedir ajustes" : "Novo projeto", Width = 420, SizeToContent = SizeToContent.Height, ResizeMode = ResizeMode.NoResize,
            WindowStartupLocation = WindowStartupLocation.CenterOwner, Background = CorHex("#e9e6dc"), FontFamily = new FontFamily("Verdana"), FontSize = 12,
            Content = new StackPanel
            {
                Margin = new(16),
                Children =
                {
                    pergunta, campo,
                    new TextBlock { Text = "Usa a cota dos agentes e o Docker.", FontSize = 11, Foreground = CorHex("#56666c"), TextWrapping = TextWrapping.Wrap, Margin = new(0, 0, 0, 12) },
                    new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, Children = { cancelar, ok } },
                },
            },
        };
        ok.Click += (_, _) => { if (campo.Text.Trim().Length > 0) janela.DialogResult = true; };
        janela.Loaded += (_, _) => campo.Focus();
        if (janela.ShowDialog() != true || motor.Sala?.Id != salaId) return;
        // Vai pelo chat: se algo impedir o começo, o texto fica lá para tentar de novo.
        Fala.Text = $"@todos {(ajuste ? "ajustar projeto" : "projeto")} {Regex.Replace(campo.Text, @"\s+", " ").Trim()}";
        Alternar(null);
        try { await TentarChamarAgenteDaSalaAsync(Fala.Text); }
        catch (Exception e) { Avisar(e.Message); }
    }

    async Task IniciarProjetoAsync(string salaId, string texto, List<AgenteSala> equipe)
    {
        if (memoriaAgentes is null || motor.Sala?.Id != salaId) return;
        if (EmConversa || decisaoAtiva is not null || agentesRodando.Count > 0) { Avisar("Aguarde a tarefa atual ou use :parar."); return; }
        string pedido = Regex.Replace(texto, @"^@todos[\s,]+(?:(?:ajustar )?projeto\b[\s:]*)?", "", RegexOptions.IgnoreCase).Trim();
        if (pedido.Length == 0) { Avisar("Descreva o projeto ou o ajuste desejado."); return; }
        if (equipe.Count < 2) { Avisar("Adicione ao menos dois agentes na sala."); return; }
        var incompativel = equipe.FirstOrDefault(a => a.Provedor is not ("codex" or "claude" or "antigravity") && !Apis.SemFerramentas(a.Provedor));
        if (incompativel is not null) { Avisar($"O provedor de {incompativel.Nome} não suporta projetos em equipe."); return; }

        ProjetoEquipe? anterior = null;
        if (Regex.IsMatch(texto, @"^@todos[\s,]+ajustar projeto\b", RegexOptions.IgnoreCase))
        {
            if (!projetos.TryGetValue(salaId, out anterior) || anterior.Arquivos.Count == 0) { Avisar("Não há uma versão desta sessão para ajustar."); return; }
            pedido = anterior.Pedido + "\nAjuste solicitado pelo chefe: " + pedido;
        }
        string pasta;
        try
        {
            string? raiz = memoriaAgentes.PastaVinculada(eu.Nome, salaId) ?? EscolherPasta(salaId);
            if (raiz is null) return;
            if (!Directory.Exists(raiz)) { Avisar("A pasta vinculada está indisponível."); return; }
            pasta = Path.Combine(raiz, $"Projeto-{DateTime.Now:yyyyMMdd-HHmmss}-{Guid.NewGuid().ToString("N")[..8]}");
            Directory.CreateDirectory(pasta);
        }
        catch (Exception e) { Avisar(e.Message); return; }

        equipe = [.. equipe.OrderByDescending(memoriaAgentes.EhGerente)];   // sem cargo preenchido, vale o que está nas instruções
        var projeto = new ProjetoEquipe(pasta, pedido, equipe);
        if (anterior is not null) foreach (var item in anterior.Arquivos) projeto.Arquivos.Add(item.Key, item.Value);
        projetos[salaId] = projetoAtivo = projeto;
        using var cts = new CancellationTokenSource();
        var ct = cts.Token;
        andamento.Add(cts);
        Fala.Clear();
        FalarNaConversa(salaId, eu.Nome, texto, eu, true);
        Boneco? Avatar(AgenteSala a) => motor.Bonecos.FirstOrDefault(b => b.Sessao == PrefixoAgenteLocal + a.Id);
        async Task<JsonElement> Consultar(AgenteSala a, string etapa, string prompt)
        {
            ct.ThrowIfCancellationRequested();
            var b = Avatar(a);
            if (b is not null) b.Estado = etapa;
            try
            {
                // Quem propõe e divide as tarefas escolhe pelo que cada um já fez, com ou sem cargo.
                string historico = etapa is "Proposta" or "Divisão" ? $"Função e o que cada um já fez, para escolher quem faz o quê: {JsonSerializer.Serialize(equipe.ToDictionary(c => c.Apelido, c => new { funcao = memoriaAgentes.LerArquivo(c.Id, "INSTRUCTIONS.md") is { Length: > 200 } longa ? longa[..200] : memoriaAgentes.LerArquivo(c.Id, "INSTRUCTIONS.md"), jaFez = memoriaAgentes.Feitos(c.Id, pedido) }))}\n" : "";
                return await ExecutorAgente.DecidirAsync(a, memoriaAgentes.Perfil(a) + historico + prompt, ct, projeto: true);
            }
            finally { if (b is not null) b.Estado = null; }
        }
        foreach (var a in equipe) agentesRodando[a.Id] = cts;
        projeto.Mudou = DesenharPainelAgentes;
        string motivo = "";
        var ultimas = new Dictionary<AgenteSala, string>();
        try
        {
            // Quem tiver computador livre trabalha nele; os outros seguem sem.
            foreach (var a in equipe) await IrParaComputadorAsync(a, "No computador", ct);
            (AgenteSala A, string Fala)? final = null;
            await projeto.ExecutarAsync(
                Consultar,
                (a, fala) => { ultimas[a] = fala = MemoriaAgente.SemEmoji(fala); final = (a, fala); _ = FalarEntreAgentesAsync(salaId, a.Nome, fala, Avatar(a), ct); },
                ct,
                executarNaPasta: executorAgente is null ? null : async (a, etapa, instr, _, staging) =>
                {
                    ct.ThrowIfCancellationRequested();
                    var b = Avatar(a);
                    if (b is not null) b.Estado = etapa;
                    try
                    {
                        return await executorAgente.ExecutarProjetoNaPastaAsync(a, memoriaAgentes.Perfil(a) + instr, staging, passo => Dispatcher.Invoke(() => LinhaDeRaciocinio(b, passo)), ct);
                    }
                    finally { if (b is not null) b.Estado = null; }
                });
            // A equipe conversa nos balões; no chat entra só a última fala, que é a entrega.
            if (final is var (quemEntrega, entregaFinal)) FalarNaConversa(salaId, quemEntrega.Nome, entregaFinal, Avatar(quemEntrega));
            foreach (var (a, fala) in ultimas)
            {
                memoriaAgentes.RegistrarInteracaoDiaria(a.Id, eu.Nome, $"Projeto em equipe: {pedido}", fala);
                // No projeto eles só respondem texto, sem mexer em arquivos: a nota é do app.
                memoriaAgentes.AnotarNoDiario(Path.GetDirectoryName(pasta)!, a, eu.Nome, $"Projeto em equipe: {pedido}", $"{fala} (em {Path.GetFileName(pasta)})", DateTime.UtcNow, trabalhou: true);
            }
        }
        catch (Exception e)
        {
            motivo = $": {(e.Message.Length > 160 ? e.Message[..160] + "…" : e.Message.TrimEnd('.'))}";
            try { projeto.Registrar(ct.IsCancellationRequested ? "Interrompido" : "Bloqueado", ct.IsCancellationRequested ? "Cancelado pelo jogador." : e.Message); }
            catch (Exception erro) when (erro is IOException or UnauthorizedAccessException) { Avisar("Não foi possível salvar o relatório."); }
        }
        finally
        {
            projeto.Mudou = null;
            foreach (var a in equipe)
            {
                if (agentesRodando.GetValueOrDefault(a.Id) == cts) agentesRodando.Remove(a.Id);
                DesligarPcDoAgente(a);
                if (Avatar(a) is Boneco b) b.Estado = null;
            }
            andamento.Remove(cts);
            projetoAtivo = null;
            DesenharPainelAgentes();
            if (!ct.IsCancellationRequested && motor.Sala?.Id == salaId)
                Som.Tocar("mensagem"); Avisar($"{projeto.Estado}{motivo}. Veja em Agentes.", 10);
        }
    }
}
