using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using System.Windows;

namespace HotelAurora;

readonly record struct EstacaoTrabalho(Movel Pc, Movel Mesa, Movel Cadeira, (int X, int Y) Assento);

partial class Janela
{
    GerenciadorVida? vidaAgentes;
    readonly Dictionary<string, string> estacaoPreferida = [];
    readonly Dictionary<string, (Movel Pc, int EstadoOriginal)> pcsAtivos = [];
    DateTimeOffset proximaRotinaLivre = DateTimeOffset.UtcNow.AddSeconds(10);
    CancellationTokenSource? rotinaLivreCts;
    readonly Dictionary<(string, string), DateTimeOffset> cumprimentos = [];

    internal static (string, string) Dupla(string a, string b) => string.CompareOrdinal(a, b) < 0 ? (a, b) : (b, a);
    internal static bool PodeCumprimentar(Dictionary<(string, string), DateTimeOffset> feitos, string a, string b, DateTimeOffset agora) =>
        !feitos.TryGetValue(Dupla(a, b), out var quando) || agora - quando >= TimeSpan.FromMinutes(3);

    static readonly Regex ClasseComputador = new(
        @"(?i)(^|_)(computer|comp|laptop|notebook|desktop|monitor|terminal|pc|imac|macintosh|typewriter|typing|workstation|screen_pc|flatscreen_pc)(_|$|\d)",
        RegexOptions.Compiled);

    static readonly string[] NomesComputador =
    [
        "computador",
        "laptop",
        "notebook",
        "desktop",
        "monitor",
        "terminal",
        "microcomputador",
        "maquina de escrever",
        "imac",
    ];

    // Só vale em máquina ou comida do catálogo: "Mesa de Café", piscina e tigela de água não dão bebida.
    static readonly Regex Bebida = new(
        @"coffee|cafe|espresso|samovar|tea|chaleira|fridge|geladeira|freezer|cooler|bebedouro|soda|drink|(^|_| )bar(_| |$)",
        RegexOptions.Compiled);

    static readonly Regex ClasseMesa = new(
        @"(?i)(^|_)(table|desk|mesa|escrivaninha|office_?table|conf_?table|work_?table|counter|balcao)(_|$|\d)",
        RegexOptions.Compiled);

    static readonly string[] NomesMesa = ["mesa", "escrivaninha", "balcao", "bancada"];

    static readonly Regex ClasseSofa = new(@"(?i)(^|_)(sofa|couch|loveseat|armchair|poltrona|lounge)(_|$|\d)", RegexOptions.Compiled);
    static readonly string[] NomesSofa = ["sofa", "poltrona", "diva", "pufe", "puff"];

    static readonly Regex ClasseTv = new(@"(?i)(^|_)(tv|television)(_|$|\d)", RegexOptions.Compiled);
    static readonly string[] NomesTv = ["tv", "televisao", "televisor"];

    static readonly Regex ClasseEstante = new(@"(?i)(^|_)(bookcase|bookshelf|library|shelf|estante|livro)(_|$|\d)", RegexOptions.Compiled);
    static readonly string[] NomesEstante = ["estante", "livraria", "biblioteca", "livro", "prateleira"];

    static readonly Regex ClassePlanta = new(@"(?i)(^|_)(plant|flower|tree|bonsai|vase|bush|planta|flor|vaso)(_|$|\d)", RegexOptions.Compiled);
    static readonly string[] NomesPlanta = ["planta", "flor", "vaso", "bonsai", "arvore", "cacto"];

    /// <summary>Móveis que o agente usa no tempo livre. A mesma lista de USOS, em docs/hotel/ponte-mobile.js (teste.mjs compara).</summary>
    internal sealed record UsoDeMovel(string Acao, Regex Movel, string Indo, string Fazendo, string Gesto, string[] Falas)
    {
        public bool Serve(Mobilia? i) => i is { Parede: false, Pisa: false, Senta: false, Deita: false } && i.Cat is not ("gate" or "teleport")
            && !i.Classe.StartsWith("wf_", StringComparison.Ordinal) && Movel.IsMatch(SemAcento($"{i.Nome} {i.Classe}"));
    }
    internal static readonly UsoDeMovel[] UsosDeMovel =
    [
        new("jogar", new("arcade|fliperama|pinball|^console|video-?game|snooker|sinuca|pebolim|pool_?table|equipamento gamer", RegexOptions.Compiled), "Indo jogar", "Jogando", "pular", ["Ganhei!", "Quase! Só mais uma.", "Bati meu recorde!"]),
        new("musica", new("jukebox|piano de|piano quebrado|idol_piano|guitarra|violao|studio_drums|gramofone|picape de dj|pickup dj|estudio de dj|^radio |traxmachine|sound_machine", RegexOptions.Compiled), "Indo pôr um som", "Curtindo um som", "rir", ["Essa é boa!", "Adoro essa música.", "Aumenta o som!"]),
        new("treinar", new("rare_pbag|saco de pancada|halteres", RegexOptions.Compiled), "Indo treinar", "Treinando", "pular", ["Mais uma série!", "Hoje rendeu.", "Ufa, cansei!"]),
        new("cozinhar", new("fogao|^forno|churrasqueira|micro-?ondas|^grill", RegexOptions.Compiled), "Indo cozinhar", "Cozinhando", "acenar", ["Que cheirinho bom!", "Tá quase pronto.", "Quem quer provar?"]),
        new("fogueira", new("lareira|fogueira", RegexOptions.Compiled), "Indo se aquecer", "Se aquecendo", "sentar", ["Que quentinho.", "Bom demais aqui.", "Só faltou um chocolate quente."]),
        new("pintar", new("^cavalete (?!de)|easel|tela de pintura", RegexOptions.Compiled), "Indo pintar", "Pintando", "acenar", ["Tá ficando bonito.", "Falta só um detalhe.", "Minha obra-prima!"]),
        new("estrelas", new("telescopio", RegexOptions.Compiled), "Indo ver as estrelas", "Olhando as estrelas", "acenar", ["Achei uma estrela cadente!", "Que céu bonito.", "Aquilo ali é um planeta?"]),
        new("agua", new("aquario|chafariz|^fonte", RegexOptions.Compiled), "Indo ver a água", "Olhando a água", "rir", ["Que calmaria.", "Dá até sono.", "Bonito, né?"]),
    ];

    /// <summary>Vai até a frente do móvel, liga, usa por uns segundos e deixa como estava.</summary>
    async Task UsarMovelAsync(Sala sala, Boneco b, Movel mobi, UsoDeMovel uso, CancellationToken ct)
    {
        var casas = sala.Casas(mobi).ToList();
        int x = casas.Min(c => c.X), y = casas.Min(c => c.Y), l = casas.Max(c => c.X) - x + 1, f = casas.Max(c => c.Y) - y + 1;
        var (dx, dy) = mobi.Dir switch { 0 => (0, -1), 2 => (1, 0), 4 => (0, 1), 6 => (-1, 0), _ => (0, 0) };
        b.Levantar();
        b.Estado = uso.Indo;
        // De frente para a tela; sem vaga ali, por qualquer lado.
        bool deFrente = casas.Select(c => (X: c.X + dx, Y: c.Y + dy))
            .Where(c => !casas.Contains(c) && sala.Apoio(c.X, c.Y)?.Base == "std" && !motor.Ocupada(c.X, c.Y, b))
            .OrderBy(c => Math.Abs(c.X - b.Casa.X) + Math.Abs(c.Y - b.Casa.Y))
            .Any(c => b.Casa == c || motor.Andar(b, c.X, c.Y));
        if (!deFrente && !motor.AndarAte(b, x, y, l, f)) return;
        await AndouAsync(b, ct);
        bool Aqui() => motor.Sala == sala && motor.Bonecos.Contains(b) && sala.Moveis.Contains(mobi);
        if (!Aqui()) return;
        b.Dir = RepositorioQuadro.DirecaoParaQuadro(sala, mobi, b.Casa);
        b.Estado = uso.Fazendo;
        // Só na tela: não grava no quarto nem dispara o WIRED.
        int antes = mobi.Estado, ligado = antes == 0 && motor.Pronto(mobi.Classe) is { Estados.Length: > 1 } v ? v.Estados.First(e => e != 0) : antes;
        if (ligado != antes) { mobi.Estado = ligado; mobi.Desde = motor.Tempo; }
        try
        {
            b.NoChao = uso.Gesto == "sentar";
            for (int i = Random.Shared.Next(3, 6); i > 0 && Aqui(); i--)
            {
                if (!b.NoChao) Agir(motor, b, i % 2 == 0 ? "acenar" : uso.Gesto);
                await Task.Delay(Random.Shared.Next(2000, 3200), ct);
            }
            if (Aqui()) await ComentarAsync(b, uso.Falas[Random.Shared.Next(uso.Falas.Length)], 2600, ct);
        }
        finally
        {
            b.NoChao = false;
            if (ligado != antes && mobi.Estado == ligado) { mobi.Estado = antes; mobi.Desde = motor.Tempo; }
        }
    }

    static string SemAcento(string s)
    {
        string norm = s.Normalize(NormalizationForm.FormD);
        var sb = new StringBuilder(norm.Length);
        foreach (char c in norm)
            if (CharUnicodeInfo.GetUnicodeCategory(c) != UnicodeCategory.NonSpacingMark)
                sb.Append(char.ToLowerInvariant(c));
        return sb.ToString();
    }

    static bool EhComputador(Mobilia? info)
    {
        if (info is null || info.Parede) return false;
        string nome = SemAcento(info.Nome);
        if (NomesComputador.Any(nome.Contains)) return true;
        if (Regex.IsMatch(nome, @"\bpc\b")) return true;
        return ClasseComputador.IsMatch(info.Classe);
    }

    internal static bool EhCafeOuBebida(Mobilia? info) =>
        info is { Parede: false, Senta: false, Deita: false, Cat: "vending_machine" or "food" } && Bebida.IsMatch(SemAcento($"{info.Classe} {info.Nome}"));

    static bool EhMesa(Mobilia? info)
    {
        if (info is null || info.Parede || info.Senta || info.Deita) return false;
        string nome = SemAcento(info.Nome);
        if (NomesMesa.Any(nome.Contains)) return true;
        return ClasseMesa.IsMatch(info.Classe);
    }

    static bool EhTipo(Mobilia? info, Regex classe, string[] nomes)
    {
        if (info is null || info.Parede) return false;
        string nome = SemAcento(info.Nome);
        return nomes.Any(nome.Contains) || classe.IsMatch(info.Classe);
    }

    /// <summary>Retorna a mesa/balcão em que o computador está apoiado, ou nulo se estiver no chão.</summary>
    static Movel? MesaDoComputador(Sala sala, Movel pc)
    {
        if (pc.Lado is not null) return null;
        var casasPc = sala.Casas(pc).ToHashSet();
        if (casasPc.Count == 0) return null;
        double chao = casasPc
            .Select(c => sala.Base(c.X, c.Y))
            .Where(h => h is not null)
            .Select(h => (double)h!.Value)
            .DefaultIfEmpty(0)
            .Min();
        if (pc.Z <= chao + 0.05) return null;

        double Topo(Movel m) => m.Z + sala.Info(m).Altura;
        return sala.Moveis
            .Where(m =>
                m != pc &&
                m.Lado is null &&
                !sala.Info(m).Senta &&
                !sala.Info(m).Deita &&
                sala.Casas(m).Any(casasPc.Contains) &&
                pc.Z >= Topo(m) - 0.15)
            .OrderByDescending(Topo)
            .FirstOrDefault();
    }

    static int DistCasa((int X, int Y) a, (int X, int Y) b) =>
        Math.Abs(a.X - b.X) + Math.Abs(a.Y - b.Y);

    static bool Adjacente(IEnumerable<(int X, int Y)> casas, (int X, int Y) p, bool aceitarDiagonal)
    {
        foreach (var c in casas)
        {
            int dx = Math.Abs(c.X - p.X), dy = Math.Abs(c.Y - p.Y);
            if (dx == 0 && dy == 0) continue;
            if (aceitarDiagonal ? Math.Max(dx, dy) == 1 : dx + dy == 1) return true;
        }
        return false;
    }

    /// <summary>
    /// Encontra uma estação de trabalho válida: cadeira livre perto de um computador apoiado em uma mesa.
    /// Se <paramref name="agenteId"/> tiver uma mesa própria livre, ela tem prioridade.
    /// Se não houver, preenche <paramref name="erro"/> explicando o que falta.
    /// </summary>
    EstacaoTrabalho? AcharEstacaoTrabalho(Sala sala, Boneco? quem, out string? erro, string? agenteId = null)
    {
        var pcs = sala.Moveis.Where(m => m.Lado is null && EhComputador(sala.Info(m))).ToList();
        if (pcs.Count == 0)
        {
            erro = "Coloque um computador em cima de uma mesa e uma cadeira perto dela para o agente trabalhar.";
            return null;
        }

        var naMesa = pcs
            .Select(pc => (Pc: pc, Mesa: MesaDoComputador(sala, pc)))
            .Where(x => x.Mesa is not null)
            .Select(x => (x.Pc, Mesa: x.Mesa!))
            .ToList();
        if (naMesa.Count == 0)
        {
            erro = "O computador precisa estar em cima de uma mesa ou balcão (com uma cadeira perto) para o agente trabalhar.";
            return null;
        }

        string? pcFavoritoId = agenteId is not null ? estacaoPreferida.GetValueOrDefault(agenteId) : null;
        var candidatos = new List<(EstacaoTrabalho Est, int Prioridade, double Dist)>();
        bool achouAlgumaCadeira = false;

        foreach (var (pc, mesa) in naMesa)
        {
            var casasPc = sala.Casas(pc).ToList();
            var casasMesa = sala.Casas(mesa).ToList();
            bool ehFavorito = pcFavoritoId is not null && pc.Id == pcFavoritoId;

            foreach (var cadeira in sala.Moveis.Where(m => m.Lado is null && sala.Info(m).Senta))
            {
                foreach (var lugar in sala.Lugares(cadeira))
                {
                    var assento = lugar[0];
                    int prio;
                    if (Adjacente(casasPc, assento, aceitarDiagonal: false)) prio = 0;
                    else if (Adjacente(casasMesa, assento, aceitarDiagonal: false)) prio = 1;
                    else if (Adjacente(casasPc, assento, aceitarDiagonal: true)) prio = 2;
                    else continue;

                    achouAlgumaCadeira = true;
                    if (motor.Ocupada(assento.X, assento.Y, quem)) continue;

                    if (ehFavorito) prio -= 10;
                    double distPc = casasPc.Min(c => DistCasa(c, assento));
                    double distQuem = quem is null ? 0 : DistCasa(quem.Casa, assento) * 0.1;
                    candidatos.Add((new EstacaoTrabalho(pc, mesa, cadeira, assento), prio, distPc + distQuem));
                }
            }
        }

        if (!achouAlgumaCadeira)
        {
            erro = "Coloque uma cadeira perto da mesa do computador para o agente sentar e trabalhar.";
            return null;
        }
        if (candidatos.Count == 0)
        {
            erro = "Todos os computadores com cadeira estão ocupados agora.";
            return null;
        }

        erro = null;
        return candidatos
            .OrderBy(c => c.Prioridade)
            .ThenBy(c => c.Dist)
            .First().Est;
    }

    bool EstaEmEstacaoTrabalho(Sala sala, Boneco b, out Movel? pc)
    {
        pc = null;
        if (b.Base != "sit") return false;
        foreach (var m in sala.Moveis.Where(m => m.Lado is null && EhComputador(sala.Info(m))))
        {
            var mesa = MesaDoComputador(sala, m);
            if (mesa is null) continue;
            if (Adjacente(sala.Casas(m), b.Casa, aceitarDiagonal: true) || Adjacente(sala.Casas(mesa), b.Casa, aceitarDiagonal: false))
            {
                pc = m;
                return true;
            }
        }
        return false;
    }

    void LigarPcDoAgente(AgenteSala ag, Movel pc)
    {
        if (pcsAtivos.TryGetValue(ag.Id, out var atual))
        {
            if (atual.Pc == pc) return;
            DesligarPcDoAgente(ag);
        }
        int original = pc.Estado;
        if (!motor.Usar(pc)) return;
        pcsAtivos[ag.Id] = (pc, original);
    }

    void DesligarPcDoAgente(AgenteSala ag)
    {
        if (!pcsAtivos.Remove(ag.Id, out var anterior)) return;
        bool outroUsando = pcsAtivos.Values.Any(v => v.Pc == anterior.Pc);
        if (!outroUsando && motor.Sala?.Moveis.Contains(anterior.Pc) == true)
        {
            anterior.Pc.Estado = anterior.EstadoOriginal;
            anterior.Pc.Desde = motor.Tempo;
        }
    }

    /// <summary>Faz o agente andar até uma cadeira livre perto de um computador na mesa (preferindo a própria), sentar e ligar o PC.</summary>
    async Task<bool> IrParaComputadorAsync(AgenteSala ag, string estado, CancellationToken ct)
    {
        if (motor?.Sala is not Sala sala || sala.Id != ag.SalaId || WindowState == WindowState.Minimized) return false;
        if (motor.Bonecos.FirstOrDefault(b => b.Sessao == PrefixoAgenteLocal + ag.Id) is not Boneco b) return false;

        if (EstaEmEstacaoTrabalho(sala, b, out var pcAtual) && pcAtual is not null)
        {
            estacaoPreferida.TryAdd(ag.Id, pcAtual.Id);
            b.Dir = RepositorioQuadro.DirecaoParaQuadro(sala, pcAtual, b.Casa);
            b.Estado = estado;
            LigarPcDoAgente(ag, pcAtual);
            return true;
        }

        if (AcharEstacaoTrabalho(sala, b, out _, ag.Id) is not EstacaoTrabalho est) return false;

        string? pref = estacaoPreferida.GetValueOrDefault(ag.Id);
        bool trocouMesa = pref is not null && pref != est.Pc.Id && sala.Moveis.Any(m => m.Id == pref);

        b.Levantar();
        b.Estado = trocouMesa ? "PC ocupado, indo a outro" : "Indo para o computador";
        if (b.Casa != est.Assento && !motor.Andar(b, est.Assento.X, est.Assento.Y)) return false;

        for (int i = 0; i < 120 && (b.Caminho.Count > 0 || b.De is not null); i++)
            await Task.Delay(50, ct);

        if (b.Base != "sit") return false;
        if (pref is null || !sala.Moveis.Any(m => m.Id == pref)) estacaoPreferida[ag.Id] = est.Pc.Id;
        b.Dir = RepositorioQuadro.DirecaoParaQuadro(sala, est.Pc, b.Casa);
        b.Estado = estado;
        LigarPcDoAgente(ag, est.Pc);
        return true;
    }

    /// <summary>Após concluir uma tarefa, o agente levanta para tomar um café/água ou descansar um pouco.</summary>
    async Task PausaCafeAsync(AgenteSala ag, CancellationToken ct)
    {
        if (motor?.Sala is not Sala sala || sala.Id != ag.SalaId || WindowState == WindowState.Minimized) return;
        if (motor.Bonecos.FirstOrDefault(b => b.Sessao == PrefixoAgenteLocal + ag.Id) is not Boneco b) return;

        DesligarPcDoAgente(ag);

        var cafe = sala.Moveis
            .Where(m => m.Lado is null && EhCafeOuBebida(sala.Info(m)))
            .OrderBy(m => DistCasa(b.Casa, (m.X, m.Y)))
            .FirstOrDefault();

        if (cafe is not null)
        {
            var casas = sala.Casas(cafe).ToList();
            int x = casas.Min(c => c.X), y = casas.Min(c => c.Y);
            int l = casas.Max(c => c.X) - x + 1, f = casas.Max(c => c.Y) - y + 1;
            b.Levantar();
            b.Estado = "Pegando um café";
            if (!motor.AndarAte(b, x, y, l, f)) return;
            for (int i = 0; i < 120 && (b.Caminho.Count > 0 || b.De is not null); i++)
                await Task.Delay(50, ct);
            b.Dir = RepositorioQuadro.DirecaoParaQuadro(sala, cafe, b.Casa);
            b.Bebendo = 2.6;
            await Task.Delay(2400, ct);
            return;
        }

        // Sem cafeteira/bebedouro: descansa em uma cadeira ou sofá livre fora de estação de PC.
        var assentosDescanso = sala.Moveis
            .Where(m => m.Lado is null && sala.Info(m).Senta)
            .SelectMany(sala.Lugares)
            .Select(l => l[0])
            .Where(p => !motor.Ocupada(p.X, p.Y, b))
            .Where(p => !sala.Moveis.Any(pc => pc.Lado is null && EhComputador(sala.Info(pc)) && MesaDoComputador(sala, pc) is Movel mesa && (Adjacente(sala.Casas(pc), p, true) || Adjacente(sala.Casas(mesa), p, false))))
            .OrderBy(p => DistCasa(b.Casa, p))
            .ToList();

        if (assentosDescanso.Count == 0) return;
        var alvo = assentosDescanso[0];
        b.Levantar();
        b.Estado = "Descansando";
        if (b.Casa != alvo && !motor.Andar(b, alvo.X, alvo.Y)) return;
        for (int i = 0; i < 120 && (b.Caminho.Count > 0 || b.De is not null); i++)
            await Task.Delay(50, ct);
        if (b.Base == "sit") await Task.Delay(2200, ct);
    }

    /// <summary>Reúne vários agentes no lugar escolhido; sem escolha, na mesa com mais cadeiras ou à frente do quadro.</summary>
    async Task ReunirAgentesAsync(Sala sala, IReadOnlyList<AgenteSala> participantes, CancellationToken ct, LocalReuniao? local = null)
    {
        if (WindowState == WindowState.Minimized || participantes.Count < 2) return;
        var bonecos = participantes
            .Select(a => (Ag: a, Boneco: motor.Bonecos.FirstOrDefault(b => b.Sessao == PrefixoAgenteLocal + a.Id)))
            .Where(x => x.Boneco is not null)
            .Select(x => (x.Ag, Boneco: x.Boneco!))
            .ToList();
        if (bonecos.Count < 2) return;
        local ??= LocaisDeReuniao(sala).FirstOrDefault();
        if (local is null) return;

        var usados = new HashSet<(int X, int Y)>();
        foreach (var (ag, b) in bonecos)
        {
            DesligarPcDoAgente(ag);
            b.Levantar();
            b.Estado = "Indo para reunião";
            foreach (var p in local.Vagas)
                if (!usados.Contains(p) && !motor.Ocupada(p.X, p.Y, b) && (b.Casa == p || motor.Andar(b, p.X, p.Y))) { usados.Add(p); break; }
        }

        for (int i = 0; i < 100; i++)
        {
            if (bonecos.All(x => x.Boneco.Caminho.Count == 0 && x.Boneco.De is null)) break;
            await Task.Delay(50, ct);
        }

        foreach (var (_, b) in bonecos)
        {
            motor.Encarar(b, local.X, local.Y, local.Largura, local.Fundo);
            b.Estado = "Em reunião";
        }
    }

    /// <summary>Sistema aleatório de vida no escritório: sem gastar tokens, agentes ociosos descansam, pegam café, olham o quadro ou passeiam.</summary>
    void PulsoRotinaLivre()
    {
        if (motor?.Sala is not Sala sala || memoriaAgentes is null || WindowState == WindowState.Minimized) return;
        if (EmConversa || decisaoAtiva is not null || projetoAtivo is not null || agentesRodando.Count > 0 || emPv.Count > 0)
        {
            rotinaLivreCts?.Cancel();   // repouso: quem não foi chamado para onde está
            proximaRotinaLivre = DateTimeOffset.UtcNow.AddSeconds(20);   // e não saem todos juntos quando a tarefa acaba
            return;
        }
        if (DateTimeOffset.UtcNow < proximaRotinaLivre) return;

        var ociosos = memoriaAgentes.ListarDaSala(sala.Id)
            .Select(a => (Ag: a, Boneco: motor.Bonecos.FirstOrDefault(b => b.Sessao == PrefixoAgenteLocal + a.Id)))
            .Where(x => x.Boneco is { Caminho.Count: 0, De: null, Estado: null })
            .Select(x => (x.Ag, Boneco: x.Boneco!))
            .ToList();
        if (ociosos.Count == 0)
        {
            proximaRotinaLivre = DateTimeOffset.UtcNow.AddSeconds(5);
            return;
        }

        proximaRotinaLivre = DateTimeOffset.UtcNow.AddSeconds(Random.Shared.Next(2, 6));
        var escolhido = ociosos[Random.Shared.Next(ociosos.Count)];
        _ = ExecutarRotinaLivreAsync(sala, escolhido.Ag, escolhido.Boneco, ociosos.Select(x => x.Boneco).ToList());
    }

    async Task ExecutarRotinaLivreAsync(Sala sala, AgenteSala ag, Boneco b, List<Boneco> colegas)
    {
        // Um sinal só para todas as rotinas em andamento: cancelar para todo mundo de uma vez.
        var sinal = (rotinaLivreCts is { IsCancellationRequested: false } vivo ? vivo : rotinaLivreCts = new()).Token;
        try
        {
            var acoes = new Dictionary<string, Func<CancellationToken, Task>>();
            string? colegaEscolhidoId = null;

            // 1. Café / bebida (se houver na sala)
            if (sala.Moveis.Any(m => m.Lado is null && EhCafeOuBebida(sala.Info(m))))
                acoes["cafe"] = ct => PausaCafeAsync(ag, ct);

            // 2. Sofá / poltrona -> "Relaxando" (e cadeira comum -> "Descansando")
            bool PertoDePc((int X, int Y) p) => sala.Moveis.Any(pc => pc.Lado is null && EhComputador(sala.Info(pc)) && MesaDoComputador(sala, pc) is Movel mesa && (Adjacente(sala.Casas(pc), p, true) || Adjacente(sala.Casas(mesa), p, false)));
            var assentosLivres = sala.Moveis
                .Where(m => m.Lado is null && sala.Info(m).Senta)
                .SelectMany(m => sala.Lugares(m).Select(l => (Mobi: m, Pos: l[0])))
                .Where(x => !motor.Ocupada(x.Pos.X, x.Pos.Y, b) && !PertoDePc(x.Pos))
                .ToList();
            if (assentosLivres.Count > 0)
            {
                var sofaz = assentosLivres.Where(x => EhTipo(sala.Info(x.Mobi), ClasseSofa, NomesSofa)).ToList();
                var pool = sofaz.Count > 0 && Random.Shared.Next(2) == 0 ? sofaz : assentosLivres;
                var escolhido = pool[Random.Shared.Next(pool.Count)];
                bool ehSofa = EhTipo(sala.Info(escolhido.Mobi), ClasseSofa, NomesSofa);
                string texto = ehSofa ? "Relaxando" : "Descansando";
                acoes[ehSofa ? "sofa" : "cadeira"] = async ct =>
                {
                    b.Levantar();
                    b.Estado = ehSofa ? "Indo relaxar no sofá" : "Indo descansar";
                    if (b.Casa != escolhido.Pos && !motor.Andar(b, escolhido.Pos.X, escolhido.Pos.Y)) return;
                    await AndouAsync(b, ct);
                    if (b.Base == "sit")
                    {
                        b.Estado = texto;
                        await Task.Delay(Random.Shared.Next(8000, 15000), ct);
                    }
                };
            }

            // 2b. Cama -> "Tirando um cochilo"
            var camasLivres = sala.Moveis
                .Where(m => m.Lado is null && sala.Info(m).Deita)
                .SelectMany(m => sala.Lugares(m).Select(l => l[0]))
                .Where(p => !motor.Ocupada(p.X, p.Y, b))
                .ToList();
            if (camasLivres.Count > 0)
            {
                var camaAlvo = camasLivres[Random.Shared.Next(camasLivres.Count)];
                acoes["cama"] = async ct =>
                {
                    b.Levantar();
                    b.Estado = "Indo descansar";
                    if (b.Casa != camaAlvo && !motor.Andar(b, camaAlvo.X, camaAlvo.Y)) return;
                    await AndouAsync(b, ct);
                    if (b.Base == "lay")
                    {
                        b.Estado = "Tirando um cochilo";
                        await Task.Delay(Random.Shared.Next(12000, 20000), ct);
                    }
                };
            }

            // 2c. Móveis de pausa (TV, estante, planta): vai até o móvel, vira para ele e mostra o status
            void AdicionarVisitaMobi(string chave, Func<Mobilia?, bool> ehTipo, string indo, string fazendo)
            {
                var lista = sala.Moveis.Where(m => m.Lado is null && ehTipo(sala.Info(m))).ToList();
                if (lista.Count == 0) return;
                var mobi = lista[Random.Shared.Next(lista.Count)];
                acoes[chave] = async ct =>
                {
                    var casas = sala.Casas(mobi).ToList();
                    if (casas.Count == 0) return;
                    int x = casas.Min(c => c.X), y = casas.Min(c => c.Y);
                    int l = casas.Max(c => c.X) - x + 1, f = casas.Max(c => c.Y) - y + 1;
                    b.Levantar();
                    b.Estado = indo;
                    if (!motor.AndarAte(b, x, y, l, f)) return;
                    await AndouAsync(b, ct);
                    b.Dir = RepositorioQuadro.DirecaoParaQuadro(sala, mobi, b.Casa);
                    b.Estado = fazendo;
                    await Task.Delay(Random.Shared.Next(4000, 8000), ct);
                };
            }
            AdicionarVisitaMobi("tv", i => EhTipo(i, ClasseTv, NomesTv), "Indo ver TV", "Relaxando na TV");
            AdicionarVisitaMobi("estante", i => EhTipo(i, ClasseEstante, NomesEstante), "Indo até a estante", "Lendo um pouco");
            AdicionarVisitaMobi("planta", i => EhTipo(i, ClassePlanta, NomesPlanta), "Indo até a planta", "Olhando as plantas");
            AdicionarVisitaMobi("olhar", i => i is { Pisa: false, Senta: false, Deita: false, Parede: false } && !i.Classe.StartsWith("wf_", StringComparison.Ordinal), "Dando uma volta", "Dando uma olhada");

            foreach (var uso in UsosDeMovel)
            {
                var servem = sala.Moveis.Where(m => m.Lado is null && uso.Serve(sala.Info(m))).ToList();
                if (servem.Count > 0) acoes[uso.Acao] = ct => UsarMovelAsync(sala, b, servem[Random.Shared.Next(servem.Count)], uso, ct);
            }

            // 3. Dar uma olhada no quadro
            if (AcharQuadroNaSala(sala) is { Lado: null } && ChefeDe(ag) is null && AuxiliarDe(ag) is null)
                acoes["quadro"] = async ct =>
                {
                    await IrAteQuadroAsync(ag, "Dando uma olhada no quadro", ct);
                    await ComentarAsync(b, NovidadesDoQuadro(sala).AFazer == 0 ? "Quadro em dia!" : "Só dando uma olhada.", 2600, ct);
                };

            // 4. O que dá para fazer em qualquer quarto, mesmo sem móvel nenhum
            bool Aqui() => motor.Sala == sala && motor.Bonecos.Contains(b);
            (int X, int Y)? CasaPerto(int raio, int minimo = 1)
            {
                var livres = (from dx in Enumerable.Range(-raio, raio * 2 + 1)
                              from dy in Enumerable.Range(-raio, raio * 2 + 1)
                              let p = (X: b.Casa.X + dx, Y: b.Casa.Y + dy)
                              where Math.Max(Math.Abs(dx), Math.Abs(dy)) >= minimo && sala.Apoio(p.X, p.Y)?.Base == "std" && !motor.Ocupada(p.X, p.Y, b)
                              select p).ToList();
                return livres.Count == 0 ? null : livres[Random.Shared.Next(livres.Count)];
            }
            async Task<bool> IrAsync((int X, int Y)? destino, CancellationToken ct)
            {
                if (destino is not var (x, y) || !Aqui() || !motor.Andar(b, x, y)) return false;
                await AndouAsync(b, ct);
                return Aqui();
            }

            acoes["passear"] = async ct =>
            {
                b.Estado = "Dando uma volta";
                for (int paradas = Random.Shared.Next(2, 5); paradas > 0 && await IrAsync(CasaPerto(5), ct); paradas--)
                {
                    b.Dir = Random.Shared.Next(8);
                    await Task.Delay(Random.Shared.Next(500, 1600), ct);
                }
            };
            acoes["pensar"] = async ct =>
            {
                // Cada um tem um canto preferido no quarto.
                var chao = (from x in Enumerable.Range(0, sala.Largura) from y in Enumerable.Range(0, sala.Fundo) where sala.Apoio(x, y)?.Base == "std" select (x, y)).ToList();
                b.Estado = "Dando uma volta";
                if (chao.Count == 0 || !await IrAsync(chao[ag.Id.Sum(c => c * 37) % chao.Count], ct)) return;
                b.Estado = "Pensando um pouco";
                await Task.Delay(Random.Shared.Next(3000, 6000), ct);
            };
            acoes["chao"] = async ct =>
            {
                b.Estado = "Indo descansar";
                if (!await IrAsync(CasaPerto(4), ct)) return;
                b.Dir = Random.Shared.Next(4) * 2;
                b.NoChao = true;
                b.Estado = "Descansando";
                try { await Task.Delay(Random.Shared.Next(6000, 11000), ct); }
                finally { b.NoChao = false; }
            };
            acoes["brincar"] = async ct =>
            {
                b.Levantar();
                b.Estado = "Brincando";
                for (int i = Random.Shared.Next(2, 4); i > 0 && Aqui(); i--)
                {
                    int sorte = Random.Shared.Next(4);
                    if (sorte == 0) b.Aceno = 1.2;
                    else if (sorte == 1 && b.Base == "std") for (int g = 0; g < 8; g++) { b.Dir = (b.Dir + 1) % 8; await Task.Delay(90, ct); }
                    else Agir(motor, b, sorte == 2 ? "rir" : "pular");
                    await Task.Delay(1500, ct);
                }
            };
            var rivais = colegas.Where(c => c != b && c.Estado is null && !Preso(c.Sessao![PrefixoAgenteLocal.Length..])).ToList();
            if (rivais.Count > 0 && CasaPerto(9, 4) is { } chegada)
                acoes["corrida"] = ct => CorridaAsync(b, rivais[Random.Shared.Next(rivais.Count)], chegada, ct);

            // 5. Conversar com outro colega ocioso, ponderado pela afinidade
            var outros = colegas.Where(c => c != b && PodeCumprimentar(cumprimentos, b.Sessao!, c.Sessao!, DateTimeOffset.UtcNow)).ToList();
            if (outros.Count > 0)
            {
                var idsOutros = outros.Select(c => c.Sessao![PrefixoAgenteLocal.Length..]).ToList();
                string alvoId = vidaAgentes is not null ? vidaAgentes.EscolherColega(ag.Id, idsOutros) : idsOutros[Random.Shared.Next(idsOutros.Count)];
                colegaEscolhidoId = alvoId;
                var amigo = outros.First(c => c.Sessao == PrefixoAgenteLocal + alvoId);
                acoes["conversar"] = ct => ConversarAsync(sala, b, amigo, ct);
            }

            // 6. Se apresentar a você
            if (ChefeDe(ag) is null && PodeCumprimentar(cumprimentos, b.Sessao!, "eu", DateTimeOffset.UtcNow))
                acoes["ajudar_chefe"] = ct => OferecerAjudaAsync(b, ct);

            // 7. Dançar um pouco
            acoes["dancar"] = async ct =>
            {
                b.Levantar();
                b.Estado = "Dançando um pouco";
                b.Danca = 1;
                try { await Task.Delay(3500, ct); }
                finally { b.Danca = 0; }
            };

            string soul = memoriaAgentes?.LerArquivo(ag.Id, "SOUL.md") ?? "";
            int tarefasAbertas = Math.Max(0, NovidadesDoQuadro(sala).AFazer);
            string chaveEscolhida = vidaAgentes is not null
                ? vidaAgentes.EscolherAcao(ag.Id, ag.Cargo, soul, [.. acoes.Keys], DateTimeOffset.UtcNow, tarefasAbertas)
                : acoes.Keys.ElementAt(Random.Shared.Next(acoes.Count));
            ultimaAcaoLivre[ag.Id] = acoes[chaveEscolhida].Method;
            await acoes[chaveEscolhida](sinal);
            vidaAgentes?.RegistrarAcaoLivre(ag.Id, chaveEscolhida, chaveEscolhida == "conversar" ? colegaEscolhidoId : null);
        }
        catch (OperationCanceledException)
        {
            // Quem foi chamado para trabalhar já tem o próprio caminho: não mexe nele.
            if (!Preso(ag.Id)) { b.Caminho.Clear(); b.Danca = 0; b.Recado = null; }
        }
        finally
        {
            if (!agentesRodando.ContainsKey(ag.Id) && UsosDeMovel.Any(u => b.Estado == u.Indo || b.Estado == u.Fazendo) || !agentesRodando.ContainsKey(ag.Id) && b.Estado is "Pegando um café" or "Indo relaxar no sofá" or "Indo descansar" or "Relaxando" or "Descansando" or "Tirando um cochilo" or "Indo ver TV" or "Relaxando na TV" or "Indo até a estante" or "Lendo um pouco" or "Indo até a planta" or "Olhando as plantas" or "Dando uma olhada no quadro" or "Dando uma olhada" or "Indo conversar" or "Conversando" or "Indo até você" or "Dançando um pouco" or "Dando uma volta" or "Pensando um pouco" or "Brincando" or "Apostando corrida")
                b.Estado = null;
        }
    }
}
