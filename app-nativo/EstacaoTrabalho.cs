using System.Globalization;
using System.Text;
using System.Text.RegularExpressions;
using System.Windows;

namespace HotelAurora;

readonly record struct EstacaoTrabalho(Movel Pc, Movel Mesa, Movel Cadeira, (int X, int Y) Assento);

partial class Janela
{
    readonly Dictionary<string, string> estacaoPreferida = [];
    readonly Dictionary<string, (Movel Pc, int EstadoOriginal)> pcsAtivos = [];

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

    static readonly Regex ClasseCafe = new(
        @"(?i)(^|_)(coffee|espresso|cafe|cafeteira|water|cooler|bebedouro|vending|fridge|geladeira|soda|tea|kettle|drink)(_|$|\d)",
        RegexOptions.Compiled);

    static readonly string[] NomesCafe =
    [
        "cafeteira",
        "espresso",
        "bebedouro",
        "geladeira",
        "chaleira",
        "maquina de cafe",
        "maquina de bebida",
        "cafe",
    ];

    static readonly Regex ClasseMesa = new(
        @"(?i)(^|_)(table|desk|mesa|escrivaninha|office_?table|conf_?table|work_?table|counter|balcao)(_|$|\d)",
        RegexOptions.Compiled);

    static readonly string[] NomesMesa = ["mesa", "escrivaninha", "balcao", "bancada"];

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

    static bool EhCafeOuBebida(Mobilia? info)
    {
        if (info is null || info.Parede || info.Senta || info.Deita) return false;
        string nome = SemAcento(info.Nome);
        if (NomesCafe.Any(nome.Contains)) return true;
        return ClasseCafe.IsMatch(info.Classe);
    }

    static bool EhMesa(Mobilia? info)
    {
        if (info is null || info.Parede || info.Senta || info.Deita) return false;
        string nome = SemAcento(info.Nome);
        if (NomesMesa.Any(nome.Contains)) return true;
        return ClasseMesa.IsMatch(info.Classe);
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

    /// <summary>Reúne vários agentes em volta de uma mesa com cadeiras ou à frente do quadro.</summary>
    async Task ReunirAgentesAsync(Sala sala, IReadOnlyList<AgenteSala> participantes, CancellationToken ct)
    {
        if (WindowState == WindowState.Minimized || participantes.Count < 2) return;
        var bonecos = participantes
            .Select(a => (Ag: a, Boneco: motor.Bonecos.FirstOrDefault(b => b.Sessao == PrefixoAgenteLocal + a.Id)))
            .Where(x => x.Boneco is not null)
            .Select(x => (x.Ag, Boneco: x.Boneco!))
            .ToList();
        if (bonecos.Count < 2) return;

        // 1. Prefere uma mesa com mais cadeiras em volta.
        Movel? alvo = sala.Moveis
            .Where(m => m.Lado is null && EhMesa(sala.Info(m)))
            .OrderByDescending(m => sala.Moveis
                .Where(c => c.Lado is null && sala.Info(c).Senta)
                .SelectMany(sala.Lugares)
                .Count(l => Adjacente(sala.Casas(m), l[0], aceitarDiagonal: true)))
            .FirstOrDefault();

        var destinos = new List<(int X, int Y)>();
        if (alvo is not null)
        {
            var casasMesa = sala.Casas(alvo).ToList();
            destinos = sala.Moveis
                .Where(c => c.Lado is null && sala.Info(c).Senta)
                .SelectMany(sala.Lugares)
                .Select(l => l[0])
                .Where(p => Adjacente(casasMesa, p, aceitarDiagonal: true))
                .Distinct()
                .ToList();
        }

        // 2. Sem mesa com cadeiras suficientes, reúne em frente ao quadro.
        if (destinos.Count < 2 && AcharQuadroNaSala(sala) is { Lado: null } quadro)
        {
            alvo = quadro;
            destinos = RepositorioQuadro.PosicoesFrente(sala, quadro);
        }

        if (alvo is null || destinos.Count == 0) return;

        var usados = new HashSet<(int X, int Y)>();
        foreach (var (ag, b) in bonecos)
        {
            DesligarPcDoAgente(ag);
            var vaga = destinos.FirstOrDefault(p => !usados.Contains(p) && !motor.Ocupada(p.X, p.Y, b));
            if (vaga == default && !destinos.Contains(b.Casa)) continue;
            if (vaga != default)
            {
                usados.Add(vaga);
                b.Levantar();
                b.Estado = "Indo para reunião";
                if (b.Casa != vaga) motor.Andar(b, vaga.X, vaga.Y);
            }
        }

        for (int i = 0; i < 100; i++)
        {
            if (bonecos.All(x => x.Boneco.Caminho.Count == 0 && x.Boneco.De is null)) break;
            await Task.Delay(50, ct);
        }

        foreach (var (_, b) in bonecos)
        {
            b.Dir = RepositorioQuadro.DirecaoParaQuadro(sala, alvo, b.Casa);
            b.Estado = "Em reunião";
        }
    }
}
