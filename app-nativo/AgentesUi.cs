using System.IO;
using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;

namespace HotelAurora;

// Painel de Agentes (estilo OpenBot), criação/edição com modelo e instruções,
// visualizador/editor de memória persistente e execução direta nos quartos.
public partial class Janela
{
    const string PrefixoAgenteLocal = "agente-local:";
    const int MaxTurnosEntreAgentes = 6;

    MemoriaAgente? memoriaAgentes;
    ExecutorAgente? executorAgente;
    string? arquivoCacheModelos;
    List<AssinaturaIA> assinaturas = [];
    readonly Dictionary<string, CancellationTokenSource> agentesRodando = [];
    CancellationTokenSource? conversaAtivaCts;
    bool detectandoAssinaturas;
    bool vendoProvedores;

    void LigarAgentes()
    {
        relogioBaloes.Tick += (_, _) => { if (motor?.Sala is not null && WindowState != WindowState.Minimized) AnimarAgentes(motor); };
        AbrirIAs.Click += (_, _) =>
        {
            Alternar(PainelIAs);
            if (PainelIAs.IsVisible)
            {
                DesenharPainelAgentes();
                if (assinaturas.Count == 0) _ = AtualizarAssinaturasAsync();
            }
        };
        AtualizarIAs.Click += async (_, _) => await AtualizarAssinaturasAsync(forcar: true);
        AdicionarAgente.Click += (_, _) => AbrirDialogoAgente();
        AbaAgentesSala.Click += (_, _) => { vendoProvedores = false; DesenharPainelAgentes(); };
        AbaProvedores.Click += (_, _) => { vendoProvedores = true; DesenharPainelAgentes(); };
    }

    void InicializarAgentes(string pastaProjeto)
    {
        memoriaAgentes = new(Path.Combine(pastaProjeto, "cache", "agentes"));
        executorAgente = new(memoriaAgentes);
        arquivoCacheModelos = Path.Combine(pastaProjeto, "cache", "modelos-catalogo.json");
        InicializarQuadro(pastaProjeto);
        _ = AtualizarAssinaturasAsync();
    }

    void CancelarTodosAgentes()
    {
        InterromperIniciativa(pararTodos: true);
        filaBaloes.Clear();
        if (conversaAtivaCts is not null)
        {
            conversaAtivaCts.Cancel();
            conversaAtivaCts = null;
        }
        foreach (var cts in agentesRodando.Values.ToList())
        {
            cts.Cancel();
        }
        agentesRodando.Clear();
    }

    bool EhComandoAgenteDaSala(string texto)
    {
        return memoriaAgentes is not null && motor?.Sala is not null && MemoriaAgente.Chamados(texto, memoriaAgentes.ListarDaSala(motor.Sala.Id)).Count > 0;
    }

    // ---------- Avatares dos agentes na sala

    void SincronizarAgentesNaSala()
    {
        if (motor?.Sala is not Sala sala || memoriaAgentes is null) return;
        var daSala = memoriaAgentes.ListarDaSala(sala.Id);
        var idsValidos = daSala.Select(a => PrefixoAgenteLocal + a.Id).ToHashSet(StringComparer.Ordinal);

        motor.Bonecos.RemoveAll(b =>
            b.Sessao is not null &&
            b.Sessao.StartsWith(PrefixoAgenteLocal, StringComparison.Ordinal) &&
            !idsValidos.Contains(b.Sessao));

        foreach (var ag in daSala)
        {
            string sessao = PrefixoAgenteLocal + ag.Id;
            string nomeProv = NomeProvedor(ag.Provedor);
            string baseLema = string.IsNullOrWhiteSpace(ag.Modelo) ? nomeProv : $"{nomeProv} · {ag.Modelo}";
            string lema = string.IsNullOrWhiteSpace(ag.Cargo) ? baseLema : $"{ag.Cargo.Trim()} · {baseLema}";
            var existente = motor.Bonecos.FirstOrDefault(b => b.Sessao == sessao);
            if (existente is not null)
            {
                existente.Nome = ag.Nome;
                existente.Figura = ag.Figura;
                if (!agentesRodando.ContainsKey(ag.Id)) existente.Lema = lema;
                continue;
            }

            var vaga = ProcurarLugarLivre(sala.Porta.X + 2, sala.Porta.Y + 1) ?? sala.Porta;
            var boneco = new Boneco(ag.Nome, ag.Figura, vaga, 2)
            {
                Sessao = sessao,
                Lema = lema,
            };
            motor.Chegar(boneco);
        }
    }

    // Ao lado mesmo; se em volta não couber ninguém, o lugar livre mais perto.
    void IrAoLado(Boneco quem, Boneco dele)
    {
        if (motor?.Sala is null || !motor.Bonecos.Contains(quem)) return;
        quem.AcaoPendente = null;
        quem.Levantar();
        if (!motor.AndarAte(quem, dele.Casa.X, dele.Casa.Y, 1, 1) && ProcurarLugarLivre(dele.Casa.X, dele.Casa.Y) is (int x, int y)) motor.Andar(quem, x, y);
    }

    void Encararem(Boneco a, Boneco b)
    {
        bool Parado(Boneco p) => p.Caminho.Count == 0 && p.De is null;
        // O jogador se vira sozinho: só os agentes são virados aqui.
        if (Parado(a)) motor.Encarar(a, b.Casa.X, b.Casa.Y, 1, 1);
        if (b != eu && Parado(b)) motor.Encarar(b, a.Casa.X, a.Casa.Y, 1, 1);
    }

    (int X, int Y)? ProcurarLugarLivre(int ox, int oy)
    {
        if (motor?.Sala is not Sala sala) return null;
        return (from dx in Enumerable.Range(-6, 13)
                from dy in Enumerable.Range(-6, 13)
                let x = ox + dx
                let y = oy + dy
                let b = sala.Apoio(x, y)?.Base
                where b is "sit" or "std" && !motor.Ocupada(x, y)
                orderby Math.Sqrt(dx * dx + dy * dy) + (b == "sit" ? 0 : 40)
                select ((int, int)?)(x, y)).FirstOrDefault();
    }

    // ---------- Detecção de provedores

    async Task AtualizarAssinaturasAsync(bool forcar = false)
    {
        if (detectandoAssinaturas) return;
        detectandoAssinaturas = true;
        AtualizarIAs.IsEnabled = false;
        AtualizarIAs.Content = "Verificando…";
        try
        {
            string? cache = arquivoCacheModelos;
            var encontradas = await Task.Run(() => Assinaturas.DetectarTodas(arquivoCacheModelos: cache, forcarCatalogo: forcar));
            assinaturas = [.. encontradas];
            DesenharPainelAgentes();
        }
        finally
        {
            AtualizarIAs.Content = "Atualizar";
            AtualizarIAs.IsEnabled = true;
            detectandoAssinaturas = false;
        }
    }

    string NomeProvedor(string id) =>
        assinaturas.FirstOrDefault(a => a.Id == id)?.Nome ?? id switch
        {
            "claude" => "Claude Code",
            "codex" => "Codex",
            "antigravity" => "Antigravity",
            "gemini" => "Gemini CLI",
            "grok" => "Grok CLI",
            "cursor" => "Cursor CLI",
            "opencode" => "OpenCode",
            "cline" => "Cline CLI",
            "kimi" => "Kimi Code",
            "ollama" => "Ollama Local",
            "lmstudio" => "LM Studio Local",
            _ => id,
        };

    static Brush CorHex(string hex) => (Brush)new BrushConverter().ConvertFromString(hex)!;

    // ---------- Painel (abas: Na sala / Provedores)

    void DesenharPainelAgentes()
    {
        int naSala = motor?.Sala is not null && memoriaAgentes is not null ? memoriaAgentes.ListarDaSala(motor.Sala.Id).Count : 0;
        AbrirIAs.Content = naSala > 0 ? $"Agentes ({naSala})" : "Agentes";
        AtualizarIAs.Visibility = vendoProvedores ? Visibility.Visible : Visibility.Collapsed;

        AbaAgentesSala.Background = CorHex(vendoProvedores ? "#e9e6dc" : "#b4e48b");
        AbaProvedores.Background = CorHex(vendoProvedores ? "#b4e48b" : "#e9e6dc");
        ListaIAs.Children.Clear();

        if (vendoProvedores) DesenharAbaProvedores();
        else DesenharAbaAgentesSala();
    }

    // Linha clicável do painel: nome, selo e um detalhe. As opções ficam na janela que ela abre.
    Button Cartao(string nome, string cor, string selo, string detalhe, Action acao)
    {
        var topo = new DockPanel();
        var badge = new Border
        {
            Background = CorHex(cor), BorderBrush = CorHex("#14232a"), BorderThickness = new(1),
            CornerRadius = new(4), Padding = new(6, 2, 6, 2), Margin = new(8, 0, 0, 0), VerticalAlignment = VerticalAlignment.Center,
            Child = new TextBlock { Text = selo, FontSize = 10 },
        };
        DockPanel.SetDock(badge, Dock.Right);
        topo.Children.Add(badge);
        topo.Children.Add(new TextBlock { Text = nome, FontSize = 13, VerticalAlignment = VerticalAlignment.Center, TextTrimming = TextTrimming.CharacterEllipsis });
        var corpo = new StackPanel { Children = { topo } };
        if (detalhe.Length > 0)
            corpo.Children.Add(new TextBlock { Text = detalhe, FontSize = 11, FontWeight = FontWeights.Normal, Foreground = CorHex("#56666c"), TextTrimming = TextTrimming.CharacterEllipsis, Margin = new(0, 2, 0, 0) });
        var cartao = new Button { Content = corpo, Background = Brushes.White, HorizontalContentAlignment = HorizontalAlignment.Stretch, Padding = new(10, 8, 10, 8), Margin = new(0, 0, 0, 8) };
        System.Windows.Automation.AutomationProperties.SetName(cartao, $"{nome}, {selo}");
        cartao.Click += (_, _) => acao();
        return cartao;
    }

    // Janela pequena de opções: escolher uma fecha a janela e só então executa.
    void Opcoes(string titulo, string texto, params (string Rotulo, string Cor, Action Acao)[] itens)
    {
        var pilha = new StackPanel { Margin = new(16) };
        var janela = new Window
        {
            Owner = this, Title = titulo, Width = 320, SizeToContent = SizeToContent.Height, ResizeMode = ResizeMode.NoResize,
            WindowStartupLocation = WindowStartupLocation.CenterOwner, Background = CorHex("#e9e6dc"), FontFamily = new FontFamily("Verdana"), FontSize = 12, Content = pilha, Resources = Resources,
        };
        if (texto.Length > 0) pilha.Children.Add(new TextBlock { Text = texto, TextWrapping = TextWrapping.Wrap, Margin = new(0, 0, 0, 10) });
        Action? escolhida = null;
        foreach (var (rotulo, cor, acao) in itens)
        {
            var b = new Button { Content = rotulo, Background = CorHex(cor), Margin = new(0, 0, 0, 6) };
            b.Click += (_, _) => { escolhida = acao; janela.Close(); };
            pilha.Children.Add(b);
        }
        janela.PreviewKeyDown += (_, e) => { if (e.Key == System.Windows.Input.Key.Escape) janela.Close(); };
        janela.ShowDialog();
        try { escolhida?.Invoke(); }
        catch (Exception e) { Avisar(e.Message); }
    }

    bool Confirmar(string titulo, string texto) =>
        MessageBox.Show(this, texto, titulo, MessageBoxButton.YesNo, MessageBoxImage.Question) == MessageBoxResult.Yes;

    void DesenharAbaAgentesSala()
    {
        if (motor?.Sala is not Sala sala || memoriaAgentes is null)
        {
            ListaIAs.Children.Add(new TextBlock { Text = "Entre em um quarto.", Foreground = CorHex("#56666c"), Margin = new(4) });
            return;
        }

        var agentes = memoriaAgentes.ListarDaSala(sala.Id);
        MostrarProjeto(sala.Id);
        MostrarResumoQuadro(sala);
        if (conversaAtivaCts is not null || decisaoAtiva is not null)
        {
            var parar = new Button { Content = "Parar agentes", Background = CorHex("#ffefac"), Margin = new(0, 0, 0, 8) };
            parar.Click += (_, _) => { CancelarTodosAgentes(); DesenharPainelAgentes(); Avisar("Agentes parados."); };
            ListaIAs.Children.Add(parar);
        }
        if (agentes.Count == 0)
        {
            ListaIAs.Children.Add(new TextBlock { Text = "Nenhum agente neste quarto.", Foreground = CorHex("#56666c"), Margin = new(4) });
            return;
        }

        foreach (var ag in agentes)
        {
            var ia = assinaturas.FirstOrDefault(a => a.Id == ag.Provedor);
            var (cor, selo) = agentesRodando.ContainsKey(ag.Id)
                ? ("#9ad4ff", "Trabalhando…")
                : ia?.Estado switch
                {
                    EstadoAssinatura.Pronto => ("#b4e48b", "Pronto"),
                    EstadoAssinatura.SemLogin => ("#ffefac", ia.Expirado ? "Expirada" : "Sem login"),
                    EstadoAssinatura.NaoInstalado => ("#d8dede", "Sem CLI"),
                    _ => ("#d8dede", "Verificando"),
                };
            string nome = string.IsNullOrWhiteSpace(ag.Cargo) ? $"{ag.Nome} (@{ag.Apelido})" : $"{ag.Nome} (@{ag.Apelido}) · {ag.Cargo.Trim()}";
            var alvo = ag;
            ListaIAs.Children.Add(Cartao(nome, cor, selo, DetalheAgente(ag), () => AbrirOpcoesAgente(alvo)));
        }
    }

    string DetalheAgente(AgenteSala ag) => $"{NomeProvedor(ag.Provedor)} · {(string.IsNullOrWhiteSpace(ag.Modelo) ? "modelo padrão" : ag.Modelo)}";

    void AbrirOpcoesAgente(AgenteSala ag)
    {
        if (memoriaAgentes is null) return;
        string texto = DetalheAgente(ag);
        if (ag.Provedor is "claude" or "codex" or "antigravity" && !string.IsNullOrEmpty(ag.SessaoId) && ag.TokensConversa > 0)
            texto += $"\nConversa {Math.Min(100, ag.PorcentoConversa())}% cheia";

        var itens = new List<(string, string, Action)>
        {
            ("Chamar no chat", "#b4e48b", () =>
            {
                Alternar(null);
                Fala.Text = $"@{ag.Apelido} ";
                Fala.CaretIndex = Fala.Text.Length;
                Fala.Focus();
            }),
            ("Memória", "#e9e6dc", () => AbrirDialogoMemoria(ag)),
            ("Editar", "#e9e6dc", () => AbrirDialogoAgente(ag)),
        };
        if (agentesRodando.ContainsKey(ag.Id))
            itens.Add(("Parar", "#ffefac", () => { if (agentesRodando.TryGetValue(ag.Id, out var cts)) cts.Cancel(); }));
        itens.Add(("Remover", "#ffd2d2", () =>
        {
            if (!Confirmar("Remover agente", $"Remover {ag.Nome} e toda a memória dele?")) return;
            if (agentesRodando.TryGetValue(ag.Id, out var cts)) cts.Cancel();
            decisaoAtiva?.Cancel();
            memoriaAgentes.ExcluirAgente(ag.Id);
            SincronizarAgentesNaSala();
            DesenharPainelAgentes();
        }));
        Opcoes(ag.Nome, texto, [.. itens]);
    }

    void DesenharAbaProvedores()
    {
        foreach (var ia in assinaturas)
        {
            var (cor, selo) = ia.Estado switch
            {
                EstadoAssinatura.Pronto => ("#b4e48b", "Pronto"),
                EstadoAssinatura.SemLogin => ("#ffefac", ia.Expirado ? "Expirada" : "Sem login"),
                _ => ("#d8dede", "Não instalado"),
            };
            var alvo = ia;
            string detalhe = string.Join(" · ", new[] { ia.Plano, ia.Conta }.Where(t => !string.IsNullOrWhiteSpace(t)));
            bool conectar = ia.Instalado && !ia.Conectado;
            var cartao = Cartao(ia.Nome, cor, selo, detalhe, async () =>
            {
                if (!conectar) { AbrirDialogoAgente(provedorInicial: alvo.Id); return; }
                string verbo = alvo.Id is "ollama" or "lmstudio" ? "Iniciar" : "Conectar";
                if (!Confirmar(verbo, $"{verbo} {alvo.Nome}?\n\nComando: {alvo.ComandoLogin}")) return;
                bool ok = await Assinaturas.AbrirLoginAsync(alvo);
                await AtualizarAssinaturasAsync();
                Avisar(ok ? $"{alvo.Nome} conectado." : $"{alvo.Nome} não conectou.");
            });
            cartao.ToolTip = string.Join('\n', new[] { ia.Resumo, ia.Origem, conectar ? "Clique para conectar" : "Clique para criar um agente" }.Where(t => !string.IsNullOrWhiteSpace(t)));
            ListaIAs.Children.Add(cartao);
        }
    }

    // ---------- Diálogo: Adicionar / Editar agente vinculado à sala

    void AbrirDialogoAgente(AgenteSala? editar = null, string? provedorInicial = null)
    {
        if (motor?.Sala is not Sala sala || memoriaAgentes is null)
        {
            Avisar("Entre em um quarto antes de adicionar um agente.");
            return;
        }

        if (assinaturas.Count == 0)
            assinaturas = [.. Assinaturas.DetectarTodas(arquivoCacheModelos: arquivoCacheModelos)];

        var dlg = new Window
        {
            Resources = Resources,
            Owner = this,
            Title = editar is null ? "Novo agente" : $"Editar {editar.Nome}",
            Width = 520,
            SizeToContent = SizeToContent.Height,
            ResizeMode = ResizeMode.NoResize,
            WindowStartupLocation = WindowStartupLocation.CenterOwner,
            Background = CorHex("#e9e6dc"),
            FontFamily = new FontFamily("Verdana"),
            FontSize = 12,
        };

        var pilha = new StackPanel { Margin = new(16) };
        TextBox Campo(string rotulo, string valor, bool multi = false, double altura = 64)
        {
            pilha.Children.Add(new TextBlock { Text = rotulo, FontWeight = FontWeights.Bold, Margin = new(0, 6, 0, 2) });
            var tb = new TextBox
            {
                Text = valor,
                Padding = new(6, 5, 6, 5),
                BorderBrush = CorHex("#14232a"),
                BorderThickness = new(2),
                AcceptsReturn = multi,
                TextWrapping = multi ? TextWrapping.Wrap : TextWrapping.NoWrap,
                VerticalScrollBarVisibility = multi ? ScrollBarVisibility.Auto : ScrollBarVisibility.Disabled,
            };
            if (multi) tb.Height = altura;
            pilha.Children.Add(tb);
            return tb;
        }

        var nomeBox = Campo("Nome", editar?.Nome ?? "");
        string visual = editar?.Figura ?? VisualPadrao;
        var novo = new Button { Content = "Pedir à IA", Padding = new(4), Margin = new(0, 5, 0, 5), HorizontalAlignment = HorizontalAlignment.Left };
        var exibir = MontarEditorVisual(pilha, visual, v => visual = v, novo);
        var apelidoBox = Campo("Apelido (@)", editar?.Apelido ?? "");
        bool apelidoEditadoManual = editar is not null;
        apelidoBox.GotFocus += (_, _) => apelidoEditadoManual = true;
        nomeBox.TextChanged += (_, _) =>
        {
            if (!apelidoEditadoManual) apelidoBox.Text = MemoriaAgente.NormalizarApelido(nomeBox.Text);
        };

        pilha.Children.Add(new TextBlock { Text = "Provedor", FontWeight = FontWeights.Bold, Margin = new(0, 8, 0, 2) });
        var provedorBox = new ComboBox { Padding = new(6, 5, 6, 5), BorderBrush = CorHex("#14232a"), BorderThickness = new(2) };
        foreach (var ia in assinaturas)
        {
            string status = ia.Estado switch
            {
                EstadoAssinatura.Pronto => "✓ Pronto",
                EstadoAssinatura.SemLogin => "Sem login",
                _ => "Não instalado",
            };
            provedorBox.Items.Add(new ComboBoxItem { Tag = ia.Id, Content = $"{ia.Nome}  [{status}]" });
        }
        string provEscolha = editar?.Provedor ?? provedorInicial ?? assinaturas.FirstOrDefault()?.Id ?? "claude";
        provedorBox.SelectedItem = provedorBox.Items.Cast<ComboBoxItem>().FirstOrDefault(i => (string)i.Tag == provEscolha) ?? provedorBox.Items.Cast<ComboBoxItem>().FirstOrDefault();
        pilha.Children.Add(provedorBox);

        pilha.Children.Add(new TextBlock { Text = "Modelo", FontWeight = FontWeights.Bold, TextWrapping = TextWrapping.Wrap, Margin = new(0, 8, 0, 2) });
        var linhaModelo = new DockPanel();
        var atualizarModBtn = new Button { Content = "↻", Padding = new(8, 4, 8, 4), FontSize = 11, Margin = new(6, 0, 0, 0), ToolTip = "Atualizar modelos" };
        System.Windows.Automation.AutomationProperties.SetName(atualizarModBtn, "Atualizar modelos");
        DockPanel.SetDock(atualizarModBtn, Dock.Right);
        var modeloBox = new ComboBox { IsEditable = true, Padding = new(6, 4, 6, 4), BorderBrush = CorHex("#14232a"), BorderThickness = new(2) };
        linhaModelo.Children.Add(atualizarModBtn);
        linhaModelo.Children.Add(modeloBox);
        pilha.Children.Add(linhaModelo);

        void PreencherModelos(bool manterTexto)
        {
            string? pid = (provedorBox.SelectedItem as ComboBoxItem)?.Tag as string;
            var ia = assinaturas.FirstOrDefault(a => a.Id == pid);
            string textoAntes = modeloBox.Text;
            modeloBox.Items.Clear();
            if (ia is not null)
                foreach (var m in ia.ModelosSugeridos) modeloBox.Items.Add(m);

            if (manterTexto) modeloBox.Text = textoAntes;
            else if (editar is not null && pid == editar.Provedor) modeloBox.Text = editar.Modelo;
            else modeloBox.Text = "";

            modeloBox.ToolTip = ia is { ModelosSugeridos.Count: > 0, OrigemModelos: not null }
                ? $"Vazio usa o padrão da CLI. Lista de: {ia.OrigemModelos}"
                : "Vazio usa o padrão da CLI.";
        }
        provedorBox.SelectionChanged += (_, _) => PreencherModelos(manterTexto: false);
        atualizarModBtn.Click += async (_, _) =>
        {
            string? pid = (provedorBox.SelectedItem as ComboBoxItem)?.Tag as string;
            var iaAtual = assinaturas.FirstOrDefault(a => a.Id == pid);
            if (iaAtual is null) return;
            atualizarModBtn.IsEnabled = false;
            atualizarModBtn.Content = "…";
            try
            {
                string? cache = arquivoCacheModelos;
                var atualizado = await Task.Run(() => Assinaturas.AtualizarModelosProvedor(iaAtual, arquivoCacheModelos: cache, forcarCatalogo: true));
                int idx = assinaturas.FindIndex(a => a.Id == atualizado.Id);
                if (idx >= 0) assinaturas[idx] = atualizado;
                PreencherModelos(manterTexto: true);
                DesenharPainelAgentes();
            }
            finally
            {
                atualizarModBtn.Content = "↻";
                atualizarModBtn.IsEnabled = true;
            }
        };
        PreencherModelos(manterTexto: false);

        string soulAtual = editar is not null ? memoriaAgentes.LerArquivo(editar.Id, "SOUL.md") : "";
        string instrAtual = editar is not null ? memoriaAgentes.LerArquivo(editar.Id, "INSTRUCTIONS.md") : "";

        pilha.Children.Add(new TextBlock { Text = "Cargo", FontWeight = FontWeights.Bold, Margin = new(0, 8, 0, 2), TextWrapping = TextWrapping.Wrap });
        var cargoBox = new ComboBox { IsEditable = true, Padding = new(6, 4, 6, 4), BorderBrush = CorHex("#14232a"), BorderThickness = new(2), Text = editar?.Cargo ?? "" };
        foreach (var c in new[] { "Gerente", "Coordenador", "Desenvolvedor", "Designer", "Pesquisador", "Revisor", "Redator" })
            cargoBox.Items.Add(c);
        pilha.Children.Add(cargoBox);

        var soulBox = Campo("Personalidade", soulAtual, multi: true, altura: 58);
        var instrBox = Campo("Instruções", instrAtual, multi: true, altura: 68);
        TextBox? memBox = editar is null ? Campo("Memória inicial", "", multi: true, altura: 52) : null;

        var acoes = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, Margin = new(0, 12, 0, 0) };
        var cancelar = new Button { Content = "Cancelar", Padding = new(12, 6, 12, 6), Margin = new(0, 0, 8, 0) };
        cancelar.Click += (_, _) => dlg.DialogResult = false;
        var salvar = new Button { Content = editar is null ? "Adicionar" : "Salvar", IsDefault = true, Background = CorHex("#b4e48b"), Padding = new(14, 6, 14, 6), FontWeight = FontWeights.Bold };
        using var vida = new CancellationTokenSource();
        dlg.Closed += (_, _) => vida.Cancel();
        async Task<bool> EscolherVisual()
        {
            var agente = new AgenteSala { Nome = nomeBox.Text.Trim(), Cargo = cargoBox.Text.Trim(), Modelo = modeloBox.Text.Trim(),
                Provedor = (provedorBox.SelectedItem as ComboBoxItem)?.Tag as string ?? "claude" };
            pilha.IsEnabled = salvar.IsEnabled = false;
            novo.Content = "Escolhendo…";
            try
            {
                var perfil = System.Text.Json.JsonSerializer.Serialize(new { agente.Nome, agente.Cargo, personalidade = soulBox.Text, instrucoes = instrBox.Text });
                string pedido = $"Crie seu próprio visual de acordo com seu perfil {perfil}. Escolha cada modelo e cor do catálogo. Retorne um objeto JSON com cinco chaves hd (rosto), hr (cabelo), ch (blusa), lg (calça), sh (calçado). Cada valor é um array [idModelo,idCor] de dois números inteiros.\n" + motor.Roupas.CatalogoVisual();
                var escolha = await ExecutorAgente.DecidirAsync(agente, pedido, vida.Token);
                if (vida.IsCancellationRequested) return false;
                exibir(motor.Roupas.ValidarVisual(escolha));
                return true;
            }
            catch (Exception e)
            {
                if (!vida.IsCancellationRequested) MessageBox.Show(dlg, $"Não foi possível escolher o visual. {ErroDecisao(e)} Tente de novo ou escolha manualmente.", "Visual do agente");
                return false;
            }
            finally { pilha.IsEnabled = salvar.IsEnabled = true; novo.Content = "Pedir à IA"; }
        }
        novo.Click += async (_, _) =>
        {
            if (MessageBox.Show(dlg, "A IA vai escolher o visual usando a sua cota. Continuar?", "Visual", MessageBoxButton.YesNo, MessageBoxImage.Question) == MessageBoxResult.Yes) await EscolherVisual();
        };
        salvar.Click += (_, _) =>
        {
            string nome = nomeBox.Text.Trim();
            if (nome.Length == 0) { MessageBox.Show(dlg, "Dê um nome ao agente.", "Faltou o nome"); return; }
            string pid = (provedorBox.SelectedItem as ComboBoxItem)?.Tag as string ?? "claude";
            string ap = memoriaAgentes.GerarApelidoUnico(sala.Id, apelidoBox.Text.Length > 0 ? apelidoBox.Text : nome, editar?.Id);
            var ag = editar ?? new AgenteSala { SalaId = sala.Id, SalaNome = sala.Nome };
            bool mudouProvedor = editar is not null && editar.Provedor != pid;
            ag.Nome = nome;
            ag.Apelido = ap;
            ag.SalaId = sala.Id;
            ag.SalaNome = sala.Nome;
            ag.Provedor = pid;
            ag.Modelo = modeloBox.Text.Trim();
            ag.Cargo = cargoBox.Text.Trim();
            ag.Figura = visual;
            if (mudouProvedor) ag.SessaoId = null;

            decisaoAtiva?.Cancel();
            memoriaAgentes.SalvarAgente(ag,
                soul: soulBox.Text.Length > 0 || editar is not null ? soulBox.Text : null,
                instrucoes: instrBox.Text,
                memoria: memBox?.Text);

            dlg.DialogResult = true;
            vendoProvedores = false;
            SincronizarAgentesNaSala();
            DesenharPainelAgentes();
            Avisar(editar is null ? $"{ag.Nome} entrou. Chame com @{ag.Apelido}." : $"{ag.Nome} atualizado.");
        };
        acoes.Children.Add(cancelar);
        acoes.Children.Add(salvar);
        var formulario = new DockPanel { MaxHeight = Math.Min(680, SystemParameters.WorkArea.Height - 60) };
        acoes.Margin = new(16, 8, 16, 12);
        DockPanel.SetDock(acoes, Dock.Bottom);
        formulario.Children.Add(acoes);
        formulario.Children.Add(new ScrollViewer { VerticalScrollBarVisibility = ScrollBarVisibility.Auto, HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled, Content = pilha });
        dlg.Content = formulario;
        dlg.Loaded += (_, _) => nomeBox.Focus();
        dlg.ShowDialog();
    }

    // ---------- Diálogo: Memória persistente estilo OpenBot

    void AbrirDialogoMemoria(AgenteSala ag)
    {
        if (memoriaAgentes is null) return;
        var dlg = new Window
        {
            Resources = Resources,
            Owner = this,
            Title = $"Memória de {ag.Nome}",
            Width = 600,
            Height = 560,
            WindowStartupLocation = WindowStartupLocation.CenterOwner,
            Background = CorHex("#e9e6dc"),
            FontFamily = new FontFamily("Verdana"),
            FontSize = 12,
        };

        var root = new DockPanel { Margin = new(14) };

        var topo = new DockPanel { Margin = new(0, 0, 0, 8) };
        var novaSessao = new Button { Content = "Nova conversa", Padding = new(10, 4, 10, 4) };
        novaSessao.Click += (_, _) =>
        {
            if (MessageBox.Show(dlg, "Começar uma conversa nova? A memória continua.", "Nova conversa", MessageBoxButton.YesNo, MessageBoxImage.Question) != MessageBoxResult.Yes) return;
            memoriaAgentes.LimparSessao(ag.Id);
            ag.SessaoId = null;
            Avisar($"Conversa nova com {ag.Nome}.");
        };
        DockPanel.SetDock(novaSessao, Dock.Right);
        topo.Children.Add(novaSessao);
        topo.Children.Add(new TextBlock { Text = $"{ag.Nome} (@{ag.Apelido})", FontWeight = FontWeights.Bold, FontSize = 14, VerticalAlignment = VerticalAlignment.Center });
        DockPanel.SetDock(topo, Dock.Top);
        root.Children.Add(topo);

        var tabs = new TabControl { BorderBrush = CorHex("#14232a"), BorderThickness = new(2) };

        // Aba 1: MEMORY.md
        var memEdit = new TextBox { Text = memoriaAgentes.LerArquivo(ag.Id, "MEMORY.md"), AcceptsReturn = true, TextWrapping = TextWrapping.Wrap, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Margin = new(8), Padding = new(6), BorderBrush = CorHex("#14232a"), BorderThickness = new(1) };
        tabs.Items.Add(new TabItem { Header = "Memória", Content = memEdit });

        // Aba 2: INSTRUCTIONS.md
        var instrEdit = new TextBox { Text = memoriaAgentes.LerArquivo(ag.Id, "INSTRUCTIONS.md"), AcceptsReturn = true, TextWrapping = TextWrapping.Wrap, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Margin = new(8), Padding = new(6), BorderBrush = CorHex("#14232a"), BorderThickness = new(1) };
        tabs.Items.Add(new TabItem { Header = "Instruções", Content = instrEdit });

        // Aba 3: SOUL.md
        var soulEdit = new TextBox { Text = memoriaAgentes.LerArquivo(ag.Id, "SOUL.md"), AcceptsReturn = true, TextWrapping = TextWrapping.Wrap, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Margin = new(8), Padding = new(6), BorderBrush = CorHex("#14232a"), BorderThickness = new(1) };
        tabs.Items.Add(new TabItem { Header = "Personalidade", Content = soulEdit });

        // Aba 4: Busca BM25 + Logs diários
        var histPanel = new DockPanel { Margin = new(8) };
        var buscaBar = new DockPanel { Margin = new(0, 0, 0, 8) };
        var buscaBox = new TextBox { Padding = new(6, 4, 6, 4), BorderBrush = CorHex("#14232a"), BorderThickness = new(1), ToolTip = "Buscar" };
        System.Windows.Automation.AutomationProperties.SetName(buscaBox, "Buscar na memória");
        var diasCombo = new ComboBox { Width = 140, Margin = new(6, 0, 0, 0) };
        foreach (var d in memoriaAgentes.ListarDiasHistorico(ag.Id)) diasCombo.Items.Add(d);
        DockPanel.SetDock(diasCombo, Dock.Right);
        buscaBar.Children.Add(diasCombo);
        buscaBar.Children.Add(buscaBox);
        DockPanel.SetDock(buscaBar, Dock.Top);
        histPanel.Children.Add(buscaBar);
        var histTexto = new TextBox { IsReadOnly = true, TextWrapping = TextWrapping.Wrap, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Padding = new(6), BorderBrush = CorHex("#14232a"), BorderThickness = new(1), Background = CorHex("#f7f6f1") };
        diasCombo.SelectionChanged += (_, _) =>
        {
            if (diasCombo.SelectedItem is string dia)
                histTexto.Text = memoriaAgentes.LerArquivo(ag.Id, $"memory/{dia}.md");
        };
        buscaBox.TextChanged += (_, _) =>
        {
            string q = buscaBox.Text.Trim();
            if (q.Length == 0)
            {
                if (diasCombo.SelectedItem is string dia) histTexto.Text = memoriaAgentes.LerArquivo(ag.Id, $"memory/{dia}.md");
                else histTexto.Text = "Nenhum log diário ainda.";
                return;
            }
            var achados = memoriaAgentes.BuscarMemorias(ag.Id, q, limite: 8);
            histTexto.Text = achados.Count == 0
                ? "Nenhum trecho encontrado."
                : string.Join("\n\n---\n\n", achados.Select(t => $"[{t.Arquivo}]\n{t.Texto}"));
        };
        if (diasCombo.Items.Count > 0) diasCombo.SelectedIndex = 0;
        else histTexto.Text = "Nenhum log diário ainda.";
        histPanel.Children.Add(histTexto);
        tabs.Items.Add(new TabItem { Header = "Histórico", Content = histPanel });

        var rodape = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, Margin = new(0, 10, 0, 0) };
        var fechar = new Button { Content = "Cancelar", Padding = new(12, 6, 12, 6), Margin = new(0, 0, 8, 0) };
        fechar.Click += (_, _) => dlg.Close();
        var salvarTudo = new Button { Content = "Salvar", Background = CorHex("#b4e48b"), Padding = new(14, 6, 14, 6), FontWeight = FontWeights.Bold };
        salvarTudo.Click += (_, _) =>
        {
            memoriaAgentes.SalvarArquivo(ag.Id, "MEMORY.md", memEdit.Text);
            memoriaAgentes.SalvarArquivo(ag.Id, "INSTRUCTIONS.md", instrEdit.Text);
            memoriaAgentes.SalvarArquivo(ag.Id, "SOUL.md", soulEdit.Text);
            DesenharPainelAgentes();
            Avisar($"Memória de {ag.Nome} salva.");
            dlg.Close();
        };
        rodape.Children.Add(fechar);
        rodape.Children.Add(salvarTudo);
        DockPanel.SetDock(rodape, Dock.Bottom);
        root.Children.Add(rodape);
        root.Children.Add(tabs);

        dlg.Content = root;
        dlg.ShowDialog();
    }

    // ---------- Conversa entre agentes na sala

    // Tudo o que se falou em público no quarto, para os agentes acompanharem o assunto. Sussurro não entra.
    readonly List<(string SalaId, string Fala, bool Passo, DateTime Em)> conversaDosAgentes = [];

    void FalarNaConversa(string salaId, string nome, string texto, Boneco? quem, bool meu = false)
    {
        BalaoLocal(nome, texto, quem, ehMeu: meu);
        Anotar(salaId, nome, texto);
    }

    // Recado de trabalho do agente: a pessoa vê no histórico e os colegas leem enquanto ele não termina.
    void MostrarPasso(string salaId, string nome, string texto, Boneco? quem)
    {
        // A linha de raciocínio: os três últimos passos, o atual embaixo.
        if (quem is not null) quem.Recado = string.Join('\n', (quem.Recado?.Split('\n') ?? []).TakeLast(2).Append("• " + Regex.Replace(texto, @"\s+", " ").Trim()));
        BalaoLocal(nome, texto, quem, "passo", ehMeu: false);
        Anotar(salaId, $"{nome} (trabalhando)", texto, passo: true);
    }

    void Anotar(string salaId, string nome, string texto, bool passo = false)
    {
        // Uma fala por linha: ninguém consegue imitar uma seção do prompt.
        texto = Regex.Replace(texto, @"\s+", " ").Trim();
        conversaDosAgentes.Add((salaId, $"{nome}: {(texto.Length > 600 ? texto[..600] + "…" : texto)}", passo, DateTime.Now));
        if (conversaDosAgentes.Count > 100) conversaDosAgentes.RemoveAt(0);
    }

    // Terminou: os passos ficam para quem receber a tarefa, só os do último trabalho dele. Se parou no meio, somem.
    internal static void ConcluirPassos(List<(string SalaId, string Fala, bool Passo, DateTime Em)> conversa, string salaId, string nome, bool terminou)
    {
        string fazendo = $"{nome} (trabalhando): ", feito = $"{nome} (como fez): ";
        bool Dele(string fala, string marca) => fala.StartsWith(marca, StringComparison.Ordinal);
        bool novos = conversa.Any(f => f.Passo && f.SalaId == salaId && Dele(f.Fala, fazendo));
        conversa.RemoveAll(f => f.Passo && f.SalaId == salaId && (novos && Dele(f.Fala, feito) || !terminou && Dele(f.Fala, fazendo)));
        for (int i = 0; i < conversa.Count; i++)
            if (conversa[i] is { Passo: true } p && p.SalaId == salaId && Dele(p.Fala, fazendo)) conversa[i] = p with { Fala = feito + p.Fala[fazendo.Length..] };
    }

    List<string> ConversaDaSala(string salaId)
    {
        var daSala = conversaDosAgentes.Where(f => f.SalaId == salaId && DateTime.Now - f.Em < TimeSpan.FromHours(4)).ToList();   // fala velha já é outro assunto
        // Um trabalho longo tem muitos passos: só os últimos entram, para não empurrar as falas para fora.
        var passos = daSala.Where(f => f.Passo).TakeLast(6).ToList();
        return [.. daSala.Where(f => !f.Passo || passos.Contains(f)).TakeLast(20).Select(f => f.Fala)];
    }

    /// <summary>Um agente responde a uma fala que já está no chat. "esperando" são os que chamaram e aguardam a resposta: não dá para chamá-los de volta.</summary>
    async Task<string?> ExecutarTurnoAgenteAsync(
        AgenteSala ag,
        string autor,
        string pedido,
        Boneco? autorBoneco,
        int[] orcamentoTurnos,
        HashSet<string> jaFalaram,
        List<string> esperando,
        CancellationToken ct,
        bool visitado = false)
    {
        if (motor?.Sala is null || memoriaAgentes is null || executorAgente is null) return null;
        if (ct.IsCancellationRequested) return null;

        for (int espera = 0; agentesRodando.ContainsKey(ag.Id) && espera < 300; espera++)
            await Task.Delay(100, ct);
        if (agentesRodando.ContainsKey(ag.Id) || ct.IsCancellationRequested) return null;

        bool pedidoDeColega = esperando.Count > 0;
        var boneco = motor.Bonecos.FirstOrDefault(b => b.Sessao == PrefixoAgenteLocal + ag.Id);
        var alvoPerto = autorBoneco ?? eu;
        if (boneco is not null) { boneco.AcaoPendente = null; boneco.Levantar(); boneco.Caminho.Clear(); }
        if (boneco is not null && !visitado) IrAoLado(boneco, alvoPerto);   // quem recebeu a visita espera no lugar
        if (boneco is not null) { boneco.Lema = "Pensando…"; boneco.Estado = "Pensando"; }

        var ctsTurno = CancellationTokenSource.CreateLinkedTokenSource(ct);
        agentesRodando[ag.Id] = ctsTurno;
        DesenharPainelAgentes();

        var colegas = memoriaAgentes.ListarDaSala(ag.SalaId);
        var blocosQuadroAplicados = new HashSet<string>(StringComparer.Ordinal);
        string? AplicarQuadro(string textoResposta)
        {
            if (quadroKanban is null) return null;
            var res = quadroKanban.AplicarBlocos(ag.SalaId, ag.Nome, textoResposta, colegas, blocosQuadroAplicados);
            if (res.Alterou)
            {
                string resumo = "Quadro: " + string.Join("; ", res.Resumos.Take(3));
                Dispatcher.Invoke(() => { if (!ctsTurno.IsCancellationRequested) MostrarPasso(ag.SalaId, ag.Nome, resumo, boneco); });
                return resumo;
            }
            return null;
        }
        async Task<string?> ChamarColegasAsync(string fala)
        {
            var chamados = MemoriaAgente.Mencionados(fala, colegas.Where(c => c.Id != ag.Id && !esperando.Contains(c.Id)));
            if (chamados.Count == 0 || orcamentoTurnos[0] < 0) return null;
            // Um colega só: vai até ele e fala lá. "Vem cá" ou vários de uma vez: eles é que vêm.
            var visita = chamados.Count == 1 && !MemoriaAgente.ChamaParaPerto(fala) ? motor?.Bonecos.FirstOrDefault(b => b.Sessao == PrefixoAgenteLocal + chamados[0].Id) : null;
            if (boneco is not null && visita is not null)
            {
                boneco.Recado = null;
                boneco.Estado = $"Indo até {visita.Nome}";
                IrAoLado(boneco, visita);
                for (int i = 0; i < 80 && (boneco.Caminho.Count > 0 || boneco.De is not null); i++) await Task.Delay(100, ctsTurno.Token);
                Encararem(boneco, visita);
                boneco.Estado = "Conversando";
            }
            FalarNaConversa(ag.SalaId, ag.Nome, fala, boneco);

            var respostas = new List<string>();
            foreach (var colega in chamados)
            {
                // Zero avisa uma vez; abaixo de zero ninguém mais é chamado.
                if (orcamentoTurnos[0]-- <= 0) { respostas.Add("[Limite de trocas] Ninguém mais pode responder agora. Feche sozinho, sem @."); break; }
                await Task.Delay(900, ctsTurno.Token);
                var antes = DateTime.Now;
                string? r = await ExecutarTurnoAgenteAsync(colega, ag.Nome, fala, boneco, orcamentoTurnos, jaFalaram, [.. esperando, ag.Id], ctsTurno.Token, visitado: visita is not null);
                // Quem chamou recebe também o caminho, para conferir sem refazer.
                string marca = $"{colega.Nome} (como fez): ";
                var caminho = conversaDosAgentes.Where(f => f.Passo && f.Em >= antes && f.SalaId == ag.SalaId && f.Fala.StartsWith(marca, StringComparison.Ordinal)).TakeLast(6).Select(f => $"- {f.Fala[marca.Length..]}").ToList();
                bool colegaAtualizouQuadro = conversaDosAgentes.Any(f => f.Passo && f.Em >= antes && f.SalaId == ag.SalaId && (f.Fala.StartsWith($"{colega.Nome} (trabalhando): Quadro:", StringComparison.Ordinal) || f.Fala.StartsWith($"{colega.Nome} (como fez): Quadro:", StringComparison.Ordinal)));
                string blocoQuadroAtualizado = colegaAtualizouQuadro && quadroKanban is not null
                    ? $"\n{quadroKanban.FormatarParaPrompt(ag.SalaId, ag, SalaTemQuadro(motor?.Sala))}"
                    : "";
                respostas.Add(string.IsNullOrWhiteSpace(r) ? $"[{colega.Nome} não respondeu]" : $"[{colega.Nome} disse]\n{r}{(caminho.Count == 0 ? "" : $"\n[Como {colega.Nome} fez, só para leitura]\n{string.Join('\n', caminho)}")}{blocoQuadroAtualizado}");
            }
            // O colega pode ter mexido no quarto: quem chamou precisa ver como ficou, e não a foto de antes.
            if (await FotografarAsync(ag, ctsTurno.Token)) respostas.Add($"[Foto atualizada em {ArquivoFoto(ag)}. Se um colega mexeu no quarto, abra e confira.]");
            return string.Join("\n\n", respostas);
        }

        bool terminou = false;
        try
        {
            var conversa = ConversaDaSala(ag.SalaId);
            if (conversa.Count > 0 && conversa[^1].StartsWith($"{autor}: ", StringComparison.Ordinal)) conversa.RemoveAt(conversa.Count - 1);   // é o próprio pedido
            string? acao = null;
            string resposta = await executorAgente.ExecutarAsync(ag, eu.Nome, autor, pedido, a => acao = a, passo =>
            {
                if (boneco is null) return;
                string estado = passo.Contains("Mexendo no quarto", StringComparison.OrdinalIgnoreCase)
                    ? "Mexendo no quarto"
                    : "Escrevendo";
                Dispatcher.Invoke(() => boneco.Estado = estado);
            }, ctsTurno.Token, bloco => ConstruirNoQuartoAsync(ag, bloco, ctsTurno.Token), colegas, ChamarColegasAsync, pedidoDeColega, conversa,
            passo => Dispatcher.Invoke(() => { if (!ctsTurno.IsCancellationRequested) MostrarPasso(ag.SalaId, ag.Nome, passo, boneco); }),
            lerQuadro: () => quadroKanban?.FormatarParaPrompt(ag.SalaId, ag, SalaTemQuadro(motor?.Sala)) ?? "",
            aoQuadro: AplicarQuadro);

            ctsTurno.Token.ThrowIfCancellationRequested();
            terminou = true;
            jaFalaram.Add(ag.Id);
            if (boneco is not null) Encararem(boneco, alvoPerto);
            if (resposta.Length > 0) FalarNaConversa(ag.SalaId, ag.Nome, resposta, boneco);
            if (boneco is not null)
            {
                boneco.AcaoPendente = acao;
            }
            return resposta;
        }
        catch (OperationCanceledException)
        {
            return null;
        }
        catch (Exception e)
        {
            if (!ctsTurno.IsCancellationRequested) Avisar($"{ag.Nome} não respondeu. {e.Message}");
            return null;
        }
        finally
        {
            if (agentesRodando.GetValueOrDefault(ag.Id) == ctsTurno) agentesRodando.Remove(ag.Id);
            ConcluirPassos(conversaDosAgentes, ag.SalaId, ag.Nome, terminou);
            ctsTurno.Dispose();
            if (boneco is not null && !agentesRodando.ContainsKey(ag.Id))
            {
                boneco.Estado = boneco.Recado = null;
                string prov = NomeProvedor(ag.Provedor);
                string baseLema = string.IsNullOrWhiteSpace(ag.Modelo) ? prov : $"{prov} · {ag.Modelo}";
                boneco.Lema = string.IsNullOrWhiteSpace(ag.Cargo) ? baseLema : $"{ag.Cargo.Trim()} · {baseLema}";
            }
            DesenharPainelAgentes();
        }
    }

    // ---------- Execução via chat (@nome / :parar)

    async Task<bool> TentarChamarAgenteDaSalaAsync(string texto)
    {
        if (motor?.Sala is not Sala sala || memoriaAgentes is null || executorAgente is null) return false;

        if (string.Equals(texto.Trim(), ":parar", StringComparison.OrdinalIgnoreCase))
        {
            Fala.Clear();
            CancelarTodosAgentes();
            DesenharPainelAgentes();
            Avisar("Agentes parados.");
            return true;
        }

        if (string.Equals(texto.Trim(), ":quadro", StringComparison.OrdinalIgnoreCase))
        {
            Fala.Clear();
            if (SalaTemQuadro(sala) || quadroKanban?.TemConteudo(sala.Id) == true) AbrirQuadro();
            else Avisar("Coloque um Quadro de Recados do catálogo na sala para usar o Kanban dos agentes.");
            return true;
        }

        if (string.Equals(texto.Trim(), ":novo", StringComparison.OrdinalIgnoreCase))
        {
            if (conversaAtivaCts is not null || decisaoAtiva is not null || agentesRodando.Count > 0) { Avisar("Aguarde a tarefa atual ou use :parar."); return true; }
            Fala.Clear();
            foreach (var ag in memoriaAgentes.ListarDaSala(sala.Id)) memoriaAgentes.LimparSessao(ag.Id);
            conversaDosAgentes.RemoveAll(f => f.SalaId == sala.Id);
            Mensagens.Document.Blocks.Clear();
            DesenharPainelAgentes();
            Avisar("Conversa nova. A memória continua.");
            return true;
        }

        if (projetoAtivo is not null && texto.StartsWith('@'))
        {
            Avisar("Projeto em andamento. Use :parar antes de iniciar outra tarefa.");
            return true;
        }
        var chamados = MemoriaAgente.Chamados(texto, memoriaAgentes.ListarDaSala(sala.Id));
        if (ProjetoEquipe.EhPedido(texto))
        {
            await IniciarProjetoAsync(sala.Id, texto, chamados);
            return true;
        }
        if (chamados.Count == 0) return false;

        bool ehTodos = Regex.IsMatch(texto, @"^\s*@todos\b", RegexOptions.IgnoreCase);
        string pedido = Regex.Replace(texto, @"^\s*@[\p{L}\p{N}_-]+[\s,]*", "").Trim();
        Fala.Clear();
        if (ehTodos) chamados = [.. chamados.OrderByDescending(memoriaAgentes.EhGerente)];   // quem coordena divide antes de os outros começarem
        if (ehTodos && pedido.Length == 0)
        {
            Avisar("Escreva uma mensagem depois de @todos.");
            return true;
        }
        if (!ehTodos)
        {
            var ag = chamados[0];
            if (chamados.Count == 1 && pedido.ToLowerInvariant() is "decidir" or "organizar memória" or "organizar memoria")
            {
                await ExecutarPedidoAvulsoAsync(ag, !pedido.Equals("decidir", StringComparison.OrdinalIgnoreCase));
                return true;
            }
            if (pedido.Length == 0 || pedido.Equals("memoria", StringComparison.OrdinalIgnoreCase) || pedido.Equals("memória", StringComparison.OrdinalIgnoreCase))
            {
                AbrirDialogoMemoria(ag);
                return true;
            }
            if (pedido.Equals("limpar", StringComparison.OrdinalIgnoreCase))
            {
                memoriaAgentes.LimparSessao(ag.Id);
                ag.SessaoId = null;
                Avisar($"Sessão de {ag.Nome} reiniciada (memória mantida).");
                return true;
            }
            if (Regex.Match(pedido, @"^lembrar\s+(.+)$", RegexOptions.IgnoreCase) is { Success: true } memCmd)
            {
                bool novo = memoriaAgentes.AdicionarMemoriaLonga(ag.Id, memCmd.Groups[1].Value);
                DesenharPainelAgentes();
                Avisar(novo ? $"Memória de {ag.Nome} atualizada." : "Essa informação já estava salva.");
                return true;
            }
        }

        if (chamados.FirstOrDefault(a => agentesRodando.ContainsKey(a.Id)) is AgenteSala ocupado)
        {
            Fala.Text = texto;
            Avisar($"{ocupado.Nome} ainda está trabalhando. Aguarde ou use :parar.");
            return true;
        }

        InterromperIniciativa();
        foreach (var ag in chamados) ordens[ag.Id] = texto;
        FalarNaConversa(sala.Id, eu.Nome, texto, eu, meu: true);

        var cts = new CancellationTokenSource();
        conversaAtivaCts = cts;
        int[] orcamento = [MaxTurnosEntreAgentes];
        try
        {
            // Um por vez: o segundo já lê o que o primeiro disse. Quem um colega chamou no caminho já respondeu.
            var jaFalaram = new HashSet<string>();
            foreach (var chamado in chamados)
                if (!jaFalaram.Contains(chamado.Id)) await ExecutarTurnoAgenteAsync(chamado, eu.Nome, texto, eu, orcamento, jaFalaram, [], cts.Token);
        }
        catch (OperationCanceledException) { }
        finally
        {
            if (ReferenceEquals(conversaAtivaCts, cts)) conversaAtivaCts = null;
            cts.Dispose();
            DesenharPainelAgentes();
        }
        return true;
    }
}
