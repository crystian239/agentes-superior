using System.Text.Json;

namespace HotelAurora;

/// <summary>Uma imagem do móvel já posicionada em relação à casa dele.</summary>
readonly record struct Camada(Imagem Imagem, int X, int Y, double Z, uint Alfa, bool Soma, bool Sombra, bool Furado, string? Tag = null);

/// <summary>Desenho e animação de um móvel. O comportamento é o de regras/motor/mobi.js.</summary>
sealed class Mobi
{
    public const int Qps = 24;   // quadros por segundo das animações do Habbo

    readonly record struct Quadro(int Id, int X, int Y);
    sealed record Animada(Quadro[][] Seqs, int Repete, int Voltas, bool Sorteia);
    sealed record Animacao(bool Transicao, Dictionary<int, Animada> Camadas);
    sealed record Fixa(int X, int Y, double Z, uint Alfa, bool Soma, bool Furado, string? Tag);

    // Cronômetros e placares: o estado é o número, e cada camada mostra um dígito dele.
    static readonly Dictionary<string, Func<int, int>> Digitos = new()
    {
        ["seconds_sprite"] = n => n % 60 % 10, ["ten_seconds_sprite"] = n => n % 60 / 10, ["minutes_sprite"] = n => n / 60 % 10, ["ten_minutes_sprite"] = n => n / 600 % 10,
        ["ones_sprite"] = n => n % 10, ["tens_sprite"] = n => n / 10 % 10, ["hundreds_sprite"] = n => n / 100 % 10,
    };

    readonly Pacote pacote;
    readonly int quantas;
    readonly bool numerico;
    readonly Dictionary<int, Animacao> animacoes = [];
    readonly Dictionary<(int Dir, int Camada), Fixa> fixas = [];
    readonly Dictionary<(int Cor, int Camada), int> cores = [];
    readonly int[] direcoes;
    public IReadOnlyList<int> Direcoes => direcoes;
    public readonly int[] Estados;

    public Mobi(Pacote pacote)
    {
        this.pacote = pacote;
        var v = pacote.Json.Lista("visualizations").FirstOrDefault(x => x.Int("size") == 64);
        if (v.ValueKind != JsonValueKind.Object) throw new InvalidOperationException($"{pacote.Nome} não tem visual em tamanho 64");
        quantas = v.Int("layerCount");
        var camadas = v.Itens("layers").ToDictionary(p => p.Chave, p => p.Valor);
        var lados = v.Itens("directions").ToDictionary(p => p.Chave, p => p.Valor);
        if (lados.Count == 0) lados[0] = default;
        direcoes = [.. lados.Keys.Order()];
        foreach (var (dir, lado) in lados)
        {
            var proprias = lado.Itens("layers").ToDictionary(p => p.Chave, p => p.Valor);
            for (int i = 0; i < quantas; i++)
            {
                JsonElement a = proprias.GetValueOrDefault(i), b = camadas.GetValueOrDefault(i);
                double N(string nome, double padrao) => a.Num(nome) ?? b.Num(nome) ?? padrao;
                string? T(string nome) => a.Texto(nome) ?? b.Texto(nome);
                fixas[(dir, i)] = new((int)N("x", 0), (int)N("y", 0), N("z", 0) + i, (uint)Math.Clamp(N("alpha", 255), 0, 255), T("ink") == "ADD", N("ignoreMouse", 0) != 0, T("tag"));
            }
        }
        foreach (var (cor, c) in v.Itens("colors")) foreach (var (i, l) in c.Itens("layers")) if (l.Num("color") is double n) cores[(cor, i)] = (int)n;
        foreach (var (id, a) in v.Itens("animations"))
            animacoes[id] = new(a.Num("transitionTo") is not null, a.Itens("layers").ToDictionary(p => p.Chave, p => new Animada(
                [.. p.Valor.Itens("frameSequences").Select(s => s.Valor.Itens("frames").Select(q => new Quadro(q.Valor.Int("id"), q.Valor.Int("x"), q.Valor.Int("y"))).ToArray()).Where(s => s.Length > 0)],
                Math.Max(1, p.Valor.Int("frameRepeat", 1)), p.Valor.Int("loopCount"), p.Valor.Int("random") != 0)));
        numerico = camadas.Values.Any(l => l.Texto("tag") is string t && Digitos.ContainsKey(t));
        // Animações a partir de 100 são transições entre estados.
        Estados = [.. animacoes.Where(a => a.Key < 100 && !a.Value.Transicao).Select(a => a.Key).Append(0).Distinct().Order()];
    }

    static Quadro Escolher(Animada? c, long tick)
    {
        if (c is null || c.Seqs.Length == 0) return default;
        long passo = Math.Max(0, tick) / c.Repete; int n = c.Seqs[0].Length;
        if (c.Sorteia) return c.Seqs[0][unchecked((uint)(passo + 1) * 2654435761u >> 16) % n];
        long volta = passo / n;
        if (c.Voltas > 0 && volta >= c.Voltas) return c.Seqs[0][n - 1];
        var s = c.Seqs[volta % c.Seqs.Length];
        return s[passo % s.Length];
    }

    public int ProximaDirecao(int d) => direcoes[(Array.IndexOf(direcoes, Direcao(d)) + 1) % direcoes.Length];
    public bool Gira => direcoes.Length > 1;
    public int Direcao(int d) => direcoes.Contains(d) ? d : direcoes[0];

    // Duração, em quadros, da transição que leva ao estado (0 se não houver).
    int Transicao(int estado) => animacoes.TryGetValue(100 + estado, out var a)
        ? Math.Max(1, a.Camadas.Values.Select(c => (c.Seqs.Length == 0 ? 0 : c.Seqs.Max(s => s.Length)) * c.Repete).DefaultIfEmpty(0).Max()) : 0;

    (int Dir, int Estado, int Cor, long Tick) ultimaChave;
    List<Camada>? ultimasCamadas;

    public List<Camada> Camadas(int dir, int estado, int cor, long tick)
    {
        dir = Direcao(dir);
        var chave = (dir, estado, cor, animacoes.Count == 0 ? 0 : tick);
        if (ultimasCamadas != null && chave == ultimaChave) return ultimasCamadas;
        int t = Transicao(estado);
        var anim = animacoes.GetValueOrDefault(numerico ? 0 : tick < t ? 100 + estado : estado);
        if (tick >= t) tick -= t;
        var saida = new List<Camada>(quantas + 1);
        if (pacote.Sprite($"{pacote.Nome}_64_sd_{dir}_0") is Sprite sombra) saida.Add(new(sombra.Imagem, sombra.X, sombra.Y, -1000, 48, false, true, false));
        for (int i = 0; i < quantas; i++)
        {
            var f = fixas[(dir, i)];
            var q = f.Tag is string tag && Digitos.TryGetValue(tag, out var digito) ? new Quadro(digito(estado), 0, 0) : Escolher(anim?.Camadas.GetValueOrDefault(i), tick);
            if (pacote.Sprite($"{pacote.Nome}_64_{(char)('a' + i)}_{dir}_{q.Id}", cores.TryGetValue((cor, i), out int c) ? c : null) is Sprite s)
                saida.Add(new(s.Imagem, s.X + f.X + q.X, s.Y + f.Y + q.Y, f.Z, f.Alfa, f.Soma, false, f.Furado, f.Tag));
        }
        ultimaChave = chave;
        return ultimasCamadas = saida;
    }

    /// <summary>O móvel sozinho, para a prévia da loja.</summary>
    public Imagem Retrato(int cor)
    {
        int dir = Direcao(2); var l = Limites(dir); var img = new Imagem(l.W, l.H);
        foreach (var c in Camadas(dir, 0, cor, 1_000_000).Where(c => !c.Sombra).OrderBy(c => c.Z)) img.Desenhar(c.Imagem, c.X - l.X, c.Y - l.Y, false, c.Alfa, c.Soma);
        return img;
    }

    /// <summary>O ícone que vem dentro do arquivo do desenho.</summary>
    public Imagem? Icone(int cor)
    {
        var v = pacote.Json.Lista("visualizations").FirstOrDefault(x => x.Int("size") == 1);
        var tons = v.Itens("colors").FirstOrDefault(c => c.Chave == cor).Valor.Itens("layers").ToDictionary(p => p.Chave, p => p.Valor);
        var l = Enumerable.Range(0, v.Int("layerCount", 1)).Select(i => pacote.Sprite($"{pacote.Nome}_icon_{(char)('a' + i)}", tons.GetValueOrDefault(i).Num("color") is double n ? (int)n : null)).OfType<Sprite>().ToList();
        if (l.Count == 0) return null;
        int x = l.Min(s => s.X), y = l.Min(s => s.Y); var img = new Imagem(l.Max(s => s.X + s.Imagem.W) - x, l.Max(s => s.Y + s.Imagem.H) - y);
        foreach (var s in l) img.Desenhar(s.Imagem, s.X - x, s.Y - y);
        return img;
    }

    /// <summary>Retângulo ocupado pelo desenho no estado inicial.</summary>
    public (int X, int Y, int W, int H) Limites(int dir)
    {
        var c = Camadas(dir, 0, 0, 1_000_000).Where(s => !s.Sombra && s.Imagem.W > 1).ToList();
        if (c.Count == 0) return (0, 0, 1, 1);
        int x = c.Min(s => s.X), y = c.Min(s => s.Y);
        return (x, y, c.Max(s => s.X + s.Imagem.W) - x, c.Max(s => s.Y + s.Imagem.H) - y);
    }
}
