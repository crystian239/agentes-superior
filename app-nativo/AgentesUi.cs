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
    ControladorConsumo? controladorConsumo;
    string? arquivoCacheModelos;
    List<AssinaturaIA> assinaturas = [];
    readonly Dictionary<string, CancellationTokenSource> agentesRodando = [];
    readonly List<CancellationTokenSource> andamento = [];   // o que está em andamento; várias correm juntas, com agentes diferentes
    bool EmConversa => andamento.Count > 0;
    bool detectandoAssinaturas;
    bool vendoProvedores;

    void LigarAgentes()
    {
        relogioBaloes.Tick += (_, _) => { if (motor?.Sala is null) return; if (WindowState != WindowState.Minimized) { AnimarAgentes(motor); PassearSoltos(motor); } ContarAgentesAoSite(); };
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
        vidaAgentes = new(Path.Combine(pastaProjeto, "cache", "agentes", "vida.json"));
        controladorConsumo = new(Path.Combine(pastaProjeto, "cache", "agentes", "consumo.json"));
        arquivoLugares = Path.Combine(pastaProjeto, "cache", "agentes-lugares.json");
        ondeParou = LerLugares(arquivoLugares);
        executorAgente = new(memoriaAgentes) { Consumo = controladorConsumo };
        arquivoCacheModelos = Path.Combine(pastaProjeto, "cache", "modelos-catalogo.json");
        InicializarQuadro(pastaProjeto);
        InicializarPlanos(pastaProjeto);
        InicializarEventosSala(pastaProjeto);
        _ = AtualizarAssinaturasAsync();
    }

    // Trocar de quarto não interrompe o que foi pedido em particular.
    void CancelarTodosAgentes(bool trocandoDeQuarto = false, bool saindo = false)
    {
        InterromperIniciativa(pararTodos: true);
        filaBaloes.Clear();
        if (!trocandoDeQuarto) salasLivres.Clear();
        if (trocandoDeQuarto || saindo)
        {
            foreach (var c in andamento) paradasPorSaida.Add(c.Token);   // a tarefa fica em "Fazendo" e continua na volta
            salaRetomada = "";
        }
        foreach (var c in andamento.ToList()) c.Cancel();
        andamento.Clear();
        foreach (var (id, cts) in agentesRodando.ToList())
        {
            if (trocandoDeQuarto && emPv.Contains(id)) continue;
            cts.Cancel();
            agentesRodando.Remove(id);
        }
    }

    bool EhComandoAgenteDaSala(string texto)
    {
        return memoriaAgentes is not null && motor?.Sala is not null && MemoriaAgente.Chamados(Forcada(texto) ?? texto, memoriaAgentes.ListarDaSala(motor.Sala.Id)).Count > 0;
    }

    // ---------- Avatares dos agentes na sala

    // Onde cada agente estava por último, gravado em disco: ao sair do quarto ou fechar o programa, continua lá.
    internal sealed record LugarAgente(string Sala, int X, int Y, int Dir);
    Dictionary<string, LugarAgente> ondeParou = [];
    string? arquivoLugares;

    internal static Dictionary<string, LugarAgente> LerLugares(string arquivo)
    {
        try { return System.Text.Json.JsonSerializer.Deserialize<Dictionary<string, LugarAgente>>(File.ReadAllText(arquivo)) ?? []; }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or System.Text.Json.JsonException) { return []; }
    }

    void LembrarLugares()
    {
        if (motor?.Sala is not Sala sala) return;
        bool mudou = false;
        foreach (var b in motor.Bonecos)
        {
            if (b.Sessao?.StartsWith(PrefixoAgenteLocal, StringComparison.Ordinal) != true) continue;
            var lugar = new LugarAgente(sala.Id, b.Casa.X, b.Casa.Y, b.Dir);
            if (ondeParou.GetValueOrDefault(b.Sessao) == lugar) continue;
            ondeParou[b.Sessao] = lugar;
            mudou = true;
        }
        if (!mudou || arquivoLugares is null) return;
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(arquivoLugares)!);
            File.WriteAllText(arquivoLugares, System.Text.Json.JsonSerializer.Serialize(ondeParou));
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }   // posição não vale um aviso
    }

    // Provedor e modelo ficam nas opções do agente.
    string LemaDoAgente(AgenteSala ag) => string.IsNullOrWhiteSpace(ag.Cargo) ? NomeProvedor(ag.Provedor) : ag.Cargo.Trim();

    void SincronizarAgentesNaSala()
    {
        if (motor?.Sala is not Sala sala || memoriaAgentes is null) return;
        LembrarLugares();
        var daSala = memoriaAgentes.ListarDaSala(sala.Id);
        var idsValidos = daSala.Select(a => PrefixoAgenteLocal + a.Id).ToHashSet(StringComparer.Ordinal);

        motor.Bonecos.RemoveAll(b =>
            b.Sessao is not null &&
            b.Sessao.StartsWith(PrefixoAgenteLocal, StringComparison.Ordinal) &&
            !idsValidos.Contains(b.Sessao));

        foreach (var ag in daSala)
        {
            string sessao = PrefixoAgenteLocal + ag.Id;
            string lema = LemaDoAgente(ag);
            var existente = motor.Bonecos.FirstOrDefault(b => b.Sessao == sessao);
            if (existente is not null)
            {
                existente.Nome = ag.Nome;
                existente.Figura = ag.Figura;
                if (!agentesRodando.ContainsKey(ag.Id)) existente.Lema = lema;
                continue;
            }

            bool volta = ondeParou.TryGetValue(sessao, out var antes) && antes.Sala == sala.Id && sala.Apoio(antes.X, antes.Y) is not null && !motor.Ocupada(antes.X, antes.Y);
            var vaga = volta ? (antes!.X, antes.Y) : ProcurarLugarLivre(sala.Porta.X + 2, sala.Porta.Y + 1) ?? sala.Porta;
            var boneco = new Boneco(ag.Nome, ag.Figura, vaga, volta ? antes!.Dir : 2)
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
            _ => Apis.De(id)?.Nome ?? id,
        };

    static Brush CorHex(string hex) => (Brush)new BrushConverter().ConvertFromString(hex)!;

    // ---------- Painel (abas: Na sala / Provedores)

    void DesenharPainelAgentes()
    {
        AgentesMudaram();
        int naSala = motor?.Sala is not null && memoriaAgentes is not null ? memoriaAgentes.ListarDaSala(motor.Sala.Id).Count : 0;
        IconeBarra.Por(AbrirIAs, "Agentes", naSala);
        AtualizarIAs.Visibility = vendoProvedores ? Visibility.Visible : Visibility.Collapsed;

        AbaAgentesSala.Background = CorHex(vendoProvedores ? "#e9e6dc" : "#b4e48b");
        AbaProvedores.Background = CorHex(vendoProvedores ? "#b4e48b" : "#e9e6dc");
        ListaIAs.Children.Clear();

        if (vendoProvedores) DesenharAbaProvedores();
        else { DesenharAbaAgentesSala(); ListarAgentesDeFora(); }
    }

    // Os de outras pessoas, que a ponte traz do site: só dá para ver.
    void ListarAgentesDeFora()
    {
        var deFora = motor?.Bonecos.Where(b => b.Lema == "Agente de IA" && b.Sessao is not null && !Local(b)).ToList() ?? [];
        if (deFora.Count == 0) return;
        ListaIAs.Children.Add(new TextBlock { Text = "Agentes dos outros", FontWeight = FontWeights.Bold, Margin = new(0, 8, 0, 6) });
        foreach (var b in deFora)
        {
            bool fora = b.Nome.EndsWith("(off)", StringComparison.Ordinal);
            ListaIAs.Children.Add(Cartao(b.Nome, fora ? "#c8c8c8" : "#b4e48b", fora ? "off" : "online", "", () => { if (motor.Bonecos.Contains(b)) MostrarPerfil(b); }));
        }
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
        if (selo.Length > 0) topo.Children.Add(badge);
        topo.Children.Add(new TextBlock { Text = nome, FontSize = 13, VerticalAlignment = VerticalAlignment.Center, TextTrimming = TextTrimming.CharacterEllipsis });
        var corpo = new StackPanel { Children = { topo } };
        if (detalhe.Length > 0)
            corpo.Children.Add(new TextBlock { Text = detalhe, FontSize = 11, FontWeight = FontWeights.Normal, Foreground = CorHex("#56666c"), TextTrimming = TextTrimming.CharacterEllipsis, Margin = new(0, 2, 0, 0) });
        var cartao = new Button { Content = corpo, Background = Brushes.White, HorizontalContentAlignment = HorizontalAlignment.Stretch, Padding = new(10, 8, 10, 8), Margin = new(0, 0, 0, 8) };
        System.Windows.Automation.AutomationProperties.SetName(cartao, selo.Length > 0 ? $"{nome}, {selo}" : nome);
        cartao.Click += (_, _) => acao();
        return cartao;
    }

    static string SemMarcas(string diario) =>
        Regex.Replace(Regex.Replace(diario, @"^#{1,3} (\d{2}:\d{2}) — ", "$1, ", RegexOptions.Multiline), @"\*\*|^# .*\r?\n\s*", "", RegexOptions.Multiline);

    // Janela pequena de opções: escolher uma fecha a janela e só então executa.
    void Opcoes(string titulo, string texto, params (string Rotulo, string Cor, Action Acao)[] itens)
    {
        var pilha = new StackPanel { Margin = new(16) };
        var janela = new Window
        {
            Owner = this, Title = titulo, Width = 320, SizeToContent = SizeToContent.Height, ResizeMode = ResizeMode.NoResize,
            WindowStartupLocation = WindowStartupLocation.CenterOwner, Background = CorHex("#e9e6dc"), FontFamily = new FontFamily("Verdana"), FontSize = 12, Content = pilha,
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
        Dialogo.Show(this, texto, titulo, MessageBoxButton.YesNo, MessageBoxImage.Question) == MessageBoxResult.Yes;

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
        MostrarPlanoPendente(sala.Id);
        if (controladorConsumo is not null)
        {
            long tokHoje = controladorConsumo.TokensHoje();
            long lim = controladorConsumo.LimiteLiberdade;
            string detalheConsumo = lim > 0 ? $"{tokHoje:N0} / {lim:N0} tokens (teto Liberdade)" : $"{tokHoje:N0} tokens, {controladorConsumo.ChamadasHoje()} chamada(s)";
            ListaIAs.Children.Add(Cartao("Consumo hoje", lim > 0 && tokHoje >= lim ? "#ffd2d2" : "#e9e6dc", lim > 0 ? "Teto" : "", detalheConsumo, () => AbrirDialogoConsumo(sala.Id)));
        }
        if (EmConversa || decisaoAtiva is not null)
        {
            var parar = new Button { Content = "Parar agentes", Background = CorHex("#ffefac"), Margin = new(0, 0, 0, 8) };
            parar.Click += (_, _) => { agendaVigia.PausarPorParada(); CancelarTodosAgentes(); DesenharPainelAgentes(); Avisar("Agentes parados."); };
            ListaIAs.Children.Add(parar);
        }
        if (agentes.Count == 0)
        {
            if (!OcupadoComAgentes && decisaoAtiva is null)
            {
                var presetBtn = new Button { Content = "Montar equipe pronta", Background = CorHex("#dff2f8"), Margin = new(0, 0, 0, 8), ToolTip = "Cria gerente e especialistas pré-configurados em 1 clique." };
                presetBtn.Click += (_, _) => AbrirDialogoPresetEquipe(sala);
                ListaIAs.Children.Add(presetBtn);
            }
            ListaIAs.Children.Add(new TextBlock { Text = "Nenhum agente neste quarto.", Foreground = CorHex("#56666c"), Margin = new(4) });
            return;
        }

        bool livre = salasLivres.ContainsKey(sala.Id);
        bool temMissao = (quadroKanban?.Carregar(sala.Id).MissaoSala ?? "").Length > 0;
        string detalheEquipe = $"{(livre ? "Liberdade ligada" : "Liberdade desligada")}{(temMissao ? ", missão definida" : "")}";
        ListaIAs.Children.Add(Cartao("Equipe e reunião", livre ? "#e1f7cd" : temMissao ? "#dff2f8" : "#e9e6dc", livre ? "Livre" : "", detalheEquipe, () => AbrirOpcoesEquipe(sala)));

        foreach (var ag in agentes)
        {
            var ia = assinaturas.FirstOrDefault(a => a.Id == ag.Provedor);
            int esperando = NaFila(ag.Id);
            var (cor, selo) = agentesRodando.ContainsKey(ag.Id)
                ? ("#9ad4ff", esperando > 0 ? $"Trabalhando, {esperando} na fila" : "Trabalhando…")
                : esperando > 0 ? ("#ffefac", $"{esperando} na fila")
                : ia?.Estado switch
                {
                    EstadoAssinatura.Pronto => ("#b4e48b", ""),   // o normal não precisa de selo
                    EstadoAssinatura.SemLogin => ("#ffefac", ia.Expirado ? "Expirada" : "Sem login"),
                    EstadoAssinatura.NaoInstalado => ("#d8dede", "Sem CLI"),
                    _ => ("#d8dede", "Verificando"),
                };
            var alvo = ag;
            ListaIAs.Children.Add(Cartao(ag.Nome, cor, selo, $"@{ag.Apelido}, {LemaDoAgente(ag)}", () => AbrirOpcoesAgente(alvo)));
        }
    }

    void AbrirOpcoesEquipe(Sala sala)
    {
        bool livre = salasLivres.ContainsKey(sala.Id);
        string missao = quadroKanban?.Carregar(sala.Id).MissaoSala ?? "";
        var itens = new List<(string, string, Action)>();
        if (!OcupadoComAgentes && decisaoAtiva is null)
            itens.Add(("Times de IA e reunião", "#b4e48b", () => AbrirDialogoReuniao()));
        itens.Add((livre ? "Liberdade: ligada (desligar)" : "Liberdade: desligada (ligar)", livre ? "#e1f7cd" : "#e9e6dc", () => AlternarLiberdade(sala.Id)));
        itens.Add((missao.Length == 0 ? "Definir missão da sala" : "Editar missão da sala", missao.Length == 0 ? "#e9e6dc" : "#dff2f8", () => AbrirDialogoMissaoSala(sala.Id)));
        if (!OcupadoComAgentes && decisaoAtiva is null)
            itens.Add(("Montar equipe pronta", "#dff2f8", () => AbrirDialogoPresetEquipe(sala)));
        string resumo = missao.Length == 0 ? "Gerencie equipe, reunião, modo livre e missão da sala." : $"Missão atual: {missao}";
        Opcoes("Equipe e reunião", resumo, [.. itens]);
    }

    string DetalheAgente(AgenteSala ag)
    {
        string nivel = ExecutorAgente.AceitaRaciocinio(ag.Provedor) && ag.Raciocinio.Length > 0 &&
            ExecutorAgente.Raciocinios.FirstOrDefault(r => r.Valor == ag.Raciocinio).Nome is string nome ? $", raciocínio {nome.ToLowerInvariant()}" : "";
        return $"{NomeProvedor(ag.Provedor)}, {(string.IsNullOrWhiteSpace(ag.Modelo) ? "modelo padrão" : ag.Modelo)}{nivel}";
    }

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
            ("Gerar falas do dia a dia", "#e9e6dc", () => _ = GerarBancoFalasAsync(ag)),
            ("Editar", "#e9e6dc", () => AbrirDialogoAgente(ag)),
        };
        if (agentesRodando.ContainsKey(ag.Id))
            itens.Add(("Parar", "#ffefac", () => PararAgente(ag)));
        if (fila.FirstOrDefault(p => p.Quem.Any(a => a.Id == ag.Id)) is Pendente espera)
            itens.Add(("Mandar agora", "#ffefac", () => _ = ForcarAsync(espera)));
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
        // Agrupados pela situação: o título diz o que o selo repetiria em cada cartão, e os não instalados ficam recolhidos.
        static int Grupo(AssinaturaIA a) => a.Estado switch { EstadoAssinatura.Pronto => 0, EstadoAssinatura.SemLogin => 1, _ => 2 };
        var fora = new StackPanel { Margin = new(0, 8, 0, 0) };
        int grupo = -1;
        foreach (var ia in assinaturas.OrderBy(Grupo))
        {
            if (Grupo(ia) != grupo && Grupo(ia) < 2)
                ListaIAs.Children.Add(new TextBlock { Text = Grupo(ia) == 0 ? "Prontos" : "Falta entrar", FontWeight = FontWeights.Bold, Margin = new(2, 0, 0, 6) });
            grupo = Grupo(ia);
            var (cor, selo) = ia.Expirado && grupo == 1 ? ("#ffefac", "Expirada") : ("", "");
            var alvo = ia;
            string detalhe = string.Join(", ", new[] { ia.Plano, ia.Conta }.Where(t => !string.IsNullOrWhiteSpace(t)));
            bool conectar = ia.Instalado && !ia.Conectado;
            var cartao = Cartao(ia.Nome, cor.Length > 0 ? cor : "#d8dede", selo, detalhe, async () =>
            {
                if (Apis.De(alvo.Id) is ProvedorApi api) { OpcoesApi(api); return; }
                if (!conectar) { AbrirDialogoAgente(provedorInicial: alvo.Id); return; }
                string verbo = alvo.Id is "ollama" or "lmstudio" ? "Iniciar" : "Conectar";
                if (!Confirmar(verbo, $"{verbo} {alvo.Nome}?\n\nComando: {alvo.ComandoLogin}")) return;
                bool ok = await Assinaturas.AbrirLoginAsync(alvo);
                await AtualizarAssinaturasAsync();
                Avisar(ok ? $"{alvo.Nome} conectado." : $"{alvo.Nome} não conectou.");
            });
            cartao.ToolTip = string.Join('\n', new[] { ia.Resumo, ia.Origem, conectar ? "Clique para conectar" : Apis.De(ia.Id) is not null ? "Clique para ver as opções" : "Clique para criar um agente" }.Where(t => !string.IsNullOrWhiteSpace(t)));
            (grupo == 2 ? fora : ListaIAs).Children.Add(cartao);
        }
        var porApi = new Button { Content = "Adicionar provedor por API", Background = CorHex("#b4e48b"), Margin = new(0, 4, 0, 8), ToolTip = "OpenRouter, OpenCode, OpenAI, Gemini e outros" };
        porApi.Click += (_, _) => EscolherProvedorApi();
        ListaIAs.Children.Add(porApi);
        if (fora.Children.Count > 0)
            ListaIAs.Children.Add(new Expander { Header = $"Não instalados ({fora.Children.Count})", Content = fora, Margin = new(0, 4, 0, 0) });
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
            System.Windows.Automation.AutomationProperties.SetName(tb, rotulo);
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
        var provedorBox = Paleta.Fichas("Provedor");
        string provEscolha = editar?.Provedor ?? provedorInicial ?? assinaturas.FirstOrDefault()?.Id ?? "claude";
        foreach (var ia in assinaturas)
        {
            bool instalado = ia.Estado is EstadoAssinatura.Pronto or EstadoAssinatura.SemLogin;
            if (!instalado && ia.Id != provEscolha) continue;
            string aviso = ia.Estado == EstadoAssinatura.Pronto ? "" : instalado ? " (sem login)" : " (não instalado)";
            provedorBox.Items.Add(new ListBoxItem { Tag = ia.Id, Content = ia.Nome + aviso });
        }
        provedorBox.SelectedItem = provedorBox.Items.Cast<ListBoxItem>().FirstOrDefault(i => (string)i.Tag == provEscolha) ?? provedorBox.Items.Cast<ListBoxItem>().FirstOrDefault();
        pilha.Children.Add(provedorBox);

        pilha.Children.Add(new TextBlock { Text = "Modelo", FontWeight = FontWeights.Bold, TextWrapping = TextWrapping.Wrap, Margin = new(0, 8, 0, 2) });
        var linhaModelo = new DockPanel();
        var atualizarModBtn = new Button { Content = Icone.Novo("Atualizar"), Padding = new(8, 4, 8, 4), FontSize = 11, Margin = new(6, 0, 0, 0), ToolTip = "Atualizar modelos" };
        System.Windows.Automation.AutomationProperties.SetName(atualizarModBtn, "Atualizar modelos");
        DockPanel.SetDock(atualizarModBtn, Dock.Right);
        var addReservaBtn = new Button { Content = "+ Reserva", Padding = new(7, 4, 7, 4), FontSize = 11, Margin = new(6, 0, 0, 0), ToolTip = "Adiciona o modelo atual à lista de fallback" };
        DockPanel.SetDock(addReservaBtn, Dock.Right);
        var usarRapidoBtn = new Button { Content = "+ Rápido", Padding = new(7, 4, 7, 4), FontSize = 11, Margin = new(6, 0, 0, 0), ToolTip = "Define o modelo atual como modelo rápido" };
        DockPanel.SetDock(usarRapidoBtn, Dock.Right);
        var modeloBox = new TextBox();
        System.Windows.Automation.AutomationProperties.SetName(modeloBox, "Modelo");
        var filtroModeloBox = new TextBox { Padding = new(6, 3, 6, 3), Margin = new(0, 4, 0, 4), BorderBrush = CorHex("#b9b5a8"), BorderThickness = new(1), ToolTip = "Filtrar modelos (ex.: claude sonnet, free, flash)" };
        System.Windows.Automation.AutomationProperties.SetName(filtroModeloBox, "Filtrar modelos");
        var modelos = Paleta.Fichas("Modelos sugeridos");
        modelos.MaxHeight = 132;
        var painelFiltroModelos = new StackPanel { Children = { filtroModeloBox, modelos } };
        var sugestoesModelo = new Expander { Content = painelFiltroModelos, Margin = new(0, 6, 0, 0) };
        var reservasLista = new List<string>(editar?.ModelosReserva ?? []);
        var chipsReserva = new WrapPanel { Margin = new(0, 4, 0, 0) };
        var reservaTitulo = new TextBlock { Text = "Modelos reserva (fallback automático — clique para remover)", FontSize = 11, Foreground = CorHex("#56666c"), Margin = new(0, 6, 0, 0), TextWrapping = TextWrapping.Wrap };
        void DesenharChipsReserva()
        {
            chipsReserva.Children.Clear();
            reservaTitulo.Visibility = chipsReserva.Visibility = reservasLista.Count > 0 ? Visibility.Visible : Visibility.Collapsed;
            foreach (var r in reservasLista.ToList())
            {
                var chip = new Button { Content = $"{r} x", Padding = new(6, 2, 6, 2), FontSize = 10.5, Margin = new(0, 0, 4, 4), Background = CorHex("#dff2f8") };
                chip.Click += (_, _) => { reservasLista.Remove(r); DesenharChipsReserva(); };
                chipsReserva.Children.Add(chip);
            }
        }
        IReadOnlyList<string> modelosAtuais = [];
        void RenderListaModelos()
        {
            modelos.Items.Clear();
            var filtrados = Apis.FiltrarModelos(modelosAtuais, filtroModeloBox.Text);
            foreach (var m in filtrados) modelos.Items.Add(m);
            modelos.SelectedIndex = modelos.Items.IndexOf(modeloBox.Text);
            sugestoesModelo.Header = filtroModeloBox.Text.Trim().Length > 0
                ? $"Modelos encontrados ({filtrados.Count} de {modelosAtuais.Count})"
                : $"Modelos disponíveis ({modelosAtuais.Count})";
        }
        filtroModeloBox.TextChanged += (_, _) => RenderListaModelos();
        modelos.SelectionChanged += (_, _) => { if (modelos.SelectedItem is string m) modeloBox.Text = m; };
        modeloBox.TextChanged += (_, _) => modelos.SelectedIndex = modelos.Items.IndexOf(modeloBox.Text);
        addReservaBtn.Click += (_, _) =>
        {
            string m = modeloBox.Text.Trim();
            if (m.Length == 0 || reservasLista.Contains(m, StringComparer.OrdinalIgnoreCase)) return;
            reservasLista.Add(m);
            DesenharChipsReserva();
        };
        var raciocinioTitulo = new TextBlock { Text = "Raciocínio", FontWeight = FontWeights.Bold, Margin = new(0, 8, 0, 2) };
        var raciocinio = Paleta.Fichas("Raciocínio");
        foreach (var (valor, rotulo) in ExecutorAgente.Raciocinios) raciocinio.Items.Add(new ListBoxItem { Tag = valor, Content = rotulo });
        raciocinio.SelectedItem = raciocinio.Items.Cast<ListBoxItem>().FirstOrDefault(i => (string)i.Tag == editar?.Raciocinio) ?? raciocinio.Items[0];
        string Nivel() => raciocinio.Visibility == Visibility.Visible ? (raciocinio.SelectedItem as ListBoxItem)?.Tag as string ?? "" : "";
        linhaModelo.Children.Add(atualizarModBtn);
        linhaModelo.Children.Add(addReservaBtn);
        linhaModelo.Children.Add(usarRapidoBtn);
        linhaModelo.Children.Add(modeloBox);
        pilha.Children.Add(linhaModelo);
        pilha.Children.Add(sugestoesModelo);
        pilha.Children.Add(reservaTitulo);
        pilha.Children.Add(chipsReserva);
        pilha.Children.Add(raciocinioTitulo);
        pilha.Children.Add(raciocinio);
        DesenharChipsReserva();

        void PreencherModelos(bool manterTexto)
        {
            string? pid = (provedorBox.SelectedItem as ListBoxItem)?.Tag as string;
            var ia = assinaturas.FirstOrDefault(a => a.Id == pid);
            string textoAntes = modeloBox.Text;
            modelosAtuais = ia?.ModelosSugeridos ?? [];
            filtroModeloBox.Text = "";

            if (manterTexto) modeloBox.Text = textoAntes;
            else if (editar is not null && pid == editar.Provedor) modeloBox.Text = editar.Modelo;
            else modeloBox.Text = "";
            RenderListaModelos();
            raciocinioTitulo.Visibility = raciocinio.Visibility = ExecutorAgente.AceitaRaciocinio(pid) ? Visibility.Visible : Visibility.Collapsed;
            sugestoesModelo.Visibility = modelosAtuais.Count > 0 ? Visibility.Visible : Visibility.Collapsed;
            if (pid is not null && Apis.De(pid) is not null && modelosAtuais.Count > 0) sugestoesModelo.IsExpanded = true;

            string vazio = pid is not null && Apis.De(pid) is not null ? "Selecione um modelo da lista ou digite o ID." : "Vazio usa o padrão da CLI.";
            modeloBox.ToolTip = ia is { ModelosSugeridos.Count: > 0, OrigemModelos: not null }
                ? $"{vazio} Lista de: {ia.OrigemModelos}"
                : vazio;
        }
        provedorBox.SelectionChanged += (_, _) => PreencherModelos(manterTexto: false);
        atualizarModBtn.Click += async (_, _) =>
        {
            string? pid = (provedorBox.SelectedItem as ListBoxItem)?.Tag as string;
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
                atualizarModBtn.Content = Icone.Novo("Atualizar");
                atualizarModBtn.IsEnabled = true;
            }
        };
        PreencherModelos(manterTexto: false);

        string soulAtual = editar is not null ? memoriaAgentes.LerArquivo(editar.Id, "SOUL.md") : "";
        string instrAtual = editar is not null ? memoriaAgentes.LerArquivo(editar.Id, "INSTRUCTIONS.md") : "";

        pilha.Children.Add(new TextBlock { Text = "Cargo (escolha ou escreva o seu)", FontWeight = FontWeights.Bold, Margin = new(0, 8, 0, 2), TextWrapping = TextWrapping.Wrap });
        // Um campo só: digita o cargo ou abre a seta e escolhe. Sem autocompletar, para não trocar o que está sendo digitado.
        var cargoBox = new ComboBox
        {
            IsEditable = true, IsTextSearchEnabled = false, Text = editar?.Cargo ?? "",
            // Os seus cargos entram na lista junto dos prontos.
            ItemsSource = new[] { "Gerente", "Coordenador", "Auxiliar", "Desenvolvedor", "Designer", "Pesquisador", "Revisor", "Redator" }
                .Concat(memoriaAgentes.ListarTodos().Select(a => a.Cargo.Trim()).Where(c => c.Length > 0)).Distinct(StringComparer.OrdinalIgnoreCase).ToArray(),
        };
        System.Windows.Automation.AutomationProperties.SetName(cargoBox, "Cargo");
        pilha.Children.Add(cargoBox);

        var modeloRapidoBox = Campo("Modelo rápido (opcional — memória, decisões e falas)", editar?.ModeloRapido ?? "");
        usarRapidoBtn.Click += (_, _) => { if (modeloBox.Text.Trim().Length > 0) modeloRapidoBox.Text = modeloBox.Text.Trim(); };

        pilha.Children.Add(new TextBlock { Text = "Provedor reserva (fallback em erro 429/cota/timeout)", FontWeight = FontWeights.Bold, Margin = new(0, 8, 0, 2) });
        var provReservaBox = new ComboBox { Margin = new(0, 0, 0, 2) };
        provReservaBox.Items.Add(new ComboBoxItem { Tag = "", Content = "Nenhum" });
        foreach (var ia in assinaturas.Where(a => a.Estado == EstadoAssinatura.Pronto))
            provReservaBox.Items.Add(new ComboBoxItem { Tag = ia.Id, Content = ia.Nome });
        provReservaBox.SelectedItem = provReservaBox.Items.Cast<ComboBoxItem>().FirstOrDefault(i => (string)i.Tag == (editar?.ProvedorReserva ?? "")) ?? provReservaBox.Items[0];
        pilha.Children.Add(provReservaBox);

        pilha.Children.Add(new TextBlock { Text = "Autonomia", FontWeight = FontWeights.Bold, Margin = new(0, 8, 0, 2) });
        var autonomiaBox = Paleta.Fichas("Autonomia");
        autonomiaBox.Items.Add(new ListBoxItem { Tag = NivelAutonomia.Supervisionado, Content = "Supervisionado" });
        autonomiaBox.Items.Add(new ListBoxItem { Tag = NivelAutonomia.Equilibrado, Content = "Equilibrado" });
        autonomiaBox.Items.Add(new ListBoxItem { Tag = NivelAutonomia.Autonomo, Content = "Autonomo" });
        autonomiaBox.SelectedItem = autonomiaBox.Items.Cast<ListBoxItem>().FirstOrDefault(i => (NivelAutonomia)i.Tag == (editar?.Autonomia ?? NivelAutonomia.Equilibrado)) ?? autonomiaBox.Items[1];
        pilha.Children.Add(autonomiaBox);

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
            var agente = new AgenteSala { Nome = nomeBox.Text.Trim(), Cargo = cargoBox.Text.Trim(), Modelo = modeloBox.Text.Trim(), Raciocinio = Nivel(),
                Provedor = (provedorBox.SelectedItem as ListBoxItem)?.Tag as string ?? "claude" };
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
                if (!vida.IsCancellationRequested) Dialogo.Show(dlg, $"Não foi possível escolher o visual. {ErroDecisao(e)} Tente de novo ou escolha manualmente.", "Visual do agente");
                return false;
            }
            finally { pilha.IsEnabled = salvar.IsEnabled = true; novo.Content = "Pedir à IA"; }
        }
        novo.Click += async (_, _) =>
        {
            if (Dialogo.Show(dlg, "A IA vai escolher o visual usando a sua cota. Continuar?", "Visual", MessageBoxButton.YesNo, MessageBoxImage.Question) == MessageBoxResult.Yes) await EscolherVisual();
        };
        // Antes de adicionar, a IA escolhida pode reescrever o que foi digitado. Falso só se a janela foi fechada no meio.
        bool promptFeito = false;
        // Devolve false quando o diálogo deve ficar aberto: fechou, ou o prompt novo está nos campos para revisar.
        async Task<bool> MelhorarTextos()
        {
            var campos = new Dictionary<string, TextBox> { ["personalidade"] = soulBox, ["instrucoes"] = instrBox };
            if (memBox!.Text.Trim().Length > 0) campos["memoria"] = memBox;
            var escritos = campos.ToDictionary(c => c.Key, c => c.Value.Text.Trim());
            string cargo = cargoBox.Text.Trim();
            if (promptFeito || cargo.Length == 0 && escritos.Values.All(v => v.Length == 0)) return true;
            if (Dialogo.Show(dlg, "Criar um prompt completo com a IA antes de adicionar? Usa a sua cota.", "Prompt do agente", MessageBoxButton.YesNo, MessageBoxImage.Question) != MessageBoxResult.Yes) return true;
            var agente = new AgenteSala { Nome = nomeBox.Text.Trim(), Cargo = cargo, Modelo = modeloBox.Text.Trim(), Raciocinio = Nivel(),
                Provedor = (provedorBox.SelectedItem as ListBoxItem)?.Tag as string ?? "claude" };
            pilha.IsEnabled = salvar.IsEnabled = false;
            salvar.Content = "Criando prompt…";
            try
            {
                var resposta = await ExecutorAgente.DecidirAsync(agente,
                    "Você escreve prompts de sistema para agentes de IA. A partir do que o dono escreveu, escreva em português o prompt deste agente.\n" +
                    $"Devolva um objeto JSON com exatamente estas chaves no primeiro nível, cada uma com um texto: {string.Join(", ", escritos.Keys)}.\n" +
                    "- personalidade: um parágrafo de 2 a 4 frases começando com \"Você é\": temperamento, jeito de falar e como reage a erros e críticas.\n" +
                    "- instrucoes: de 150 a 300 palavras. A primeira linha começa com \"Aja como\" e resume o papel em até 80 caracteres, porque é só ela que os colegas leem. Depois, estas seções, cada título numa linha e tópicos com \"- \": OBJETIVO, COMO TRABALHAR, PRONTO QUANDO, EXEMPLO DE BOA ENTREGA, O QUE NÃO FAZER.\n" +
                    "  Cada tópico é uma regra própria deste cargo, que dê para conferir se foi cumprida. Em vez de \"escreva código de qualidade\", \"rode o que escreveu e informe o resultado\". Corte o que serviria para qualquer agente.\n" +
                    "  PRONTO QUANDO traz de 3 a 5 critérios observáveis. EXEMPLO DE BOA ENTREGA traz um pedido típico do cargo e a resposta final do agente, com dados claramente fictícios.\n" +
                    "- memoria, se pedida: só os fatos que o dono escreveu, um por linha.\n" +
                    "Onde ele trabalha: num quarto do Hotel Aurora, com colegas. A fala sai num balão, em uma ou duas frases de até 200 caracteres, sem listas; o exemplo segue isso. " +
                    "Ele lê e edita arquivos na pasta do quarto, roda testes seguros e pesquisa na web. " +
                    "O hotel já dá as regras de memória, de chamar colegas com @ e de testar páginas: não as repita.\n" +
                    "Mantenha toda regra que o dono escreveu. Se ele escreveu pouco, deduza só o que é próprio do cargo e escreva menos. Não invente nomes, números ou fatos sobre o dono.\n" +
                    System.Text.Json.JsonSerializer.Serialize(new { agente.Nome, agente.Cargo, escrito = escritos }), vida.Token, projeto: true);
                if (vida.IsCancellationRequested) return false;
                var novos = TextosMelhorados(resposta, escritos);
                if (novos.All(x => x.Value == escritos[x.Key]))
                {
                    Dialogo.Show(dlg, "A IA não devolveu um texto novo. O agente entra com o que você escreveu.", "Prompt do agente");
                    return true;
                }
                foreach (var (chave, texto) in novos) campos[chave].Text = texto;
                soulBox.Height = 130; instrBox.Height = 260;
                promptFeito = true;
                Dialogo.Show(dlg, "O prompt está nos campos. Revise, mude o que quiser e clique em Adicionar.", "Prompt do agente");
                return false;
            }
            catch (Exception e)
            {
                if (vida.IsCancellationRequested) return false;
                Dialogo.Show(dlg, $"Não foi possível criar o prompt. {ErroDecisao(e)} O agente entra com o que você escreveu.", "Prompt do agente");
                return true;
            }
            finally { pilha.IsEnabled = salvar.IsEnabled = true; salvar.Content = "Adicionar"; }
        }
        salvar.Click += async (_, _) =>
        {
            string nome = nomeBox.Text.Trim();
            if (nome.Length == 0) { Dialogo.Show(dlg, "Dê um nome ao agente.", "Faltou o nome"); return; }
            string pidCheck = (provedorBox.SelectedItem as ListBoxItem)?.Tag as string ?? "claude";
            if (Apis.De(pidCheck) is ProvedorApi apiCheck && modeloBox.Text.Trim().Length == 0 && apiCheck.ModeloPadrao.Length == 0)
            {
                string salvo = Apis.Ler().GetValueOrDefault(pidCheck)?.Modelo ?? "";
                if (salvo.Length == 0)
                {
                    Dialogo.Show(dlg, $"Escolha um modelo para {apiCheck.Nome} antes de salvar.", "Faltou o modelo");
                    return;
                }
            }
            if (editar is null && !await MelhorarTextos()) return;
            string pid = pidCheck;
            string ap = memoriaAgentes.GerarApelidoUnico(sala.Id, apelidoBox.Text.Length > 0 ? apelidoBox.Text : nome, editar?.Id);
            var ag = editar ?? new AgenteSala { SalaId = sala.Id, SalaNome = sala.Nome };
            bool mudouProvedor = editar is not null && editar.Provedor != pid;
            ag.Nome = nome;
            ag.Apelido = ap;
            ag.SalaId = sala.Id;
            ag.SalaNome = sala.Nome;
            ag.Provedor = pid;
            ag.Modelo = modeloBox.Text.Trim();
            ag.ModeloRapido = modeloRapidoBox.Text.Trim();
            ag.ModelosReserva = [.. reservasLista];
            ag.ProvedorReserva = (provReservaBox.SelectedItem as ComboBoxItem)?.Tag as string ?? "";
            ag.Autonomia = (autonomiaBox.SelectedItem as ListBoxItem)?.Tag is NivelAutonomia niv ? niv : NivelAutonomia.Equilibrado;
            ag.Raciocinio = Nivel();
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

    // O que a IA não devolveu, ou devolveu vazio, fica como foi escrito.
    internal static Dictionary<string, string> TextosMelhorados(System.Text.Json.JsonElement resposta, IReadOnlyDictionary<string, string> escritos)
    {
        // Há modelo que devolve dentro de "textos"/"escrito", ou cada seção numa lista.
        var corpo = resposta.Campo("textos") ?? resposta.Campo("escrito") ?? resposta;
        string? Ler(string chave) => corpo.Campo(chave) is { ValueKind: System.Text.Json.JsonValueKind.Array } lista
            ? string.Join("\n", lista.EnumerateArray().Select(i => i.ToString())) : corpo.Texto(chave);
        return escritos.ToDictionary(e => e.Key, e => Ler(e.Key)?.Trim() is { Length: > 0 } novo ? novo : e.Value);
    }

    // ---------- Diálogo: Memória persistente estilo OpenBot

    void AbrirDialogoMemoria(AgenteSala ag)
    {
        if (memoriaAgentes is null) return;
        var dlg = new Window
        {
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
            if (Dialogo.Show(dlg, "Começar uma conversa nova? A memória continua.", "Nova conversa", MessageBoxButton.YesNo, MessageBoxImage.Question) != MessageBoxResult.Yes) return;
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

        // Aba 1b: Memória compartilhada da sala
        var memSalaEdit = new TextBox { Text = memoriaAgentes.LerMemoriaSala(ag.SalaId), AcceptsReturn = true, TextWrapping = TextWrapping.Wrap, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Margin = new(8), Padding = new(6), BorderBrush = CorHex("#14232a"), BorderThickness = new(1) };
        tabs.Items.Add(new TabItem { Header = "Memória da sala", Content = memSalaEdit });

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
        var diasCombo = Paleta.Fichas("Dia do histórico");
        diasCombo.MaxHeight = 62; diasCombo.Margin = new(0, 6, 0, 0);
        foreach (var d in memoriaAgentes.ListarDiasHistorico(ag.Id)) diasCombo.Items.Add(d);
        DockPanel.SetDock(diasCombo, Dock.Bottom);
        buscaBar.Children.Add(diasCombo);
        buscaBar.Children.Add(buscaBox);
        DockPanel.SetDock(buscaBar, Dock.Top);
        histPanel.Children.Add(buscaBar);
        var histTexto = new TextBox { IsReadOnly = true, TextWrapping = TextWrapping.Wrap, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Padding = new(6), BorderBrush = CorHex("#14232a"), BorderThickness = new(1), Background = CorHex("#f7f6f1") };
        diasCombo.SelectionChanged += (_, _) =>
        {
            if (diasCombo.SelectedItem is string dia)
                histTexto.Text = SemMarcas(memoriaAgentes.LerArquivo(ag.Id, $"memory/{dia}.md"));
        };
        buscaBox.TextChanged += (_, _) =>
        {
            string q = buscaBox.Text.Trim();
            if (q.Length == 0)
            {
                if (diasCombo.SelectedItem is string dia) histTexto.Text = SemMarcas(memoriaAgentes.LerArquivo(ag.Id, $"memory/{dia}.md"));
                else histTexto.Text = "Nenhum log diário ainda.";
                return;
            }
            var achados = memoriaAgentes.BuscarMemorias(ag.Id, q, limite: 8);
            histTexto.Text = achados.Count == 0
                ? "Nenhum trecho encontrado."
                : string.Join("\n\n---\n\n", achados.Select(t => $"[{t.Arquivo}]\n{SemMarcas(t.Texto)}"));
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
            memoriaAgentes.SalvarMemoriaSala(ag.SalaId, memSalaEdit.Text);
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
        if (motor?.Sala?.Id == salaId) BalaoLocal(nome, texto, quem, ehMeu: meu);
        Anotar(salaId, nome, texto);
    }

    // Conversa entre agentes: fica no balão sobre a cabeça, fora do chat. Os colegas continuam lendo.
    async Task FalarEntreAgentesAsync(string salaId, string nome, string texto, Boneco? quem, CancellationToken ct)
    {
        Anotar(salaId, nome, texto);
        if (quem is null || motor?.Sala?.Id != salaId) return;
        LinhaDeRaciocinio(quem, SemMencao(texto, eu.Nome));
        string? recado = quem.Recado;
        bool semEstado = string.IsNullOrEmpty(quem.Estado);
        if (semEstado) quem.Estado = "Conversando";   // o balão só aparece em quem tem estado
        quem.Fala = Math.Max(quem.Fala, Math.Min(4, .6 + texto.Length * .02));
        try { await Task.Delay(Math.Clamp(1500 + texto.Length * 30, 2500, 5000), ct); }
        finally
        {
            if (quem.Recado == recado) quem.Recado = null;
            if (semEstado && quem.Estado == "Conversando") quem.Estado = null;
        }
    }

    // Recado de trabalho do agente: aparece sobre a cabeça e os colegas leem enquanto ele não termina.
    void MostrarPasso(string salaId, string nome, string texto, Boneco? quem)
    {
        LinhaDeRaciocinio(quem, texto);
        Anotar(salaId, $"{nome} (trabalhando)", texto, passo: true);
    }

    // Mostra o raciocínio atual sobre a cabeça, quebrado em balões quando longo (o histórico completo fica na conversa).
    static void LinhaDeRaciocinio(Boneco? quem, string texto)
    {
        if (quem is null) return;
        string limpo = Regex.Replace(texto, @"\s+", " ").Trim();
        if (limpo.Length > 420)
        {
            int corte = limpo.LastIndexOf(' ', 415);
            limpo = limpo[..(corte > 200 ? corte : 415)].TrimEnd(',', ';', ':', ' ') + "…";
        }
        quem.Recado = limpo;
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
        bool visitado = false,
        bool noPv = false,   // pedido em particular: nada vai para o chat do quarto, e o agente não anda até você
        bool semFalaNoChat = false,   // tarefa do Kanban: quem chamou avisa no lugar da resposta
        bool planoAprovado = false,
        bool registrarNoKanban = false)
    {
        if (motor?.Sala is null || memoriaAgentes is null || executorAgente is null) return null;
        if (ct.IsCancellationRequested) return null;

        for (int espera = 0; agentesRodando.ContainsKey(ag.Id) && espera < 300; espera++)
            await Task.Delay(100, ct);
        if (agentesRodando.ContainsKey(ag.Id) || furando.Contains(ag.Id) || ct.IsCancellationRequested) return null;

        bool pedidoDeColega = esperando.Count > 0;
        var boneco = motor.Bonecos.FirstOrDefault(b => b.Sessao == PrefixoAgenteLocal + ag.Id);
        var alvoPerto = autorBoneco ?? eu;
        if (boneco is not null) { boneco.AcaoPendente = null; boneco.Levantar(); boneco.Caminho.Clear(); }
        // Trabalho longo pedido por você: avisa, vai para o computador e entrega numa página.
        bool doDono = esperando.Count == 0 && !semFalaNoChat && autor == eu.Nome && quadroKanban is not null;
        bool longo = doDono && PedidoLongo(pedido);
        string entrega = longo ? "\n[Entrega] É um trabalho longo: sua resposta final é o documento inteiro, começando por uma linha de título, mesmo que também salve um arquivo. Ela vai para as Páginas do Kanban, não para o chat; o limite do balão não vale aqui." : "";
        if (boneco is not null && !visitado && !noPv && !longo) IrAoLado(boneco, alvoPerto);   // quem recebeu a visita espera no lugar
        if (boneco is not null) { boneco.Lema = "Pensando…"; boneco.Estado = "Pensando"; }

        var ctsTurno = CancellationTokenSource.CreateLinkedTokenSource(ct);
        agentesRodando[ag.Id] = ctsTurno;
        DesenharPainelAgentes();

        var colegas = memoriaAgentes.ListarDaSala(ag.SalaId);
        var colegasChamados = new HashSet<string>(StringComparer.Ordinal);
        var blocosQuadroAplicados = new HashSet<string>(StringComparer.Ordinal);
        void Passo(string texto)
        {
            if (!noPv) { MostrarPasso(ag.SalaId, ag.Nome, texto, boneco); return; }
            LinhaDeRaciocinio(boneco, texto);
            passoPv[ag.Id] = texto;
            DesenharConversas();
        }
        bool QuadroNaSalaDele() => motor?.Sala?.Id == ag.SalaId && SalaTemQuadro(motor.Sala);
        bool atualizouQuadro = false;
        PlanoPendente? planoCriado = null;
        bool podeProporPlano = doDono && !planoAprovado && memoriaAgentes.EhGerente(ag) && repositorioPlanos is not null;
        bool ProporPlano(string textoResposta)
        {
            if (!podeProporPlano || repositorioPlanos is null) return false;
            var extraido = PlanoGerente.Extrair(textoResposta, ag, pedido);
            if (extraido is null) return false;
            repositorioPlanos.Salvar(extraido);
            planoCriado = extraido;
            return true;
        }
        Task? indoQuadro = null;
        Task<bool>? indoPc = null;
        string? AplicarQuadro(string textoResposta)
        {
            if (quadroKanban is null) return null;
            var res = quadroKanban.AplicarBlocos(ag.SalaId, ag.Nome, textoResposta, colegas, blocosQuadroAplicados);
            if (res.Alterou)
            {
                atualizouQuadro = true;
                string resumo = "Quadro: " + string.Join("; ", res.Resumos.Take(3));
                Dispatcher.Invoke(() =>
                {
                    if (!ctsTurno.IsCancellationRequested)
                    {
                        Passo(resumo);
                        DesligarPcDoAgente(ag);
                        indoQuadro ??= IrAteQuadroAsync(ag, "Atualizando o quadro", ctsTurno.Token);
                    }
                });
                return resumo;
            }
            return null;
        }
        async Task<string?> ChamarColegasAsync(string fala)
        {
            var chamados = MemoriaAgente.Mencionados(fala, colegas.Where(c => c.Id != ag.Id && !esperando.Contains(c.Id)));
            if (chamados.Count == 0 || orcamentoTurnos[0] < 0) return null;
            // Um colega só: vai até ele e fala lá. Vários colegas: reúnem-se em volta da mesa ou do quadro.
            var visita = chamados.Count == 1 && !MemoriaAgente.ChamaParaPerto(fala) ? motor?.Bonecos.FirstOrDefault(b => b.Sessao == PrefixoAgenteLocal + chamados[0].Id) : null;
            if (chamados.Count >= 2 && motor?.Sala is Sala salaReuniao && salaReuniao.Id == ag.SalaId)
            {
                await ReunirAgentesAsync(salaReuniao, [ag, .. chamados], ctsTurno.Token);
            }
            else if (boneco is not null && visita is not null)
            {
                DesligarPcDoAgente(ag);
                boneco.Recado = null;
                boneco.Estado = $"Indo até {visita.Nome}";
                IrAoLado(boneco, visita);
                for (int i = 0; i < 80 && (boneco.Caminho.Count > 0 || boneco.De is not null); i++) await Task.Delay(100, ctsTurno.Token);
                Encararem(boneco, visita);
                boneco.Estado = "Conversando";
            }
            await FalarEntreAgentesAsync(ag.SalaId, ag.Nome, fala, boneco, ctsTurno.Token);

            // Os chamados trabalham ao mesmo tempo. Zero avisa uma vez; abaixo de zero ninguém mais é chamado.
            foreach (var c in chamados) colegasChamados.Add(c.Id);
            int cabem = Math.Clamp(orcamentoTurnos[0], 0, chamados.Count);
            orcamentoTurnos[0] -= cabem < chamados.Count ? cabem + 1 : cabem;
            var respostas = (await Task.WhenAll(chamados.Take(cabem).Select(Trabalhar))).ToList();
            if (cabem < chamados.Count) respostas.Add("[Limite de trocas] Ninguém mais pode responder agora. Feche sozinho, sem @.");
            return string.Join("\n\n", respostas);

            async Task<string> Trabalhar(AgenteSala colega, int ordem)
            {
                await Task.Delay(900 * (ordem + 1), ctsTurno.Token);
                var antes = DateTime.Now;
                if (noPv) emPv.Add(colega.Id);   // quem ajuda num pedido particular também não para na troca de quarto
                string? r;
                try { r = await ExecutarTurnoAgenteAsync(colega, ag.Nome, fala, boneco, orcamentoTurnos, jaFalaram, [.. esperando, ag.Id], ctsTurno.Token, visitado: visita is not null); }
                finally { if (noPv) emPv.Remove(colega.Id); }
                // Quem chamou recebe também o caminho, para conferir sem refazer.
                string marca = $"{colega.Nome} (como fez): ";
                var caminho = conversaDosAgentes.Where(f => f.Passo && f.Em >= antes && f.SalaId == ag.SalaId && f.Fala.StartsWith(marca, StringComparison.Ordinal)).TakeLast(6).Select(f => $"- {f.Fala[marca.Length..]}").ToList();
                bool colegaAtualizouQuadro = conversaDosAgentes.Any(f => f.Passo && f.Em >= antes && f.SalaId == ag.SalaId && (f.Fala.StartsWith($"{colega.Nome} (trabalhando): Quadro:", StringComparison.Ordinal) || f.Fala.StartsWith($"{colega.Nome} (como fez): Quadro:", StringComparison.Ordinal)));
                string blocoQuadroAtualizado = colegaAtualizouQuadro && quadroKanban is not null
                    ? $"\n{quadroKanban.FormatarParaPrompt(ag.SalaId, ag, QuadroNaSalaDele())}"
                    : "";
                return string.IsNullOrWhiteSpace(r) ? agentesRodando.ContainsKey(colega.Id) ? $"[{colega.Nome} está ocupado com outro trabalho e não pôde atender agora]" : $"[{colega.Nome} não respondeu]" : $"[{colega.Nome} disse]\n{r}{(caminho.Count == 0 ? "" : $"\n[Como {colega.Nome} fez, só para leitura]\n{string.Join('\n', caminho)}")}{blocoQuadroAtualizado}";
            }
        }

        bool terminou = false;
        TarefaQuadro? tarefaAuto = null;
        string? erroAuto = null;
        if (registrarNoKanban && doDono && !planoAprovado && quadroKanban is not null
            && (QuadroNaSalaDele() || quadroKanban.TemConteudo(ag.SalaId))
            && RepositorioQuadro.DeveRegistrarTarefaAutomatica(pedido))
        {
            string tituloAuto = RepositorioQuadro.TituloAutomatico(pedido);
            if (tituloAuto.Length > 0)
            {
                tarefaAuto = quadroKanban.RegistrarTarefaAutomatica(ag.SalaId, eu.Nome, tituloAuto, pedido.Trim(), ag.Apelido, [noPv ? "pv" : "chat"]);
                Passo($"Kanban: #{tarefaAuto.Id} \"{tarefaAuto.Titulo}\" em Fazendo");
                entrega += $"\n[Kanban] Este pedido já foi registrado automaticamente na tarefa #{tarefaAuto.Id} (\"{tarefaAuto.Titulo}\") em \"Fazendo\" sob sua responsabilidade. Não crie tarefa duplicada para o mesmo pedido; use [QUADRO] apenas se quiser comentar, dividir em subtarefas ou registrar anotações relevantes.";
            }
        }
        try
        {
            var conversa = ConversaDaSala(ag.SalaId);
            if (!noPv && conversa.Count > 0 && conversa[^1].StartsWith($"{autor}: ", StringComparison.Ordinal)) conversa.RemoveAt(conversa.Count - 1);   // é o próprio pedido
            string? acao = null;
            if (longo)
            {
                const string aviso = "Vou preparar e deixo anotado nas Páginas do Kanban.";
                if (noPv) { AnotarPv(ag, ag.Nome, aviso); DesenharConversas(); }
                else FalarNaConversa(ag.SalaId, ag.Nome, aviso, boneco);
                indoPc = IrParaComputadorAsync(ag, "Trabalhando no PC", ctsTurno.Token);
            }
            string resposta = await executorAgente.ExecutarAsync(ag, eu.Nome, autor, pedido + entrega, a => acao = a, passo =>
            {
                if (boneco is null) return;
                bool mexendoQuarto = passo.Contains("Mexendo no quarto", StringComparison.OrdinalIgnoreCase);
                Dispatcher.Invoke(() =>
                {
                    if (ctsTurno.IsCancellationRequested) return;
                    if (mexendoQuarto) { boneco.Estado = "Mexendo no quarto"; return; }
                    if (indoQuadro is not null) return;
                    if (motor?.Sala is Sala s && s.Id == ag.SalaId)
                    {
                        if (EstaEmEstacaoTrabalho(s, boneco, out _)) { boneco.Estado = "Trabalhando no PC"; return; }
                        if (indoPc is null && AcharEstacaoTrabalho(s, boneco, out _, ag.Id) is not null)
                        {
                            indoPc = IrParaComputadorAsync(ag, "Trabalhando no PC", ctsTurno.Token);
                            return;
                        }
                    }
                    boneco.Estado = "Escrevendo";
                });
            }, ctsTurno.Token, bloco => ConstruirNoQuartoAsync(ag, bloco, ctsTurno.Token), colegas, ChamarColegasAsync, pedidoDeColega, conversa,
            passo => Dispatcher.Invoke(() => { if (!ctsTurno.IsCancellationRequested) Passo(passo); }),
            lerQuadro: () => quadroKanban?.FormatarParaPrompt(ag.SalaId, ag, QuadroNaSalaDele()) ?? "",
            aoQuadro: AplicarQuadro,
            aoPlano: podeProporPlano ? ProporPlano : null,
            planoAprovado: planoAprovado,
            confirmarAcao: ag.Autonomia == NivelAutonomia.Supervisionado
                ? (ferramenta, detalhe) => Task.FromResult(Dispatcher.Invoke(() => Confirmar("Confirmar ação", $"{ag.Nome} quer executar '{ferramenta}' ({detalhe}). Permitir?")))
                : null);

            ctsTurno.Token.ThrowIfCancellationRequested();
            terminou = true;
            jaFalaram.Add(ag.Id);
            vidaAgentes?.RegistrarTrabalhoConcluido(ag.Id, colegasChamados);
            if (planoCriado is not null)
            {
                if (tarefaAuto is not null && quadroKanban is not null)
                {
                    quadroKanban.FinalizarTarefaAutomatica(ag.SalaId, ag.Nome, tarefaAuto.Id, ColunaKanban.Revisao, "Plano gerado e enviado para revisão do chefe.");
                    tarefaAuto = null;
                }
                if (boneco is not null && !noPv) Encararem(boneco, alvoPerto);
                if (resposta.Length > 0 && !noPv && !semFalaNoChat) { FalarNaConversa(ag.SalaId, ag.Nome, resposta, boneco); Som.Tocar("mensagem"); }
                var planoParaAbrir = planoCriado;
                _ = Dispatcher.BeginInvoke(() =>
                {
                    DesenharPainelAgentes();
                    if (motor?.Sala?.Id == planoParaAbrir.SalaId && WindowState != WindowState.Minimized)
                        AbrirRevisaoPlano(planoParaAbrir);
                });
                return resposta;
            }
            if (doDono && (longo && resposta.Length > 200 || resposta.Length > RespostaLonga))
            {
                string documento = SemMencao(resposta, eu.Nome);
                var pagina = quadroKanban!.CriarPagina(ag.SalaId, ag.Nome, TituloDaPagina(documento, pedido), documento);
                resposta = $"Pronto! Deixei em Páginas, no Kanban: «{pagina.Titulo}».";
            }
            if (tarefaAuto is not null && quadroKanban is not null)
            {
                string resumoAuto = SemMencao(resposta, eu.Nome).Trim();
                quadroKanban.FinalizarTarefaAutomatica(ag.SalaId, ag.Nome, tarefaAuto.Id, ColunaKanban.Concluido, resumoAuto);
                tarefaAuto = null;
            }
            if (boneco is not null && !noPv && !atualizouQuadro && !longo) Encararem(boneco, alvoPerto);
            // Resposta a um colega fica só no balão; no chat entra o que é para você.
            if (resposta.Length > 0 && pedidoDeColega) await FalarEntreAgentesAsync(ag.SalaId, ag.Nome, resposta, boneco, ctsTurno.Token);
            else if (resposta.Length > 0 && !noPv && !semFalaNoChat) { FalarNaConversa(ag.SalaId, ag.Nome, resposta, boneco); Som.Tocar("mensagem"); }
            if (indoQuadro is not null) await indoQuadro;
            else if (indoPc is not null) await indoPc;
            if (boneco is not null)
            {
                boneco.AcaoPendente = acao;
            }
            return resposta;
        }
        catch (OperationCanceledException)
        {
            erroAuto = "Execução interrompida.";
            return null;
        }
        catch (Exception e)
        {
            erroAuto = $"Erro na execução: {e.Message}";
            vidaAgentes?.RegistrarFalhaTrabalho(ag.Id);
            if (!ctsTurno.IsCancellationRequested) Avisar($"{ag.Nome} não respondeu. {e.Message}");
            return noPv && !ctsTurno.IsCancellationRequested ? $"Não consegui: {e.Message}" : null;
        }
        finally
        {
            if (tarefaAuto is not null && quadroKanban is not null)
                quadroKanban.FinalizarTarefaAutomatica(ag.SalaId, ag.Nome, tarefaAuto.Id, ColunaKanban.AFazer, erroAuto ?? "Execução interrompida.");
            if (agentesRodando.GetValueOrDefault(ag.Id) == ctsTurno) agentesRodando.Remove(ag.Id);
            ConcluirPassos(conversaDosAgentes, ag.SalaId, ag.Nome, terminou);
            ctsTurno.Dispose();
            if (boneco is not null && !agentesRodando.ContainsKey(ag.Id))
            {
                DesligarPcDoAgente(ag);
                boneco.Estado = boneco.Recado = null;
                boneco.Lema = LemaDoAgente(ag);
            }
            DesenharPainelAgentes();
        }
    }

    void AbrirDialogoConsumo(string salaId)
    {
        if (controladorConsumo is null || memoriaAgentes is null) return;
        var agentes = memoriaAgentes.ListarDaSala(salaId);
        var resumo = new TextBox
        {
            Text = controladorConsumo.ResumoGeral(agentes),
            IsReadOnly = true,
            TextWrapping = TextWrapping.Wrap,
            Height = 180,
            VerticalScrollBarVisibility = ScrollBarVisibility.Auto,
            Padding = new(8),
            Background = CorHex("#f7f6f1"),
            BorderBrush = CorHex("#14232a"),
            BorderThickness = new(2),
            Margin = new(0, 0, 0, 10),
        };
        var limiteBox = new TextBox
        {
            Text = controladorConsumo.LimiteLiberdade > 0 ? controladorConsumo.LimiteLiberdade.ToString() : "",
            Padding = new(6, 4, 6, 4),
            BorderBrush = CorHex("#14232a"),
            BorderThickness = new(2),
            Margin = new(0, 4, 0, 10),
            ToolTip = "0 ou vazio = sem limite",
        };
        var ok = new Button { Content = "Salvar limite", IsDefault = true, Background = CorHex("#b4e48b"), Padding = new(12, 5, 12, 5) };
        var fechar = new Button { Content = "Fechar", IsCancel = true, Padding = new(10, 5, 10, 5), Margin = new(0, 0, 8, 0) };
        var dlg = new Window
        {
            Owner = this, Title = "Consumo de tokens hoje", Width = 440, SizeToContent = SizeToContent.Height, ResizeMode = ResizeMode.NoResize,
            WindowStartupLocation = WindowStartupLocation.CenterOwner, Background = CorHex("#e9e6dc"), FontFamily = new FontFamily("Verdana"), FontSize = 12,
            Content = new StackPanel
            {
                Margin = new(16),
                Children =
                {
                    resumo,
                    new TextBlock { Text = "Limite diário de tokens para o modo Liberdade (0 = sem limite)", FontWeight = FontWeights.Bold, FontSize = 11, TextWrapping = TextWrapping.Wrap },
                    limiteBox,
                    new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, Children = { fechar, ok } },
                },
            },
        };
        ok.Click += (_, _) =>
        {
            long val = 0;
            string t = limiteBox.Text.Trim().Replace(".", "").Replace(",", "");
            if (t.Length > 0 && (!long.TryParse(t, out val) || val < 0))
            {
                Dialogo.Show(dlg, "Digite um número válido de tokens (ou 0 para sem limite).", "Consumo");
                return;
            }
            controladorConsumo.DefinirLimiteLiberdade(val);
            dlg.DialogResult = true;
        };
        if (dlg.ShowDialog() == true)
        {
            DesenharPainelAgentes();
            Avisar(controladorConsumo.LimiteLiberdade > 0 ? $"Limite da Liberdade: {controladorConsumo.LimiteLiberdade:N0} tokens/dia." : "Limite da Liberdade removido.");
        }
    }

    void AbrirDialogoPresetEquipe(Sala sala)
    {
        if (memoriaAgentes is null) return;
        if (assinaturas.Count == 0)
            assinaturas = [.. Assinaturas.DetectarTodas(arquivoCacheModelos: arquivoCacheModelos)];
        var prontos = assinaturas.Where(a => a.Estado == EstadoAssinatura.Pronto).ToList();
        if (prontos.Count == 0)
        {
            Avisar("Configure pelo menos um provedor pronto antes de montar uma equipe.");
            return;
        }

        var presetBox = new ListBox { MaxHeight = 120, Margin = new(0, 4, 0, 8), BorderBrush = CorHex("#14232a"), BorderThickness = new(2) };
        foreach (var pr in PresetsEquipe.Todos)
            presetBox.Items.Add(new ListBoxItem { Tag = pr, Content = $"{pr.Nome} — {pr.Descricao}" });
        presetBox.SelectedIndex = 0;

        var provBox = new ComboBox { Margin = new(0, 4, 0, 8) };
        foreach (var ia in prontos) provBox.Items.Add(new ComboBoxItem { Tag = ia.Id, Content = ia.Nome });
        provBox.SelectedIndex = 0;

        var modPadraoBox = new TextBox { Padding = new(6, 4, 6, 4), BorderBrush = CorHex("#14232a"), BorderThickness = new(2), Margin = new(0, 4, 0, 6) };
        var modelosPreset = Paleta.Fichas("Modelos");
        modelosPreset.MaxHeight = 96;
        modelosPreset.SelectionChanged += (_, _) => { if (modelosPreset.SelectedItem is string m) modPadraoBox.Text = m; };
        void AtualizarModelosPreset()
        {
            string? pid = (provBox.SelectedItem as ComboBoxItem)?.Tag as string;
            var ia = prontos.FirstOrDefault(x => x.Id == pid);
            modelosPreset.Items.Clear();
            if (ia is not null) foreach (var m in ia.ModelosSugeridos.Take(40)) modelosPreset.Items.Add(m);
            modelosPreset.Visibility = modelosPreset.Items.Count > 0 ? Visibility.Visible : Visibility.Collapsed;
        }
        provBox.SelectionChanged += (_, _) => AtualizarModelosPreset();
        AtualizarModelosPreset();

        var ok = new Button { Content = "Criar equipe", IsDefault = true, Background = CorHex("#b4e48b"), FontWeight = FontWeights.Bold, Padding = new(12, 5, 12, 5) };
        var cancelar = new Button { Content = "Cancelar", IsCancel = true, Padding = new(10, 5, 10, 5), Margin = new(0, 0, 8, 0) };
        var dlg = new Window
        {
            Owner = this, Title = "Montar equipe pronta", Width = 480, SizeToContent = SizeToContent.Height, ResizeMode = ResizeMode.NoResize,
            WindowStartupLocation = WindowStartupLocation.CenterOwner, Background = CorHex("#e9e6dc"), FontFamily = new FontFamily("Verdana"), FontSize = 12,
            Content = new StackPanel
            {
                Margin = new(16),
                Children =
                {
                    new TextBlock { Text = "Escolha a equipe", FontWeight = FontWeights.Bold },
                    presetBox,
                    new TextBlock { Text = "Provedor para os novos agentes", FontWeight = FontWeights.Bold },
                    provBox,
                    new TextBlock { Text = "Modelo padrão (opcional para CLIs; recomendado para APIs)", FontWeight = FontWeights.Bold, FontSize = 11 },
                    modPadraoBox,
                    modelosPreset,
                    new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, Margin = new(0, 12, 0, 0), Children = { cancelar, ok } },
                },
            },
        };
        ok.Click += (_, _) => dlg.DialogResult = true;
        if (dlg.ShowDialog() != true) return;
        if ((presetBox.SelectedItem as ListBoxItem)?.Tag is not PresetEquipe preset) return;
        string pidFinal = (provBox.SelectedItem as ComboBoxItem)?.Tag as string ?? prontos[0].Id;
        var criados = PresetsEquipe.AplicarPreset(memoriaAgentes, quadroKanban, sala.Id, sala.Nome, eu.Nome, preset, pidFinal, modPadraoBox.Text);
        SincronizarAgentesNaSala();
        DesenharPainelAgentes();
        Avisar($"Equipe '{preset.Nome}' criada com {criados.Count} agentes.");
    }

    async Task GerarBancoFalasAsync(AgenteSala ag)
    {
        if (memoriaAgentes is null || executorAgente is null) return;
        if (!Confirmar("Gerar falas", $"Gerar um banco de falas personalizadas para {ag.Nome}? Usa a cota uma única vez (com o modelo rápido, se configurado).")) return;
        Avisar($"Gerando falas para {ag.Nome}…");
        try
        {
            string soul = memoriaAgentes.LerArquivo(ag.Id, "SOUL.md");
            string instr = memoriaAgentes.LerArquivo(ag.Id, "INSTRUCTIONS.md");
            string hash = BancoFalas.CalcularHash(ag.Cargo, soul);
            string prompt = BancoFalas.PromptGerarFalas(ag, soul, instr);
            var json = await ExecutorAgente.DecidirAsync(ExecutorAgente.ParaEtapaLeve(ag), prompt, CancellationToken.None);
            bool ok = BancoFalas.SalvarSeValido(memoriaAgentes.PastaAgente(ag.Id), hash, json);
            Avisar(ok ? $"Falas do dia a dia de {ag.Nome} atualizadas." : "A IA não devolveu falas válidas.");
        }
        catch (Exception e)
        {
            Avisar($"Não foi possível gerar falas: {e.Message}");
        }
    }

    // ---------- Execução via chat (@nome / :parar)

    // Pedidos que não viram tarefa. Devolve false para seguir como pedido comum.
    async Task<bool> ComandoDoAgenteAsync(AgenteSala ag, string pedido, bool sozinho)
    {
        if (memoriaAgentes is null) return false;
        if (sozinho && pedido.ToLowerInvariant() is "decidir" or "organizar memória" or "organizar memoria")
        {
            if (motor?.Sala?.Id != ag.SalaId) Avisar($"Para isso, vá até o quarto de {ag.Nome}.");
            else await ExecutarPedidoAvulsoAsync(ag, !pedido.Equals("decidir", StringComparison.OrdinalIgnoreCase));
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
        return false;
    }

    async Task<bool> TentarChamarAgenteDaSalaAsync(string texto)
    {
        if (motor?.Sala is not Sala sala || memoriaAgentes is null || executorAgente is null) return false;

        if (string.Equals(texto.Trim(), ":parar", StringComparison.OrdinalIgnoreCase))
        {
            Fala.Clear();
            agendaVigia.PausarPorParada();
            CancelarTodosAgentes();
            DesenharPainelAgentes();
            Avisar("Agentes parados.");
            return true;
        }

        if (Forcada(texto) is string urgente)
        {
            var quem = MemoriaAgente.Chamados(urgente, memoriaAgentes.ListarDaSala(sala.Id));
            if (urgente.Length == 0 || quem.Count > 0) Fala.Clear();
            await ForcarPedidoAsync(urgente, quem, particular: false, p => p.Particular || p.SalaId == sala.Id);
            return true;
        }

        if (string.Equals(texto.Trim(), ":quadro", StringComparison.OrdinalIgnoreCase))
        {
            Fala.Clear();
            if (SalaTemQuadro(sala) || quadroKanban?.TemConteudo(sala.Id) == true || fila.Count > 0) AbrirQuadro();
            else Avisar("Coloque um Quadro de Recados no quarto para usar o Kanban.");
            return true;
        }

        if (PlanoGerente.LerAtalhoChat(texto) is string atalhoPlano)
        {
            Fala.Clear();
            if (repositorioPlanos?.ObterPendente(sala.Id) is not PlanoPendente pendente)
            {
                Avisar("Não há plano aguardando revisão neste quarto.");
                return true;
            }
            if (atalhoPlano == "revisar") AbrirRevisaoPlano(pendente);
            else if (atalhoPlano == "aprovar") _ = AprovarEExecutarPlanoAsync(pendente, null, null, criarTarefasKanban: SalaTemQuadro(sala) || quadroKanban?.TemConteudo(sala.Id) == true);
            else if (atalhoPlano == "rejeitar") RejeitarPlano(pendente);
            return true;
        }

        if (string.Equals(texto.Trim(), ":novo", StringComparison.OrdinalIgnoreCase))
        {
            if (EmConversa || decisaoAtiva is not null || agentesRodando.Count > 0) { Avisar("Aguarde a tarefa atual ou use :parar."); return true; }
            Fala.Clear();
            foreach (var ag in memoriaAgentes.ListarDaSala(sala.Id)) memoriaAgentes.LimparSessao(ag.Id);
            conversaDosAgentes.RemoveAll(f => f.SalaId == sala.Id);
            Mensagens.Document.Blocks.Clear();
            DesenharPainelAgentes();
            Avisar("Conversa nova. A memória continua.");
            return true;
        }

        var chamados = MemoriaAgente.Chamados(texto, memoriaAgentes.ListarDaSala(sala.Id));
        if (ProjetoEquipe.EhPedido(texto))
        {
            if (EntrouNaFila(chamados, texto)) { Fala.Clear(); return true; }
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
        if (!ehTodos && await ComandoDoAgenteAsync(chamados[0], pedido, chamados.Count == 1)) return true;

        if (EntrouNaFila(chamados, texto)) return true;

        InterromperIniciativa();
        foreach (var ag in chamados) ordens[ag.Id] = texto;
        FalarNaConversa(sala.Id, eu.Nome, texto, eu, meu: true);

        var cts = new CancellationTokenSource();
        andamento.Add(cts);
        reservados.UnionWith(chamados.Select(a => a.Id));
        int[] orcamento = [MaxTurnosEntreAgentes];
        try
        {
            // No @todos, o primeiro divide antes; os outros leem a divisão e trabalham juntos. Quem um colega chamou no caminho já respondeu.
            var jaFalaram = new HashSet<string>();
            if (ehTodos) await ExecutarTurnoAgenteAsync(chamados[0], eu.Nome, texto, eu, orcamento, jaFalaram, [], cts.Token, registrarNoKanban: true);
            await Task.WhenAll(chamados.Skip(ehTodos ? 1 : 0).Where(a => !jaFalaram.Contains(a.Id)).ToList().Select(async (chamado, ordem) =>
            {
                await Task.Delay(900 * ordem, cts.Token);
                await ExecutarTurnoAgenteAsync(chamado, eu.Nome, texto, eu, orcamento, jaFalaram, [], cts.Token, registrarNoKanban: !ehTodos && ordem == 0);
            }));
        }
        catch (OperationCanceledException) { }
        finally
        {
            andamento.Remove(cts);
            reservados.ExceptWith(chamados.Select(a => a.Id));
            cts.Dispose();
            DesenharPainelAgentes();
        }
        return true;
    }
}
