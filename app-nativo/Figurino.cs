using System.Text.Json;

namespace HotelAurora;

/// <summary>Movimento de uma parte do corpo em um quadro da dança.</summary>
sealed record PassoDanca(string Acao, int Quadro, int Dx, int Dy, int Dd);

/// <summary>Tudo que muda o desenho do boneco. Igualdade por valor: serve de chave para reaproveitar o que já foi montado.</summary>
readonly record struct Pose(string Base, int Quadro, int Aceno, int Beijo, int Riso, bool Curtir, string? Rosto, int Fala, bool Pisca, bool Item, bool Beber, Dictionary<string, PassoDanca>? Danca);

/// <summary>Monta o boneco com as roupas do HabboAssets. O comportamento é o de regras/motor/avatar.js.</summary>
sealed class Figurino
{
    // Tamanho da imagem montada e onde fica a origem do corpo dentro dela.
    public const int W = 160, H = 176, OrigemX = 48, OrigemY = 136;
    const int Espelho = 64;

    static readonly string[] Cabeca = ["hd", "fc", "ey", "hr", "hrb", "fa", "ea", "ha", "he"], Tronco = ["bd", "sh", "lg", "ch", "cp", "wa", "ca", "cc"], Esq = ["lh", "ls", "lc"], Dir = ["rh", "rs", "rc"];
    static readonly Dictionary<string, string> Troca = new() { ["lh"] = "rh", ["ls"] = "rs", ["lc"] = "rc", ["rh"] = "lh", ["rs"] = "ls", ["rc"] = "lc" };
    static readonly string[] Frente = [.. Esq, .. Tronco, .. Cabeca, .. Dir];
    // Do fundo para a frente, em cada direção que existe desenhada; 4, 5 e 6 são o espelho de 2, 1 e 0.
    static readonly Dictionary<int, string[]> Ordem = new()
    {
        [0] = Frente, [1] = Frente, [2] = Frente,
        [3] = [.. Tronco, "hd", "lh", "ls", "rh", "rs", "fc", "ey", "hr", "hrb", "lc", "rc", "fa", "ea", "ha", "he"],
        [7] = [.. Esq, .. Dir, .. Tronco, .. Cabeca],
    };
    static readonly Dictionary<string, string> Acao = new() { ["Default"] = "std", ["Move"] = "wlk", ["CarryItem"] = "crr", ["UseItem"] = "drk", ["Wave"] = "wav", ["Sit"] = "sit" };
    static readonly Dictionary<string, string> Deitado = new() { ["std"] = "lay", ["spk"] = "lsp", ["sml"] = "lsm", ["agr"] = "lag", ["srp"] = "lsr", ["sad"] = "lsa", ["eyb"] = "ley" };

    sealed record Peca(int Id, string Tipo, string Biblioteca, int? Cor);

    readonly JsonElement dados;
    readonly Func<string, Task<byte[]>> baixar;
    readonly Dictionary<string, Dictionary<string, List<Peca>>> figuras = [];
    readonly Dictionary<string, Pacote?> bibliotecas = [];   // presente e nula: a peça não existe e some do boneco, sem derrubar o resto
    readonly HashSet<string> pedidas = [];
    readonly Dictionary<(string, int, Pose), Imagem> prontas = [];
    public readonly List<Dictionary<string, PassoDanca>[]> Dancas;

    public Figurino(JsonElement figura, JsonElement dancas, Func<string, Task<byte[]>> baixar)
    {
        dados = figura; this.baixar = baixar;
        Dancas = [.. dancas.EnumerateArray().Select(d => d.EnumerateArray().Select(q => q.EnumerateObject()
            .ToDictionary(p => p.Name, p => new PassoDanca(p.Value.Texto("acao") ?? "", p.Value.Int("quadro"), p.Value.Int("dx"), p.Value.Int("dy"), p.Value.Int("dd")))).ToArray())];
    }

    public static readonly string[] Categorias = ["hd", "hr", "ch", "lg", "sh"];

    public int[] Modelos(string categoria) =>
        [.. dados.GetProperty("tipos").GetProperty(categoria).Lista("conjuntos")
            .Where(c => c.Int("livre") == 1 && !c.Lista("esconde").Any() &&
                c.Lista("partes").Any(p => p.Texto("tipo") == categoria && dados.GetProperty("partes").Campo($"{categoria}:{p.Int("id")}") != null))
            .Select(c => c.Int("id")).Order()];

    public JsonElement[] Cores(string categoria) =>
        [.. dados.GetProperty("cores").Lista(dados.GetProperty("tipos").GetProperty(categoria).GetProperty("paleta").ToString())
            .Where(c => c.Int("livre") == 1)];

    public string CatalogoVisual()
    {
        var linhas = new List<string>();
        foreach (string t in Categorias)
        {
            linhas.Add($"{t} modelos: {string.Join(',', Modelos(t))}");
            if (t is "lg" or "sh") continue;
            linhas.Add($"{(t == "ch" ? "ch/lg/sh" : t)} cores (id:RGB): " +
                string.Join(',', Cores(t).Select(c => $"{c.Int("id")}:{c.Texto("hex")}")));
        }
        return string.Join('\n', linhas);
    }

    public string ValidarVisual(JsonElement escolha)
    {
        var partes = new List<string>();
        foreach (string t in Categorias)
        {
            if (escolha.Campo(t) is not { ValueKind: JsonValueKind.Array } valores || valores.GetArrayLength() != 2 ||
                valores[0].ValueKind != JsonValueKind.Number || !valores[0].TryGetInt32(out int modelo) ||
                valores[1].ValueKind != JsonValueKind.Number || !valores[1].TryGetInt32(out int cor) ||
                !Modelos(t).Contains(modelo) || !Cores(t).Any(c => c.Int("id") == cor))
                throw new JsonException($"Escolha inválida em {t}.");
            partes.Add($"{t}-{modelo}-{cor}");
        }
        return string.Join('.', partes);
    }
    static string Regiao(string t) => Cabeca.Contains(t) ? "head" : Tronco.Contains(t) ? "torso" : Esq.Contains(t) ? "leftarm" : "rightarm";

    // Partes visíveis da figura, já com biblioteca e cor resolvidas.
    Dictionary<string, List<Peca>> Partes(string figura)
    {
        if (figuras.TryGetValue(figura, out var pronta)) return pronta;
        var saida = new Dictionary<string, List<Peca>>(); var some = new HashSet<string>();
        foreach (var p in figura.Split('.').Select(p => p.Split('-')))
        {
            if (p.Length < 2 || !int.TryParse(p[1], out int id) || dados.GetProperty("tipos").Campo(p[0]) is not JsonElement tipo) continue;
            var conjunto = tipo.Lista("conjuntos").FirstOrDefault(c => c.Int("id") == id);
            if (conjunto.ValueKind != JsonValueKind.Object) continue;
            foreach (var t in conjunto.Lista("esconde")) some.Add(t.GetString()!);
            int[] escolhidas = [.. p.Skip(2).Select(c => int.TryParse(c, out int n) ? n : -1)];
            var paleta = dados.GetProperty("cores").Lista(tipo.Texto("paleta") ?? tipo.Int("paleta").ToString()).ToList();
            foreach (var parte in conjunto.Lista("partes"))
            {
                string t = parte.Texto("tipo")!; int n = parte.Int("cor"), pid = parte.Int("id");
                if (dados.GetProperty("partes").Texto($"{t}:{pid}") is not string biblioteca) continue;
                int? cor = null;
                if (n > 0 && t != "ey" && paleta.Count > 0)
                {
                    int quero = n - 1 < escolhidas.Length ? escolhidas[n - 1] : escolhidas.Length > 0 ? escolhidas[0] : -1;
                    var k = paleta.FirstOrDefault(c => c.Int("id") == quero, paleta[0]);
                    cor = Convert.ToInt32(k.Texto("hex"), 16);
                }
                if (!saida.TryGetValue(t, out var l)) saida[t] = l = [];
                l.Add(new(pid, t, biblioteca, cor));
            }
        }
        foreach (var t in some) saida.Remove(t);
        return figuras[figura] = saida;
    }

    async void Pedir(string biblioteca)
    {
        if (!pedidas.Add(biblioteca)) return;
        Pacote? p = null;
        try { var bytes = await baixar($"/assets/roupas/{Uri.EscapeDataString(biblioteca)}.nitro"); p = await Task.Run(() => new Pacote(bytes)); }
        catch (Exception) { }
        bibliotecas[biblioteca] = p;
    }

    static (int Dir, bool Espelho) Normalizar(string pose, int dir)
    {
        int d = (dir % 8 + 8) % 8; bool espelho = d is >= 4 and <= 6;
        if (pose == "lay") return (2, espelho);
        if (pose == "sit") return (d is 0 or 6 or 7 ? 0 : 2, espelho);
        return (espelho ? 6 - d : d, espelho);
    }

    Sprite? Achar(Peca p, string tipo, string[] acoes, int dir, int quadro)
    {
        if (bibliotecas[p.Biblioteca] is not Pacote b) return null;
        foreach (string a in acoes)
        {
            if (quadro != 0 && b.Sprite($"h_{a}_{tipo}_{p.Id}_{dir}_{quadro}", p.Cor) is Sprite s) return s;
            if (b.Sprite($"h_{a}_{tipo}_{p.Id}_{dir}_0", p.Cor) is Sprite z) return z;
        }
        return null;
    }

    /// <summary>O boneco pronto, ou nulo enquanto as roupas dele ainda estão carregando.</summary>
    public Imagem? Compor(string figura, int dir, Pose pose)
    {
        if (prontas.TryGetValue((figura, dir, pose), out var pronta)) return pronta;
        var partes = Partes(figura);
        bool falta = false;
        foreach (var p in partes.Values.SelectMany(l => l)) if (!bibliotecas.ContainsKey(p.Biblioteca)) { Pedir(p.Biblioteca); falta = true; }
        if (falta) return null;

        var tela = new Imagem(W, H);
        bool deitado = pose.Base == "lay", espelhoCorpo = Normalizar(pose.Base, dir).Espelho;
        foreach (string t in Ordem[espelhoCorpo ? 6 - dir : dir])
        {
            string tipo = espelhoCorpo ? Troca.GetValueOrDefault(t, t) : t, regiao = Regiao(t);
            var passo = pose.Danca?.GetValueOrDefault(Regiao(tipo));
            int d = (dir + (passo?.Dd ?? 0) + 8) % 8;
            var (dirBase, espelho) = Normalizar(passo is null ? pose.Base : "std", d);
            string acao = passo is not null ? Acao.GetValueOrDefault(passo.Acao, "std") : regiao == "head" ? "std" : pose.Base;
            int quadro = passo?.Quadro ?? pose.Quadro;
            if (t == "ey" && pose.Pisca) acao = "eyb";
            else if (pose.Rosto is not null && t is ("fc" or "ey")) acao = pose.Rosto;
            else if (pose.Fala > 0 && regiao == "head") { acao = "spk"; quadro = pose.Fala - 1; }
            string[] acoes = deitado ? [Deitado.GetValueOrDefault(acao, "lay"), "lay"] : [acao, "std"];
            // Os gestos usam o braço do próprio avatar, inclusive nas direções espelhadas.
            bool direito = !deitado && Dir.Contains(tipo), naBoca = direito && (pose.Beijo > 0 || pose.Riso > 0), beber = direito && !naBoca && pose.Beber;
            bool segura = direito && !naBoca && !beber && pose.Item, erguido = !deitado && (pose.Aceno > 0 || pose.Curtir) && Esq.Contains(tipo);
            string[]? gesto = naBoca ? ["blw", "drk"] : beber ? ["drk", "crr"] : segura ? ["crr"] : erguido ? pose.Curtir ? ["respect", "wav"] : ["wav"] : null;
            int quadroGesto = naBoca ? Math.Max(1, pose.Beijo) - 1 : erguido ? Math.Max(1, pose.Aceno) - 1 : 0;
            string trocado = Troca.GetValueOrDefault(tipo, tipo);
            foreach (var p in partes.GetValueOrDefault(tipo) ?? [])
            {
                Sprite? s = null; bool virar = false;
                if (gesto is not null)
                {
                    s = Achar(p, tipo, gesto, d, quadroGesto);
                    if (s is null && espelho) virar = (s = Achar(p, trocado, gesto, dirBase, quadroGesto)) is not null;
                }
                if (s is null) { s = Achar(p, espelho ? trocado : tipo, acoes, dirBase, quadro); virar = espelho; }
                if (s is null) continue;
                int riso = !deitado && pose.Riso > 0 && (regiao == "head" || naBoca) ? pose.Riso - 1 + (naBoca ? 2 : 0) : 0;
                int y = OrigemY + s.Y + (passo?.Dy ?? 0) - riso, dx = passo?.Dx ?? 0;
                tela.Desenhar(s.Imagem, virar ? OrigemX + Espelho - s.X + dx - s.Imagem.W : OrigemX + s.X + dx, y, virar);
            }
        }
        // shortcut: ao encher, joga tudo fora e remonta; troque por descarte do mais antigo se a sala cheia engasgar.
        if (prontas.Count >= 2000) prontas.Clear();
        return prontas[(figura, dir, pose)] = tela;
    }
}
