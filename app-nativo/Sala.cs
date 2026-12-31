using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace HotelAurora;

// Regras da sala, sem desenho. O comportamento é o de regras/motor/sala.js; "npm run app-teste" compara os dois.

sealed record Mobilia(string Classe, string Nome, string Cat, int X, int Y, double Altura, bool Pisa, bool Senta, bool Deita, bool Empilha, bool Parede, string Linha, string Desc)
{
    public string? Chave;   // nome e classe sem acentos, para a busca
}

sealed class Movel
{
    public string Classe = "", Id = "";
    public int X, Y, Dir, Estado, Ordem;
    public double Z, Desde = -1e4;
    // Item de parede: lado "e" ou "d", com a posição ao longo da parede.
    public string? Lado;
    public double Linha, Pos, Alt;
    // Aparência posta pelo WIRED. "Atravessa": o clique passa por ele.
    public uint Alfa = 255;
    public uint? Tinta;
    public double Forca;
    public bool Atravessa, SemSelecao;
    /// <summary>Como veio do servidor, com o que só o WIRED usa.</summary>
    public JsonElement? Cru;

    public static Movel De(JsonElement e) => new()
    {
        Cru = e,
        Classe = e.Texto("classe") ?? "", Id = e.Texto("idMobi") ?? "",
        X = e.Int("x"), Y = e.Int("y"), Z = e.Num("z") ?? 0, Dir = e.Int("dir"), Estado = e.Int("estado"), Ordem = e.Int("ordem"),
        Lado = e.Texto("lado"), Linha = e.Num("linha") ?? 0, Pos = e.Num("pos") ?? 0, Alt = e.Num("alt") ?? 0,
    };
}

sealed record Planta((int X, int Y) Porta, string[] Mapa, double? AlturaParede)
{
    public string Nome { get; init; } = "";
    public int DirEntrada { get; init; } = 2;   // para onde olha quem entra pela porta
    public static Planta De(JsonElement e) => new(
        e.Campo("porta") is JsonElement p ? (p[0].GetInt32(), p[1].GetInt32()) : (0, 0),
        [.. e.Lista("mapa").Select(l => l.GetString() ?? "")], e.Num("alturaParede")) { Nome = e.Texto("nome") ?? "", DirEntrada = e.Int("dirEntrada", 2) };
}

readonly record struct Apoio(double Z, string Base, Movel? Movel);
sealed record Parede(char Lado, int X, int Y, bool Porta);

sealed class Catalogo
{
    readonly Dictionary<string, Mobilia> itens = [];
    public readonly List<Mobilia> AVenda = [];   // piso, papel de parede e paisagem não são móveis
    public Mobilia? Ver(string classe) => itens.GetValueOrDefault(classe);

    // O catálogo dá 1 a estas mesas, mas o tampo desenhado fica a .4.
    public const double TampoBaixo = .4;
    public static bool MesaBaixa(string classe) => classe is "exe_s_table" or "hc_exe_s_table" or "js_exe_s_table";

    public Catalogo(JsonElement moveis)
    {
        string[] semPar = ["bb_rnd_tele", "change_state_on_step", "random_teleport"];
        foreach (var m in moveis.EnumerateArray())
        {
            string classe = m.Texto("classe") ?? "", nome = m.Texto("nome") ?? "", cat = m.Texto("cat") ?? "";
            bool tele = cat == "teleport" ? !semPar.Contains(classe)
                : cat == "other" && (Regex.IsMatch(classe, @"(?<!_no)tele(port)?(_dark|_white)?$") || Regex.IsMatch(nome, @"^Tele(porte?|transporte) "));
            bool portao = Regex.IsMatch(classe, "^wf_(firegate|glassdoor|pyramid|proto_pyramid)$");
            itens[classe] = new(classe, nome, portao ? "gate" : tele ? "teleport" : cat == "teleport" ? "other" : cat, m.Int("x", 1), m.Int("y", 1), MesaBaixa(classe) ? TampoBaixo : m.Num("altura") ?? 0,
                !portao && m.Int("pisa") != 0, m.Int("senta") != 0, m.Int("deita") != 0, m.Int("empilha") != 0, m.Int("parede") != 0, m.Texto("linha") ?? "", m.Texto("desc") ?? "");
            if (cat is not ("wallpaper" or "floor_pattern" or "landscape")) AVenda.Add(itens[classe]);
        }
    }
}

sealed class Sala
{
    const double Colchao = 1, Subida = 1.1, Descida = 3, Teto = 40;
    static readonly (int X, int Y)[] Vizinhos = [(0, -1), (1, 0), (0, 1), (-1, 0), (1, -1), (1, 1), (-1, 1), (-1, -1)];

    readonly Catalogo catalogo;
    readonly int?[,] piso;
    Dictionary<(int, int), Movel>? deCima;

    public string Id = "", Nome = "";
    public bool Publica, Atravessar, Xadrez, Trama, ParedeOculta;
    public int CorPiso = 0x989865, CorParede = 0xbdbfce;
    public readonly List<Movel> Moveis = [];
    public readonly Planta Planta;
    public readonly int Largura, Fundo;
    public readonly (int X, int Y)?[,] Degraus;
    public (int X, int Y) Porta => Planta.Porta;

    public Sala(Planta planta, Catalogo catalogo)
    {
        Planta = planta; this.catalogo = catalogo;
        Fundo = planta.Mapa.Length; Largura = planta.Mapa[0].Length;
        piso = new int?[Largura, Fundo]; Degraus = new (int, int)?[Largura, Fundo];
        for (int y = 0; y < Fundo; y++) for (int x = 0; x < Largura; x++)
        {
            char c = planta.Mapa[y][x];
            piso[x, y] = c == 'x' ? null : char.IsDigit(c) ? c - '0' : c - 'a' + 10;
        }
        for (int y = 0; y < Fundo; y++) for (int x = 0; x < Largura; x++)
            if (piso[x, y] is int h) foreach (var d in Vizinhos.Take(4)) if (Base(x + d.X, y + d.Y) == h + 1) { Degraus[x, y] = d; break; }
    }

    static int Cor(string? hex, int padrao) => hex is { Length: 7 } && int.TryParse(hex.AsSpan(1), NumberStyles.HexNumber, null, out int c) ? c : padrao;

    public static Sala? De(JsonElement e, Catalogo catalogo, Dictionary<string, Planta> plantas)
    {
        if (e.Campo("planta") is not JsonElement p) return null;
        var planta = p.ValueKind == JsonValueKind.String ? plantas.GetValueOrDefault(p.GetString()!) : Planta.De(p);
        if (planta is null || planta.Mapa.Length == 0 || planta.Mapa.Any(l => l.Length != planta.Mapa[0].Length)) return null;
        var s = new Sala(planta, catalogo) { Id = e.Texto("id") ?? "", Nome = e.Texto("nome") ?? "Quarto", Atravessar = e.Int("atravessar") != 0 };
        if (e.Campo("piso") is JsonElement pi) { s.CorPiso = Cor(pi.Texto("cor"), s.CorPiso); s.Xadrez = pi.Int("xadrez") != 0; }
        if (e.Campo("parede") is JsonElement pa) { s.CorParede = Cor(pa.Texto("cor"), s.CorParede); s.Trama = pa.Int("trama") != 0; s.ParedeOculta = pa.Int("oculta") != 0; }
        s.Moveis.AddRange(e.Lista("moveis").Where(m => m.Int("temporario") == 0).Select(Movel.De).Where(m => catalogo.Ver(m.Classe) is not null));
        // Quarto salvo com a altura antiga: baixa o que ficou flutuando em cima da mesa.
        foreach (var mesa in s.Moveis.Where(m => Catalogo.MesaBaixa(m.Classe)))
        {
            var acima = s.Moveis.Where(m => m != mesa && m.Lado is null && m.Z > mesa.Z && s.Casas(m).Intersect(s.Casas(mesa)).Any()).ToList();
            if (acima.Count > 0 && Math.Abs(acima.Min(m => m.Z) - mesa.Z - 1) < .001) acima.ForEach(m => m.Z -= 1 - Catalogo.TampoBaixo);
        }
        return s;
    }

    /// <summary>Sala pública: a versão web guarda só a lista de móveis, e a altura de cada um sai das regras.</summary>
    public static Sala Montar(JsonElement e, Catalogo catalogo, Dictionary<string, Planta> plantas, List<double?>? alturas = null)
    {
        var s = new Sala(plantas[e.Texto("planta")!], catalogo) { Id = e.Texto("id")!, Nome = e.Texto("nome")!, Publica = true };
        s.CorPiso = Cor(e.Texto("piso"), s.CorPiso); s.CorParede = Cor(e.Texto("parede"), s.CorParede);
        foreach (var i in e.Lista("itens"))
        {
            string classe = i[0].GetString()!;
            int x = i[1].GetInt32(), y = i[2].GetInt32(), dir = i.GetArrayLength() > 3 ? i[3].GetInt32() : 0;
            double? z = catalogo.Ver(classe) is Mobilia info ? s.Encaixe(info, x, y, dir) : null;
            alturas?.Add(z);
            if (z is double a) { s.Moveis.Add(new() { Id = $"{s.Id}:{s.Moveis.Count}", Classe = classe, X = x, Y = y, Z = a, Dir = dir }); s.Mudou(); }
        }
        return s;
    }

    /// <summary>Monta o quarto inicial pronto e decorado para envio em migrarEstadoLocal ao criar uma conta.</summary>
    public static Dictionary<string, object?> MontarQuartoInicial(JsonElement modelo, Catalogo catalogo, Dictionary<string, Planta> plantas)
    {
        string plantaNome = modelo.Texto("planta") ?? "ampla";
        var s = new Sala(plantas[plantaNome], catalogo);
        var moveis = new List<Dictionary<string, object?>>();
        foreach (var i in modelo.Lista("itens"))
        {
            string classe = i[0].GetString()!;
            int x = i[1].GetInt32(), y = i[2].GetInt32(), dir = i.GetArrayLength() > 3 ? i[3].GetInt32() : 0;
            if (catalogo.Ver(classe) is not Mobilia info || s.Encaixe(info, x, y, dir) is not double z) continue;
            var movel = new Movel { Id = Guid.NewGuid().ToString(), Classe = classe, X = x, Y = y, Z = z, Dir = dir };
            s.Moveis.Add(movel);
            s.Mudou();
            moveis.Add(new()
            {
                ["idMobi"] = movel.Id,
                ["classe"] = movel.Classe,
                ["x"] = movel.X,
                ["y"] = movel.Y,
                ["z"] = movel.Z,
                ["dir"] = movel.Dir,
                ["estado"] = 0,
            });
        }
        return new()
        {
            ["id"] = Guid.NewGuid().ToString(),
            ["nome"] = modelo.Texto("nome") ?? "Meu Quarto",
            ["desc"] = modelo.Texto("desc") ?? "",
            ["categoria"] = modelo.Texto("categoria") ?? "Casas",
            ["etiquetas"] = modelo.Lista("etiquetas").Select(e => e.GetString() ?? "").Where(e => e.Length > 0).ToList(),
            ["acesso"] = "aberta",
            ["maxPessoas"] = modelo.Int("maxPessoas", 50),
            ["planta"] = plantaNome,
            ["piso"] = new { cor = modelo.Texto("piso") ?? "#b9a77c", xadrez = false },
            ["parede"] = new { cor = modelo.Texto("parede") ?? "#efdbc3", trama = false, oculta = false },
            ["atravessar"] = false,
            ["moveis"] = moveis,
        };
    }

    /// <summary>Avise depois de pôr, tirar ou mover um móvel.</summary>
    public void Mudou() { deCima = null; Revisao++; }
    public int Revisao { get; private set; }

    public int? Base(int x, int y) => x < 0 || y < 0 || x >= Largura || y >= Fundo ? null : piso[x, y];
    public Mobilia Info(Movel m) => catalogo.Ver(m.Classe)!;

    static IEnumerable<(int X, int Y)> Casas(Mobilia i, int x, int y, int dir)
    {
        var (w, h) = dir % 4 == 2 ? (i.Y, i.X) : (i.X, i.Y);
        for (int b = 0; b < h; b++) for (int a = 0; a < w; a++) yield return (x + a, y + b);
    }
    public IEnumerable<(int X, int Y)> Casas(Movel m) => Casas(Info(m), m.X, m.Y, m.Dir);

    double Topo(Movel m) => m.Z + Info(m).Altura;

    /// <summary>Há outro móvel sobre este?</summary>
    public bool TemEmCima(Movel m) => m.Lado is null && Casas(m).Any(c => DeCima(c.X, c.Y) != m);

    public Movel? DeCima(int x, int y, Movel? menos = null)
    {
        if (menos is not null)
            return Moveis.Where(m => m != menos && m.Lado is null && Casas(m).Contains((x, y))).Aggregate((Movel?)null, (o, m) => o is null || m.Z > o.Z || m.Z == o.Z && Topo(m) >= Topo(o) ? m : o);
        if (deCima is null)
        {
            deCima = [];
            foreach (var m in Moveis) if (m.Lado is null) foreach (var c in Casas(m))
                if (!deCima.TryGetValue(c, out var o) || m.Z > o.Z || m.Z == o.Z && Topo(m) >= Topo(o)) deCima[c] = m;
        }
        return deCima.GetValueOrDefault((x, y));
    }

    public bool Aberto(Movel m) => Info(m).Cat is "gate" or "teleport" && m.Estado == 1;

    /// <summary>Como um boneco fica nesta casa, ou nulo se não pode ficar.</summary>
    public Apoio? Apoio(int x, int y)
    {
        if (Base(x, y) is not int h) return null;
        if (DeCima(x, y) is not Movel m) return new(h + (Degraus[x, y] is null ? 0 : .5), "std", null);
        if (Motor.EhBola(m)) return new(m.Z, "std", m);
        var i = Info(m);
        if (i.Senta) return new(Topo(m) - .5, "sit", m);
        if (i.Deita) return new(Topo(m) - Colchao, "lay", m);
        if (i.Pisa) return new(Topo(m), "std", m);
        return Aberto(m) ? new(m.Z, "std", m) : null;
    }

    /// <summary>Casas que uma pessoa ocupa ao usar esta: na cama, a faixa inteira, do travesseiro aos pés.</summary>
    public (int X, int Y)[] Lugar(int x, int y)
    {
        if (Apoio(x, y) is not { Base: "lay", Movel: Movel m }) return [(x, y)];
        return [.. Casas(m).Where(c => m.Dir % 4 == 2 ? c.Y == y : c.X == x)];
    }

    /// <summary>Lugares do móvel que podem ser usados: um por assento, um por lado da cama.</summary>
    public List<(int X, int Y)[]> Lugares(Movel m)
    {
        var saida = new List<(int X, int Y)[]>();
        foreach (var c in Casas(m).Where(c => Apoio(c.X, c.Y)?.Movel == m))
        {
            var l = Lugar(c.X, c.Y);
            if (!saida.Any(o => o[0] == l[0])) saida.Add(l);
        }
        return saida;
    }

    double? Passo(int x, int y) => Apoio(x, y) is Apoio a ? a.Base == "std" ? a.Z : a.Movel!.Z : null;

    public List<(int X, int Y)> Caminho((int X, int Y) de, (int X, int Y) para, Func<int, int, bool>? ocupada = null, (int X, int Y)[]? saidas = null)
    {
        ocupada ??= (_, _) => false; saidas ??= [de];
        if (Apoio(para.X, para.Y) is not Apoio destino) return [];
        var alvos = Lugar(para.X, para.Y);
        if (alvos.Any(c => ocupada(c.X, c.Y) || saidas.Contains(c))) return [];
        Func<int, int, bool> tomada = Atravessar ? (_, _) => false : ocupada;
        var r = Rota(saidas, alvos, tomada, []);
        // Sem passagem pelo piso, vai por cima do próprio sofá ou cama.
        return r.Count > 0 ? r : Rota(saidas, alvos, tomada, [Apoio(de.X, de.Y)?.Movel, destino.Movel]);
    }

    List<(int X, int Y)> Rota((int X, int Y)[] saidas, (int X, int Y)[] alvos, Func<int, int, bool> ocupada, Movel?[] atravessa)
    {
        var veio = saidas.ToDictionary(c => c, _ => ((int X, int Y)?)null);
        var fila = new Queue<(int X, int Y)>(saidas);
        bool Passa(int x, int y) => Apoio(x, y) is Apoio p && (p.Base == "std" || atravessa.Contains(p.Movel)) && !ocupada(x, y);
        while (fila.TryDequeue(out var c)) foreach (var (dx, dy) in Vizinhos)
        {
            (int X, int Y) n = (c.X + dx, c.Y + dy);
            bool alvo = alvos.Contains(n);
            if (veio.ContainsKey(n) || !(alvo || Passa(n.X, n.Y))) continue;
            if (dx != 0 && dy != 0 && !(Passa(c.X + dx, c.Y) && Passa(c.X, c.Y + dy))) continue;
            double sobe = (Passo(n.X, n.Y) ?? 0) - (Passo(c.X, c.Y) ?? Base(c.X, c.Y) ?? 0);
            if (sobe > Subida || sobe < -Descida) continue;
            veio[n] = c;
            if (!alvo) { fila.Enqueue(n); continue; }
            var r = new List<(int X, int Y)>();
            for (var k = n; veio[k] is (int X, int Y) antes; k = antes) r.Insert(0, k);
            return r;
        }
        return [];
    }

    /// <summary>Altura em que o móvel assentaria, ou nulo se não cabe.</summary>
    public double? Encaixe(Mobilia info, int x, int y, int dir, Movel? menos = null, Func<int, int, bool>? ocupada = null)
    {
        double z = 0; int? chao = null;
        foreach (var c in Casas(info, x, y, dir))
        {
            if (Base(c.X, c.Y) is not int h || chao is int p && h != p || Degraus[c.X, c.Y] is not null || c == Porta) return null;
            if (ocupada?.Invoke(c.X, c.Y) == true && !(info.Pisa || info.Senta || info.Deita)) return null;
            chao = h;
            var t = DeCima(c.X, c.Y, menos);
            if (t is not null && !(Info(t).Empilha || Info(t).Pisa)) return null;
            z = Math.Max(z, t is null ? h : Topo(t));
        }
        return z > Teto ? null : z;
    }

    /// <summary>Trechos de parede: lado 'e' corre ao longo de y (à esquerda), 'd' ao longo de x (à direita).</summary>
    public List<Parede> Paredes()
    {
        var l = new List<Parede>();
        for (int y = 0; y < Fundo; y++) for (int x = 0; x < Largura; x++)
            if (piso[x, y] is not null && (x, y) != Porta) { l.Add(new('e', x, y, (x - 1, y) == Porta)); break; }
        for (int x = 0; x < Largura; x++) for (int y = 0; y < Fundo; y++)
            if (piso[x, y] is not null && (x, y) != Porta) { l.Add(new('d', x, y, false)); break; }
        return [.. l.OrderBy(p => p.X + p.Y)];
    }

    static readonly int[,] Rumos = { { 7, 0, 1 }, { 6, 0, 2 }, { 5, 4, 3 } };
    public static int Direcao(int dx, int dy) => Rumos[Math.Sign(dy) + 1, Math.Sign(dx) + 1];
}
