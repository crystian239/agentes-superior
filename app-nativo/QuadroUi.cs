using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Threading;

namespace HotelAurora;

/// <summary>
/// Janela não-modal do Quadro de Recados: Kanban (4 colunas), Anotações/Recados (post-its) e Atividade.
/// </summary>
sealed partial class QuadroJanela : Window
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
    readonly Action<Window, string, TarefaQuadro> lerComentarios;

    string salaId;
    string salaNome;

    readonly TextBlock tituloTxt;
    readonly Button btnExecutarPendentes;
    readonly TextBox buscaKanban;
    readonly ListBox filtroResp;
    readonly Button btnLimparConcluidas;
    readonly Grid gradeKanban;
    readonly StackPanel[] listasColuna = new StackPanel[4];
    readonly TextBlock[] titulosColuna = new TextBlock[4];

    readonly TextBox notaRapidaTxt;
    readonly ListBox notaRapidaCor;
    readonly ListBox notaRapidaPara;
    readonly CheckBox notaRapidaFixar;
    readonly TextBox buscaNotas;
    readonly WrapPanel painelNotas;
    readonly TextBlock vazioNotasTxt;

    readonly StackPanel listaAtividade;
    bool atualizandoFiltros;
    int dialogosAbertos;

    public string SalaId => salaId;
    public readonly PainelFila Fila = new();
    public bool Editando => dialogosAbertos > 0 || !string.IsNullOrWhiteSpace(notaRapidaTxt.Text);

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
        Action pararExecucao,
        Action<Window, string, TarefaQuadro> lerComentarios)
    {
        this.lerComentarios = lerComentarios;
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

        Title = "Quadro de Recados";
        SetResourceReference(StyleProperty, "JanelaTema");   // o estilo implícito não alcança janelas de tipo próprio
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
        btnExecutarPendentes = Botao("Executar pendentes", "#9ad4ff", () =>
        {
            if (this.estaOcupado()) this.pararExecucao();
            else this.executarPendentes(this.salaId);
        }, padding: new(12, 5, 12, 5));
        acoesTopo.Children.Add(btnNovaTarefa);
        acoesTopo.Children.Add(btnNovaNota);
        Icone.Por(btnExecutarPendentes, "Tocar", "Executar pendentes");
        acoesTopo.Children.Add(btnExecutarPendentes);
        DockPanel.SetDock(acoesTopo, Dock.Right);
        cabecalho.Children.Add(acoesTopo);

        var textosTopo = new StackPanel { VerticalAlignment = VerticalAlignment.Center };
        tituloTxt = new TextBlock { FontSize = 15, FontWeight = FontWeights.Bold };
        textosTopo.Children.Add(tituloTxt);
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
            if (Dialogo.Show(this, r.Concluidas == 1 ? "Remover a tarefa concluída do quadro?" : $"Remover as {r.Concluidas} tarefas concluídas do quadro?", "Limpar concluídas", MessageBoxButton.YesNo, MessageBoxImage.Question) != MessageBoxResult.Yes) return;
            this.repo.LimparConcluidas(this.salaId, this.obterAutor());
        }, padding: new(9, 4, 9, 4));
        btnLimparConcluidas.FontSize = 11;
        DockPanel.SetDock(btnLimparConcluidas, Dock.Right);
        btnLimparConcluidas.VerticalAlignment = VerticalAlignment.Center;
        barraFiltro.Children.Add(btnLimparConcluidas);

        filtroResp = Paleta.Fichas("Filtrar por responsável");
        filtroResp.FontSize = 11; filtroResp.MaxWidth = 340; filtroResp.MaxHeight = 62; filtroResp.Margin = new(8, 0, 4, -4); filtroResp.VerticalAlignment = VerticalAlignment.Center;
        filtroResp.SelectionChanged += (_, _) => { if (!atualizandoFiltros) Redesenhar(); };
        DockPanel.SetDock(filtroResp, Dock.Right);
        barraFiltro.Children.Add(filtroResp);

        buscaKanban = new TextBox
        {
            VerticalAlignment = VerticalAlignment.Center,
            Padding = new(6, 4, 6, 4),
            BorderBrush = Cor("#14232a"),
            BorderThickness = new(2),
            ToolTip = "Buscar tarefas",
        };
        buscaKanban.TextChanged += (_, _) => Redesenhar();
        var rotuloBusca = Icone.Novo("Lupa", 14); rotuloBusca.Margin = new(2, 0, 6, 0);
        System.Windows.Automation.AutomationProperties.SetName(buscaKanban, "Buscar tarefas");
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
        tabs.Items.Add(CriarAbaPaginas());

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
        btnAnotar.VerticalAlignment = VerticalAlignment.Center;
        DockPanel.SetDock(btnAnotar, Dock.Right);
        linhaComp.Children.Add(btnAnotar);

        notaRapidaFixar = new CheckBox { Content = "Fixar", VerticalAlignment = VerticalAlignment.Center, Margin = new(6, 0, 0, 0), FontSize = 11 };
        DockPanel.SetDock(notaRapidaFixar, Dock.Right);
        linhaComp.Children.Add(notaRapidaFixar);

        notaRapidaPara = Paleta.Fichas("Para quem é o recado");
        notaRapidaPara.FontSize = 11; notaRapidaPara.MaxWidth = 260; notaRapidaPara.MaxHeight = 62; notaRapidaPara.Margin = new(6, 0, 0, -4); notaRapidaPara.VerticalAlignment = VerticalAlignment.Center;
        DockPanel.SetDock(notaRapidaPara, Dock.Right);
        linhaComp.Children.Add(notaRapidaPara);

        notaRapidaCor = Paleta.Nova("Cor do post-it");
        notaRapidaCor.Margin = new(6, 0, 0, 0); notaRapidaCor.VerticalAlignment = VerticalAlignment.Center;
        foreach (var (id, nome, fundo, _) in CoresNota) notaRapidaCor.Items.Add(Paleta.Cor(id, fundo, nome));
        notaRapidaCor.SelectedIndex = 0;
        DockPanel.SetDock(notaRapidaCor, Dock.Right);
        linhaComp.Children.Add(notaRapidaCor);

        notaRapidaTxt = new TextBox
        {
            VerticalAlignment = VerticalAlignment.Center,
            Padding = new(6, 4, 6, 4),
            BorderBrush = Cor("#14232a"),
            BorderThickness = new(2),
            ToolTip = "Escreva uma anotação",
        };
        notaRapidaTxt.KeyDown += (_, e) => { if (e.Key == System.Windows.Input.Key.Enter) { e.Handled = true; AdicionarNotaRapida(); } };
        linhaComp.Children.Add(notaRapidaTxt);
        compositor.Child = linhaComp;
        DockPanel.SetDock(compositor, Dock.Top);
        abaNotas.Children.Add(compositor);

        var barraBuscaNotas = new DockPanel { Margin = new(0, 0, 0, 8) };
        var rotuloBN = Icone.Novo("Lupa", 14); rotuloBN.Margin = new(2, 0, 6, 0);
        DockPanel.SetDock(rotuloBN, Dock.Left);
        barraBuscaNotas.Children.Add(rotuloBN);
        buscaNotas = new TextBox { Padding = new(6, 3, 6, 3), BorderBrush = Cor("#14232a"), BorderThickness = new(2) };
        buscaNotas.ToolTip = "Buscar anotações";
        System.Windows.Automation.AutomationProperties.SetName(buscaNotas, "Buscar anotações");
        buscaNotas.TextChanged += (_, _) => Redesenhar();
        barraBuscaNotas.Children.Add(buscaNotas);
        DockPanel.SetDock(barraBuscaNotas, Dock.Top);
        abaNotas.Children.Add(barraBuscaNotas);

        painelNotas = new WrapPanel { Margin = new(8) };
        vazioNotasTxt = new TextBlock
        {
            Text = "Nenhuma anotação ainda.",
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
        tabs.Items.Add(new TabItem { Header = "Anotações", Content = abaNotas });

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

        // Aba 4: mensagens esperando o agente ficar livre
        tabs.Items.Add(Fila.Aba);

        root.Children.Add(tabs);
        Content = root;

        Atualizar(salaId, salaNome);
    }

    public void Atualizar(string novaSalaId, string novoSalaNome)
    {
        bool trocouSala = salaId != novaSalaId;
        salaId = novaSalaId;
        salaNome = novoSalaNome;
        Title = "Quadro de Recados";
        SetResourceReference(StyleProperty, "JanelaTema");   // o estilo implícito não alcança janelas de tipo próprio
        tituloTxt.Text = salaNome;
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
            string respAtual = resetar ? "*" : (filtroResp.SelectedItem as ListBoxItem)?.Tag as string ?? "*";
            filtroResp.Items.Clear();
            filtroResp.Items.Add(new ListBoxItem { Tag = "*", Content = "Todos" });
            filtroResp.Items.Add(new ListBoxItem { Tag = "", Content = "Sem responsável" });
            foreach (var a in agentes)
                filtroResp.Items.Add(new ListBoxItem { Tag = MemoriaAgente.NormalizarApelido(a.Apelido), Content = a.Nome });
            filtroResp.SelectedItem = filtroResp.Items.Cast<ListBoxItem>().FirstOrDefault(i => (string)i.Tag == respAtual) ?? filtroResp.Items[0];

            string paraAtual = resetar ? "" : (notaRapidaPara.SelectedItem as ListBoxItem)?.Tag as string ?? "";
            notaRapidaPara.Items.Clear();
            notaRapidaPara.Items.Add(new ListBoxItem { Tag = "", Content = "Para: todos" });
            foreach (var a in agentes)
                notaRapidaPara.Items.Add(new ListBoxItem { Tag = MemoriaAgente.NormalizarApelido(a.Apelido), Content = $"@{a.Apelido}" });
            notaRapidaPara.SelectedItem = notaRapidaPara.Items.Cast<ListBoxItem>().FirstOrDefault(i => (string)i.Tag == paraAtual) ?? notaRapidaPara.Items[0];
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
        int nRevisao = dados.Tarefas.Count(t => t.Coluna == ColunaKanban.Revisao);
        int nConcluidas = dados.Tarefas.Count(t => t.Coluna == ColunaKanban.Concluido);
        btnLimparConcluidas.IsEnabled = nConcluidas > 0;
        btnLimparConcluidas.Visibility = nConcluidas > 0 ? Visibility.Visible : Visibility.Collapsed;

        int pendentes = nAFazer + nRevisao;
        if (ocupado)
        {
            Icone.Por(btnExecutarPendentes, "Parar", "Parar");
            btnExecutarPendentes.Background = Cor("#ffefac");
            btnExecutarPendentes.IsEnabled = true;
            btnExecutarPendentes.ToolTip = "Parar os agentes";
        }
        else
        {
            Icone.Por(btnExecutarPendentes, "Tocar", pendentes > 0 ? $"Executar pendentes ({pendentes})" : "Executar pendentes");
            btnExecutarPendentes.Background = Cor("#9ad4ff");
            btnExecutarPendentes.IsEnabled = pendentes > 0 && agentes.Count > 0;
            btnExecutarPendentes.ToolTip = agentes.Count == 0
                ? "Adicione um agente na sala primeiro"
                : "Os agentes fazem as tarefas pendentes";
        }

        // ---------- Kanban
        string termo = MemoriaAgente.Simples(buscaKanban.Text);
        string respFiltro = (filtroResp.SelectedItem as ListBoxItem)?.Tag as string ?? "*";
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
                listasColuna[i].Children.Add(CriarCartaoTarefa(t, agentes.Count > 0));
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

        DesenharPaginas(dados);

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
                    Text = $"{ev.Em.ToLocalTime():dd/MM HH:mm}, {ev.Autor}",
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

    UIElement CriarCartaoTarefa(TarefaQuadro t, bool temAgentes)
    {
        var corpo = new StackPanel();

        // Linha 1: #id, prioridade e responsável
        var topo = new WrapPanel { Margin = new(0, 0, 0, 4) };
        topo.Children.Add(Pill($"#{t.Id}", "#14232a", "#ffffff"));
        // O normal (prioridade média, sem responsável) não precisa de selo.
        if (t.Prioridade == "alta") topo.Children.Add(Pill("Alta", "#ffd2d2", "#14232a"));
        if (t.Prioridade == "baixa") topo.Children.Add(Pill("Baixa", "#dfe7e8", "#14232a"));
        if (t.Responsavel.Length > 0) topo.Children.Add(Pill($"@{t.Responsavel}", "#e2dcff", "#14232a"));
        corpo.Children.Add(topo);

        // Título e descrição
        corpo.Children.Add(new TextBlock { Text = t.Titulo, FontWeight = FontWeights.Bold, FontSize = 12, TextWrapping = TextWrapping.Wrap });
        if (t.Descricao.Length > 0)
        {
            string d = t.Descricao.Length > 100 ? t.Descricao[..100].TrimEnd() + "…" : t.Descricao;
            corpo.Children.Add(new TextBlock { Text = d, FontSize = 11, Foreground = Cor("#4a5a60"), TextWrapping = TextWrapping.Wrap, Margin = new(0, 3, 0, 0) });
        }

        // Etiquetas
        if (t.Etiquetas.Count > 0)
        {
            var tags = new WrapPanel { Margin = new(0, 4, 0, 0) };
            foreach (var et in t.Etiquetas) tags.Children.Add(Pill(et, "#eef3f4", "#3d5057"));
            corpo.Children.Add(tags);
        }

        // Comentários: o texto abre com um clique
        if (t.Comentarios.Count > 0)
        {
            var previa = new Border
            {
                Background = Cor("#f4f2eb"),
                BorderBrush = Cor("#cfc9ba"),
                BorderThickness = new(2, 0, 0, 0),
                Padding = new(6, 3, 4, 3),
                Margin = new(0, 5, 0, 0),
                Cursor = System.Windows.Input.Cursors.Hand,
                Focusable = true,
                Child = new TextBlock
                {
                    Inlines = { new System.Windows.Documents.InlineUIContainer(Icone.Novo("Balao", 10, Cor("#435258"))), new System.Windows.Documents.Run(" "), new System.Windows.Documents.Run(t.Comentarios.Count == 1 ? "1 comentário" : $"{t.Comentarios.Count} comentários") { FontWeight = FontWeights.Bold, TextDecorations = TextDecorations.Underline } },
                    FontSize = 10,
                    Foreground = Cor("#435258"),
                    TextWrapping = TextWrapping.Wrap,
                },
            };
            System.Windows.Automation.AutomationProperties.SetName(previa, $"Ler comentários da tarefa #{t.Id}");
            previa.MouseLeftButtonUp += (_, e) => { e.Handled = true; lerComentarios(this, salaId, t); };
            previa.KeyDown += (_, e) => { if (e.Key is System.Windows.Input.Key.Enter or System.Windows.Input.Key.Space) { e.Handled = true; lerComentarios(this, salaId, t); } };
            corpo.Children.Add(previa);
        }

        // Ações
        var acoes = new WrapPanel { Margin = new(0, 6, 0, 0) };
        int idx = Array.IndexOf(Colunas, t.Coluna);
        if (idx > 0)
            acoes.Children.Add(BotaoMini(Icone.Novo("Esquerda", 9), "#e9e6dc", $"Mover para {RepositorioQuadro.NomeColuna(Colunas[idx - 1])}", () => repo.AtualizarTarefa(salaId, obterAutor(), t.Id, coluna: Colunas[idx - 1])));
        if (idx < Colunas.Length - 1)
            acoes.Children.Add(BotaoMini(Icone.Novo("Direita", 9), "#e9e6dc", $"Mover para {RepositorioQuadro.NomeColuna(Colunas[idx + 1])}", () => repo.AtualizarTarefa(salaId, obterAutor(), t.Id, coluna: Colunas[idx + 1])));
        if (t.Coluna != ColunaKanban.Concluido)
        {
            acoes.Children.Add(BotaoMini(Icone.Novo("Ok", 9), "#b4e48b", "Marcar como concluída", () => repo.ConcluirTarefa(salaId, obterAutor(), t.Id)));
            var btnRun = BotaoMini(Icone.Novo("Tocar", 9), "#9ad4ff", temAgentes ? "Executar esta tarefa com o agente" : "Adicione um agente na sala primeiro", () => executarTarefa(salaId, t.Id));
            btnRun.IsEnabled = temAgentes;
            acoes.Children.Add(btnRun);
        }
        acoes.Children.Add(BotaoMini(Icone.Novo("Lapis", 9), "#e9e6dc", "Editar tarefa", () => AbrirDialogoTarefa(t)));
        acoes.Children.Add(BotaoMini(Icone.Novo("Fechar", 9), "#ffd2d2", "Excluir tarefa", () =>
        {
            if (Dialogo.Show(this, $"Excluir a tarefa #{t.Id} \"{t.Titulo}\"?", "Excluir tarefa", MessageBoxButton.YesNo, MessageBoxImage.Question) != MessageBoxResult.Yes) return;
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
            ToolTip = $"{t.Autor}, {t.AtualizadoEm.ToLocalTime():dd/MM HH:mm}",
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
        if (n.Fixada)
        {
            var fixada = Pill("Fixada", "#14232a", "#fff8c4");
            var marca = Icone.Com("Alfinete", "Fixada", 9, Cor("#fff8c4"));
            System.Windows.Documents.TextElement.SetForeground(marca, Cor("#fff8c4"));
            System.Windows.Documents.TextElement.SetFontSize(marca, 9.5);
            fixada.Child = marca;
            badges.Children.Add(fixada);
        }
        badges.Children.Add(Pill($"N{n.Id}", borda, "#14232a"));
        if (n.Para.Length > 0) badges.Children.Add(Pill(n.Para == "todos" ? "Todos" : $"@{n.Para}", "#ffffff", "#14232a"));
        topo.Children.Add(badges);
        corpo.Children.Add(topo);

        if (n.Titulo.Length > 0)
            corpo.Children.Add(new TextBlock { Text = n.Titulo, FontWeight = FontWeights.Bold, FontSize = 12, TextWrapping = TextWrapping.Wrap, Margin = new(0, 0, 0, 3) });

        corpo.Children.Add(new TextBlock { Text = n.Texto, FontSize = 11.5, TextWrapping = TextWrapping.Wrap, Foreground = Cor("#1f2b30") });
        corpo.Children.Add(new TextBlock
        {
            Text = $"{n.Autor}, {n.AtualizadoEm.ToLocalTime():dd/MM HH:mm}",
            FontSize = 9.5,
            Foreground = Cor("#58615d"),
            Margin = new(0, 8, 0, 5),
        });

        var acoes = new WrapPanel();
        acoes.Children.Add(BotaoMini(Icone.Novo("Alfinete", 9), n.Fixada ? "#ffefac" : "#ffffff", n.Fixada ? "Soltar" : "Fixar no topo", () => repo.AtualizarNota(salaId, obterAutor(), n.Id, fixada: !n.Fixada)));
        acoes.Children.Add(BotaoMini(Icone.Com("Direita", "Tarefa", 9), "#b4e48b", "Virar tarefa", () =>
        {
            var criada = repo.ConverterNotaEmTarefa(salaId, obterAutor(), n.Id);
            if (criada is not null) Dialogo.Show(this, $"Tarefa #{criada.Id} criada em 'A fazer'.", "Quadro de Recados");
        }));
        acoes.Children.Add(BotaoMini(Icone.Novo("Lapis", 9), "#ffffff", "Editar anotação", () => AbrirDialogoNota(n)));
        acoes.Children.Add(BotaoMini(Icone.Novo("Fechar", 9), "#ffd2d2", "Excluir anotação", () =>
        {
            if (Dialogo.Show(this, $"Excluir a anotação N{n.Id}?", "Excluir anotação", MessageBoxButton.YesNo, MessageBoxImage.Question) != MessageBoxResult.Yes) return;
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
        string cor = (notaRapidaCor.SelectedItem as ListBoxItem)?.Tag as string ?? "amarelo";
        string para = (notaRapidaPara.SelectedItem as ListBoxItem)?.Tag as string ?? "";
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
        var descBox = Campo("Descrição", editar?.Descricao ?? "", multi: true, altura: 92);

        var linhaCombos = new StackPanel { Margin = new(0, 8, 0, 0) };

        var colStack = new StackPanel { Margin = new(0, 0, 0, 2) };
        colStack.Children.Add(new TextBlock { Text = "Coluna", FontWeight = FontWeights.Bold, Margin = new(0, 0, 0, 2) });
        var colBox = Paleta.Fichas("Coluna");
        foreach (var c in Colunas) colBox.Items.Add(new ListBoxItem { Tag = c, Content = RepositorioQuadro.NomeColuna(c) });
        colBox.SelectedItem = colBox.Items.Cast<ListBoxItem>().FirstOrDefault(i => (ColunaKanban)i.Tag == (editar?.Coluna ?? ColunaKanban.AFazer));
        colStack.Children.Add(colBox);
        linhaCombos.Children.Add(colStack);

        var prioStack = new StackPanel { Margin = new(0, 0, 0, 2) };
        prioStack.Children.Add(new TextBlock { Text = "Prioridade", FontWeight = FontWeights.Bold, Margin = new(0, 0, 0, 2) });
        var prioBox = Paleta.Fichas("Prioridade");
        foreach (var (id, nome) in new[] { ("alta", "Alta"), ("media", "Média"), ("baixa", "Baixa") })
            prioBox.Items.Add(new ListBoxItem { Tag = id, Content = nome });
        prioBox.SelectedItem = prioBox.Items.Cast<ListBoxItem>().FirstOrDefault(i => (string)i.Tag == (editar?.Prioridade ?? "media"));
        prioStack.Children.Add(prioBox);
        linhaCombos.Children.Add(prioStack);

        var respStack = new StackPanel();
        respStack.Children.Add(new TextBlock { Text = "Responsável", FontWeight = FontWeights.Bold, Margin = new(0, 0, 0, 2) });
        var respBox = Paleta.Fichas("Responsável");
        respBox.Items.Add(new ListBoxItem { Tag = "", Content = "Qualquer um" });
        foreach (var a in agentes)
            respBox.Items.Add(new ListBoxItem { Tag = MemoriaAgente.NormalizarApelido(a.Apelido), Content = $"@{a.Apelido}" });
        respBox.SelectedItem = respBox.Items.Cast<ListBoxItem>().FirstOrDefault(i => string.Equals((string)i.Tag, editar?.Responsavel ?? "", StringComparison.OrdinalIgnoreCase)) ?? respBox.Items[0];
        respStack.Children.Add(respBox);
        linhaCombos.Children.Add(respStack);
        pilha.Children.Add(linhaCombos);

        var etqBox = Campo("Etiquetas, com vírgula", editar is null ? "" : string.Join(", ", editar.Etiquetas));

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
            if (titulo.Length == 0) { Dialogo.Show(dlg, "Dê um título à tarefa.", "Quadro de Recados"); return; }
            var col = (ColunaKanban)(colBox.SelectedItem as ListBoxItem)!.Tag;
            string prio = (string)(prioBox.SelectedItem as ListBoxItem)!.Tag;
            string resp = (string)(respBox.SelectedItem as ListBoxItem)!.Tag;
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
        dialogosAbertos++;
        try { dlg.ShowDialog(); }
        finally { dialogosAbertos--; }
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

        pilha.Children.Add(new TextBlock { Text = "Texto", FontWeight = FontWeights.Bold, Margin = new(0, 8, 0, 2) });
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
        var corBox = Paleta.Nova("Cor do post-it");
        foreach (var (id, nome, fundo, _) in CoresNota) corBox.Items.Add(Paleta.Cor(id, fundo, nome));
        corBox.SelectedItem = corBox.Items.Cast<ListBoxItem>().FirstOrDefault(i => (string)i.Tag == (editar?.Cor ?? "amarelo")) ?? corBox.Items[0];
        corStack.Children.Add(corBox);
        Grid.SetColumn(corStack, 0);
        linha.Children.Add(corStack);

        var paraStack = new StackPanel { Margin = new(6, 0, 0, 0) };
        paraStack.Children.Add(new TextBlock { Text = "Para", FontWeight = FontWeights.Bold, Margin = new(0, 0, 0, 2) });
        var paraBox = Paleta.Fichas("Para");
        paraBox.Items.Add(new ListBoxItem { Tag = "", Content = "Todos" });
        foreach (var a in agentes) paraBox.Items.Add(new ListBoxItem { Tag = MemoriaAgente.NormalizarApelido(a.Apelido), Content = $"@{a.Apelido}" });
        string paraAtual = editar?.Para == "todos" ? "" : editar?.Para ?? "";
        paraBox.SelectedItem = paraBox.Items.Cast<ListBoxItem>().FirstOrDefault(i => string.Equals((string)i.Tag, paraAtual, StringComparison.OrdinalIgnoreCase)) ?? paraBox.Items[0];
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
            if (txt.Length == 0) { Dialogo.Show(dlg, "Escreva o conteúdo da anotação.", "Quadro de Recados"); return; }
            string cor = (string)(corBox.SelectedItem as ListBoxItem)!.Tag;
            string para = (string)(paraBox.SelectedItem as ListBoxItem)!.Tag;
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
        dialogosAbertos++;
        try { dlg.ShowDialog(); }
        finally { dialogosAbertos--; }
    }

    static Brush Cor(string hex) => (Brush)new BrushConverter().ConvertFromString(hex)!;

    // Só o que existe entra na frase; "0 a fazer, 0 fazendo..." é ruído.
    internal static string Contagem(int aFazer, int fazendo, int revisao, int concluidas, int notas)
    {
        var partes = new[] { (aFazer, "a fazer", "a fazer"), (fazendo, "fazendo", "fazendo"), (revisao, "em revisão", "em revisão"), (concluidas, "concluída", "concluídas"), (notas, "anotação", "anotações") }
            .Where(p => p.Item1 > 0).Select(p => $"{p.Item1} {(p.Item1 == 1 ? p.Item2 : p.Item3)}").ToList();
        return partes.Count > 0 ? string.Join(", ", partes) : "Quadro vazio";
    }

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

    static Button BotaoMini(object conteudo, string fundo, string dica, Action acao)
    {
        var b = new Button { Content = conteudo, Background = Cor(fundo), Padding = new(6, 2, 6, 2), FontSize = 10, Margin = new(0, 0, 4, 3), ToolTip = dica };
        System.Windows.Automation.AutomationProperties.SetName(b, dica);
        b.Click += (_, _) => acao();
        return b;
    }
}

/// <summary>Integração do Quadro de Recados com a janela principal e execução de tarefas pelos agentes.</summary>
public partial class Janela
{
    RepositorioQuadro? quadroKanban;
    QuadroJanela? janelaQuadro;
    readonly AgendaVigia agendaVigia = new();
    DispatcherTimer? relogioVigia;
    readonly HashSet<string> reservados = [];   // agentes com trabalho prometido, mesmo sem a IA rodando ainda: ninguém mais os pega

    void InicializarQuadro(string pastaProjeto)
    {
        quadroKanban = new(Path.Combine(pastaProjeto, "cache", "agentes", "quadros"));
        quadroKanban.Mudou += salaId =>
        {
            Dispatcher.BeginInvoke(() =>
            {
                if (motor?.Sala is not Sala sala || sala.Id != salaId) return;
                bool porAgente = agentesRodando.Count > 0;
                agendaVigia.RegistrarMudanca(salaId, DateTimeOffset.Now, origemHumana: !porAgente);
                if (janelaQuadro is not null && janelaQuadro.SalaId == salaId)
                    janelaQuadro.Atualizar(sala.Id, sala.Nome);
                DesenharPainelAgentes();
                if (motor.Selecionado is Movel m && RepositorioQuadro.EhQuadro(sala.Info(m)))
                    DescFicha.Text = DescricaoQuadro(sala, m);
                PulsoVigia();
            });
        };
        relogioVigia = new DispatcherTimer { Interval = TimeSpan.FromSeconds(1) };
        relogioVigia.Tick += (_, _) => { PulsoVigia(); PulsoFila(); PulsoLiberdade(); PulsoRotinaLivre(); PulsoRetomada(); LembrarLugares(); };
        relogioVigia.Start();
    }

    void PararVigiaNoFechamento()
    {
        relogioVigia?.Stop();
        relogioVigia = null;
    }

    string DescricaoQuadro(Sala sala, Movel m)
    {
        string baseDesc = sala.Info(m).Desc;
        if (quadroKanban is null) return baseDesc;
        var r = quadroKanban.Resumo(sala.Id);
        return $"{baseDesc}\n{QuadroJanela.Contagem(r.AFazer, r.Fazendo, r.Revisao, r.Concluidas, r.Notas)}";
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
            () => EmConversa || decisaoAtiva is not null || agentesRodando.Count > 0 || projetoAtivo is not null,
            (sId, tId) => _ = ExecutarTarefaDoQuadroAsync(sId, tId),
            sId => _ = ExecutarTarefasPendentesAsync(sId),
            () => { agendaVigia.PausarPorParada(); CancelarTodosAgentes(); DesenharPainelAgentes(); Avisar("Execução dos agentes interrompida."); },
            LerComentarios);
        janelaQuadro.Closed += (_, _) => janelaQuadro = null;
        janelaQuadro.Show();
        MostrarFilaNoQuadro();
        PulsoVigia();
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
        agendaVigia.TrocarSala(motor?.Sala?.Id);
        if (janelaQuadro is null) return;
        if (motor?.Sala is Sala sala) { janelaQuadro.Atualizar(sala.Id, sala.Nome); PulsoVigia(); }
        else FecharQuadro();
    }

    void MostrarResumoQuadro(Sala sala)
    {
        if (quadroKanban is null) return;
        if (!SalaTemQuadro(sala) && !quadroKanban.TemConteudo(sala.Id))
        {
            ListaIAs.Children.Add(new TextBlock
            {
                Text = "Coloque um Quadro de Recados no quarto para usar o Kanban.",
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
        bool ocupado = EmConversa || decisaoAtiva is not null || agentesRodando.Count > 0 || projetoAtivo is not null;

        var corpo = new StackPanel();
        corpo.Children.Add(new TextBlock { Text = "Quadro", FontWeight = FontWeights.Bold, FontSize = 12.5 });
        corpo.Children.Add(new TextBlock
        {
            Text = QuadroJanela.Contagem(r.AFazer, r.Fazendo, r.Revisao, r.Concluidas, r.Notas),
            FontSize = 11,
            Foreground = CorHex("#56666c"),
            Margin = new(0, 2, 0, 6),
        });
        var botoes = new WrapPanel();
        var abrir = new Button { Content = "Abrir quadro", Background = CorHex("#b4e48b"), Padding = new(9, 4, 9, 4), FontSize = 11, Margin = new(0, 0, 6, 4) };
        abrir.Click += (_, _) => AbrirQuadro();
        botoes.Children.Add(abrir);
        var executar = new Button
        {
                        Background = CorHex("#9ad4ff"),
            Padding = new(9, 4, 9, 4),
            FontSize = 11,
            Margin = new(0, 0, 0, 4),
            IsEnabled = pendentes > 0 && temAgentes && !ocupado,
        };
        Icone.Por(executar, "Tocar", pendentes > 0 ? $"Executar pendentes ({pendentes})" : "Executar pendentes");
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

    void PulsoVigia()
    {
        if (motor?.Sala is not Sala sala || quadroKanban is null || memoriaAgentes is null) return;
        if (!SalaTemQuadro(sala) && !quadroKanban.TemConteudo(sala.Id)) return;

        var dados = quadroKanban.Carregar(sala.Id);
        var agentes = memoriaAgentes.ListarDaSala(sala.Id);
        bool parado = decisaoAtiva is not null || projetoAtivo is not null;
        // Pedido da pessoa sai para quem estiver livre; o que um agente deixou para outro espera a conversa deles terminar.
        var av = agendaVigia.Avaliar(sala.Id, dados, agentes, memoriaAgentes.EhGerente,
            ocupado: (id, humana) => parado || Preso(id) || !humana && andamento.Count > 0,
            usuarioEditando: janelaQuadro?.Editando == true || !string.IsNullOrWhiteSpace(Fala.Text), DateTimeOffset.Now,
            quadroAberto: janelaQuadro is { WindowState: not WindowState.Minimized });
        if (av.Estado == EstadoVigia.Pronto && av.Pronto is DespertarQuadro despertar)
            _ = ExecutarDespertarAsync(sala.Id, despertar);
    }

    async Task ExecutarDespertarAsync(string salaId, DespertarQuadro despertar)
    {
        if (quadroKanban is null || memoriaAgentes is null || motor?.Sala is not Sala sala || sala.Id != salaId) return;
        if (despertar.Tarefas.Count > 0) quadroKanban.MarcarTarefasVistas(salaId, despertar.Tarefas);
        if (despertar.Notas.Count > 0) quadroKanban.MarcarNotasVistas(salaId, despertar.Notas);

        if (despertar.Tarefas.Count > 0)
        {
            await ExecutarFilaTarefasAsync(salaId, despertar.Tarefas, despertar.Notas, automatico: true);
            return;
        }

        var ag = despertar.Agente;
        InterromperIniciativa();
        using var cts = new CancellationTokenSource();
        andamento.Add(cts);
        reservados.Add(ag.Id);
        DesenharPainelAgentes();
        try
        {
            string? auxiliar = await IrAteQuadroAsync(ag, "Olhando o quadro", cts.Token, "Achei recado novo no quadro: " + string.Join("; ", despertar.Notas.Select(n => RecadoCurto(n.Titulo.Length > 0 ? n.Titulo : n.Texto))));
            string listaNotas = string.Join("\n", despertar.Notas.Select(n =>
            {
                string tit = n.Titulo.Length > 0 ? $"{n.Titulo}: " : "";
                return $"- N{n.Id} (por {n.Autor}): {tit}{n.Texto}";
            }));
            string pedido = $"""
                {(auxiliar is null ? "Você deu uma passada no Quadro de Recados por conta própria e viu" : $"{auxiliar} olhou o Quadro de Recados por você e avisou de")} anotação(ões) nova(s):
                {listaNotas}
                Reaja de forma natural: responda em 1 ou 2 frases curtas no chat se houver algo para comentar ou confirmar.
                Se a anotação trouxer uma preferência ou decisão duradoura, salve com [MEMORIA: ...].
                Se pedir trabalho concreto que ainda não está no Kanban, você pode criar a tarefa com [QUADRO] (não crie tarefas desnecessárias).
                Se precisar envolver um colega, chame com @apelido.
                """;
            var orcamento = new[] { MaxTurnosEntreAgentes };
            var jaFalaram = new HashSet<string>();
            await ExecutarTurnoAgenteAsync(ag, eu.Nome, pedido, eu, orcamento, jaFalaram, [], cts.Token, visitado: true);
        }
        catch (OperationCanceledException) { }
        finally
        {
            andamento.Remove(cts);
            reservados.Remove(ag.Id);
            DesenharPainelAgentes();
            if (janelaQuadro is not null && janelaQuadro.SalaId == salaId && motor?.Sala is Sala sAtual)
                janelaQuadro.Atualizar(sAtual.Id, sAtual.Nome);
            PulsoVigia();
        }
    }

    static string RecadoCurto(string t) => t.ReplaceLineEndings(" ") is { Length: > 90 } longo ? longo[..90].TrimEnd() + "…" : t.ReplaceLineEndings(" ");

    AgenteSala? AuxiliarDe(AgenteSala chefe) => memoriaAgentes is null ? null : VigiaQuadro.Auxiliar(chefe, memoriaAgentes.ListarDaSala(chefe.SalaId), memoriaAgentes.EhGerente,
        a => !Preso(a.Id) && motor?.Bonecos.Any(b => b.Sessao == PrefixoAgenteLocal + a.Id) == true);

    /// <summary>Alguém vai até o quadro. A chefia não precisa sair do lugar: um auxiliar vai por ela e, se houver recado, leva até ela. Devolve o nome dele. Não gasta IA.</summary>
    async Task<string?> IrAteQuadroAsync(AgenteSala ag, string estado, CancellationToken ct, string? recado = null)
    {
        if (motor?.Sala?.Id != ag.SalaId || AuxiliarDe(ag) is not AgenteSala aux || motor.Bonecos.FirstOrDefault(b => b.Sessao == PrefixoAgenteLocal + aux.Id) is not Boneco ele)
        {
            await AndarAteQuadroAsync(ag, estado, ct);
            return null;
        }
        reservados.Add(aux.Id);
        try
        {
            DesligarPcDoAgente(aux);
            await AndarAteQuadroAsync(aux, $"No quadro por {ag.Nome}", ct);
            if (recado is null) return aux.Nome;
            var chefe = motor.Bonecos.FirstOrDefault(b => b.Sessao == PrefixoAgenteLocal + ag.Id);
            if (WindowState != WindowState.Minimized && chefe is not null)
            {
                ele.Estado = $"Avisando {ag.Nome}";
                IrAoLado(ele, chefe);
                for (int i = 0; i < 160 && (ele.Caminho.Count > 0 || ele.De is not null); i++) await Task.Delay(50, ct);
                Encararem(ele, chefe);
            }
            // Conversa pronta, sem IA; a do chefe só entra depois, para ler de verdade.
            await FalarEntreAgentesAsync(ag.SalaId, aux.Nome, $"Oi, {ag.Nome}! Tudo bem? {recado}", ele, ct);
            await FalarEntreAgentesAsync(ag.SalaId, ag.Nome, $"Tudo bem, {aux.Nome}! Obrigado, vou ler agora.", chefe, ct);
            return aux.Nome;
        }
        finally
        {
            reservados.Remove(aux.Id);
            if (!agentesRodando.ContainsKey(aux.Id)) ele.Estado = null;
        }
    }

    async Task AndarAteQuadroAsync(AgenteSala ag, string estado, CancellationToken ct)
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
        bool foiFrente = RepositorioQuadro.PosicoesFrente(sala, quadro)
            .Any(p => !motor.Ocupada(p.X, p.Y, b) && motor.Andar(b, p.X, p.Y));
        if (!foiFrente) motor.AndarAte(b, x, y, l, f);
        for (int i = 0; i < 120 && (b.Caminho.Count > 0 || b.De is not null); i++)
            await Task.Delay(50, ct);
        if (b.Base == "std") b.Dir = RepositorioQuadro.DirecaoParaQuadro(sala, quadro, b.Casa);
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

    readonly HashSet<CancellationToken> paradasPorSaida = [];   // canceladas porque você saiu, não porque mandou parar
    string salaRetomada = "";

    internal static List<TarefaQuadro> Retomaveis(IEnumerable<TarefaQuadro> tarefas, IEnumerable<AgenteSala> agentes)
    {
        var nomes = agentes.SelectMany(a => new[] { MemoriaAgente.NormalizarApelido(a.Apelido), MemoriaAgente.NormalizarApelido(a.Nome) }).ToHashSet(StringComparer.Ordinal);
        return [.. tarefas.Where(t => t.Coluna == ColunaKanban.Fazendo && t.Responsavel.Length > 0 && nomes.Contains(MemoriaAgente.NormalizarApelido(t.Responsavel)))];
    }

    // Tarefa que ficou em "Fazendo" (você saiu do quarto ou fechou o programa) continua quando você volta. Uma vez por entrada.
    void PulsoRetomada()
    {
        if (motor?.Sala is not Sala sala || sala.Id == salaRetomada || quadroKanban is null || memoriaAgentes is null || executorAgente is null) return;
        if (OcupadoComAgentes || decisaoAtiva is not null) return;
        var agentes = memoriaAgentes.ListarDaSala(sala.Id);
        if (agentes.Count == 0 || agentes.Any(a => Preso(a.Id) || !motor.Bonecos.Any(b => b.Sessao == PrefixoAgenteLocal + a.Id))) return;
        salaRetomada = sala.Id;
        if (!quadroKanban.TemConteudo(sala.Id)) return;
        var paradas = Retomaveis(quadroKanban.Carregar(sala.Id).Tarefas, agentes);
        if (paradas.Count == 0) return;
        Avisar("Continuando o que ficou em \"Fazendo\": " + string.Join(", ", paradas.Select(t => $"#{t.Id}")) + ".");
        _ = ExecutarFilaTarefasAsync(sala.Id, paradas, automatico: true);
    }

    async Task ExecutarFilaTarefasAsync(string salaId, List<TarefaQuadro> fila, List<NotaQuadro>? notasAcompanhantes = null, bool automatico = false)
    {
        if (motor?.Sala is not Sala sala || sala.Id != salaId || memoriaAgentes is null || quadroKanban is null) return;
        if (memoriaAgentes.ListarDaSala(salaId).Count == 0)
        {
            Avisar("Adicione um agente na sala primeiro.");
            return;
        }

        // Cada agente faz as suas em ordem, e os agentes trabalham ao mesmo tempo. Quem já está ocupado fica para depois.
        var filas = fila.GroupBy(t => EscolherAgenteParaTarefa(salaId, t)!.Id).Where(g => !Preso(g.Key)).ToList();
        if (decisaoAtiva is not null || projetoAtivo is not null || filas.Count == 0)
        {
            Avisar("Aguarde a tarefa atual dos agentes ou use :parar.");
            return;
        }

        if (filas.Sum(g => g.Count()) < fila.Count) Avisar("As tarefas de quem já está trabalhando ficaram para depois.");
        quadroKanban.MarcarTarefasVistas(salaId, filas.SelectMany(g => g));
        if (notasAcompanhantes is { Count: > 0 }) quadroKanban.MarcarNotasVistas(salaId, notasAcompanhantes);

        InterromperIniciativa();
        using var cts = new CancellationTokenSource();
        andamento.Add(cts);
        reservados.UnionWith(filas.Select(g => g.Key));
        DesenharPainelAgentes();
        if (janelaQuadro is not null && janelaQuadro.SalaId == salaId)
            janelaQuadro.Atualizar(sala.Id, sala.Nome);

        int concluidasAgora = 0;
        try
        {
            concluidasAgora = (await Task.WhenAll(filas.Select(g => FilaDoAgenteAsync(salaId, g.Key, [.. g], g.Contains(fila[0]) ? notasAcompanhantes : null, automatico, cts.Token)))).Sum();
        }
        finally
        {
            andamento.Remove(cts);
            DesenharPainelAgentes();
            if (janelaQuadro is not null && janelaQuadro.SalaId == salaId && motor?.Sala is Sala sAtual)
                janelaQuadro.Atualizar(sAtual.Id, sAtual.Nome);
            if (!cts.IsCancellationRequested && concluidasAgora > 0)
                Avisar(concluidasAgora == 1 ? "Tarefa concluída e atualizada no Quadro de Recados." : $"{concluidasAgora} tarefas executadas no Quadro de Recados.");
            PulsoVigia();
        }
    }

    async Task<int> FilaDoAgenteAsync(string salaId, string agenteId, List<TarefaQuadro> fila, List<NotaQuadro>? notasAcompanhantes, bool automatico, CancellationToken ct)
    {
        int concluidasAgora = 0;
        try
        {
            foreach (var item in fila)
            {
                ct.ThrowIfCancellationRequested();
                var tarefa = quadroKanban!.Carregar(salaId).Tarefas.FirstOrDefault(t => t.Id == item.Id);
                if (tarefa is null || tarefa.Coluna == ColunaKanban.Concluido) continue;

                if (memoriaAgentes!.ListarDaSala(salaId).FirstOrDefault(a => a.Id == agenteId) is not AgenteSala ag) break;
                bool retomada = tarefa.Coluna == ColunaKanban.Fazendo;

                quadroKanban.AtualizarTarefa(
                    salaId,
                    eu.Nome,
                    tarefa.Id,
                    coluna: ColunaKanban.Fazendo,
                    responsavel: tarefa.Responsavel.Length == 0 ? ag.Apelido : null);
                if (quadroKanban.Carregar(salaId).Tarefas.FirstOrDefault(t => t.Id == tarefa.Id) is TarefaQuadro emAndamento)
                    quadroKanban.MarcarTarefasVistas(salaId, [emAndamento]);

                string? auxiliar = await IrAteQuadroAsync(ag, automatico ? "Olhando o quadro" : "Lendo o quadro", ct, retomada ? $"A tarefa #{tarefa.Id} ficou pela metade: «{RecadoCurto(tarefa.Titulo)}»." : $"Achei uma tarefa no quadro: #{tarefa.Id} «{RecadoCurto(tarefa.Titulo)}».");
                await IrParaComputadorAsync(ag, "Trabalhando no PC", ct);   // sem computador livre, trabalha assim mesmo

                string extraNotas = notasAcompanhantes is { Count: > 0 }
                    ? "\nAnotações novas no quadro para levar em conta:\n" + string.Join("\n", notasAcompanhantes.Select(n => $"- N{n.Id}: {(n.Titulo.Length > 0 ? $"{n.Titulo}: " : "")}{n.Texto}"))
                    : "";
                string abertura = auxiliar is not null
                    ? $"{auxiliar} olhou o Quadro de Recados por você e avisou da tarefa #{tarefa.Id}: \"{tarefa.Titulo}\"."
                    : automatico
                    ? $"Você passou no Quadro de Recados por conta própria e viu a tarefa #{tarefa.Id}: \"{tarefa.Titulo}\"."
                    : $"Leia e execute a tarefa #{tarefa.Id} do Quadro de Recados: \"{tarefa.Titulo}\".";
                if (retomada) abertura += " Você já tinha começado esta tarefa e foi interrompido: confira o que já está feito na pasta e continue de onde parou, sem refazer.";
                string pedido = $"""
                    {abertura}
                    {(tarefa.Descricao.Length > 0 ? $"Detalhes: {tarefa.Descricao}\n" : "")}Prioridade: {RepositorioQuadro.NomePrioridade(tarefa.Prioridade)}.{extraNotas}
                    Ao terminar, atualize o quadro com um bloco [QUADRO] marcando #{tarefa.Id} como "concluido".
                    Sua resposta final é o resultado completo do trabalho, com o que achou e os links: ela vai para o cartão no Kanban, não para o chat.
                    Se precisar da ajuda de outro colega, chame com @apelido.
                    """;
                var orcamento = new[] { MaxTurnosEntreAgentes };
                var jaFalaram = new HashSet<string>();
                string? resposta = await ExecutarTurnoAgenteAsync(ag, eu.Nome, pedido, eu, orcamento, jaFalaram, [], ct, visitado: true, semFalaNoChat: true);

                if (paradasPorSaida.Contains(ct)) break;   // fica em "Fazendo" para continuar na volta

                // Uma mensagem forçada também para a tarefa: ela volta para "a fazer" e o agente fica com a mensagem.
                if (ct.IsCancellationRequested || resposta is null && (agentesRodando.ContainsKey(ag.Id) || furando.Contains(ag.Id)))
                {
                    var voltada = quadroKanban.AtualizarTarefa(salaId, ag.Nome, tarefa.Id, coluna: ColunaKanban.AFazer);
                    if (voltada is not null) quadroKanban.MarcarTarefasVistas(salaId, [voltada]);
                    quadroKanban.ComentarTarefa(salaId, ag.Nome, tarefa.Id, "Execução interrompida.");
                    break;
                }

                var depois = quadroKanban.Carregar(salaId).Tarefas.FirstOrDefault(t => t.Id == tarefa.Id);
                if (string.IsNullOrWhiteSpace(resposta) && (depois is null || depois.Coluna == ColunaKanban.Fazendo))
                {
                    if (depois is not null)
                    {
                        var voltada = quadroKanban.AtualizarTarefa(salaId, ag.Nome, tarefa.Id, coluna: ColunaKanban.AFazer);
                        var comentada = quadroKanban.ComentarTarefa(salaId, ag.Nome, tarefa.Id, "Não foi possível concluir automaticamente.");
                        var marcada = comentada ?? voltada;
                        if (marcada is not null) quadroKanban.MarcarTarefasVistas(salaId, [marcada]);
                        RegistrarFalhaEReagir(salaId, ag, depois);
                    }
                    continue;
                }

                if (depois is not null)
                {
                    // O resultado inteiro fica no cartão; o chat só avisa.
                    string resultado = SemMencao(resposta ?? "", eu.Nome).Trim();
                    if (depois.Coluna == ColunaKanban.Fazendo)
                        depois = quadroKanban.ConcluirTarefa(salaId, ag.Nome, tarefa.Id, resultado) ?? depois;
                    else if (resultado.Length > 0 && depois.Comentarios.LastOrDefault()?.Texto != resultado)
                        depois = quadroKanban.ComentarTarefa(salaId, ag.Nome, tarefa.Id, resultado) ?? depois;
                    quadroKanban.MarcarTarefasVistas(salaId, [depois]);
                    if (depois.Coluna == ColunaKanban.Concluido)
                    {
                        bool haviaFalhado = quadroKanban.Carregar(salaId).FalhasTarefa.GetValueOrDefault(depois.Id) > 0;
                        quadroKanban.LimparFalhasTarefa(salaId, depois.Id);
                        if (haviaFalhado && memoriaAgentes is not null)
                            memoriaAgentes.AdicionarMemoriaSala(salaId, $"Aprendizado de recuperacao: tarefa #{depois.Id} (\"{depois.Titulo}\") concluida apos falha anterior.");
                        ReagirConclusaoTarefa(salaId, ag, depois.Titulo);
                    }
                    if (resultado.Length > RespostaLonga) quadroKanban.CriarPagina(salaId, ag.Nome, TituloDaPagina(resultado, tarefa.Titulo), resultado);
                    string aviso = AvisoDaTarefa(tarefa.Id, depois.Coluna);
                    var quemAvisa = motor?.Bonecos.FirstOrDefault(b => b.Sessao == PrefixoAgenteLocal + ag.Id);
                    // Com chefe, é conversa entre eles: não vai ao chat nem acorda a IA dele.
                    if (ChefeDe(ag) is AgenteSala chefia) await FalarEntreAgentesAsync(salaId, ag.Nome, $"@{chefia.Apelido}, {char.ToLower(aviso[0])}{aviso[1..]}", quemAvisa, ct);
                    else FalarNaConversa(salaId, ag.Nome, aviso, quemAvisa);
                }
                concluidasAgora++;
                DesligarPcDoAgente(ag);
                await IrAteQuadroAsync(ag, "Atualizando o quadro", ct);
                await PausaCafeAsync(ag, ct);
                if (motor?.Bonecos.FirstOrDefault(b => b.Sessao == PrefixoAgenteLocal + ag.Id) is Boneco bon)
                    bon.Estado = null;
            }
        }
        catch (OperationCanceledException)
        {
            // Já revertido por tarefa acima ou aqui caso interrompida durante caminhada.
            foreach (var item in paradasPorSaida.Contains(ct) ? [] : fila)
            {
                var atual = quadroKanban!.Carregar(salaId).Tarefas.FirstOrDefault(t => t.Id == item.Id);
                if (atual is not null && atual.Coluna == ColunaKanban.Fazendo)
                {
                    quadroKanban.AtualizarTarefa(salaId, eu.Nome, atual.Id, coluna: ColunaKanban.AFazer);
                    var comentada = quadroKanban.ComentarTarefa(salaId, eu.Nome, atual.Id, "Execução interrompida.");
                    if (comentada is not null) quadroKanban.MarcarTarefasVistas(salaId, [comentada]);
                }
            }
        }
        finally
        {
            reservados.Remove(agenteId);
            DesenharPainelAgentes();
        }
        return concluidasAgora;
    }
}
