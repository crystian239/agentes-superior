using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;

namespace HotelAurora;

/// <summary>
/// Janela não-modal do Quadro de Recados: Kanban (4 colunas), Anotações/Recados (post-its) e Atividade.
/// </summary>
sealed class QuadroJanela : Window
{
    static readonly ColunaKanban[] Colunas =
    [
        ColunaKanban.AFazer,
        ColunaKanban.Fazendo,
        ColunaKanban.Revisao,
        ColunaKanban.Concluido,
    ];

    static readonly (string Id, string Nome, string Fundo, string Borda)[] CoresNota =
    [
        ("amarelo", "Amarelo", "#fff8c4", "#d9c25f"),
        ("azul", "Azul", "#daf0ff", "#72b0d8"),
        ("verde", "Verde", "#e1f7cd", "#7fb863"),
        ("rosa", "Rosa", "#ffe1ea", "#d98ca2"),
    ];

    readonly RepositorioQuadro repo;
    readonly Func<string> obterAutor;
    readonly Func<string, List<AgenteSala>> listarAgentes;
    readonly Func<bool> estaOcupado;
    readonly Action<string, int> executarTarefa;
    readonly Action<string> executarPendentes;
    readonly Action pararExecucao;

    string salaId;
    string salaNome;

    readonly TextBlock tituloTxt;
    readonly TextBlock resumoTxt;
    readonly Button btnExecutarPendentes;
    readonly TextBox buscaKanban;
    readonly ComboBox filtroResp;
    readonly Button btnLimparConcluidas;
    readonly Grid gradeKanban;
    readonly StackPanel[] listasColuna = new StackPanel[4];
    readonly TextBlock[] titulosColuna = new TextBlock[4];

    readonly TextBox notaRapidaTxt;
    readonly ComboBox notaRapidaCor;
    readonly ComboBox notaRapidaPara;
    readonly CheckBox notaRapidaFixar;
    readonly TextBox buscaNotas;
    readonly WrapPanel painelNotas;
    readonly TextBlock vazioNotasTxt;

    readonly StackPanel listaAtividade;
    bool atualizandoFiltros;

    public string SalaId => salaId;

    public QuadroJanela(
        Window owner,
        RepositorioQuadro repo,
        string salaId,
        string salaNome,
        Func<string> obterAutor,
        Func<string, List<AgenteSala>> listarAgentes,
        Func<bool> estaOcupado,
        Action<string, int> executarTarefa,
        Action<string> executarPendentes,
        Action pararExecucao)
    {
        Owner = owner;
        this.repo = repo;
        this.salaId = salaId;
        this.salaNome = salaNome;
        this.obterAutor = obterAutor;
        this.listarAgentes = listarAgentes;
        this.estaOcupado = estaOcupado;
        this.executarTarefa = executarTarefa;
        this.executarPendentes = executarPendentes;
        this.pararExecucao = pararExecucao;

        Title = $"Quadro de Recados — {salaNome}";
        Width = 1020;
        Height = 660;
        MinWidth = 760;
        MinHeight = 480;
        WindowStartupLocation = WindowStartupLocation.CenterOwner;
        Background = Cor("#e9e6dc");
        Foreground = Cor("#1b2a30");
        FontFamily = new FontFamily("Verdana");
        FontSize = 12;

        var root = new DockPanel { Margin = new(12) };

        // ---------- Cabeçalho
        var cabecalho = new DockPanel { Margin = new(0, 0, 0, 10) };
        var acoesTopo = new StackPanel { Orientation = Orientation.Horizontal, VerticalAlignment = VerticalAlignment.Center };
        var btnNovaTarefa = Botao("+ Nova tarefa", "#b4e48b", () => AbrirDialogoTarefa(null), padding: new(12, 5, 12, 5));
        btnNovaTarefa.Margin = new(0, 0, 6, 0);
        var btnNovaNota = Botao("+ Nova anotação", "#fff3b0", () => AbrirDialogoNota(null), padding: new(12, 5, 12, 5));
        btnNovaNota.Margin = new(0, 0, 6, 0);
        btnExecutarPendentes = Botao("▶ Executar pendentes", "#9ad4ff", () =>
        {
            if (this.estaOcupado()) this.pararExecucao();
            else this.executarPendentes(this.salaId);
        }, padding: new(12, 5, 12, 5));
        acoesTopo.Children.Add(btnNovaTarefa);
        acoesTopo.Children.Add(btnNovaNota);
        acoesTopo.Children.Add(btnExecutarPendentes);
        DockPanel.SetDock(acoesTopo, Dock.Right);
        cabecalho.Children.Add(acoesTopo);

        var textosTopo = new StackPanel { VerticalAlignment = VerticalAlignment.Center };
        tituloTxt = new TextBlock { FontSize = 15, FontWeight = FontWeights.Bold };
        resumoTxt = new TextBlock { FontSize = 11, Foreground = Cor("#56666c"), Margin = new(0, 2, 0, 0) };
        textosTopo.Children.Add(tituloTxt);
        textosTopo.Children.Add(resumoTxt);
        cabecalho.Children.Add(textosTopo);
        DockPanel.SetDock(cabecalho, Dock.Top);
        root.Children.Add(cabecalho);

        // ---------- Abas
        var tabs = new TabControl { BorderBrush = Cor("#14232a"), BorderThickness = new(2), Background = Cor("#f4f2eb") };

        // Aba 1: Kanban
        var abaKanban = new DockPanel { Margin = new(8) };
        var barraFiltro = new DockPanel { Margin = new(0, 0, 0, 8) };
        btnLimparConcluidas = Botao("Limpar concluídas", "#e9e6dc", () =>
        {
            var r = this.repo.Resumo(this.salaId);
            if (r.Concluidas == 0) return;
            if (MessageBox.Show(this, $"Remover as {r.Concluidas} tarefa(s) concluída(s) do quadro?", "Limpar concluídas", MessageBoxButton.YesNo, MessageBoxImage.Question) != MessageBoxResult.Yes) return;
            this.repo.LimparConcluidas(this.salaId, this.obterAutor());
        }, padding: new(9, 4, 9, 4));
        btnLimparConcluidas.FontSize = 11;
        DockPanel.SetDock(btnLimparConcluidas, Dock.Right);
        barraFiltro.Children.Add(btnLimparConcluidas);

        filtroResp = new ComboBox
        {
            Width = 175,
            Margin = new(8, 0, 8, 0),
            Padding = new(6, 3, 6, 3),
            BorderBrush = Cor("#14232a"),
            BorderThickness = new(2),
            VerticalContentAlignment = VerticalAlignment.Center,
            ToolTip = "Filtrar tarefas por responsável",
        };
        filtroResp.SelectionChanged += (_, _) => { if (!atualizandoFiltros) Redesenhar(); };
        DockPanel.SetDock(filtroResp, Dock.Right);
        barraFiltro.Children.Add(filtroResp);

        var rotuloResp = new TextBlock { Text = "Responsável:", VerticalAlignment = VerticalAlignment.Center, FontSize = 11, Foreground = Cor("#56666c"), Margin = new(10, 0, 0, 0) };
        DockPanel.SetDock(rotuloResp, Dock.Right);
        barraFiltro.Children.Add(rotuloResp);

        buscaKanban = new TextBox
        {
            Padding = new(6, 4, 6, 4),
            BorderBrush = Cor("#14232a"),
            BorderThickness = new(2),
            ToolTip = "Buscar tarefas por título, descrição, #id ou etiqueta",
        };
        buscaKanban.TextChanged += (_, _) => Redesenhar();
        var rotuloBusca = new TextBlock { Text = "Buscar:", VerticalAlignment = VerticalAlignment.Center, FontSize = 11, Foreground = Cor("#56666c"), Margin = new(0, 0, 6, 0) };
        DockPanel.SetDock(rotuloBusca, Dock.Left);
        barraFiltro.Children.Add(rotuloBusca);
        barraFiltro.Children.Add(buscaKanban);
        DockPanel.SetDock(barraFiltro, Dock.Top);
        abaKanban.Children.Add(barraFiltro);

        gradeKanban = new Grid();
        string[] coresCabecalho = ["#dde6ea", "#d4ebff", "#fff0bf", "#d8f2c2"];
        for (int i = 0; i < 4; i++)
        {
            gradeKanban.ColumnDefinitions.Add(new ColumnDefinition { Width = new GridLength(1, GridUnitType.Star) });
            var colunaPanel = new DockPanel();
            titulosColuna[i] = new TextBlock { FontWeight = FontWeights.Bold, FontSize = 12, Foreground = Cor("#14232a") };
            var cabCol = new Border
            {
                Background = Cor(coresCabecalho[i]),
                BorderBrush = Cor("#14232a"),
                BorderThickness = new(0, 0, 0, 2),
                Padding = new(8, 6, 8, 6),
                Child = titulosColuna[i],
            };
            DockPanel.SetDock(cabCol, Dock.Top);
            colunaPanel.Children.Add(cabCol);

            var stack = new StackPanel { Margin = new(6) };
            listasColuna[i] = stack;
            colunaPanel.Children.Add(new ScrollViewer
            {
                VerticalScrollBarVisibility = ScrollBarVisibility.Auto,
                HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled,
                Content = stack,
            });

            var molduraCol = new Border
            {
                Background = Cor("#efede6"),
                BorderBrush = Cor("#14232a"),
                BorderThickness = new(2),
                CornerRadius = new(6),
                Margin = new(i == 0 ? 0 : 4, 0, i == 3 ? 0 : 4, 0),
                Child = colunaPanel,
            };
            Grid.SetColumn(molduraCol, i);
            gradeKanban.Children.Add(molduraCol);
        }
        abaKanban.Children.Add(gradeKanban);
        tabs.Items.Add(new TabItem { Header = "Kanban", Content = abaKanban });

        // Aba 2: Anotações & Recados
        var abaNotas = new DockPanel { Margin = new(8) };
        var compositor = new Border
        {
            Background = Brushes.White,
            BorderBrush = Cor("#14232a"),
            BorderThickness = new(2),
            CornerRadius = new(6),
            Padding = new(8),
            Margin = new(0, 0, 0, 8),
        };
        var linhaComp = new DockPanel();
        var btnAnotar = Botao("+ Anotar", "#b4e48b", AdicionarNotaRapida, padding: new(12, 4, 12, 4));
        btnAnotar.Margin = new(6, 0, 0, 0);
        DockPanel.SetDock(btnAnotar, Dock.Right);
        linhaComp.Children.Add(btnAnotar);

        notaRapidaFixar = new CheckBox { Content = "Fixar", VerticalAlignment = VerticalAlignment.Center, Margin = new(6, 0, 0, 0), FontSize = 11 };
        DockPanel.SetDock(notaRapidaFixar, Dock.Right);
        linhaComp.Children.Add(notaRapidaFixar);

        notaRapidaPara = new ComboBox { Width = 125, Margin = new(6, 0, 0, 0), Padding = new(4, 3, 4, 3), FontSize = 11, ToolTip = "Para quem é o recado" };
        DockPanel.SetDock(notaRapidaPara, Dock.Right);
        linhaComp.Children.Add(notaRapidaPara);

        notaRapidaCor = new ComboBox { Width = 92, Margin = new(6, 0, 0, 0), Padding = new(4, 3, 4, 3), FontSize = 11, ToolTip = "Cor do post-it" };
        foreach (var (id, nome, _, _) in CoresNota) notaRapidaCor.Items.Add(new ComboBoxItem { Tag = id, Content = nome });
        notaRapidaCor.SelectedIndex = 0;
        DockPanel.SetDock(notaRapidaCor, Dock.Right);
        linhaComp.Children.Add(notaRapidaCor);

        notaRapidaTxt = new TextBox
        {
            Padding = new(6, 4, 6, 4),
            BorderBrush = Cor("#14232a"),
            BorderThickness = new(2),
            ToolTip = "Escreva uma anotação ou recado rápido (Enter adiciona)",
        };
        notaRapidaTxt.KeyDown += (_, e) => { if (e.Key == System.Windows.Input.Key.Enter) { e.Handled = true; AdicionarNotaRapida(); } };
        linhaComp.Children.Add(notaRapidaTxt);
        compositor.Child = linhaComp;
        DockPanel.SetDock(compositor, Dock.Top);
        abaNotas.Children.Add(compositor);

        var barraBuscaNotas = new DockPanel { Margin = new(0, 0, 0, 8) };
        var rotuloBN = new TextBlock { Text = "Filtrar recados:", VerticalAlignment = VerticalAlignment.Center, FontSize = 11, Foreground = Cor("#56666c"), Margin = new(0, 0, 6, 0) };
        DockPanel.SetDock(rotuloBN, Dock.Left);
        barraBuscaNotas.Children.Add(rotuloBN);
        buscaNotas = new TextBox { Padding = new(6, 3, 6, 3), BorderBrush = Cor("#14232a"), BorderThickness = new(2) };
        buscaNotas.TextChanged += (_, _) => Redesenhar();
        barraBuscaNotas.Children.Add(buscaNotas);
        DockPanel.SetDock(barraBuscaNotas, Dock.Top);
        abaNotas.Children.Add(barraBuscaNotas);

        painelNotas = new WrapPanel { Margin = new(8) };
        vazioNotasTxt = new TextBlock
        {
            Text = "Nenhuma anotação no mural ainda. Use a barra acima para deixar um recado para você ou para os agentes.",
            Foreground = Cor("#5b4931"),
            FontStyle = FontStyles.Italic,
            TextWrapping = TextWrapping.Wrap,
            Margin = new(14),
            Visibility = Visibility.Collapsed,
        };
        var conteudoCortica = new StackPanel();
        conteudoCortica.Children.Add(vazioNotasTxt);
        conteudoCortica.Children.Add(painelNotas);
        var cortica = new Border
        {
            Background = Cor("#dfd1b4"),
            BorderBrush = Cor("#8c6d46"),
            BorderThickness = new(3),
            CornerRadius = new(8),
            Child = new ScrollViewer
            {
                VerticalScrollBarVisibility = ScrollBarVisibility.Auto,
                HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled,
                Content = conteudoCortica,
            },
        };
        abaNotas.Children.Add(cortica);
        tabs.Items.Add(new TabItem { Header = "Anotações & Recados", Content = abaNotas });

        // Aba 3: Atividade
        listaAtividade = new StackPanel { Margin = new(8) };
        var abaAtividade = new Border
        {
            Background = Brushes.White,
            BorderBrush = Cor("#14232a"),
            BorderThickness = new(2),
            CornerRadius = new(6),
            Margin = new(8),
            Child = new ScrollViewer
            {
                VerticalScrollBarVisibility = ScrollBarVisibility.Auto,
                HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled,
                Content = listaAtividade,
            },
        };
        tabs.Items.Add(new TabItem { Header = "Atividade", Content = abaAtividade });

        root.Children.Add(tabs);
        Content = root;

        Atualizar(salaId, salaNome);
    }

    public void Atualizar(string novaSalaId, string novoSalaNome)
    {
        bool trocouSala = salaId != novaSalaId;
        salaId = novaSalaId;
        salaNome = novoSalaNome;
        Title = $"Quadro de Recados — {salaNome}";
        tituloTxt.Text = $"Quadro de Recados · {salaNome}";
        if (trocouSala)
        {
            buscaKanban.Text = "";
            buscaNotas.Text = "";
        }
        PreencherCombosAgentes(trocouSala);
        Redesenhar();
    }

    void PreencherCombosAgentes(bool resetar)
    {
        atualizandoFiltros = true;
        try
        {
            var agentes = listarAgentes(salaId);
            string respAtual = resetar ? "*" : (filtroResp.SelectedItem as ComboBoxItem)?.Tag as string ?? "*";
            filtroResp.Items.Clear();
            filtroResp.Items.Add(new ComboBoxItem { Tag = "*", Content = "Todos" });
            filtroResp.Items.Add(new ComboBoxItem { Tag = "", Content = "Sem responsável" });
            foreach (var a in agentes)
                filtroResp.Items.Add(new ComboBoxItem { Tag = MemoriaAgente.NormalizarApelido(a.Apelido), Content = $"{a.Nome} (@{a.Apelido})" });
            filtroResp.SelectedItem = filtroResp.Items.Cast<ComboBoxItem>().FirstOrDefault(i => (string)i.Tag == respAtual) ?? filtroResp.Items[0];

            string paraAtual = resetar ? "" : (notaRapidaPara.SelectedItem as ComboBoxItem)?.Tag as string ?? "";
            notaRapidaPara.Items.Clear();
            notaRapidaPara.Items.Add(new ComboBoxItem { Tag = "", Content = "Para: todos" });
            foreach (var a in agentes)
                notaRapidaPara.Items.Add(new ComboBoxItem { Tag = MemoriaAgente.NormalizarApelido(a.Apelido), Content = $"@{a.Apelido}" });
            notaRapidaPara.SelectedItem = notaRapidaPara.Items.Cast<ComboBoxItem>().FirstOrDefault(i => (string)i.Tag == paraAtual) ?? notaRapidaPara.Items[0];
        }
        finally
        {
            atualizandoFiltros = false;
        }
    }

    void Redesenhar()
    {
        var dados = repo.Carregar(salaId);
        var agentes = listarAgentes(salaId);
        bool ocupado = estaOcupado();

        int nAFazer = dados.Tarefas.Count(t => t.Coluna == ColunaKanban.AFazer);
        int nFazendo = dados.Tarefas.Count(t => t.Coluna == ColunaKanban.Fazendo);
        int nRevisao = dados.Tarefas.Count(t => t.Coluna == ColunaKanban.Revisao);
        int nConcluidas = dados.Tarefas.Count(t => t.Coluna == ColunaKanban.Concluido);
        resumoTxt.Text = $"{nAFazer} a fazer · {nFazendo} fazendo · {nRevisao} revisão · {nConcluidas} concluída(s) · {dados.Notas.Count} anotação(ões)";

        btnLimparConcluidas.IsEnabled = nConcluidas > 0;
        btnLimparConcluidas.Visibility = nConcluidas > 0 ? Visibility.Visible : Visibility.Collapsed;

        int pendentes = nAFazer + nRevisao;
        if (ocupado)
        {
            btnExecutarPendentes.Content = "⏹ Parar";
            btnExecutarPendentes.Background = Cor("#ffefac");
            btnExecutarPendentes.IsEnabled = true;
            btnExecutarPendentes.ToolTip = "Interromper a execução atual dos agentes";
        }
        else
        {
            btnExecutarPendentes.Content = pendentes > 0 ? $"▶ Executar pendentes ({pendentes})" : "▶ Executar pendentes";
            btnExecutarPendentes.Background = Cor("#9ad4ff");
            btnExecutarPendentes.IsEnabled = pendentes > 0 && agentes.Count > 0;
            btnExecutarPendentes.ToolTip = agentes.Count == 0
                ? "Adicione pelo menos um agente na sala para executar tarefas"
                : "Enviar tarefas em 'A fazer' para os agentes executarem e marcarem como concluídas";
        }

        // ---------- Kanban
        string termo = MemoriaAgente.Simples(buscaKanban.Text);
        string respFiltro = (filtroResp.SelectedItem as ComboBoxItem)?.Tag as string ?? "*";
        var filtradas = dados.Tarefas.Where(t =>
        {
            if (respFiltro == "" && t.Responsavel.Length > 0) return false;
            if (respFiltro is not ("*" or "") && !string.Equals(t.Responsavel, respFiltro, StringComparison.OrdinalIgnoreCase)) return false;
            if (termo.Length == 0) return true;
            string alvo = MemoriaAgente.Simples($"#{t.Id} {t.Titulo} {t.Descricao} {t.Responsavel} {string.Join(' ', t.Etiquetas)}");
            return alvo.Contains(termo);
        }).ToList();

        for (int i = 0; i < Colunas.Length; i++)
        {
            var col = Colunas[i];
            var daCol = filtradas
                .Where(t => t.Coluna == col)
                .OrderBy(t => RepositorioQuadro.PesoPrioridade(t.Prioridade))
                .ThenBy(t => col == ColunaKanban.Concluido ? -t.AtualizadoEm.ToUnixTimeSeconds() : t.Id)
                .ToList();
            titulosColuna[i].Text = $"{RepositorioQuadro.NomeColuna(col)} ({daCol.Count})";
            listasColuna[i].Children.Clear();
            if (daCol.Count == 0)
            {
                listasColuna[i].Children.Add(new TextBlock
                {
                    Text = "Vazio",
                    Foreground = Cor("#7a878c"),
                    FontStyle = FontStyles.Italic,
                    FontSize = 11,
                    HorizontalAlignment = HorizontalAlignment.Center,
                    Margin = new(0, 12, 0, 12),
                });
                continue;
            }
            foreach (var t in daCol)
                listasColuna[i].Children.Add(CriarCartaoTarefa(t, agentes.Count > 0, ocupado));
        }

        // ---------- Anotações
        string termoNotas = MemoriaAgente.Simples(buscaNotas.Text);
        var notas = dados.Notas
            .Where(n => termoNotas.Length == 0 || MemoriaAgente.Simples($"N{n.Id} {n.Titulo} {n.Texto} {n.Autor} {n.Para}").Contains(termoNotas))
            .OrderByDescending(n => n.Fixada)
            .ThenByDescending(n => n.AtualizadoEm)
            .ToList();
        painelNotas.Children.Clear();
        vazioNotasTxt.Visibility = notas.Count == 0 ? Visibility.Visible : Visibility.Collapsed;
        foreach (var n in notas)
            painelNotas.Children.Add(CriarPostItNota(n));

        // ---------- Atividade
        listaAtividade.Children.Clear();
        if (dados.Historico.Count == 0)
        {
            listaAtividade.Children.Add(new TextBlock
            {
                Text = "Nenhuma atividade registrada ainda.",
                Foreground = Cor("#7a878c"),
                FontStyle = FontStyles.Italic,
                Margin = new(6),
            });
        }
        else
        {
            foreach (var ev in dados.Historico.AsEnumerable().Reverse())
            {
                var linha = new Border
                {
                    BorderBrush = Cor("#e2dfd6"),
                    BorderThickness = new(0, 0, 0, 1),
                    Padding = new(8, 6, 8, 6),
                };
                var sp = new StackPanel();
                sp.Children.Add(new TextBlock
                {
                    Text = $"{ev.Em.ToLocalTime():dd/MM HH:mm} · {ev.Autor}",
                    FontSize = 10,
                    FontWeight = FontWeights.Bold,
                    Foreground = Cor("#1c5a63"),
                });
                sp.Children.Add(new TextBlock { Text = ev.Resumo, TextWrapping = TextWrapping.Wrap, FontSize = 12, Margin = new(0, 1, 0, 0) });
                linha.Child = sp;
                listaAtividade.Children.Add(linha);
            }
        }
    }

    UIElement CriarCartaoTarefa(TarefaQuadro t, bool temAgentes, bool ocupado)
    {
        var corpo = new StackPanel();

        // Linha 1: #id, prioridade e responsável
        var topo = new WrapPanel { Margin = new(0, 0, 0, 4) };
        topo.Children.Add(Pill($"#{t.Id}", "#14232a", "#ffffff"));
        var (corPrio, txtPrio) = t.Prioridade switch
        {
            "alta" => ("#ffd2d2", "Alta"),
            "baixa" => ("#dfe7e8", "Baixa"),
            _ => ("#fff0bf", "Média"),
        };
        topo.Children.Add(Pill(txtPrio, corPrio, "#14232a"));
        topo.Children.Add(Pill(t.Responsavel.Length > 0 ? $"@{t.Responsavel}" : "Livre", t.Responsavel.Length > 0 ? "#e2dcff" : "#eceae2", "#14232a"));
        corpo.Children.Add(topo);

        // Título e descrição
        corpo.Children.Add(new TextBlock { Text = t.Titulo, FontWeight = FontWeights.Bold, FontSize = 12, TextWrapping = TextWrapping.Wrap });
        if (t.Descricao.Length > 0)
        {
            string d = t.Descricao.Length > 180 ? t.Descricao[..180].TrimEnd() + "…" : t.Descricao;
            corpo.Children.Add(new TextBlock { Text = d, FontSize = 11, Foreground = Cor("#4a5a60"), TextWrapping = TextWrapping.Wrap, Margin = new(0, 3, 0, 0) });
        }

        // Etiquetas
        if (t.Etiquetas.Count > 0)
        {
            var tags = new WrapPanel { Margin = new(0, 4, 0, 0) };
            foreach (var et in t.Etiquetas) tags.Children.Add(Pill(et, "#eef3f4", "#3d5057"));
            corpo.Children.Add(tags);
        }

        // Último comentário
        if (t.Comentarios.Count > 0)
        {
            var ult = t.Comentarios[^1];
            string snippet = ult.Texto.Length > 90 ? ult.Texto[..90].TrimEnd() + "…" : ult.Texto;
            corpo.Children.Add(new Border
            {
                Background = Cor("#f4f2eb"),
                BorderBrush = Cor("#cfc9ba"),
                BorderThickness = new(2, 0, 0, 0),
                Padding = new(6, 3, 4, 3),
                Margin = new(0, 5, 0, 0),
                Child = new TextBlock
                {
                    Text = $"💬 ({t.Comentarios.Count}) {ult.Autor}: {snippet}",
                    FontSize = 10,
                    Foreground = Cor("#435258"),
                    TextWrapping = TextWrapping.Wrap,
                },
            });
        }

        // Rodapé meta
        corpo.Children.Add(new TextBlock
        {
            Text = $"{t.Autor} · {t.AtualizadoEm.ToLocalTime():dd/MM HH:mm}",
            FontSize = 9.5,
            Foreground = Cor("#6b797e"),
            Margin = new(0, 5, 0, 4),
        });

        // Ações
        var acoes = new WrapPanel();
        int idx = Array.IndexOf(Colunas, t.Coluna);
        if (idx > 0)
            acoes.Children.Add(BotaoMini("←", "#e9e6dc", $"Mover para {RepositorioQuadro.NomeColuna(Colunas[idx - 1])}", () => repo.AtualizarTarefa(salaId, obterAutor(), t.Id, coluna: Colunas[idx - 1])));
        if (idx < Colunas.Length - 1)
            acoes.Children.Add(BotaoMini("→", "#e9e6dc", $"Mover para {RepositorioQuadro.NomeColuna(Colunas[idx + 1])}", () => repo.AtualizarTarefa(salaId, obterAutor(), t.Id, coluna: Colunas[idx + 1])));
        if (t.Coluna != ColunaKanban.Concluido)
        {
            acoes.Children.Add(BotaoMini("✓", "#b4e48b", "Marcar como concluída", () => repo.ConcluirTarefa(salaId, obterAutor(), t.Id)));
            var btnRun = BotaoMini("▶", "#9ad4ff", temAgentes ? "Executar esta tarefa com o agente" : "Adicione um agente na sala primeiro", () => executarTarefa(salaId, t.Id));
            btnRun.IsEnabled = temAgentes && !ocupado;
            acoes.Children.Add(btnRun);
        }
        acoes.Children.Add(BotaoMini("Editar", "#e9e6dc", "Editar tarefa e ver comentários", () => AbrirDialogoTarefa(t)));
        acoes.Children.Add(BotaoMini("×", "#ffd2d2", "Excluir tarefa", () =>
        {
            if (MessageBox.Show(this, $"Excluir a tarefa #{t.Id} \"{t.Titulo}\"?", "Excluir tarefa", MessageBoxButton.YesNo, MessageBoxImage.Question) != MessageBoxResult.Yes) return;
            repo.ExcluirTarefa(salaId, obterAutor(), t.Id);
        }));
        corpo.Children.Add(acoes);

        return new Border
        {
            Background = Brushes.White,
            BorderBrush = Cor("#14232a"),
            BorderThickness = new(2),
            CornerRadius = new(6),
            Padding = new(8),
            Margin = new(0, 0, 0, 8),
            Child = corpo,
        };
    }

    UIElement CriarPostItNota(NotaQuadro n)
    {
        var (_, _, fundo, borda) = CoresNota.FirstOrDefault(c => c.Id == n.Cor);
        if (fundo is null) (_, _, fundo, borda) = CoresNota[0];

        var corpo = new StackPanel();
        var topo = new DockPanel { Margin = new(0, 0, 0, 4) };
        var badges = new WrapPanel();
        if (n.Fixada) badges.Children.Add(Pill("📌 Fixada", "#14232a", "#fff8c4"));
        badges.Children.Add(Pill($"N{n.Id}", borda, "#14232a"));
        if (n.Para.Length > 0) badges.Children.Add(Pill(n.Para == "todos" ? "Todos" : $"@{n.Para}", "#ffffff", "#14232a"));
        topo.Children.Add(badges);
        corpo.Children.Add(topo);

        if (n.Titulo.Length > 0)
            corpo.Children.Add(new TextBlock { Text = n.Titulo, FontWeight = FontWeights.Bold, FontSize = 12, TextWrapping = TextWrapping.Wrap, Margin = new(0, 0, 0, 3) });

        corpo.Children.Add(new TextBlock { Text = n.Texto, FontSize = 11.5, TextWrapping = TextWrapping.Wrap, Foreground = Cor("#1f2b30") });
        corpo.Children.Add(new TextBlock
        {
            Text = $"{n.Autor} · {n.AtualizadoEm.ToLocalTime():dd/MM HH:mm}",
            FontSize = 9.5,
            Foreground = Cor("#58615d"),
            Margin = new(0, 8, 0, 5),
        });

        var acoes = new WrapPanel();
        acoes.Children.Add(BotaoMini(n.Fixada ? "Soltar" : "Fixar", "#ffffff", "Fixar no topo do mural", () => repo.AtualizarNota(salaId, obterAutor(), n.Id, fixada: !n.Fixada)));
        acoes.Children.Add(BotaoMini("→ Tarefa", "#b4e48b", "Criar uma tarefa Kanban a partir desta anotação", () =>
        {
            var criada = repo.ConverterNotaEmTarefa(salaId, obterAutor(), n.Id);
            if (criada is not null) MessageBox.Show(this, $"Tarefa #{criada.Id} criada em 'A fazer'.", "Quadro de Recados");
        }));
        acoes.Children.Add(BotaoMini("Editar", "#ffffff", "Editar anotação", () => AbrirDialogoNota(n)));
        acoes.Children.Add(BotaoMini("×", "#ffd2d2", "Excluir anotação", () =>
        {
            if (MessageBox.Show(this, $"Excluir a anotação N{n.Id}?", "Excluir anotação", MessageBoxButton.YesNo, MessageBoxImage.Question) != MessageBoxResult.Yes) return;
            repo.ExcluirNota(salaId, obterAutor(), n.Id);
        }));
        corpo.Children.Add(acoes);

        return new Border
        {
            Width = 285,
            Background = Cor(fundo),
            BorderBrush = Cor(borda),
            BorderThickness = new(2, 2, 2, 4),
            CornerRadius = new(4),
            Padding = new(10),
            Margin = new(0, 0, 10, 10),
            Child = corpo,
        };
    }

    void AdicionarNotaRapida()
    {
        string texto = notaRapidaTxt.Text.Trim();
        if (texto.Length == 0) return;
        string cor = (notaRapidaCor.SelectedItem as ComboBoxItem)?.Tag as string ?? "amarelo";
        string para = (notaRapidaPara.SelectedItem as ComboBoxItem)?.Tag as string ?? "";
        bool fixar = notaRapidaFixar.IsChecked == true;
        repo.CriarNota(salaId, obterAutor(), texto, cor: cor, para: para, fixada: fixar);
        notaRapidaTxt.Clear();
        notaRapidaFixar.IsChecked = false;
    }

    void AbrirDialogoTarefa(TarefaQuadro? editar)
    {
        var agentes = listarAgentes(salaId);
        var dlg = new Window
        {
            Owner = this,
            Title = editar is null ? "Nova tarefa" : $"Editar tarefa #{editar.Id}",
            Width = 500,
            SizeToContent = SizeToContent.Height,
            ResizeMode = ResizeMode.NoResize,
            WindowStartupLocation = WindowStartupLocation.CenterOwner,
            Background = Cor("#e9e6dc"),
            FontFamily = new FontFamily("Verdana"),
            FontSize = 12,
        };

        var pilha = new StackPanel { Margin = new(16) };
        TextBox Campo(string rotulo, string valor, bool multi = false, double altura = 84)
        {
            pilha.Children.Add(new TextBlock { Text = rotulo, FontWeight = FontWeights.Bold, Margin = new(0, 6, 0, 2) });
            var tb = new TextBox
            {
                Text = valor,
                Padding = new(6, 5, 6, 5),
                BorderBrush = Cor("#14232a"),
                BorderThickness = new(2),
                AcceptsReturn = multi,
                TextWrapping = multi ? TextWrapping.Wrap : TextWrapping.NoWrap,
                VerticalScrollBarVisibility = multi ? ScrollBarVisibility.Auto : ScrollBarVisibility.Disabled,
            };
            if (multi) tb.Height = altura;
            pilha.Children.Add(tb);
            return tb;
        }

        var tituloBox = Campo("Título", editar?.Titulo ?? "");
        var descBox = Campo("Descrição / detalhes para os agentes", editar?.Descricao ?? "", multi: true, altura: 92);

        var linhaCombos = new Grid { Margin = new(0, 8, 0, 0) };
        linhaCombos.ColumnDefinitions.Add(new ColumnDefinition());
        linhaCombos.ColumnDefinitions.Add(new ColumnDefinition());
        linhaCombos.ColumnDefinitions.Add(new ColumnDefinition());

        var colStack = new StackPanel { Margin = new(0, 0, 6, 0) };
        colStack.Children.Add(new TextBlock { Text = "Coluna", FontWeight = FontWeights.Bold, Margin = new(0, 0, 0, 2) });
        var colBox = new ComboBox { Padding = new(5, 4, 5, 4), BorderBrush = Cor("#14232a"), BorderThickness = new(2) };
        foreach (var c in Colunas) colBox.Items.Add(new ComboBoxItem { Tag = c, Content = RepositorioQuadro.NomeColuna(c) });
        colBox.SelectedItem = colBox.Items.Cast<ComboBoxItem>().FirstOrDefault(i => (ColunaKanban)i.Tag == (editar?.Coluna ?? ColunaKanban.AFazer));
        colStack.Children.Add(colBox);
        Grid.SetColumn(colStack, 0);
        linhaCombos.Children.Add(colStack);

        var prioStack = new StackPanel { Margin = new(3, 0, 3, 0) };
        prioStack.Children.Add(new TextBlock { Text = "Prioridade", FontWeight = FontWeights.Bold, Margin = new(0, 0, 0, 2) });
        var prioBox = new ComboBox { Padding = new(5, 4, 5, 4), BorderBrush = Cor("#14232a"), BorderThickness = new(2) };
        foreach (var (id, nome) in new[] { ("alta", "Alta"), ("media", "Média"), ("baixa", "Baixa") })
            prioBox.Items.Add(new ComboBoxItem { Tag = id, Content = nome });
        prioBox.SelectedItem = prioBox.Items.Cast<ComboBoxItem>().FirstOrDefault(i => (string)i.Tag == (editar?.Prioridade ?? "media"));
        prioStack.Children.Add(prioBox);
        Grid.SetColumn(prioStack, 1);
        linhaCombos.Children.Add(prioStack);

        var respStack = new StackPanel { Margin = new(6, 0, 0, 0) };
        respStack.Children.Add(new TextBlock { Text = "Responsável", FontWeight = FontWeights.Bold, Margin = new(0, 0, 0, 2) });
        var respBox = new ComboBox { Padding = new(5, 4, 5, 4), BorderBrush = Cor("#14232a"), BorderThickness = new(2) };
        respBox.Items.Add(new ComboBoxItem { Tag = "", Content = "(Qualquer agente)" });
        foreach (var a in agentes)
            respBox.Items.Add(new ComboBoxItem { Tag = MemoriaAgente.NormalizarApelido(a.Apelido), Content = $"@{a.Apelido}" });
        respBox.SelectedItem = respBox.Items.Cast<ComboBoxItem>().FirstOrDefault(i => string.Equals((string)i.Tag, editar?.Responsavel ?? "", StringComparison.OrdinalIgnoreCase)) ?? respBox.Items[0];
        respStack.Children.Add(respBox);
        Grid.SetColumn(respStack, 2);
        linhaCombos.Children.Add(respStack);
        pilha.Children.Add(linhaCombos);

        var etqBox = Campo("Etiquetas (separadas por vírgula)", editar is null ? "" : string.Join(", ", editar.Etiquetas));

        if (editar is not null)
        {
            pilha.Children.Add(new TextBlock { Text = $"Comentários ({editar.Comentarios.Count})", FontWeight = FontWeights.Bold, Margin = new(0, 10, 0, 4) });
            var listaCom = new StackPanel();
            void RenderComentarios(TarefaQuadro t)
            {
                listaCom.Children.Clear();
                if (t.Comentarios.Count == 0)
                    listaCom.Children.Add(new TextBlock { Text = "Nenhum comentário ainda.", FontSize = 11, FontStyle = FontStyles.Italic, Foreground = Cor("#6b797e"), Margin = new(4) });
                foreach (var c in t.Comentarios)
                {
                    listaCom.Children.Add(new Border
                    {
                        Background = Brushes.White,
                        BorderBrush = Cor("#d8d3c8"),
                        BorderThickness = new(0, 0, 0, 1),
                        Padding = new(6, 4, 6, 4),
                        Child = new TextBlock { Text = $"[{c.Em.ToLocalTime():dd/MM HH:mm}] {c.Autor}: {c.Texto}", TextWrapping = TextWrapping.Wrap, FontSize = 11 },
                    });
                }
            }
            RenderComentarios(editar);
            pilha.Children.Add(new Border
            {
                Background = Cor("#f7f6f1"),
                BorderBrush = Cor("#14232a"),
                BorderThickness = new(2),
                CornerRadius = new(4),
                MaxHeight = 140,
                Child = new ScrollViewer { VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Content = listaCom },
            });

            var novoComLinha = new DockPanel { Margin = new(0, 6, 0, 0) };
            var novoComInput = new TextBox { Padding = new(6, 4, 6, 4), BorderBrush = Cor("#14232a"), BorderThickness = new(2), ToolTip = "Escrever comentário" };
            var btnCom = Botao("Comentar", "#e9e6dc", () =>
            {
                if (novoComInput.Text.Trim().Length == 0) return;
                var atualizada = repo.ComentarTarefa(salaId, obterAutor(), editar.Id, novoComInput.Text);
                if (atualizada is not null) { novoComInput.Clear(); RenderComentarios(atualizada); }
            }, padding: new(10, 4, 10, 4));
            btnCom.Margin = new(6, 0, 0, 0);
            DockPanel.SetDock(btnCom, Dock.Right);
            novoComLinha.Children.Add(btnCom);
            novoComLinha.Children.Add(novoComInput);
            pilha.Children.Add(novoComLinha);
        }

        var rodape = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, Margin = new(0, 14, 0, 0) };
        var cancelar = Botao("Cancelar", "#e9e6dc", () => dlg.DialogResult = false, padding: new(12, 5, 12, 5));
        cancelar.Margin = new(0, 0, 8, 0);
        var salvar = Botao(editar is null ? "Criar tarefa" : "Salvar", "#b4e48b", () =>
        {
            string titulo = tituloBox.Text.Trim();
            if (titulo.Length == 0) { MessageBox.Show(dlg, "Dê um título à tarefa.", "Quadro de Recados"); return; }
            var col = (ColunaKanban)(colBox.SelectedItem as ComboBoxItem)!.Tag;
            string prio = (string)(prioBox.SelectedItem as ComboBoxItem)!.Tag;
            string resp = (string)(respBox.SelectedItem as ComboBoxItem)!.Tag;
            var etiquetas = etqBox.Text.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);

            if (editar is null) repo.CriarTarefa(salaId, obterAutor(), titulo, descBox.Text, col, prio, resp, etiquetas);
            else repo.AtualizarTarefa(salaId, obterAutor(), editar.Id, titulo, descBox.Text, col, prio, resp, etiquetas);
            dlg.DialogResult = true;
        }, padding: new(14, 5, 14, 5));
        salvar.IsDefault = true;
        rodape.Children.Add(cancelar);
        rodape.Children.Add(salvar);
        pilha.Children.Add(rodape);

        dlg.Content = new ScrollViewer { VerticalScrollBarVisibility = ScrollBarVisibility.Auto, MaxHeight = Math.Min(640, SystemParameters.WorkArea.Height - 80), Content = pilha };
        dlg.Loaded += (_, _) => tituloBox.Focus();
        dlg.ShowDialog();
    }

    void AbrirDialogoNota(NotaQuadro? editar)
    {
        var agentes = listarAgentes(salaId);
        var dlg = new Window
        {
            Owner = this,
            Title = editar is null ? "Nova anotação" : $"Editar anotação N{editar.Id}",
            Width = 460,
            SizeToContent = SizeToContent.Height,
            ResizeMode = ResizeMode.NoResize,
            WindowStartupLocation = WindowStartupLocation.CenterOwner,
            Background = Cor("#e9e6dc"),
            FontFamily = new FontFamily("Verdana"),
            FontSize = 12,
        };

        var pilha = new StackPanel { Margin = new(16) };
        pilha.Children.Add(new TextBlock { Text = "Título (opcional)", FontWeight = FontWeights.Bold, Margin = new(0, 2, 0, 2) });
        var tituloBox = new TextBox { Text = editar?.Titulo ?? "", Padding = new(6, 5, 6, 5), BorderBrush = Cor("#14232a"), BorderThickness = new(2) };
        pilha.Children.Add(tituloBox);

        pilha.Children.Add(new TextBlock { Text = "Anotação / recado", FontWeight = FontWeights.Bold, Margin = new(0, 8, 0, 2) });
        var textoBox = new TextBox
        {
            Text = editar?.Texto ?? "",
            Height = 110,
            AcceptsReturn = true,
            TextWrapping = TextWrapping.Wrap,
            VerticalScrollBarVisibility = ScrollBarVisibility.Auto,
            Padding = new(6, 5, 6, 5),
            BorderBrush = Cor("#14232a"),
            BorderThickness = new(2),
        };
        pilha.Children.Add(textoBox);

        var linha = new Grid { Margin = new(0, 8, 0, 0) };
        linha.ColumnDefinitions.Add(new ColumnDefinition());
        linha.ColumnDefinitions.Add(new ColumnDefinition());
        var corStack = new StackPanel { Margin = new(0, 0, 6, 0) };
        corStack.Children.Add(new TextBlock { Text = "Cor", FontWeight = FontWeights.Bold, Margin = new(0, 0, 0, 2) });
        var corBox = new ComboBox { Padding = new(5, 4, 5, 4), BorderBrush = Cor("#14232a"), BorderThickness = new(2) };
        foreach (var (id, nome, _, _) in CoresNota) corBox.Items.Add(new ComboBoxItem { Tag = id, Content = nome });
        corBox.SelectedItem = corBox.Items.Cast<ComboBoxItem>().FirstOrDefault(i => (string)i.Tag == (editar?.Cor ?? "amarelo")) ?? corBox.Items[0];
        corStack.Children.Add(corBox);
        Grid.SetColumn(corStack, 0);
        linha.Children.Add(corStack);

        var paraStack = new StackPanel { Margin = new(6, 0, 0, 0) };
        paraStack.Children.Add(new TextBlock { Text = "Para", FontWeight = FontWeights.Bold, Margin = new(0, 0, 0, 2) });
        var paraBox = new ComboBox { Padding = new(5, 4, 5, 4), BorderBrush = Cor("#14232a"), BorderThickness = new(2) };
        paraBox.Items.Add(new ComboBoxItem { Tag = "", Content = "Todos" });
        foreach (var a in agentes) paraBox.Items.Add(new ComboBoxItem { Tag = MemoriaAgente.NormalizarApelido(a.Apelido), Content = $"@{a.Apelido}" });
        string paraAtual = editar?.Para == "todos" ? "" : editar?.Para ?? "";
        paraBox.SelectedItem = paraBox.Items.Cast<ComboBoxItem>().FirstOrDefault(i => string.Equals((string)i.Tag, paraAtual, StringComparison.OrdinalIgnoreCase)) ?? paraBox.Items[0];
        paraStack.Children.Add(paraBox);
        Grid.SetColumn(paraStack, 1);
        linha.Children.Add(paraStack);
        pilha.Children.Add(linha);

        var fixadaChk = new CheckBox { Content = "Fixar no topo do mural", IsChecked = editar?.Fixada == true, Margin = new(0, 8, 0, 0) };
        pilha.Children.Add(fixadaChk);

        var rodape = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, Margin = new(0, 14, 0, 0) };
        var cancelar = Botao("Cancelar", "#e9e6dc", () => dlg.DialogResult = false, padding: new(12, 5, 12, 5));
        cancelar.Margin = new(0, 0, 8, 0);
        var salvar = Botao(editar is null ? "Anotar" : "Salvar", "#b4e48b", () =>
        {
            string txt = textoBox.Text.Trim();
            if (txt.Length == 0) { MessageBox.Show(dlg, "Escreva o conteúdo da anotação.", "Quadro de Recados"); return; }
            string cor = (string)(corBox.SelectedItem as ComboBoxItem)!.Tag;
            string para = (string)(paraBox.SelectedItem as ComboBoxItem)!.Tag;
            if (editar is null) repo.CriarNota(salaId, obterAutor(), txt, tituloBox.Text, cor, para, fixadaChk.IsChecked == true);
            else repo.AtualizarNota(salaId, obterAutor(), editar.Id, tituloBox.Text, txt, cor, para, fixadaChk.IsChecked == true);
            dlg.DialogResult = true;
        }, padding: new(14, 5, 14, 5));
        salvar.IsDefault = true;
        rodape.Children.Add(cancelar);
        rodape.Children.Add(salvar);
        pilha.Children.Add(rodape);

        dlg.Content = pilha;
        dlg.Loaded += (_, _) => textoBox.Focus();
        dlg.ShowDialog();
    }

    static Brush Cor(string hex) => (Brush)new BrushConverter().ConvertFromString(hex)!;

    static Border Pill(string texto, string fundo, string tinta) => new()
    {
        Background = Cor(fundo),
        BorderBrush = Cor("#14232a"),
        BorderThickness = new(1),
        CornerRadius = new(4),
        Padding = new(5, 1, 5, 1),
        Margin = new(0, 0, 4, 2),
        Child = new TextBlock { Text = texto, Foreground = Cor(tinta), FontSize = 9.5, FontWeight = FontWeights.Bold },
    };

    static Button Botao(string texto, string fundo, Action acao, Thickness padding)
    {
        var b = new Button { Content = texto, Background = Cor(fundo), Padding = padding, FontSize = 11.5 };
        b.Click += (_, _) => acao();
        return b;
    }

    static Button BotaoMini(string texto, string fundo, string dica, Action acao)
    {
        var b = new Button { Content = texto, Background = Cor(fundo), Padding = new(6, 2, 6, 2), FontSize = 10, Margin = new(0, 0, 4, 3), ToolTip = dica };
        b.Click += (_, _) => acao();
        return b;
    }
}

/// <summary>Integração do Quadro de Recados com a janela principal e execução de tarefas pelos agentes.</summary>
public partial class Janela
{
    RepositorioQuadro? quadroKanban;
    QuadroJanela? janelaQuadro;

    void InicializarQuadro(string pastaProjeto)
    {
        quadroKanban = new(Path.Combine(pastaProjeto, "cache", "agentes", "quadros"));
        quadroKanban.Mudou += salaId =>
        {
            Dispatcher.BeginInvoke(() =>
            {
                if (motor?.Sala is not Sala sala || sala.Id != salaId) return;
                if (janelaQuadro is not null && janelaQuadro.SalaId == salaId)
                    janelaQuadro.Atualizar(sala.Id, sala.Nome);
                DesenharPainelAgentes();
                if (motor.Selecionado is Movel m && RepositorioQuadro.EhQuadro(sala.Info(m)))
                    DescFicha.Text = DescricaoQuadro(sala, m);
            });
        };
    }

    string DescricaoQuadro(Sala sala, Movel m)
    {
        string baseDesc = sala.Info(m).Desc;
        if (quadroKanban is null) return baseDesc;
        var r = quadroKanban.Resumo(sala.Id);
        return $"{baseDesc}\nKanban: {r.AFazer} a fazer · {r.Fazendo} fazendo · {r.Revisao} revisão · {r.Concluidas} concluída(s) · {r.Notas} anotação(ões)";
    }

    bool SalaTemQuadro(Sala? sala) => sala is not null && sala.Moveis.Any(m => RepositorioQuadro.EhQuadro(sala.Info(m)));

    Movel? AcharQuadroNaSala(Sala? sala) =>
        sala?.Moveis.FirstOrDefault(m => m.Lado is null && RepositorioQuadro.EhQuadro(sala.Info(m)))
        ?? sala?.Moveis.FirstOrDefault(m => RepositorioQuadro.EhQuadro(sala.Info(m)));

    void AbrirQuadro(Movel? origem = null)
    {
        if (motor?.Sala is not Sala sala || quadroKanban is null || memoriaAgentes is null) return;
        if (janelaQuadro is not null)
        {
            janelaQuadro.Atualizar(sala.Id, sala.Nome);
            if (janelaQuadro.WindowState == WindowState.Minimized) janelaQuadro.WindowState = WindowState.Normal;
            janelaQuadro.Activate();
            return;
        }
        janelaQuadro = new QuadroJanela(
            this,
            quadroKanban,
            sala.Id,
            sala.Nome,
            () => eu.Nome,
            id => memoriaAgentes.ListarDaSala(id),
            () => conversaAtivaCts is not null || decisaoAtiva is not null || agentesRodando.Count > 0 || projetoAtivo is not null,
            (sId, tId) => _ = ExecutarTarefaDoQuadroAsync(sId, tId),
            sId => _ = ExecutarTarefasPendentesAsync(sId),
            () => { CancelarTodosAgentes(); DesenharPainelAgentes(); Avisar("Execução dos agentes interrompida."); });
        janelaQuadro.Closed += (_, _) => janelaQuadro = null;
        janelaQuadro.Show();
    }

    void FecharQuadro()
    {
        if (janelaQuadro is null) return;
        var w = janelaQuadro;
        janelaQuadro = null;
        w.Close();
    }

    void AtualizarJanelaQuadroParaSala()
    {
        if (janelaQuadro is null) return;
        if (motor?.Sala is Sala sala) janelaQuadro.Atualizar(sala.Id, sala.Nome);
        else FecharQuadro();
    }

    void MostrarResumoQuadro(Sala sala)
    {
        if (quadroKanban is null) return;
        if (!SalaTemQuadro(sala) && !quadroKanban.TemConteudo(sala.Id))
        {
            ListaIAs.Children.Add(new TextBlock
            {
                Text = "Dica: coloque um Quadro de Recados do catálogo neste quarto para liberar o Kanban e anotações entre os agentes.",
                Foreground = CorHex("#56666c"),
                FontSize = 11,
                TextWrapping = TextWrapping.Wrap,
                Margin = new(4, 0, 4, 8),
            });
            return;
        }
        var r = quadroKanban.Resumo(sala.Id);
        int pendentes = r.AFazer + r.Revisao;
        bool temAgentes = memoriaAgentes?.ListarDaSala(sala.Id).Count > 0;
        bool ocupado = conversaAtivaCts is not null || decisaoAtiva is not null || agentesRodando.Count > 0 || projetoAtivo is not null;

        var corpo = new StackPanel();
        corpo.Children.Add(new TextBlock { Text = "Quadro de Recados (Kanban)", FontWeight = FontWeights.Bold, FontSize = 12.5 });
        corpo.Children.Add(new TextBlock
        {
            Text = $"{r.AFazer} a fazer · {r.Fazendo} fazendo · {r.Revisao} revisão · {r.Concluidas} concluída(s) · {r.Notas} nota(s)",
            FontSize = 11,
            Foreground = CorHex("#56666c"),
            Margin = new(0, 2, 0, 6),
        });
        var botoes = new WrapPanel();
        var abrir = new Button { Content = "Abrir quadro", Background = CorHex("#b4e48b"), Padding = new(9, 4, 9, 4), FontSize = 11, Margin = new(0, 0, 6, 0) };
        abrir.Click += (_, _) => AbrirQuadro();
        botoes.Children.Add(abrir);
        var executar = new Button
        {
            Content = pendentes > 0 ? $"▶ Executar pendentes ({pendentes})" : "▶ Executar pendentes",
            Background = CorHex("#9ad4ff"),
            Padding = new(9, 4, 9, 4),
            FontSize = 11,
            IsEnabled = pendentes > 0 && temAgentes && !ocupado,
        };
        executar.Click += (_, _) => _ = ExecutarTarefasPendentesAsync(sala.Id);
        botoes.Children.Add(executar);
        corpo.Children.Add(botoes);

        ListaIAs.Children.Add(new Border
        {
            Background = Brushes.White,
            BorderBrush = CorHex("#14232a"),
            BorderThickness = new(2),
            CornerRadius = new(6),
            Padding = new(10),
            Margin = new(0, 0, 0, 8),
            Child = corpo,
        });
    }

    async Task IrAteQuadroAsync(AgenteSala ag, string estado, CancellationToken ct)
    {
        if (motor?.Sala is not Sala sala || sala.Id != ag.SalaId || WindowState == WindowState.Minimized) return;
        if (motor.Bonecos.FirstOrDefault(b => b.Sessao == PrefixoAgenteLocal + ag.Id) is not Boneco b) return;
        if (AcharQuadroNaSala(sala) is not { Lado: null } quadro) return;
        b.Estado = estado;
        var casas = sala.Casas(quadro).ToList();
        if (casas.Count == 0) return;
        int x = casas.Min(c => c.X), y = casas.Min(c => c.Y);
        int l = casas.Max(c => c.X) - x + 1, f = casas.Max(c => c.Y) - y + 1;
        b.Levantar();
        motor.AndarAte(b, x, y, l, f);
        for (int i = 0; i < 120 && (b.Caminho.Count > 0 || b.De is not null); i++)
            await Task.Delay(50, ct);
        motor.Encarar(b, x, y, l, f);
        b.Aceno = 0.5;
        await Task.Delay(300, ct);
    }

    AgenteSala? EscolherAgenteParaTarefa(string salaId, TarefaQuadro tarefa)
    {
        if (memoriaAgentes is null) return null;
        var agentes = memoriaAgentes.ListarDaSala(salaId);
        if (agentes.Count == 0) return null;
        if (tarefa.Responsavel.Length > 0)
        {
            string resp = MemoriaAgente.NormalizarApelido(tarefa.Responsavel);
            var atribuido = agentes.FirstOrDefault(a =>
                string.Equals(MemoriaAgente.NormalizarApelido(a.Apelido), resp, StringComparison.Ordinal) ||
                string.Equals(MemoriaAgente.NormalizarApelido(a.Nome), resp, StringComparison.Ordinal));
            if (atribuido is not null) return atribuido;
        }
        return agentes.OrderByDescending(memoriaAgentes.EhGerente).First();
    }

    async Task ExecutarTarefaDoQuadroAsync(string salaId, int tarefaId)
    {
        if (quadroKanban is null) return;
        var tarefa = quadroKanban.Carregar(salaId).Tarefas.FirstOrDefault(t => t.Id == tarefaId);
        if (tarefa is null) { Avisar($"Tarefa #{tarefaId} não encontrada."); return; }
        await ExecutarFilaTarefasAsync(salaId, [tarefa]);
    }

    async Task ExecutarTarefasPendentesAsync(string salaId)
    {
        if (quadroKanban is null) return;
        var pendentes = quadroKanban.Carregar(salaId).Tarefas
            .Where(t => t.Coluna is ColunaKanban.AFazer or ColunaKanban.Revisao)
            .OrderBy(t => RepositorioQuadro.PesoPrioridade(t.Prioridade))
            .ThenBy(t => t.Id)
            .ToList();
        if (pendentes.Count == 0) { Avisar("Não há tarefas pendentes no quadro."); return; }
        await ExecutarFilaTarefasAsync(salaId, pendentes);
    }

    async Task ExecutarFilaTarefasAsync(string salaId, List<TarefaQuadro> fila)
    {
        if (motor?.Sala is not Sala sala || sala.Id != salaId || memoriaAgentes is null || quadroKanban is null) return;
        if (conversaAtivaCts is not null || decisaoAtiva is not null || agentesRodando.Count > 0 || projetoAtivo is not null)
        {
            Avisar("Aguarde a tarefa atual dos agentes ou use :parar.");
            return;
        }
        if (memoriaAgentes.ListarDaSala(salaId).Count == 0)
        {
            Avisar("Adicione pelo menos um agente na sala antes de executar tarefas do quadro.");
            return;
        }

        InterromperIniciativa();
        using var cts = new CancellationTokenSource();
        conversaAtivaCts = cts;
        DesenharPainelAgentes();
        if (janelaQuadro is not null && janelaQuadro.SalaId == salaId)
            janelaQuadro.Atualizar(sala.Id, sala.Nome);

        int concluidasAgora = 0;
        try
        {
            foreach (var item in fila)
            {
                cts.Token.ThrowIfCancellationRequested();
                var tarefa = quadroKanban.Carregar(salaId).Tarefas.FirstOrDefault(t => t.Id == item.Id);
                if (tarefa is null || tarefa.Coluna == ColunaKanban.Concluido) continue;

                var ag = EscolherAgenteParaTarefa(salaId, tarefa);
                if (ag is null) break;

                quadroKanban.AtualizarTarefa(
                    salaId,
                    eu.Nome,
                    tarefa.Id,
                    coluna: ColunaKanban.Fazendo,
                    responsavel: tarefa.Responsavel.Length == 0 ? ag.Apelido : null);

                await IrAteQuadroAsync(ag, "Lendo o quadro", cts.Token);

                string pedido = $"""
                    Leia e execute a tarefa #{tarefa.Id} do Quadro de Recados: "{tarefa.Titulo}".
                    {(tarefa.Descricao.Length > 0 ? $"Detalhes: {tarefa.Descricao}\n" : "")}Prioridade: {RepositorioQuadro.NomePrioridade(tarefa.Prioridade)}.
                    Ao terminar, atualize o quadro com um bloco [QUADRO] marcando #{tarefa.Id} como "concluido" (ou "revisao", se precisar de validação humana), com um comentário curto do que foi feito.
                    Se precisar da ajuda de outro colega, chame com @apelido.
                    """;
                var orcamento = new[] { MaxTurnosEntreAgentes };
                var jaFalaram = new HashSet<string>();
                string? resposta = await ExecutarTurnoAgenteAsync(ag, eu.Nome, pedido, eu, orcamento, jaFalaram, [], cts.Token);

                if (cts.Token.IsCancellationRequested)
                {
                    quadroKanban.AtualizarTarefa(salaId, ag.Nome, tarefa.Id, coluna: ColunaKanban.AFazer);
                    quadroKanban.ComentarTarefa(salaId, ag.Nome, tarefa.Id, "Execução interrompida.");
                    break;
                }

                var depois = quadroKanban.Carregar(salaId).Tarefas.FirstOrDefault(t => t.Id == tarefa.Id);
                if (string.IsNullOrWhiteSpace(resposta))
                {
                    if (depois is not null && depois.Coluna == ColunaKanban.Fazendo)
                    {
                        quadroKanban.AtualizarTarefa(salaId, ag.Nome, tarefa.Id, coluna: ColunaKanban.AFazer);
                        quadroKanban.ComentarTarefa(salaId, ag.Nome, tarefa.Id, "Não foi possível concluir automaticamente.");
                    }
                    continue;
                }

                if (depois is not null && depois.Coluna == ColunaKanban.Fazendo)
                {
                    string resumo = resposta.Length > 240 ? resposta[..240].TrimEnd() + "…" : resposta;
                    quadroKanban.ConcluirTarefa(salaId, ag.Nome, tarefa.Id, resumo);
                }
                concluidasAgora++;
                await IrAteQuadroAsync(ag, "Atualizando o quadro", cts.Token);
                if (motor.Bonecos.FirstOrDefault(b => b.Sessao == PrefixoAgenteLocal + ag.Id) is Boneco bon)
                    bon.Estado = null;
            }
        }
        catch (OperationCanceledException)
        {
            // Já revertido por tarefa acima ou aqui caso interrompida durante caminhada.
            foreach (var item in fila)
            {
                var atual = quadroKanban.Carregar(salaId).Tarefas.FirstOrDefault(t => t.Id == item.Id);
                if (atual is not null && atual.Coluna == ColunaKanban.Fazendo)
                {
                    quadroKanban.AtualizarTarefa(salaId, eu.Nome, atual.Id, coluna: ColunaKanban.AFazer);
                    quadroKanban.ComentarTarefa(salaId, eu.Nome, atual.Id, "Execução interrompida.");
                }
            }
        }
        finally
        {
            if (ReferenceEquals(conversaAtivaCts, cts)) conversaAtivaCts = null;
            DesenharPainelAgentes();
            if (janelaQuadro is not null && janelaQuadro.SalaId == salaId && motor?.Sala is Sala sAtual)
                janelaQuadro.Atualizar(sAtual.Id, sAtual.Nome);
            if (!cts.IsCancellationRequested && concluidasAgora > 0)
                Avisar(concluidasAgora == 1 ? "Tarefa concluída e atualizada no Quadro de Recados." : $"{concluidasAgora} tarefas executadas no Quadro de Recados.");
        }
    }
}
