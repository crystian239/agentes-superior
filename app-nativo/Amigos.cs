using System.Text.Json;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;

namespace HotelAurora;

// Agente preenchido: é um agente seu, e não uma pessoa do hotel.
sealed record Amigo(string Nome, string Figura, string Lema, bool Online, string? Sala, AgenteSala? Agente = null)
{
    public string Chave => Agente is null ? Nome : Janela.ChavePv(Agente);
}

sealed record FalaPv(string De, string Texto);

// Lado direito da barra, como no Habbo antigo: lista de amigos, procura, recados e a barra verde de quem está no hotel.
public partial class Janela
{
    List<Amigo> amigos = [], pessoasAchadas = [];
    List<string> pedidos = [], enviados = [];
    Dictionary<string, List<(string De, string Texto)>> conversas = [];   // chave: nome em minúsculas
    Dictionary<string, int> novos = [];
    string abaAmigos = "amigos", conversaCom = "", ultimoSocial = "";
    int primeiraVaga, buscaAtual;
    readonly Dictionary<string, int> novosAgentes = [];   // chave do agente: respostas ainda não vistas
    readonly Dictionary<string, string> passoPv = [];      // id do agente: o passo em que está
    readonly HashSet<string> emPv = [];                    // ids trabalhando num pedido feito em particular
    // shortcut: quem entra ou sai aparece em até 20 s; para ser na hora, o servidor teria de avisar os amigos.
    readonly DispatcherTimer relogioAmigos = new() { Interval = TimeSpan.FromSeconds(20) };

    void LigarAmigos()
    {
        IconeBarra.Por(AbrirAmigos, "Amigos");
        IconeBarra.Por(ProcurarAmigos, "Procurar");
        IconeBarra.Por(AbrirRecados, "Mensagens");
        relogioAmigos.Tick += async (_, _) => await AtualizarAmigos();
        AbrirAmigos.Click += (_, _) => AbrirPainelAmigos("amigos");
        ProcurarAmigos.Click += (_, _) => AbrirPainelAmigos("procurar");
        AbrirRecados.Click += (_, _) => AlternarConversas();
        AbaAmigos.Click += (_, _) => MostrarAba("amigos");
        AbaProcurar.Click += (_, _) => MostrarAba("procurar");
        BuscaAmigo.TextChanged += async (_, _) => await Procurar();
        Barra.SizeChanged += (_, _) => DesenharBarraAmigos();
        LigarConversas();
    }

    void ZerarAmigos()
    {
        relogioAmigos.Stop(); buscaAtual++;
        amigos = []; pessoasAchadas = []; pedidos = []; enviados = []; conversas = []; novos = [];
        conversaCom = ""; ultimoSocial = ""; primeiraVaga = 0; novosAgentes.Clear();
        BuscaAmigo.Clear(); CorpoAmigos.Children.Clear(); BarraAmigos.Children.Clear(); ZerarConversas(); FecharPerfil();
        IconeBarra.Por(AbrirAmigos, "Amigos"); AbrirRecados.Visibility = Visibility.Collapsed;
    }

    async Task AtualizarAmigos()
    {
        if (rede.Token is not string token) return;
        var (codigo, r) = await rede.Pedir("/amizade");
        // Nada mudou: não redesenha, para não perder o foco nem a rolagem.
        if (codigo != 200 || rede.Token != token || r.GetRawText() == ultimoSocial) return;
        ultimoSocial = r.GetRawText();
        amigos = [.. r.Lista("amigos").Select(LerAmigo).OrderByDescending(a => a.Online).ThenBy(a => a.Nome)];
        pedidos = NomesDe(r, "pedidos"); enviados = NomesDe(r, "enviados");
        conversas = r.Campo("conversas") is JsonElement c
            ? c.EnumerateObject().ToDictionary(p => p.Name, p => p.Value.EnumerateArray().Select(m => (m.Texto("de") ?? "", m.Texto("texto") ?? "")).ToList()) : [];
        novos = r.Campo("novos") is JsonElement n ? n.EnumerateObject().ToDictionary(p => p.Name, p => p.Value.GetInt32()) : [];
        IconeBarra.Por(AbrirAmigos, "Amigos", pedidos.Count);
        Selos(); DesenharBarraAmigos(); DesenharPainelAmigos(); DesenharConversas(); DesenharPerfil();
    }

    void Selos()
    {
        IconeBarra.Por(AbrirRecados, "Mensagens", novos.Values.Sum() + novosAgentes.Values.Sum());
        AbrirRecados.Visibility = conversas.Count > 0 || Agentes().Count > 0 ? Visibility.Visible : Visibility.Collapsed;
    }

    // Agente criado, removido, começando ou terminando: a lista e a barra acompanham.
    void AgentesMudaram()
    {
        if (!Barra.IsEnabled) return;
        Selos(); DesenharBarraAmigos(); DesenharPainelAmigos(); DesenharConversas(); DesenharPerfil();
    }

    // ---------- Agentes como amigos

    internal static string ChavePv(AgenteSala ag) => PrefixoAgenteLocal + ag.Id;

    // Os seus agentes já são seus amigos: estão sempre disponíveis, em qualquer quarto.
    List<Amigo> Agentes() => [.. (memoriaAgentes?.ListarTodos() ?? []).Select(ag => new Amigo(ag.Nome, ag.Figura,
        ag.Cargo.Trim() is { Length: > 0 } cargo ? cargo : NomeProvedor(ag.Provedor), true, ag.SalaId, ag))];

    List<Amigo> TodosOsAmigos() => [.. amigos.Where(a => a.Online), .. Agentes(), .. amigos.Where(a => !a.Online)];

    AgenteSala? AgenteDaChave(string chave) => chave.StartsWith(PrefixoAgenteLocal, StringComparison.Ordinal)
        ? memoriaAgentes?.ListarTodos().FirstOrDefault(a => ChavePv(a) == chave) : null;

    int NaoLidas(string chave) => chave.StartsWith(PrefixoAgenteLocal, StringComparison.Ordinal)
        ? novosAgentes.GetValueOrDefault(chave) : novos.GetValueOrDefault(chave.ToLowerInvariant());

    List<FalaPv> LerPv(AgenteSala ag)
    {
        try { return JsonSerializer.Deserialize<List<FalaPv>>(memoriaAgentes!.LerArquivo(ag.Id, "PV.json")) ?? []; }
        catch (JsonException) { return []; }
    }

    void AnotarPv(AgenteSala ag, string de, string texto)
    {
        if (AgenteDaChave(ChavePv(ag)) is null) return;   // removido enquanto trabalhava: não recria a pasta
        var falas = LerPv(ag);
        falas.Add(new(de, texto));
        memoriaAgentes!.SalvarArquivo(ag.Id, "PV.json", JsonSerializer.Serialize(falas.TakeLast(50)));
    }

    bool Vendo(string chave) => PainelConversas.IsVisible && MesmoNome(chave, conversaCom);

    // O mesmo que chamar com @ no chat, só que a resposta volta para a conversa particular.
    async Task MandarAoAgente(AgenteSala ag, string texto)
    {
        if (texto.Equals(":parar", StringComparison.OrdinalIgnoreCase))
        {
            PararAgente(ag);
            return;
        }
        if (Forcada(texto) is string urgente)
        {
            await ForcarPedidoAsync(urgente, [ag], particular: true, p => p.Particular && p.Quem[0].Id == ag.Id);
            return;
        }
        if (await ComandoDoAgenteAsync(ag, texto, sozinho: true)) return;
        if (motor.Sala is null || executorAgente is null) return;
        if (EntrouNaFila([ag], texto, particular: true)) return;

        InterromperIniciativa();
        ordens[ag.Id] = texto;
        emPv.Add(ag.Id);
        AnotarPv(ag, eu.Nome, texto);
        DesenharPainelAmigos(); DesenharConversas();
        string? resposta = null;
        using var cts = new CancellationTokenSource();
        try { resposta = await ExecutarTurnoAgenteAsync(ag, eu.Nome, texto, eu, [MaxTurnosEntreAgentes], [], [], cts.Token, noPv: true, registrarNoKanban: true); }
        catch (OperationCanceledException) { }
        finally { emPv.Remove(ag.Id); passoPv.Remove(ag.Id); }
        Som.Tocar("mensagem");
        AnotarPv(ag, ag.Nome, resposta is null ? "Parei antes de terminar." : resposta.Length == 0 ? "Pronto." : resposta);
        string chave = ChavePv(ag);
        if (!Vendo(chave) && AgenteDaChave(chave) is not null)
        {
            novosAgentes[chave] = NaoLidas(chave) + 1;
            AbrirConversa(chave);
            Avisar($"Mensagem de {ag.Nome}.");
        }
        AgentesMudaram();
    }

    static List<string> NomesDe(JsonElement r, string campo) => [.. r.Lista(campo).Where(p => p.ValueKind == JsonValueKind.String).Select(p => p.GetString()!)];

    static Amigo LerAmigo(JsonElement a) => new(a.Texto("nome") ?? "", a.Texto("figura") ?? "", a.Texto("lema") ?? "", a.Campo("online") is { ValueKind: JsonValueKind.True }, a.Texto("sala"));

    static bool MesmoNome(string a, string b) => string.Equals(a.Trim(), b.Trim(), StringComparison.OrdinalIgnoreCase);

    // ---------- O que chega na hora

    async Task RecebeuRecado(JsonElement dm)
    {
        string de = dm.Texto("de") ?? "";
        Som.Tocar("mensagem");
        AbrirConversa(de);
        if (Vendo(de)) await rede.Pedir("/amizade", new { acao = "lido", para = de });
        else Avisar($"Mensagem de {de}.");
        await AtualizarAmigos();
    }

    async Task RecebeuAmizade(JsonElement am)
    {
        string de = am.Texto("de") ?? "";
        if (am.Texto("acao") is "pedir" or "aceitar") Som.Tocar("convite");
        if (am.Texto("acao") == "pedir") Avisar($"{de} quer ser seu amigo.");
        else if (am.Texto("acao") == "aceitar") Avisar($"{de} aceitou seu pedido de amizade.");
        await AtualizarAmigos();
    }

    // ---------- Ações

    async Task Amizade(string acao, string nome, string? aviso = null)
    {
        var (codigo, r) = await rede.Pedir("/amizade", new { acao, para = nome });
        if (codigo is not (200 or 204)) Avisar(codigo == 0 ? "O hotel não respondeu." : r.Texto("erro") ?? "Não deu certo.");
        else { if (acao is "pedir" or "aceitar") Avancar("sociavel"); if (aviso is not null) Avisar(aviso); }
        await AtualizarAmigos();
    }

    async Task MandarRecado()
    {
        string texto = Recado.Text.Trim(), para = conversaCom;
        if (texto.Length == 0 || para.Length == 0) return;
        Recado.Clear();
        if (AgenteDaChave(para) is AgenteSala agente) { await MandarAoAgente(agente, texto); return; }
        var (codigo, r) = await rede.Pedir("/mensagens", new { para, texto });
        if (codigo != 200) { Recado.Text = texto; Avisar(codigo == 0 ? "O hotel não respondeu." : r.Texto("erro") ?? "A mensagem não foi enviada."); return; }
        Som.Tocar("enviada");
        await AtualizarAmigos();
    }

    async Task Procurar()
    {
        int esta = ++buscaAtual; string texto = BuscaAmigo.Text.Trim();
        await Task.Delay(300);
        if (esta != buscaAtual) return;
        List<Amigo> lista = [];
        if (texto.Length >= 2)
        {
            var (_, r) = await rede.Pedir($"/amizade?busca={Uri.EscapeDataString(texto)}");
            if (esta != buscaAtual) return;
            lista = [.. r.Lista("achados").Select(LerAmigo)];
        }
        pessoasAchadas = lista;
        if (abaAmigos == "procurar") DesenharPainelAmigos();
    }

    async Task Seguir(Amigo a)
    {
        if (a.Sala is not string id) return;
        if (!quartos.Any(q => q.Id == id)) await ListarQuartos();
        if (quartos.FirstOrDefault(q => q.Id == id) is not Quarto quarto) { Avisar($"Não dá para ir até {a.Nome} agora."); return; }
        Alternar(null);
        await EntrarNoQuarto(quarto);
    }

    bool PodeSeguir(Amigo a) => a.Sala is not null && a.Sala != motor.Sala?.Id;

    // ---------- Painel

    void AbrirPainelAmigos(string aba)
    {
        if (PainelAmigos.IsVisible && abaAmigos == aba) { Alternar(PainelAmigos); return; }
        if (!PainelAmigos.IsVisible) Alternar(PainelAmigos);
        MostrarAba(aba);
        _ = AtualizarAmigos();
    }

    void MostrarAba(string aba)
    {
        abaAmigos = aba;
        foreach (var (botao, nome) in new[] { (AbaAmigos, "amigos"), (AbaProcurar, "procurar") })
            botao.Background = (Brush)FindResource(nome == aba ? "Verde" : "Chapa");
        DesenharPainelAmigos();
        if (aba == "procurar") BuscaAmigo.Focus();
    }

    void DesenharPainelAmigos()
    {
        if (!PainelAmigos.IsVisible) return;
        BuscaAmigo.Visibility = abaAmigos == "procurar" ? Visibility.Visible : Visibility.Collapsed;
        CorpoAmigos.Children.Clear();
        if (abaAmigos == "amigos") DesenharListaDeAmigos();
        else DesenharProcura();
    }

    void Nota(string texto) => CorpoAmigos.Children.Add(new TextBlock { Text = texto, TextWrapping = TextWrapping.Wrap, Margin = new(0, 2, 0, 8) });

    void DesenharListaDeAmigos()
    {
        foreach (var nome in pedidos)
            CorpoAmigos.Children.Add(LinhaAmigo(null, nome, "quer ser seu amigo",
                BotaoIcone("Aceitar", () => Amizade("aceitar", nome)), BotaoIcone("Recusar", () => Amizade("recusar", nome))));
        var todos = TodosOsAmigos();
        if (todos.Count == 0 && pedidos.Count == 0) Nota("Nenhum amigo ainda. Use a aba Procurar ou crie um agente.");
        foreach (var amigo in todos)
        {
            var a = amigo;
            List<Button> botoes = [BotaoIcone("Conversar", () => { Conversar(a.Chave); return Task.CompletedTask; })];
            if (PodeSeguir(a)) botoes.Add(BotaoIcone("Seguir", () => Seguir(a)));
            // Agente se remove no painel de agentes, que avisa que a memória vai junto.
            if (a.Agente is null) botoes.Add(BotaoIcone("Remover", async () => { if (Confirmar("Remover amigo", $"Tirar {a.Nome} da sua lista?")) await Amizade("remover", a.Nome); }));
            string detalhe = !a.Online ? "offline" : a.Lema is "" ? "no hotel" : a.Lema;
            if (a.Agente is AgenteSala ag)
                detalhe = agentesRodando.ContainsKey(ag.Id) ? "trabalhando" : ag.SalaId == motor.Sala?.Id ? detalhe : $"{detalhe}, em {ag.SalaNome}";
            CorpoAmigos.Children.Add(LinhaAmigo(a.Figura, a.Nome, detalhe, [.. botoes]));
        }
    }

    void DesenharProcura()
    {
        if (BuscaAmigo.Text.Trim().Length < 2) { Nota("Digite pelo menos 2 letras do nome."); return; }
        if (pessoasAchadas.Count == 0) { Nota("Ninguém com esse nome."); return; }
        foreach (var achado in pessoasAchadas)
        {
            var a = achado;
            bool amigo = amigos.Any(x => MesmoNome(x.Nome, a.Nome)), enviado = enviados.Any(x => MesmoNome(x, a.Nome));
            CorpoAmigos.Children.Add(LinhaAmigo(a.Figura, a.Nome, amigo ? "já está na sua lista" : enviado ? "pedido enviado" : "",
                amigo || enviado ? [] : [BotaoIcone("Adicionar", () => Amizade("pedir", a.Nome, $"Pedido enviado para {a.Nome}."))]));
        }
    }

    FrameworkElement LinhaAmigo(string? figura, string nome, string detalhe, params Button[] botoes)
    {
        var linha = new DockPanel { Margin = new(0, 0, 0, 6) };
        if (figura is not null) { var cabeca = Cabeca(figura); cabeca.Margin = new(0, 0, 8, 0); DockPanel.SetDock(cabeca, Dock.Left); linha.Children.Add(cabeca); }
        var acoes = new StackPanel { Orientation = Orientation.Horizontal };
        foreach (var botao in botoes) acoes.Children.Add(botao);
        DockPanel.SetDock(acoes, Dock.Right); linha.Children.Add(acoes);
        var textos = new StackPanel { VerticalAlignment = VerticalAlignment.Center };
        textos.Children.Add(new TextBlock { Text = nome, FontWeight = FontWeights.Bold, TextTrimming = TextTrimming.CharacterEllipsis });
        if (detalhe.Length > 0) textos.Children.Add(new TextBlock { Text = detalhe, FontSize = 10, TextTrimming = TextTrimming.CharacterEllipsis });
        linha.Children.Add(textos);
        return linha;
    }

    static Button BotaoIcone(string nome, Func<Task> faz)
    {
        var botao = new Button { MinWidth = 28, MinHeight = 28 };
        IconeBarra.Por(botao, nome);
        botao.Click += async (_, _) => await faz();
        return botao;
    }

    Image Cabeca(string figura, int dir = 2) => Retrato(figura, dir, new Int32Rect(60, 58, 40, 36));

    // Um pedaço do boneco; a roupa pode ainda estar baixando.
    Image Retrato(string figura, int dir, Int32Rect corte)
    {
        var imagem = new Image { Width = corte.Width, Height = corte.Height };
        RenderOptions.SetBitmapScalingMode(imagem, BitmapScalingMode.NearestNeighbor);
        void Pintar(int restam)
        {
            if (motor.Roupas.Compor(figura is "" ? VisualPadrao : figura, dir, new Pose { Base = "std" }) is Imagem img)
                imagem.Source = new CroppedBitmap(img.ParaWpf(), corte);
            else if (restam > 0) Depois(.2, () => Pintar(restam - 1));
        }
        Pintar(50);
        return imagem;
    }

    // ---------- Barra verde

    void DesenharBarraAmigos()
    {
        BarraAmigos.Children.Clear();
        if (!Barra.IsEnabled) return;
        // Cabem tantas vagas quantas sobrarem ao lado da caixa de conversa, até três.
        int vagas = Math.Clamp((int)((Barra.ActualWidth - 850) / 112), 0, 3);
        if (vagas == 0) return;
        var noHotel = TodosOsAmigos().Where(a => a.Online).OrderByDescending(a => NaoLidas(a.Chave) > 0).ToList();
        primeiraVaga = Math.Clamp(primeiraVaga, 0, Math.Max(0, noHotel.Count - vagas));
        BarraAmigos.Children.Add(Seta("Esquerda", "Amigos anteriores", -1, primeiraVaga > 0));
        for (int i = 0; i < vagas; i++) BarraAmigos.Children.Add(primeiraVaga + i < noHotel.Count ? Vaga(noHotel[primeiraVaga + i]) : VagaLivre());
        BarraAmigos.Children.Add(Seta("Direita", "Próximos amigos", 1, primeiraVaga + vagas < noHotel.Count));
    }

    Button Seta(string icone, string nome, int passo, bool ativa)
    {
        var desenho = new System.Windows.Shapes.Path
        {
            Data = System.Windows.Media.Geometry.Parse(icone == "Esquerda" ? "M10,3 L5,8 L10,13" : "M6,3 L11,8 L6,13"),
            Stroke = Brushes.White,
            StrokeThickness = 2,
            StrokeLineJoin = PenLineJoin.Round,
            StrokeStartLineCap = PenLineCap.Round,
            StrokeEndLineCap = PenLineCap.Round,
            Width = 16,
            Height = 16,
            SnapsToDevicePixels = true,
            UseLayoutRounding = true,
            HorizontalAlignment = HorizontalAlignment.Center,
            VerticalAlignment = VerticalAlignment.Center,
        };
        var seta = new Button
        {
            Content = desenho,
            Style = (Style)FindResource("BotaoBarra"),
            Width = 20,
            Height = 40,
            Padding = new(0),
            IsEnabled = ativa,
            ToolTip = nome,
        };
        AutomationProperties.SetName(seta, nome);
        seta.Click += (_, _) => { primeiraVaga += passo; DesenharBarraAmigos(); };
        return seta;
    }

    Button NovaVaga(UIElement figura, string texto, string descricao)
    {
        var dentro = new DockPanel();
        DockPanel.SetDock(figura, Dock.Left); dentro.Children.Add(figura);
        dentro.Children.Add(new TextBlock { Text = texto, TextWrapping = TextWrapping.Wrap, TextTrimming = TextTrimming.CharacterEllipsis, FontSize = 10, VerticalAlignment = VerticalAlignment.Center, Margin = new(4, 0, 0, 0) });
        var vaga = new Button { Content = dentro, Style = (Style)FindResource("VagaAmigo"), ToolTip = descricao };
        AutomationProperties.SetName(vaga, descricao);
        return vaga;
    }

    Button VagaLivre()
    {
        var figura = new Image { Source = new BitmapImage(new Uri("pack://application:,,,/HotelAurora;component/icones/vaga.png")), Width = 31, Height = 34 };
        RenderOptions.SetBitmapScalingMode(figura, BitmapScalingMode.NearestNeighbor);
        var vaga = NovaVaga(figura, "Procurar amigos", "Procurar amigos");
        vaga.Click += (_, _) => AbrirPainelAmigos("procurar");
        return vaga;
    }

    Button Vaga(Amigo a)
    {
        int quantos = NaoLidas(a.Chave);
        var cabeca = Cabeca(a.Figura);
        cabeca.VerticalAlignment = VerticalAlignment.Center;
        cabeca.SnapsToDevicePixels = true;
        cabeca.UseLayoutRounding = true;
        var vaga = NovaVaga(cabeca, quantos > 0 ? $"{a.Nome} ({quantos})" : a.Nome, quantos > 0 ? $"{a.Nome}, {quantos} {(quantos == 1 ? "mensagem nova" : "mensagens novas")}" : a.Nome);
        vaga.Click += (_, _) =>
        {
            var menu = new ContextMenu { PlacementTarget = vaga, Placement = System.Windows.Controls.Primitives.PlacementMode.Top };
            void Item(string nome, Action faz) { var i = new MenuItem { Header = nome }; i.Click += (_, _) => faz(); menu.Items.Add(i); }
            Item("Conversar", () => Conversar(a.Chave));
            if (PodeSeguir(a)) Item("Seguir", () => _ = Seguir(a));
            if (a.Agente is AgenteSala ag)
            {
                if (ag.SalaId == motor.Sala?.Id) Item("Chamar no chat", () => { Fala.Text = $"@{ag.Apelido} "; Fala.CaretIndex = Fala.Text.Length; Fala.Focus(); });
                if (agentesRodando.ContainsKey(ag.Id)) Item("Parar", () => _ = MandarAoAgente(ag, ":parar"));
            }
            else if (presentes.Any(p => MesmoNome(p.Nome, a.Nome))) Item("Sussurrar", () => { Fala.Text = $":sussurrar {a.Nome} "; Fala.CaretIndex = Fala.Text.Length; Fala.Focus(); });
            menu.IsOpen = true;
        };
        return vaga;
    }
}
