using System.ComponentModel;
using System.Globalization;
using System.IO;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Documents;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;

namespace HotelAurora;

sealed record Pessoa(string Id, string Nome);

public partial class Janela : Window
{
    const string VisualPadrao = "hd-180-10.hr-100-45.ch-255-92.lg-280-82.sh-305-62";
    static readonly (Regex, string)[] Rostos = [(new(@">:\(|😠"), "agr"), (new(@":-?\(|😢"), "sad"), (new(@":-?o\b|😮", RegexOptions.IgnoreCase), "srp"), (new(@":-?[)D]|😀|🙂"), "sml")];
    static readonly Regex Agente = new(@"^:(claude|codex|antigravity|muse)(?=\s|$)", RegexOptions.IgnoreCase);
    static readonly Dictionary<string, string> Atalhos = new()
    {
        ["o/"] = "Acenar", [":wave"] = "Acenar", [":acenar"] = "Acenar", [":sit"] = "Sentar", [":sentar"] = "Sentar", [":stand"] = "Levantar", [":levantar"] = "Levantar",
        [":idle"] = "Dormir", [":dormir"] = "Dormir", [":acordar"] = "Acordar", [":kiss"] = "Beijo", [":beijo"] = "Beijo", [":laugh"] = "Rir", [":rir"] = "Rir", [":d"] = "Rir",
        [":jump"] = "Pular", [":pular"] = "Pular", ["_b"] = "Curtir", [":dance"] = "Dançar", [":dancar"] = "Dançar",
    };

    Servidor? servidor;
    Rede rede = null!;
    Catalogo catalogo = null!;
    Motor motor = null!;
    readonly Dictionary<string, Planta> plantas = [];
    readonly List<JsonElement> publicas = [];
    JsonElement? quartoInicial;
    readonly Boneco eu = new("", VisualPadrao, (0, 0));
    List<Pessoa> presentes = [];   // os outros no chat da sala: para quem dá para sussurrar
    HashSet<string> bloqueados = [];
    List<Quarto> quartos = [];
    const double TetoBalao = 56, SegundosOciosoBalao = 18, PassoSubidaOcioso = 28;
    readonly DispatcherTimer relogioBaloes = new() { Interval = TimeSpan.FromSeconds(1.5) };
    DateTime ultimoBalaoEm = DateTime.UtcNow;
    int entrada;   // aumenta a cada pedido de quarto, para o mais novo valer

    public Janela()
    {
        InitializeComponent(); LigarLoja(); LigarAgentes(); LigarWired(); LigarQuartos();
        relogioBaloes.Tick += (_, _) => SubirBaloesOciosos();
        relogioBaloes.Start();
        Loaded += async (_, _) => { try { await Ligar(); } catch (Exception e) { Estado.Text = e.Message; } };
        Closed += (_, _) => { relogioBaloes.Stop(); PararVigiaNoFechamento(); FecharQuadro(); LembrarLugares(); CancelarTodosAgentes(saindo: true); Som.Calar(); wired?.Dispose(); rede?.Sair(); servidor?.Dispose(); };
        Entrar.Click += async (_, _) => await Autenticar();
        Trocar.Click += (_, _) => MostrarFormulario(SoCriar.Visibility != Visibility.Visible);
        foreach (var (botao, nome) in new[] { (AbrirQuartos, "Quartos"), (AbrirCatalogo, "Catálogo"), (AbrirInventario, "Inventário"), (AbrirHistorico, "Conversa"), (Acoes, "Ações"), (AbrirIAs, "Agentes"), (AbrirJogos, "Jogos"), (SairDaConta, "Sair"), (AbrirRadio, "Rádio") })
            IconeBarra.Por(botao, nome);
        LigarRadio();
        AbrirJogos.Click += (_, _) => { if (!MandarAoWired("jogos")) Avisar("O quarto ainda está abrindo. Tente de novo em instantes."); };
        AbrirHistorico.Click += (_, _) => { Alternar(Historico); Mensagens.ScrollToEnd(); };
        Acoes.Click += (_, _) => MostrarAcoes(Acoes);
        SairDaConta.Click += async (_, _) => { if (!Confirmar("Sair", "Sair da conta?")) return; agendaVigia.TrocarSala(null); FecharQuadro(); SairDoWired(); CancelarTodosAgentes(); FecharJanelasSoltas(); ZerarAmigos(); projetos.Clear(); ordens.Clear(); conversaDosAgentes.Clear(); await rede.Pedir("/conta", new { acao = "sair" }); rede.Sair(); rede.Token = null; motor.Sala = null; await PedirConta(); };
        Fala.TextChanged += (_, _) =>
        {
            var lida = LerFala(Fala.Text, presentes);
            Fala.MaxLength = Agente.IsMatch(Fala.Text) || lida.Modo != "sussurrar" && EhComandoAgenteDaSala(Fala.Text[lida.Prefixo..]) ? 1014 : lida.Prefixo + 120;
            eu.Estado = string.IsNullOrWhiteSpace(Fala.Text) ? null : "Escrevendo";
        };
        LigarMencoes();
        LigarAmigos();
        LigarPerfil();
        LinhaDaBarra.SizeChanged += (_, _) => CentralizarFala();
        BarraEsquerda.SizeChanged += (_, _) => CentralizarFala();
        BarraDireita.SizeChanged += (_, _) => CentralizarFala();
        Fala.KeyDown += async (_, e) => { if (e.Key == Key.Enter && !e.IsRepeat) { e.Handled = true; await Falar(Keyboard.Modifiers == ModifierKeys.Shift); } };
        // Apagar logo depois de ":sussurrar nome " tira o comando inteiro, como no Habbo.
        Fala.PreviewKeyDown += (_, e) =>
        {
            if (e.Key != Key.Back || Fala.SelectionLength > 0 || Fala.CaretIndex != Fala.Text.Length || !Fala.Text.EndsWith(' ')) return;
            var lida = LerFala(Fala.Text, presentes);
            if (lida.Prefixo == Fala.Text.Length) { Fala.Clear(); e.Handled = true; }
        };
        Palco.MouseMove += (_, e) => Mexeu(Ponto(e));
        Palco.MouseLeave += (_, _) => { if (motor is not null && !Palco.IsMouseCaptured) motor.Mouse = null; };
        Palco.MouseLeftButtonDown += Apertou;
        Palco.MouseLeftButtonUp += Soltou;
        Palco.MouseWheel += (_, e) => { if (motor?.Sala is not null && !cameraTravada && !SobrePainel(e)) { var (x, y) = Ponto(e); motor.Aproximar(Math.Sign(e.Delta), x, y); } };
    }

    // ---------- Início e conta

    async Task Ligar()
    {
        string pasta = Servidor.Pasta() ?? throw new InvalidOperationException("Deixe o HotelAurora.exe na pasta do projeto do hotel, junto do servidor.mjs.");
        InicializarAgentes(pasta);
        string? remoto = Environment.GetEnvironmentVariable("AURORA_SERVIDOR");
        if (string.IsNullOrWhiteSpace(remoto))
        {
            try { servidor = new Servidor(pasta, Assinaturas.PastasClis()); }
            catch (Win32Exception) { throw new InvalidOperationException("Não achei o Node.js. Instale pelo site nodejs.org e abra de novo."); }
            rede = new Rede(await servidor.Endereco(), Path.Combine(pasta, "cache", "sessao-app.bin"));
        }
        else
        {
            if (!Uri.TryCreate(remoto, UriKind.Absolute, out var url) || url.Scheme != "https" || url.UserInfo.Length != 0)
                throw new InvalidOperationException("AURORA_SERVIDOR deve ser o endereço HTTPS do Hotel.");
            string origem = url.GetLeftPart(UriPartial.Authority);
            string chave = Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(System.Text.Encoding.UTF8.GetBytes(origem)));
            rede = new Rede(origem, Path.Combine(pasta, "cache", $"sessao-{chave}.bin"));
        }
        Estado.Text = "Carregando móveis e roupas…";
        var (moveis, figura, dancas) = (rede.Dados("moveis"), rede.Dados("figura"), rede.Dados("dancas"));
        using (var fluxo = typeof(Janela).Assembly.GetManifestResourceStream("dados.json")!) quartoInicial = Programa.LerDados(fluxo, plantas, publicas, indice);
        catalogo = new Catalogo(await moveis);
        motor = new Motor(new Figurino(await figura, await dancas, rede.Baixar), rede.Baixar);
        motor.BolaParou += m =>
        {
            if (motor.Sala is { Publica: false } s && m.Id != "")
                _ = rede.Pedir("/salas", new { acao = "movel", chave = rede.Chave, sala = s.Id, op = "bola", movelId = m.Id, x = m.X, y = m.Y, z = m.Z });
        };
        motor.Gol += async (bola, cor) =>
        {
            var trave = (bola.X, bola.Y);
            MandarAoWired("gol", new() { ["id"] = bola.Id, ["cor"] = cor });
            await Task.Delay(1800);
            motor.VoltarAoMeio(bola, trave);
        };
        rede.Chegou += Chegou; motor.Passou += (b, de, para) => MandarAoWired("passo", new() { ["id"] = NoWired(b), ["de"] = Casa(de), ["para"] = Casa(para) });
        rede.Caiu += () => { EsquecerTroca(); Presenca.Text = "Conectando ao chat…"; };
        CompositionTarget.Rendering += Quadro;
        rede.Lembrar();
        _ = ConferirAtualizacaoAsync();
        await PedirConta();
    }

    async Task ConferirAtualizacaoAsync()
    {
        var nova = await Atualizacao.VerificarAsync();
        if (nova is null) return;
        var tela = new TelaAtualizacao(this, nova);
        tela.ShowDialog();
        if (tela.ReiniciarAgora) Close();
    }

    async Task PedirConta()
    {
        Barra.IsEnabled = false; Entrada.Visibility = Visibility.Visible; Alternar(null); Selecionar(null);
        var (codigo, r) = await rede.Pedir("/conta");
        if (codigo != 200) { Estado.Text = "O hotel não respondeu. Feche e abra de novo."; return; }
        if (r.Int("autenticado") != 0 && r.Campo("estado") is JsonElement estado) { await Entrou(estado); return; }
        SoConvite.Tag = r.Int("convite") != 0;
        MostrarFormulario(false);
    }

    void MostrarFormulario(bool criar)
    {
        static Visibility Ver(bool v) => v ? Visibility.Visible : Visibility.Collapsed;
        Formulario.Visibility = Visibility.Visible; SoCriar.Visibility = Ver(criar); SoConvite.Visibility = Ver(criar && SoConvite.Tag is true);
        Estado.Text = criar ? "Crie sua conta para jogar." : "Entre com a sua conta para jogar.";
        Entrar.Content = criar ? "Criar conta" : "Entrar"; Trocar.Content = criar ? "Já tenho conta" : "Criar conta";
        Usuario.Focus();
    }

    async Task Autenticar()
    {
        bool criar = SoCriar.Visibility == Visibility.Visible; string usuario = Usuario.Text.Trim();
        if (usuario.Length < 3 || Senha.Password.Length < 4) { Estado.Text = "Usuário com 3 letras ou mais e senha com 4 ou mais."; return; }
        Entrar.IsEnabled = false;
        var estadoLocal = criar && quartoInicial is JsonElement qi ? new { salas = new[] { Sala.MontarQuartoInicial(qi, catalogo, plantas) } } : null;
        var (codigo, r) = await rede.Pedir("/conta", new { acao = criar ? "registrar" : "entrar", usuario, senha = Senha.Password, nome = NomeNovo.Text.Trim() is { Length: > 0 } n ? n : usuario, convite = Convite.Text.Trim(), estadoLocal });
        Entrar.IsEnabled = true;
        if (codigo is not (200 or 201) || r.Texto("token") is not string token || r.Campo("estado") is not JsonElement estado)
        {
            Estado.Text = codigo == 0 ? "O hotel não respondeu. Tente de novo." : r.Texto("erro") ?? "Não foi possível entrar.";
            return;
        }
        Senha.Clear(); rede.Token = token;
        await Entrou(estado);
    }

    async Task Entrou(JsonElement estado)
    {
        eu.Nome = estado.Texto("nome") ?? "Visitante"; eu.Figura = estado.Texto("figura") is { Length: > 0 } f ? f : VisualPadrao; eu.Lema = estado.Texto("lema") ?? "";
        CabecaEmAcoes();
        bloqueados = [.. estado.Lista("bloqueados").Where(b => b.ValueKind == JsonValueKind.String).Select(b => Simples(b.GetString()!))];
        Entrada.Visibility = Visibility.Collapsed; Barra.IsEnabled = true;
        relogioAmigos.Start(); _ = AtualizarAmigos();
        contaDoWired = estado; perfilNovo.Clear(); contaNoWired = false; minhaConta = estado.Texto("donoId"); quartos = [];
        favoritas = [.. estado.Lista("favoritas").Where(f => f.ValueKind == JsonValueKind.String).Select(f => f.GetString()!)];
        await ListarQuartos();
        await EntrarNoQuarto(quartos.FirstOrDefault(q => q.Meu) ?? quartos.First(q => q.Publica is not null));
        if (!quartos.Any(q => q.Meu)) { AbasQuartos.SelectedIndex = 1; Alternar(Quartos); }
    }

    // ---------- Quartos

    // "chegada": o teleporte por onde se sai, no lugar da porta.
    async Task EntrarNoQuarto(Quarto q, string? chegada = null)
    {
        if (motor.Sala?.Id == q.Id) return;
        int pedido = ++entrada;
        Task<(int, JsonElement)> Tentar(string senha) => rede.Pedir("/salas-acesso", new { acao = "entrar", sala = q.Id, senha });
        var (codigo, r) = await Tentar("");
        if (codigo == 403 && r.Texto("erro") == "senha")
        {
            if (Perguntar($"Senha de \"{q.Nome}\":") is not string senha) return;
            (codigo, r) = await Tentar(senha);
        }
        if (codigo == 202 && r.Texto("campainha") is string campainha)
        {
            Avisar("Tocando a campainha… aguarde o dono aceitar.", 30);
            string? resposta = null;
            for (int i = 0; i < 30 && resposta is not ("aceito" or "recusado"); i++)
            {
                await Task.Delay(1000);
                if (pedido != entrada) return;
                resposta = (await rede.Pedir($"/salas-acesso?campainha={Uri.EscapeDataString(campainha)}")).Corpo.Texto("status");
            }
            if (resposta != "aceito") { Avisar(resposta == "recusado" ? "Sua entrada foi recusada." : "Ninguém respondeu à campainha."); return; }
            codigo = 200;
        }
        if (codigo != 200)
        {
            Avisar(codigo == 0 ? "O hotel não respondeu." : codigo == 409 ? "Esta sala está lotada no momento." : r.Texto("erro") switch
            {
                "invisivel" => "Esta sala está invisível para visitantes.", "banido" => "Você está banido desta sala.",
                "ausente" => "O dono não está na sala para atender a campainha.", "senha" => "Senha incorreta.", _ => "Não foi possível entrar nesta sala.",
            });
            return;
        }
        JsonElement? cru = q.Publica is null ? (await rede.Pedir($"/salas?id={Uri.EscapeDataString(q.Id)}")).Corpo.Campo("sala") : null;
        Sala? sala = q.Publica is JsonElement p ? Sala.Montar(p, catalogo, plantas) : cru is JsonElement s ? Sala.De(s, catalogo, plantas) : null;
        if (pedido != entrada) return;
        if (sala is null) { Avisar("Não foi possível carregar esta sala."); return; }
        sala.Id = q.Id;
        eu.Casa = sala.Porta; eu.Dir = sala.Planta.DirEntrada;
        var saida = chegada is null ? null : sala.Moveis.FirstOrDefault(m => m.Id == chegada);
        if (saida is not null) { eu.Casa = EntradaDe(saida, sala.Info(saida)).Dentro; eu.Dir = saida.Dir; saida.Estado = 2; }
        possoAqui = []; dono = q.Meu; ConfigurarSala.Visibility = dono ? Visibility.Visible : Visibility.Collapsed;
        DonoSala.Text = q.Dono; DonoSala.Visibility = dono ? Visibility.Collapsed : Visibility.Visible;
        janelaTroca?.Close(); CancelarTodosAgentes(trocandoDeQuarto: true); SairDoWired(); FecharPerfil(); LembrarLugares();
        motor.Entrar(sala, eu); Selecionar(null); SincronizarAgentesNaSala(); DesenharPainelAgentes(); AtualizarJanelaQuadroParaSala(); AgendarBoasVindas(sala);
        if (Loja.IsVisible) Alternar(null);
        NomeSala.Text = sala.Nome; Presenca.Text = "Conectando ao chat…";
        Baloes.Children.Clear(); Mensagens.Document.Blocks.Clear(); presentes = [];
        rede.EntrarNoChat(sala.Id, () => eu);
        // Entra andando pela porta.
        var (px, py) = sala.Porta;
        var (ax, ay) = eu.Dir switch { 0 => (px, py - 1), 4 => (px, py + 1), 6 => (px - 1, py), _ => (px + 1, py) };
        if (saida is null) motor.Andar(eu, ax, ay);
        await EntrarNoWired(sala, cru, pedido);
    }

    // ---------- O que chega do servidor

    void Chegou(JsonElement m)
    {
        if (m.Campo("dm") is JsonElement dm) { _ = RecebeuRecado(dm); return; }
        if (m.Campo("conviteIA") is not null) { Som.Tocar("convite"); Avisar("Convite recebido. Responda em Times de IA.", 12); return; }
        if (m.Campo("amizade") is JsonElement am) { _ = RecebeuAmizade(am); return; }
        if (m.Campo("troca") is JsonElement tr) { ReceberTroca(tr); return; }
        if (motor.Sala is null) return;
        if (m.Texto("chave") is not null) { if (m.Campo("convidado") is JsonElement posso) LerConvite(posso); return; }
        if (m.Campo("pessoas") is not null) Sincronizar([.. m.Lista("pessoas")]);
        else if (m.Campo("avatar") is JsonElement a) ReceberBoneco(a);
        else if (m.Campo("salaEvento") is JsonElement s) ReceberMovel(s);
        else if (m.Campo("wiredSync") is JsonElement w) MandarAoWired("rede", new() { ["m"] = w });
        else if (m.Campo("campainha") is JsonElement c) _ = Atender(c);
        else if (m.Campo("moderacao") is JsonElement mod)
        {
            if (mod.Campo("pode") is JsonElement pode)
            {
                LerConvite(pode);
                Avisar(possoAqui.Count == 0 ? "O dono tirou o seu convite." : "O dono convidou você: " + string.Join(", ", PodeConvidado.Where(p => possoAqui.Contains(p.Id)).Select(p => p.Nome.ToLowerInvariant())) + ".", 10);
                return;
            }
            if (mod.Texto("acao") == "silenciar") { Avisar($"Você foi silenciado nesta sala por {mod.Int("minutos")} minutos."); return; }
            Avisar(mod.Texto("acao") == "banir" ? "Você foi banido desta sala." : "Você foi expulso desta sala.");
            _ = EntrarNoQuarto(quartos.First(q => q.Publica is not null));
        }
        else if (m.Campo("interacao") is JsonElement i)
        {
            if (i.Texto("paraId") == rede.Id && i.Texto("tipo") is string t)
            {
                Som.Tocar("respeito");
                Avisar(i.Texto("deNome") + t switch { "respeitar" => " respeitou você!", "acenar" => " acenou para você.", "beijar" => " mandou um beijo!", _ => " passou um item para você." });
            }
        }
        else if (m.Texto("texto") is not null) Balao(m);
    }

    async Task Atender(JsonElement c)
    {
        Som.Tocar("campainha");
        bool aceitar = Dialogo.Show(this, $"{c.Texto("nome")} tocou a campainha. Deixar entrar?", "Campainha", MessageBoxButton.YesNo, MessageBoxImage.Question) == MessageBoxResult.Yes;
        await rede.Pedir("/salas-acesso", new { acao = "campainha_responder", id = c.Texto("id"), aceitar });
    }

    void Sincronizar(List<JsonElement> pessoas)
    {
        var sala = motor.Sala!; var outros = pessoas.Where(p => p.Texto("id") != rede.Id).ToList();
        motor.Bonecos.RemoveAll(b => b.Sessao is not null && !b.Sessao.StartsWith(PrefixoAgenteLocal, StringComparison.Ordinal) && !b.Sessao.StartsWith(PrefixoWired, StringComparison.Ordinal) && !outros.Any(p => p.Texto("id") == b.Sessao));
        foreach (var p in outros)
        {
            string id = p.Texto("id")!;
            if (motor.Bonecos.Any(b => b.Sessao == id)) continue;
            var av = p.Campo("avatar") ?? default; var (px, py) = sala.Porta;
            (int X, int Y) casa = av.Num("x") is not null && sala.Apoio(av.Int("x"), av.Int("y")) is not null ? (av.Int("x"), av.Int("y"))
                : new[] { (px + 1, py), (px + 2, py), (px + 1, py + 1) }.Where(c => sala.Apoio(c.Item1, c.Item2) is not null && !motor.Ocupada(c.Item1, c.Item2)).FirstOrDefault((px, py));
            motor.Chegar(new(p.Texto("nome") ?? "Visitante", av.Texto("figura") ?? VisualPadrao, casa, (av.Int("dir", 2) % 8 + 8) % 8)
            {
                Sessao = id, Lema = av.Texto("lema") ?? "", Danca = av.Int("danca"), NoChao = av.Int("noChao") != 0, Dormindo = av.Int("dormindo") != 0, Item = av.Int("handitem"), Solto = av.Int("solto") != 0,
            });
        }
        Presenca.Text = "";   // conectado: só o nome do quarto
        presentes = [.. outros.Select(p => new Pessoa(p.Texto("id")!, p.Texto("nome") ?? ""))];
        DesenharPerfil();
        if (PainelIAs.IsVisible) DesenharPainelAgentes();
    }

    void ReceberBoneco(JsonElement e)
    {
        if (motor.Bonecos.FirstOrDefault(b => b.Sessao is not null && b.Sessao == e.Texto("id")) is not Boneco a) return;
        if (PainelIAs.IsVisible && e.Texto("nome") is string novoNome && novoNome != a.Nome) { a.Nome = novoNome; DesenharPainelAgentes(); }
        a.Nome = e.Texto("nome") ?? a.Nome; a.Figura = e.Texto("figura") ?? a.Figura; a.Lema = e.Texto("lema") ?? a.Lema;
        if (a == vendo) DesenharPerfil();
        if (e.Num("dir") is double d && a.Base is "std") a.Dir = ((int)d % 8 + 8) % 8;
        a.Danca = e.Int("danca", a.Danca); a.NoChao = e.Int("noChao", a.NoChao ? 1 : 0) != 0; a.Dormindo = e.Int("dormindo", a.Dormindo ? 1 : 0) != 0; a.Solto = e.Int("solto", a.Solto ? 1 : 0) != 0;
        a.Item = e.Int("handitem", a.Item); a.Bebendo = e.Num("bebendo") ?? a.Bebendo;
        if (e.Texto("gesto") is string g) { a.Gesto = g; a.Restante = g == "Pular" ? 1 : 2; }
        if (e.Num("aceno") > 0) a.Aceno = e.Num("aceno")!.Value;
        var destino = e.Lista("destino").Where(v => v.ValueKind == JsonValueKind.Number).Select(v => (int)v.GetDouble()).ToArray();
        if (destino.Length == 2) { if (!motor.Andar(a, destino[0], destino[1]) && motor.Sala!.Apoio(destino[0], destino[1]) is not null) motor.Levar(a, destino[0], destino[1]); }
        else if (e.Num("x") is not null && e.Num("y") is not null && a.Casa != (e.Int("x"), e.Int("y")) && motor.Sala!.Apoio(e.Int("x"), e.Int("y")) is not null) motor.Levar(a, e.Int("x"), e.Int("y"));
    }

    void ReceberMovel(JsonElement e)
    {
        var sala = motor.Sala!; string? op = e.Texto("op");
        if (op is "planta" or "atualizada" or "decorar") { _ = Recarregar(sala.Id); return; }
        if (op == "excluida") { if (!dono) Avisar("Este quarto foi excluído pelo dono."); _ = EntrarNoQuarto(quartos.First(q => q.Publica is not null)); return; }
        if (op == "recolher_tudo") { sala.Moveis.Clear(); motor.Colocando = null; Selecionar(null); motor.Assentar(); DesenharPainelAgentes(); return; }
        if (op == "colocar")
        {
            if (e.Campo("movel") is JsonElement novo && Movel.De(novo) is { } n && catalogo.Ver(n.Classe) is not null) { sala.Moveis.Add(n); motor.Assentar(); DesenharPainelAgentes(); ReagirMovelNovo(sala, n); }
            return;
        }
        var alvo = e.Campo("movel") is JsonElement x ? Movel.De(x) : null;
        var m = sala.Moveis.FirstOrDefault(o => o.Id != "" && o.Id == e.Texto("movelId"))
            ?? sala.Moveis.FirstOrDefault(o => alvo is not null && o.Classe == alvo.Classe && o.Lado == alvo.Lado && (o.X, o.Y, o.Z, o.Linha, o.Pos) == (alvo.X, alvo.Y, alvo.Z, alvo.Linha, alvo.Pos));
        if (m is null) return;
        var de = ((double)m.X, (double)m.Y, m.Z);
        if (op == "guardar") { sala.Moveis.Remove(m); if (motor.Colocando?.Movel == m) motor.Colocando = null; if (motor.Selecionado == m) Selecionar(null); DesenharPainelAgentes(); }
        else if (op == "usar") { m.Estado = e.Int("estado", m.Estado); m.Desde = motor.Tempo; }
        else if (op == "girar") { motor.Pular(m, m.Dir); m.Dir = e.Int("dir", m.Dir); m.Z = e.Num("z") ?? m.Z; }
        else if (op == "mover" && e.Campo("lugar") is JsonElement l)
        {
            m.X = l.Int("x", m.X); m.Y = l.Int("y", m.Y); m.Z = l.Num("z") ?? m.Z; m.Dir = l.Int("dir", m.Dir);
            m.Lado = l.Texto("lado") ?? m.Lado; m.Linha = l.Num("linha") ?? m.Linha; m.Pos = l.Num("pos") ?? m.Pos; m.Alt = l.Num("alt") ?? m.Alt;
            if (m.Lado is null) motor.Deslizar(m, de, Math.Max(250, e.Num("ms") ?? 0));
        }
        else if (op == "bola" && Motor.EhBola(m))
        {
            m.X = e.Int("x", m.X); m.Y = e.Int("y", m.Y); m.Z = e.Num("z") ?? m.Z;
            motor.Deslizar(m, de, 350);
            sala.Mudou();
            return;
        }
        motor.Assentar();
    }

    // O dono mudou a planta, as cores ou a sala inteira: busca de novo e mantém quem está nela.
    async Task Recarregar(string id)
    {
        var (_, r) = await rede.Pedir($"/salas?id={Uri.EscapeDataString(id)}");
        if (motor.Sala?.Id != id || r.Campo("sala") is not JsonElement s || Sala.De(s, catalogo, plantas) is not Sala nova) return;
        nova.Id = id; Selecionar(null); motor.Trocar(nova); NomeSala.Text = nova.Nome;
        SincronizarAgentesNaSala(); ReformarNoWired(s, nova);
    }

    // ---------- Conversa

    // Como no Habbo, o jeito de falar vai escrito no começo da própria mensagem.
    internal static (string Modo, Pessoa? Para, string Texto, int Prefixo) LerFala(string digitado, IReadOnlyList<Pessoa> presentes)
    {
        var comando = Regex.Match(digitado, @"^\s*:(sussurrar|whisper|gritar|shout)(\s+|$)", RegexOptions.IgnoreCase);
        if (!comando.Success) return ("falar", null, digitado.Trim(), 0);
        string resto = digitado[comando.Length..];
        if (comando.Groups[1].Value.ToLowerInvariant() is "gritar" or "shout") return ("gritar", null, resto.Trim(), comando.Length);
        // O nome no hotel pode ter espaço: vale o mais comprido de quem está na sala.
        var quem = presentes.OrderByDescending(p => p.Nome.Length).FirstOrDefault(p =>
            resto.StartsWith(p.Nome, StringComparison.OrdinalIgnoreCase) && (resto.Length == p.Nome.Length || resto[p.Nome.Length] == ' '));
        if (quem is null) return ("sussurrar", null, resto.Trim(), comando.Length);
        int prefixo = comando.Length + Math.Min(resto.Length, quem.Nome.Length + 1);
        return ("sussurrar", quem, digitado[prefixo..].Trim(), prefixo);
    }

    static string Simples(string t) => new([.. t.Trim().Normalize(NormalizationForm.FormD).Where(c => CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark).Select(char.ToLowerInvariant)]);

    void Balao(JsonElement m)
    {
        string modo = m.Texto("modo") ?? "falar", nome = m.Texto("nome") ?? "", texto = m.Texto("texto")!; bool meu = m.Texto("de") == rede.Id;
        if (m.Campo("agente") is not null)
        {
            // Resposta a um convidado: sai da boca do agente no PC do dono e, para os outros, do dono.
            var boca = motor.Bonecos.FirstOrDefault(b => meu && Local(b) && b.Nome == nome) ?? (meu ? eu : motor.Bonecos.FirstOrDefault(b => b.Sessao == m.Texto("de")));
            BalaoLocal(nome, texto, boca, ehMeu: false);
            if (motor.Sala is Sala daqui) Anotar(daqui.Id, meu ? nome : $"{nome} (agente de outro jogador)", texto);
            return;
        }
        if (!meu && bloqueados.Contains(Simples(nome))) return;
        var quem = meu ? eu : motor.Bonecos.FirstOrDefault(a => a.Sessao == m.Texto("de"));
        BalaoLocal(nome, texto, quem, modo, m.Texto("para"), meu);
        if (!meu && (m.Texto("para") is not null || m.Campo("fim") is { ValueKind: JsonValueKind.True })) Som.Tocar("mensagem");   // sussurro, ou o agente terminou
        // Sussurro fica só entre os dois: os agentes não leem.
        if (modo != "sussurrar" && motor.Sala is Sala sala) Anotar(sala.Id, meu ? eu.Nome : $"{nome} (outro jogador)", texto);
        if (!meu && m.Campo("convidado") is not null) _ = AtenderConvidado(nome, texto, [.. m.Lista("convidado").Select(p => p.GetString() ?? "")]);
    }

    void BalaoLocal(string nome, string texto, Boneco? quem, string modo = "falar", string? para = null, bool? ehMeu = null)
    {
        bool meu = ehMeu ?? (quem == eu);
        bool deAgenteLocal = quem?.Sessao?.StartsWith(PrefixoAgenteLocal, StringComparison.Ordinal) == true;
        string titulo = para is not null
            ? meu ? $"Você para {para}: " : deAgenteLocal ? $"{nome} para {para}: " : $"{nome} para você: "
            : $"{nome}: ";
        var (fundo, tinta) = modo switch { "gritar" => ("#ffefac", "#1b2a30"), "sussurrar" => ("#efe5ff", "#543278"), "wired" => ("#fff2ca", "#1b2a30"), _ => ("#ffffff", "#1b2a30") };
        Brush B(string cor) => (Brush)new BrushConverter().ConvertFromString(cor)!;
        var nomesPessoas = presentes.Select(p => p.Nome).Where(n => !string.IsNullOrWhiteSpace(n)).ToList();
        bool mencionaEu = !meu && MencionaEu(texto, eu.Nome);
        string fundoDestaque = mencionaEu && modo is "falar" or "gritar" ? "#fff3c4" : fundo;

        // O histórico guarda sempre o texto inteiro em uma única entrada.
        var linha = new Paragraph { Margin = new(0, 0, 0, 6), Foreground = B(tinta), Background = B(fundoDestaque) };
        linha.Inlines.Add(new Run($"{DateTime.Now:HH:mm} ") { Foreground = B("#56666c"), FontSize = 10 }); linha.Inlines.Add(new Bold(new Run(titulo)));
        AdicionarComMencoes(linha.Inlines, texto, eu.Nome, nomesPessoas);
        bool noFim = Mensagens.VerticalOffset + Mensagens.ViewportHeight >= Mensagens.ExtentHeight - 8;
        Mensagens.Document.Blocks.Add(linha);
        if (Mensagens.Document.Blocks.Count > 100) Mensagens.Document.Blocks.Remove(Mensagens.Document.Blocks.FirstBlock);
        if (noFim || meu) Mensagens.ScrollToEnd();
        var partes = MemoriaAgente.DividirEmBaloes(texto);
        if (partes.Count == 0) return;

        // Fala curta de gente sai na hora. As dos agentes, e as compridas, entram na fila para dar tempo de ler.
        if (partes.Count == 1 && !deAgenteLocal) { Mostrar(partes[0]); return; }
        foreach (string parte in partes) filaBaloes.Enqueue((Math.Clamp(.8 + parte.Length * .022, 1.2, 4), () => Mostrar(parte)));
        if (!filaAndando) ProximoBalao();

        void Mostrar(string parte)
        {
            if (motor?.Sala is null) return;
            if (quem is not null) quem.Fala = Math.Max(quem.Fala, Math.Min(4, .6 + parte.Length * .02));
            MostrarUmBalao(titulo, parte, quem, modo, fundoDestaque, tinta, mencionaEu, nomesPessoas);
        }
    }

    readonly Queue<(double Segundos, Action Mostrar)> filaBaloes = [];
    bool filaAndando;

    void ProximoBalao()
    {
        filaAndando = filaBaloes.TryDequeue(out var balao);
        if (!filaAndando) return;
        balao.Mostrar();
        Depois(balao.Segundos, ProximoBalao);
    }

    void MostrarUmBalao(string titulo, string trecho, Boneco? quem, string modo, string fundo, string tinta, bool mencionaEu = false, IReadOnlyCollection<string>? nomesPessoas = null)
    {
        Brush B(string cor) => (Brush)new BrushConverter().ConvertFromString(cor)!;
        ultimoBalaoEm = DateTime.UtcNow;

        var t = new TextBlock { TextWrapping = TextWrapping.Wrap, MaxWidth = 260, Foreground = B(tinta), FontWeight = modo == "gritar" ? FontWeights.Bold : FontWeights.Normal, FontStyle = modo == "sussurrar" ? FontStyles.Italic : FontStyles.Normal };
        t.Inlines.Add(new Bold(new Run(titulo)));
        AdicionarComMencoes(t.Inlines, trecho, eu.Nome, nomesPessoas);
        var b = new Border { Background = B(fundo), BorderBrush = B(mencionaEu ? "#c88a00" : "#14232a"), BorderThickness = new(modo == "gritar" || mencionaEu ? 3 : 2), CornerRadius = new(10), Padding = new(10, 3, 10, 3), Child = t };
        Baloes.Children.Add(b); b.Measure(new Size(double.PositiveInfinity, double.PositiveInfinity));

        Canvas.SetLeft(b, 14);
        double topo = Math.Max(TetoBalao, Palco.ActualHeight - b.DesiredSize.Height - 14);
        Canvas.SetTop(b, topo);

        // Cada fala nova empurra as anteriores para cima; as que cruzam o teto somem.
        for (int i = Baloes.Children.Count - 2; i >= 0; i--)
        {
            var acima = (Border)Baloes.Children[i];
            topo = Math.Min(Canvas.GetTop(acima), topo - acima.DesiredSize.Height - 4);
            if (topo < TetoBalao) Baloes.Children.RemoveAt(i);
            else Canvas.SetTop(acima, topo);
        }
    }

    // Depois de um tempo sem novos balões, os que ficaram sobem devagar até sumir no teto.
    void SubirBaloesOciosos()
    {
        if (Baloes.Children.Count == 0 || (DateTime.UtcNow - ultimoBalaoEm).TotalSeconds < SegundosOciosoBalao) return;
        for (int i = Baloes.Children.Count - 1; i >= 0; i--)
        {
            var b = (Border)Baloes.Children[i];
            double novoTopo = Canvas.GetTop(b) - PassoSubidaOcioso;
            if (novoTopo < TetoBalao) Baloes.Children.RemoveAt(i);
            else Canvas.SetTop(b, novoTopo);
        }
    }

    static readonly (string Acao, string Dica, string[] Nomes)[] ComandosSala =
    [
        ("recolher", "Recolher todos os móveis", [":pickall", ":recolher", ":recolhertudo"]),
        ("planta", "Editar a planta", [":floor", ":planta"]),
        ("moveis", "Listar móveis", [":furni", ":moveis"]),
        ("pessoas", "Listar pessoas", [":chooser", ":pessoas"]),
        ("inventario", "Abrir inventário", [":inv", ":inventory", ":inventario"]),
        ("loja", "Abrir catálogo", [":catalog", ":catalogo", ":loja"]),
        ("centralizar", "Centralizar câmera", [":center", ":centralizar"]),
        ("foto", "Câmera de fotos", [":foto"]),
        ("ajuda", "Ver ajuda", [":comandos", ":help", ":ajuda", ":commands"])
    ];

    internal static string? ComandoSala(string digitado)
    {
        string nome = Simples(digitado);
        return ComandosSala.FirstOrDefault(c => c.Nomes.Contains(nome)).Acao;
    }

    void ListarNaSala(bool moveis)
    {
        var sala = motor.Sala!;
        var menu = new ContextMenu { PlacementTarget = Fala, Placement = System.Windows.Controls.Primitives.PlacementMode.Top };
        void Item(string nome, Action abrir)
        {
            var item = new MenuItem { Header = nome };
            item.Click += (_, _) => { if (motor.Sala == sala) abrir(); };
            menu.Items.Add(item);
        }
        if (moveis)
        {
            foreach (var m in sala.Moveis.Where(m => !m.SemSelecao).OrderBy(m => sala.Info(m).Nome))
                Item(sala.Info(m).Nome + (m.Lado == null ? $" ({m.X}, {m.Y})" : " (parede)"), () =>
                {
                    if (!sala.Moveis.Contains(m) || m.SemSelecao) return;
                    motor.Colocando = null; Selecionar(m); Palco.Focus();
                });
        }
        else foreach (var b in motor.Bonecos.OrderBy(b => b.Nome))
            Item(b.Nome, () => { if (motor.Bonecos.Contains(b)) { Selecionar(null); MostrarPerfil(b); } });
        if (menu.HasItems) menu.IsOpen = true;
        else Avisar("Não há móveis para selecionar.");
    }

    async Task Falar(bool grito)
    {
        string digitado = Fala.Text;
        if (motor.Sala is Sala sala && ComandoSala(digitado) is string comando)
        {
            Fala.Clear();
            switch (comando)
            {
                case "recolher": await RecolherTudo(); break;
                case "planta":
                    if (dono) await AbrirEditorQuarto(sala.Id, abrirPlanta: true);
                    else Avisar("Apenas o dono pode editar a planta.");
                    break;
                case "moveis": case "pessoas": ListarNaSala(comando == "moveis"); break;
                case "loja": case "inventario": await AbrirLoja(comando == "loja"); break;
                case "centralizar": if (!cameraTravada) motor.Centralizar(eu); break;
                case "foto": AbrirCamera(); break;
                case "ajuda":
                    Dialogo.Show(this, """
                        Quarto
                        :pickall ou :recolher — guardar tudo no inventário
                        :floor ou :planta — editar a planta
                        :furni ou :móveis — selecionar um móvel
                        :chooser ou :pessoas — abrir um perfil
                        :inv — inventário
                        :loja — catálogo
                        :center — centralizar a câmera
                        :foto — câmera de fotos

                        Boneco
                        :acenar, :sentar, :levantar, :dormir, :acordar
                        :beijo, :rir, :pular, _b para curtir
                        :dançar 1 a 4 ou :dançar 0 para parar

                        Chat
                        :sussurrar nome mensagem
                        :gritar mensagem
                        :forcar @nome mensagem — mandar já a um agente ocupado
                        :forcar — adiantar a última que ficou na fila
                        :comandos ou :help — abrir esta lista
                        """, "Comandos");
                    break;
            }
            return;
        }
        var (modo, quem, texto, _) = LerFala(digitado, presentes);
        if (grito && modo == "falar") modo = "gritar";
        if (texto.Length == 0 || motor.Sala is null) return;
        // Um sussurro que cita @alguém não vira pedido público ao agente.
        if ((modo != "sussurrar" || texto.Equals(":parar", StringComparison.OrdinalIgnoreCase)) && await TentarChamarAgenteDaSalaAsync(texto)) return;
        if (Agente.Match(texto) is { Success: true } ordem) { await PedirAoAgente(ordem.Value[1..].ToLowerInvariant(), texto[ordem.Length..].Trim()); return; }
        var partes = Simples(texto).Split(' ', StringSplitOptions.RemoveEmptyEntries);
        if (partes.Length <= 2 && Atalhos.TryGetValue(partes[0], out var gesto) && (partes.Length == 1 || gesto == "Dançar" && int.TryParse(partes[1], out _)))
        {
            Fala.Clear(); Agir(gesto, partes.Length == 2 ? int.Parse(partes[1]) : null); return;
        }
        if (modo == "sussurrar" && quem is null) { Avisar("Ninguém com esse nome está na sala. Use :sussurrar nome mensagem."); return; }
        string? para = quem?.Id;
        if (rede.Chave is null) { Avisar("O chat está desconectado. Tente de novo em instantes."); return; }
        // O sussurro deixa o comando na caixa, para continuar a conversa.
        string sobra = quem is null ? "" : $":sussurrar {quem.Nome} ";
        Fala.Text = sobra; Fala.CaretIndex = sobra.Length; eu.Dormindo = false; eu.Fala = Math.Min(4, .6 + texto.Length * .06);
        if (Rostos.FirstOrDefault(r => r.Item1.IsMatch(texto)).Item2 is string rosto) { eu.Rosto = rosto; eu.RostoAte = motor.Tempo + 4; }
        if (para is null && await WiredOculta(texto)) return;
        if (rede.Chave is null) { Avisar("O chat está desconectado. Tente de novo em instantes."); return; }
        var corpo = new Dictionary<string, object> { ["chave"] = rede.Chave, ["modo"] = modo, ["texto"] = texto, ["x"] = eu.Casa.X, ["y"] = eu.Casa.Y };
        if (para is not null) corpo["para"] = para;
        var (codigo, _) = await rede.Pedir("/chat", corpo);
        if (codigo == 204) return;
        if (Fala.Text == sobra) Fala.Text = digitado;
        Avisar(codigo switch { 403 => "Você está silenciado nesta sala.", 429 => "Muitas mensagens. Aguarde alguns segundos.", 409 => "O destinatário saiu da sala.", _ => "Não foi possível enviar. Tente novamente." });
    }

    // O agente procura a cadeira livre mais próxima de você; sem cadeira, fica de pé ao lado.
    async Task PedirAoAgente(string tipo, string texto)
    {
        if (rede.Chave is null) { Avisar("O chat está desconectado. Tente de novo em instantes."); return; }
        var lugar = (from dx in Enumerable.Range(-6, 13) from dy in Enumerable.Range(-6, 13)
                     let x = eu.Casa.X + dx let y = eu.Casa.Y + dy let b = motor.Sala!.Apoio(x, y)?.Base
                     where b is "sit" or "std" && !motor.Ocupada(x, y)
                     orderby Math.Sqrt(dx * dx + dy * dy) + (b == "sit" ? 0 : 50) select new[] { x, y }).FirstOrDefault();
        var (codigo, r) = await rede.Pedir("/agente", new { chave = rede.Chave, tipo, texto, lugar });
        if (codigo is >= 200 and < 300) { if (Fala.Text.StartsWith(':')) Fala.Clear(); }
        else
        {
            var ia = assinaturas.FirstOrDefault(a => a.Id == tipo);
            string? dica = ia?.Estado switch
            {
                EstadoAssinatura.SemLogin => $"{ia.Nome} está sem login ativo. Conecte em Agentes > Provedores.",
                EstadoAssinatura.NaoInstalado => $"{ia.Nome} não foi encontrado neste computador. Veja em Agentes > Provedores.",
                _ => null,
            };
            Avisar(dica ?? r.Texto("erro") ?? "O pedido não chegou ao agente. Tente de novo.");
        }
    }

    // ---------- Ações do boneco

    // O botão de ações mostra a sua cabeça, como o menu "Eu" do Habbo.
    void CabecaEmAcoes()
    {
        if (motor.Roupas.Compor(eu.Figura, 2, new Pose { Base = "std" }) is Imagem img)
            IconeBarra.Por(Acoes, "Ações", desenho: new CroppedBitmap(img.ParaWpf(), new Int32Rect(60, 58, 40, 36)));
        else Depois(.2, CabecaEmAcoes);
    }

    // A caixa de conversa fica no meio da janela; sem espaço para isso, o mais perto que couber.
    void CentralizarFala()
    {
        double esquerda = BarraEsquerda.ActualWidth, direita = BarraDireita.ActualWidth, total = LinhaDaBarra.ActualWidth;
        double livre = Math.Max(0, total - esquerda - direita);
        Fala.Width = Math.Min(livre, Math.Clamp(total - 2 * Math.Max(esquerda, direita) - 16, 300, 380));
        double ajuste = Math.Min(Math.Abs(direita - esquerda), livre - Fala.Width);
        Fala.Margin = direita > esquerda ? new(ajuste, 0, 0, 0) : new(0, 0, ajuste, 0);
    }

    void MostrarAcoes(UIElement perto)
    {
        if (motor.Sala is null) return;
        var menu = new ContextMenu { PlacementTarget = perto };
        void Item(ItemsControl em, string nome, Action faz) { var i = new MenuItem { Header = nome }; i.Click += (_, _) => faz(); em.Items.Add(i); }
        foreach (var g in new[] { "Acenar", eu.NoChao || eu.Base != "std" ? "Levantar" : "Sentar", eu.Dormindo ? "Acordar" : "Dormir", "Beijo", "Rir", "Curtir", "Pular" }) Item(menu, g, () => Agir(g));
        var danca = new MenuItem { Header = "Dançar" };
        for (int i = 0; i <= 4; i++) { int n = i; Item(danca, n == 0 ? "Parar" : $"Dança {n}", () => Agir("Dançar", n)); }
        menu.Items.Add(danca);
        for (int i = 0; i < menuDoBoneco.Length; i++) { int k = i; Item(menu, menuDoBoneco[i], () => MandarAoWired("menu", new() { ["onde"] = "avatar", ["k"] = k })); }
        Item(menu, "Tirar foto", AbrirCamera);
        Item(menu, "Centralizar câmera", () => { if (!cameraTravada) motor.Centralizar(eu); });
        menu.IsOpen = true;
    }

    void Agir(string gesto, int? n = null)
    {
        if (motor.Sala is not Sala sala) return;
        if (eu.De is not null || eu.Caminho.Count > 0) { Avisar("Espere o boneco parar."); return; }
        bool emPe = eu.Base == "std" && !eu.NoChao;
        if (gesto is "Sentar" or "Dançar" or "Pular" && !emPe) { Avisar("Levante-se primeiro."); return; }
        if (gesto == "Levantar" && presoPeloWired) return;
        if (gesto == "Levantar" && !eu.NoChao)
        {
            if (emPe) return;
            foreach (var (x, y) in sala.Lugar(eu.Casa.X, eu.Casa.Y)) foreach (var (a, b) in new[] { (x, y + 1), (x + 1, y), (x, y - 1), (x - 1, y) })
                if (sala.Apoio(a, b)?.Base == "std" && motor.Andar(eu, a, b)) { rede.EnviarBoneco(eu, (a, b)); return; }
            Avisar("Não dá para levantar aqui."); return;
        }
        eu.Dormindo = gesto == "Dormir"; eu.Gesto = null; eu.Aceno = 0;
        if (gesto == "Acenar") eu.Aceno = 2;
        else if (gesto == "Dançar") eu.Danca = Math.Clamp(n ?? eu.Danca % 4 + 1, 0, 4);
        else if (gesto == "Sentar") { eu.NoChao = true; eu.Danca = 0; }
        else if (gesto == "Levantar") eu.Levantar();
        else if (eu.Dormindo) { eu.Danca = 0; eu.Fala = 0; }
        else if (gesto != "Acordar") { eu.Gesto = gesto; eu.Restante = gesto == "Pular" ? 1 : 2; eu.Danca = 0; }
        rede.EnviarBoneco(eu);
        if (gesto != "Dançar" || eu.Danca > 0) MandarAoWired("acao", new() { ["acao"] = gesto, ["danca"] = eu.Danca });
    }

    // ---------- Ponteiro

    (double X, double Y) apertado, camera; bool arrastando;
    Key atalhoClique;
    double Escala => VisualTreeHelper.GetDpi(this).DpiScaleX;
    (double, double) Ponto(MouseEventArgs e) { var p = e.GetPosition(Palco); return (p.X * Escala, p.Y * Escala); }
    static bool SobrePainel(RoutedEventArgs e)
    {
        for (var o = e.OriginalSource as DependencyObject; o is not null; o = o is Visual ? VisualTreeHelper.GetParent(o) : LogicalTreeHelper.GetParent(o)) if (o is Grid { Name: "JanelasWired" } or Border { Name: "Quartos" or "Historico" or "Loja" or "Ficha" or "PainelIAs" or "PainelAmigos" or "PainelConversas" or "PainelPerfil" } or StackPanel { Name: "BalaoBoneco" }) return true;
        return false;
    }

    void Mexeu((double X, double Y) p)
    {
        if (motor?.Sala is null) return;
        motor.Mouse = Quartos.IsMouseOver || Historico.IsMouseOver || Loja.IsMouseOver || Ficha.IsMouseOver || PainelIAs.IsMouseOver || PainelPerfil.IsMouseOver || BalaoBoneco.IsMouseOver || JanelasWired.IsMouseOver ? null : p;
        if (!Palco.IsMouseCaptured) return;
        if (Math.Abs(p.X - apertado.X) + Math.Abs(p.Y - apertado.Y) > 6 * Escala) arrastando = true;
        if (arrastando && !cameraTravada) { motor.CamX = camera.X - (p.X - apertado.X) / motor.Zoom; motor.CamY = camera.Y - (p.Y - apertado.Y) / motor.Zoom; motor.Mouse = null; }
    }

    void Apertou(object _, MouseButtonEventArgs e)
    {
        if (motor?.Sala is null || SobrePainel(e)) return;
        var (x, y) = apertado = Ponto(e); camera = (motor.CamX, motor.CamY); arrastando = false;
        atalhoClique = AtalhoMovel(Keyboard.Modifiers);
        if (atalhoClique == Key.None && e.ClickCount == 2 && motor.Colocando is null && motor.Marcados is null && !marcaCasas) { if (motor.AlvoEm(x, y) is { Movel: Movel m } p) { MandarAoWired("clique", new() { ["id"] = m.Id }); Usar(m, p.Tag); } return; }
        Palco.CaptureMouse();
    }

    void Soltou(object _, MouseButtonEventArgs e)
    {
        if (!Palco.IsMouseCaptured) return;
        Palco.ReleaseMouseCapture();
        if (arrastando || motor.Sala is null) return;
        var (x, y) = Ponto(e);
        if (motor.Colocando is not null)
        {
            if (atalhoClique == Key.R) motor.GirarMira();
            else _ = Colocar();
            return;
        }
        var alvo = motor.AlvoEm(x, y); var naCasa = motor.CasaEm(x, y);
        // Com a janela do WIRED aberta, o clique escolhe a casa ou os móveis dela.
        if (marcaCasas) { if (naCasa is (int, int) livre) MandarAoWired("casa", new() { ["casa"] = Casa(livre) }); return; }
        if (motor.Marcados is not null && alvo?.Movel is Movel escolhido) { MandarAoWired("marcar", new() { ["id"] = escolhido.Id }); return; }
        if (alvo?.Movel?.SemSelecao != true) Selecionar(alvo?.Movel);
        if (alvo?.Movel is { SemSelecao: false })
        {
            Palco.Focus();
            if (atalhoClique != Key.None) { _ = EditarMovel(atalhoClique); return; }
        }
        MandarAoWired("clique", new() { ["id"] = alvo?.Movel?.Id, ["quem"] = alvo?.Boneco is Boneco clicado ? NoWired(clicado) : null, ["casa"] = alvo is null && naCasa is (int, int) vazia ? Casa(vazia) : null });
        if (alvo?.Boneco is Boneco b)
        {
            MostrarPerfil(b);
            return;
        }
        FecharPerfil();
        // Clicar em cadeira, cama ou tapete também leva até a casa mais próxima do clique; se ela estiver ocupada, tenta a seguinte.
        if (alvo?.Movel is { Lado: null } m) _ = motor.LugaresPerto(m, x, y).Any(l => IrAte(l[0]));
        else if (alvo is null && naCasa is (int, int) casa) IrAte(casa);
    }

    bool IrAte((int X, int Y) casa)
    {
        if (viajando || presoPeloWired || !motor.Andar(eu, casa.X, casa.Y)) return false;
        rede.EnviarBoneco(eu, casa);
        return true;
    }

    void Usar(Movel m, string? tag = null)
    {
        if (Motor.EhBola(m)) { IrAte((m.X, m.Y)); return; }
        var info = motor.Sala!.Info(m);
        if (RepositorioQuadro.EhQuadro(info))
        {
            AbrirQuadro(m);
            MandarAoWired("usar", new() { ["id"] = m.Id, ["tag"] = tag, ["proprio"] = true });
            return;
        }
        bool caixa = m.Classe.StartsWith("wf_");
        bool tele = !caixa && info.Cat == "teleport" && m.Classe != "bb_rnd_tele", abre = !caixa && ParaAbrir(m);
        // As regras dos jogos rodam no Node (regras/jogos-ui.js).
        bool jogo = !caixa && !tele && !abre && Regex.IsMatch(m.Classe, "fball_|^bb_|^es_", RegexOptions.IgnoreCase);
        if (!dono && ConfiguraWired.IsMatch(m.Classe)) { Avisar("Só o dono configura o WIRED desta sala."); return; }
        bool avisou = MandarAoWired("usar", new() { ["id"] = m.Id, ["tag"] = tag, ["proprio"] = tele || abre });
        if (tele) { _ = Teleportar(m); return; }
        if (abre) { _ = AbrirMovel(m); return; }
        if (avisou) return;
        // O WIRED ainda está abrindo, ou parou: os móveis comuns funcionam igual.
        if (caixa || jogo || info.Cat is "fortuna" or "vending_machine" or "food") { Avisar("O quarto ainda está abrindo. Tente de novo em instantes."); return; }
        if (motor.Usar(m)) ContarUso(m);
    }

    void ContarUso(Movel m)
    {
        if (motor.Sala is { Publica: false } s) _ = rede.Pedir("/salas", new { acao = "movel", chave = rede.Chave, sala = s.Id, op = "usar", movelId = m.Id, estado = m.Estado });
    }

    // ---------- Tela

    double antes; Imagem? tela; WriteableBitmap? mapa;
    readonly Dictionary<Boneco, FrameworkElement> estados = [];

    void Quadro(object? _, EventArgs e)
    {
        double agora = ((RenderingEventArgs)e).RenderingTime.TotalSeconds, dt = Math.Min(agora - antes, .1);
        if (dt < 1 / 70.0) return;
        antes = agora;
        double escala = Escala; motor.Largura = (int)(Palco.ActualWidth * escala); motor.Altura = (int)(Palco.ActualHeight * escala);
        if (motor.Sala is null || Palco.ActualWidth < 1) { Cena.Source = null; mapa = null; Nomes.Children.Clear(); estados.Clear(); return; }
        motor.Atualizar(dt);

        // A cena é montada sem ampliação e o Windows amplia o resultado, com um pixel de folga para a câmera andar suave.
        double z = motor.Zoom, esq = motor.CamX - motor.Largura / 2.0 / z, topo = motor.CamY - motor.Altura / 2.0 / z;
        int x0 = (int)Math.Floor(esq), y0 = (int)Math.Floor(topo), w = (int)(motor.Largura / z) + 2, h = (int)(motor.Altura / z) + 2;
        if (tela is null || tela.W != w || tela.H != h || mapa is null) { tela = new Imagem(w, h); Cena.Source = mapa = new WriteableBitmap(w, h, 96, 96, PixelFormats.Pbgra32, null); }
        if (motor.Desenhar(tela, x0, y0, filtroCinema != null))
        {
            FiltrarCinema(tela);
            var r = tela.Recorte;
            mapa.WritePixels(r, tela.P, w * 4, r.X, r.Y);
        }
        Cena.Width = w * z / escala; Cena.Height = h * z / escala;
        RenderOptions.SetBitmapScalingMode(Cena, z >= 1 ? BitmapScalingMode.NearestNeighbor : BitmapScalingMode.HighQuality);
        Canvas.SetLeft(Cena, Math.Round((x0 - esq - motor.Tremor.X) * z) / escala); Canvas.SetTop(Cena, Math.Round((y0 - topo - motor.Tremor.Y) * z) / escala);
        Nomear(); PosicionarBalao(); PulsoDoWired(agora);
    }

    // Ponto da janela logo acima da cabeça.
    (double X, double Y) Cabeca(Boneco a)
    {
        double alt = a.Base == "lay" ? 56 : a.Base == "sit" || a.NoChao ? 78 : 92;
        var (mx, my) = Motor.NoMundo(a.X, a.Y, a.Z);
        var (x, y) = motor.ParaTela(mx, my - alt);
        return (x / Escala, y / Escala);
    }

    void Nomear()
    {
        foreach (var b in estados.Keys.Where(b => !motor.Bonecos.Contains(b) || string.IsNullOrEmpty(b.Estado)).ToList())
        {
            Nomes.Children.Remove(estados[b]);
            estados.Remove(b);
        }
        int pontos = (int)(motor.Tempo * 2.5) % 4;
        string reticencias = new('.', pontos);
        foreach (var b in motor.Bonecos.Where(b => !string.IsNullOrEmpty(b.Estado)))
        {
            if (!estados.TryGetValue(b, out var e))
            {
                var corBorda = new SolidColorBrush(Color.FromRgb(0x2a, 0x3e, 0x48));
                var corFundo = new SolidColorBrush(Color.FromRgb(0xf7, 0xfa, 0xfc));
                var painelBolhas = new StackPanel { HorizontalAlignment = HorizontalAlignment.Center };
                var bolinhaMaior = new System.Windows.Shapes.Ellipse
                {
                    Width = 6,
                    Height = 6,
                    Fill = corFundo,
                    Stroke = corBorda,
                    StrokeThickness = 1.2,
                    HorizontalAlignment = HorizontalAlignment.Center,
                    Margin = new(0, 1, 0, 0),
                };
                var bolinhaMenor = new System.Windows.Shapes.Ellipse
                {
                    Width = 4,
                    Height = 4,
                    Fill = corFundo,
                    Stroke = corBorda,
                    StrokeThickness = 1,
                    HorizontalAlignment = HorizontalAlignment.Center,
                    Margin = new(0, 1, 0, 0),
                };
                var conjunto = new StackPanel
                {
                    IsHitTestVisible = false,
                    Children = { painelBolhas, bolinhaMaior, bolinhaMenor },
                };
                estados[b] = e = conjunto;
                Nomes.Children.Add(e);
            }
            var painel = (StackPanel)((StackPanel)e).Children[0];
            bool curto = b.Recado is null;
            string texto = b.Recado ?? $"{b.Estado}{reticencias}";
            string chave = (curto ? "1|" : "0|") + texto;
            if (painel.Tag as string != chave)
            {
                painel.Tag = chave;
                painel.Children.Clear();
                var corBorda = new SolidColorBrush(Color.FromRgb(0x2a, 0x3e, 0x48));
                var corFundo = new SolidColorBrush(Color.FromRgb(0xf7, 0xfa, 0xfc));
                var corTexto = new SolidColorBrush(Color.FromRgb(0x1f, 0x2f, 0x37));
                var partes = curto ? [texto] : QuebrarEmBaloes(texto, 96);
                foreach (var parte in partes)
                {
                    var tb = new TextBlock
                    {
                        Text = parte,
                        Foreground = corTexto,
                        FontSize = 10.5,
                        LineHeight = 14,
                        FontStyle = curto ? FontStyles.Italic : FontStyles.Normal,
                        FontWeight = curto ? FontWeights.SemiBold : FontWeights.Normal,
                        TextWrapping = TextWrapping.Wrap,
                        MaxWidth = 240,
                    };
                    painel.Children.Add(new Border
                    {
                        Background = corFundo,
                        BorderBrush = corBorda,
                        BorderThickness = new(1.5),
                        CornerRadius = new(12),
                        Padding = new(10, 4, 10, 4),
                        Margin = new(0, 0, 0, 2),
                        HorizontalAlignment = HorizontalAlignment.Center,
                        Child = tb,
                        Effect = new System.Windows.Media.Effects.DropShadowEffect { Color = Colors.Black, BlurRadius = 5, ShadowDepth = 1, Opacity = 0.22 },
                    });
                }
                e.Measure(new Size(double.PositiveInfinity, double.PositiveInfinity));
            }
            double w = e.ActualWidth > 0 ? e.ActualWidth : e.DesiredSize.Width;
            double h = e.ActualHeight > 0 ? e.ActualHeight : e.DesiredSize.Height;
            var (x, y) = Cabeca(b);
            double topo = y - h - 2;
            Canvas.SetLeft(e, Math.Round(x - w / 2));
            Canvas.SetTop(e, Math.Round(topo));
        }
    }

    static List<string> QuebrarEmBaloes(string texto, int maxPorBalao)
    {
        var resultado = new List<string>();
        string resto = texto.Trim();
        while (resto.Length > maxPorBalao && resultado.Count < 4)
        {
            int corte = resto.LastIndexOf(' ', maxPorBalao);
            if (corte < maxPorBalao / 2) corte = maxPorBalao;
            resultado.Add(resto[..corte].Trim());
            resto = resto[corte..].Trim();
        }
        if (resto.Length > 0) resultado.Add(resto);
        return resultado;
    }

    // ---------- Miudezas

    void FecharJanelasSoltas() { janelaTroca?.Close(); janelaMercado?.Close(); janelaCamera?.Close(); }

    void Alternar(Border? painel)
    {
        bool abrir = painel is { IsVisible: false };
        Quartos.Visibility = Historico.Visibility = Loja.Visibility = PainelIAs.Visibility = PainelAmigos.Visibility = PainelRadio.Visibility = Visibility.Collapsed;
        if (abrir) { FecharPerfil(); Selecionar(null); painel!.Visibility = Visibility.Visible; UpdateLayout(); }
    }

    static void Depois(double segundos, Action faz)
    {
        var t = new DispatcherTimer { Interval = TimeSpan.FromSeconds(segundos) };
        t.Tick += (_, _) => { t.Stop(); faz(); }; t.Start();
    }

    void LigarRadio()
    {
        ListaRadios.ItemsSource = Som.Radios; VolumeRadio.Value = Som.Volume; SonsLigados.IsChecked = Som.Ligados;
        AbrirRadio.Click += (_, _) => Alternar(PainelRadio);
        ListaRadios.SelectionChanged += (_, _) =>
        {
            if (ListaRadios.SelectedItem is not Estacao e) return;
            if (!Som.Ouvir(e.Url)) { Avisar("Este Windows está sem o Windows Media Player, que toca a rádio.", 8); return; }
            Depois(15, () => { if (ReferenceEquals(ListaRadios.SelectedItem, e) && !Som.Tocando) Avisar("A rádio não respondeu."); });
        };
        PararRadio.Click += (_, _) => { Som.Calar(); ListaRadios.SelectedItem = null; };
        VolumeRadio.ValueChanged += (_, _) => { Som.Volume = (int)VolumeRadio.Value; Som.Gravar(); };
        SonsLigados.Click += (_, _) => { Som.Ligados = SonsLigados.IsChecked == true; Som.Gravar(); };
    }

    int avisos;
    void Avisar(string texto, double segundos = 4)
    {
        TextoAviso.Text = texto; Aviso.Visibility = Visibility.Visible; int este = ++avisos;
        Depois(segundos, () => { if (este == avisos) Aviso.Visibility = Visibility.Collapsed; });
    }

    string? Perguntar(string texto)
    {
        var campo = new PasswordBox { Margin = new(0, 8, 0, 12), Padding = new(6, 5, 6, 5) }; var ok = new Button { Content = "Entrar", IsDefault = true };
        var d = new Window { Owner = this, Title = "Quarto com senha", Width = 320, SizeToContent = SizeToContent.Height, ResizeMode = ResizeMode.NoResize, WindowStartupLocation = WindowStartupLocation.CenterOwner,
            Content = new StackPanel { Margin = new(16), Children = { new TextBlock { Text = texto, TextWrapping = TextWrapping.Wrap }, campo, ok } } };
        ok.Click += (_, _) => d.DialogResult = true; d.Loaded += (_, _) => campo.Focus();
        return d.ShowDialog() == true ? campo.Password : null;
    }
}
