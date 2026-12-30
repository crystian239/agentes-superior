using System.Globalization;
using System.IO;
using System.IO.Compression;
using System.Text;
using System.Text.Json;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace HotelAurora;

/// <summary>Pixels na memória, em ARGB com a cor já multiplicada pela transparência. É nela que o motor monta a cena.</summary>
sealed class Imagem(int w, int h)
{
    public readonly int W = Math.Max(1, w), H = Math.Max(1, h);
    public readonly uint[] P = new uint[Math.Max(1, w) * Math.Max(1, h)];
    public System.Windows.Int32Rect Recorte = new(0, 0, Math.Max(1, w), Math.Max(1, h));

    public static Imagem DePng(byte[] png)
    {
        var quadro = BitmapFrame.Create(new MemoryStream(png), BitmapCreateOptions.IgnoreColorProfile | BitmapCreateOptions.PreservePixelFormat, BitmapCacheOption.OnLoad);
        var fonte = new FormatConvertedBitmap(quadro, PixelFormats.Bgra32, null, 0);
        var img = new Imagem(fonte.PixelWidth, fonte.PixelHeight);
        fonte.CopyPixels(img.P, img.W * 4, 0);
        for (int i = 0; i < img.P.Length; i++)
        {
            uint a = img.P[i] >> 24;
            if (a < 255) img.P[i] = Vezes(img.P[i] | 0xff000000, a);
        }
        return img;
    }

    /// <summary>De quatro bytes por pixel (vermelho, verde, azul, transparência).</summary>
    public static Imagem DeRgba(byte[] b, int w, int h)
    {
        var img = new Imagem(w, h);
        for (int i = 0; i < img.P.Length && i * 4 + 3 < b.Length; i++) img.P[i] = Vezes(0xff000000 | (uint)(b[i * 4] << 16 | b[i * 4 + 1] << 8 | b[i * 4 + 2]), b[i * 4 + 3]);
        return img;
    }

    public BitmapSource ParaWpf() => BitmapSource.Create(W, H, 96, 96, PixelFormats.Pbgra32, null, P, W * 4);

    /// <summary>Multiplica os quatro canais por a/255.</summary>
    static uint Vezes(uint c, uint a)
    {
        uint rb = (c & 0xff00ff) * a + 0x800080, ag = ((c >> 8) & 0xff00ff) * a + 0x800080;
        rb = ((rb + ((rb >> 8) & 0xff00ff)) >> 8) & 0xff00ff;
        ag = (ag + ((ag >> 8) & 0xff00ff)) & 0xff00ff00;
        return rb | ag;
    }

    static uint Soma(uint a, uint b)
    {
        uint r = 0;
        for (int d = 0; d < 32; d += 8) r |= Math.Min(255, ((a >> d) & 255) + ((b >> d) & 255)) << d;
        return r;
    }

    /// <summary>O fundo da sala já é opaco. Só as margens da câmera precisam de preto.</summary>
    public void CopiarFundo(Imagem fundo, int x, int y)
    {
        int esquerda = Math.Max(Recorte.X, x), direita = Math.Min(Recorte.X + Recorte.Width, x + fundo.W);
        for (int j = Recorte.Y; j < Recorte.Y + Recorte.Height; j++)
        {
            var linha = P.AsSpan(j * W + Recorte.X, Recorte.Width);
            if (direita - esquerda != linha.Length || j < y || j >= y + fundo.H) linha.Fill(0xff000000);
            if (direita > esquerda && j >= y && j < y + fundo.H)
                fundo.P.AsSpan((j - y) * fundo.W + esquerda - x, direita - esquerda).CopyTo(linha[(esquerda - Recorte.X)..]);
        }
    }

    /// <summary>Copia a fonte com o canto em (x, y). "soma" é a luz dos móveis que brilham.</summary>
    public void Desenhar(Imagem f, int x, int y, bool virar = false, uint alfa = 255, bool soma = false)
    {
        int x0 = Math.Max(0, Recorte.X - x), x1 = Math.Min(f.W, Recorte.X + Recorte.Width - x);
        if (x0 >= x1 || alfa == 0) return;
        int y0 = Math.Max(0, Recorte.Y - y), y1 = Math.Min(f.H, Recorte.Y + Recorte.Height - y);
        for (int j = y0; j < y1; j++)
        {
            int d = (y + j) * W + x + x0, linha = j * f.W;
            for (int i = x0; i < x1; i++, d++)
            {
                uint s = f.P[linha + (virar ? f.W - 1 - i : i)];
                if (s == 0) continue;
                if (alfa != 255) s = Vezes(s, alfa);
                uint a = s >> 24;
                P[d] = soma ? Soma(P[d], s) : a == 255 ? s : s + Vezes(P[d], 255 - a);
            }
        }
    }

    /// <summary>Como Desenhar, mas só grava pixels onde a máscara (alinhada ao fundo em ox,oy) vale o byte pedido.</summary>
    public void DesenharRecortado(Imagem f, int x, int y, byte[] mascara, int mw, int mh, int ox, int oy, byte valor, uint alfa = 255, bool soma = false)
    {
        if (alfa == 0) return;
        int x0 = Math.Max(0, Math.Max(Recorte.X - x, -ox));
        int x1 = Math.Min(f.W, Math.Min(Recorte.X + Recorte.Width - x, mw - ox));
        if (x0 >= x1) return;
        int y0 = Math.Max(0, Math.Max(Recorte.Y - y, -oy));
        int y1 = Math.Min(f.H, Math.Min(Recorte.Y + Recorte.Height - y, mh - oy));
        for (int j = y0; j < y1; j++)
        {
            int d = (y + j) * W + x + x0, linha = j * f.W, m = (oy + j) * mw + ox + x0;
            for (int i = x0; i < x1; i++, d++, m++)
            {
                if (mascara[m] != valor) continue;
                uint s = f.P[linha + i];
                if (s == 0) continue;
                if (alfa != 255) s = Vezes(s, alfa);
                uint a = s >> 24;
                P[d] = soma ? Soma(P[d], s) : a == 255 ? s : s + Vezes(P[d], 255 - a);
            }
        }
    }

    /// <summary>Linha horizontal; a cor já vem multiplicada pela transparência.</summary>
    public void Faixa(int x, int y, int largura, uint cor)
    {
        if (y < Recorte.Y || y >= Recorte.Y + Recorte.Height) return;
        uint a = cor >> 24;
        for (int i = Math.Max(Recorte.X, x), fim = Math.Min(Recorte.X + Recorte.Width, x + largura); i < fim; i++)
            P[y * W + i] = a == 255 ? cor : cor + Vezes(P[y * W + i], 255 - a);
    }

    /// <summary>Cópia coberta por uma cor na força dada (0 a 1) ou, sem cor, em cinza com os pixels pretos em branco.</summary>
    public Imagem Cobrir(uint? cor, double forca)
    {
        var n = new Imagem(W, H); uint f = (uint)Math.Round(Math.Clamp(forca, 0, 1) * 255);
        for (int i = 0; i < P.Length; i++)
        {
            uint p = P[i], a = p >> 24, r = a << 24;
            if (cor is uint c) for (int d = 0; d < 24; d += 8) r |= Math.Min(a, (((p >> d) & 255) * (255 - f) + ((c >> d) & 255) * a / 255 * f) / 255) << d;
            else r = Vezes((p & 0xffffff) != 0 ? 0xff999999 : 0xffffffff, a);
            n.P[i] = r;
        }
        return n;
    }

    /// <summary>Filtro de cor do cinema do WIRED: cada canal novo é uma mistura dos três antigos, mais uma constante.</summary>
    public void Filtrar(double[] m, double mais)
    {
        var k = m.Select(v => (int)Math.Round(v * 1024)).ToArray(); int c = (int)Math.Round(mais * 1024);
        Parallel.For(0, H, y =>
        {
            for (int i = y * W, fim = i + W; i < fim; i++)
            {
                int p = (int)P[i], r = (p >> 16) & 255, g = (p >> 8) & 255, b = p & 255;
                static int L(int v) => Math.Clamp(v >> 10, 0, 255);
                P[i] = 0xff000000 | (uint)(L(k[0] * r + k[1] * g + k[2] * b + c) << 16 | L(k[3] * r + k[4] * g + k[5] * b + c) << 8 | L(k[6] * r + k[7] * g + k[8] * b + c));
            }
        });
    }

    /// <summary>O mesmo tingimento da versão web: multiplica pela cor e conserva a transparência.</summary>
    public void Tingir(int rgb)
    {
        for (int i = 0; i < P.Length; i++)
        {
            uint p = P[i], a = p >> 24, r = a << 24;
            if (a == 0) continue;
            for (int d = 0; d < 24; d += 8)
                r |= (uint)Math.Clamp(Math.Round(((rgb >> d) & 255) * (255.0 - a + ((p >> d) & 255)) / 255 * a / 255), 0, a) << d;
            P[i] = r;
        }
    }
}

/// <summary>Imagem pronta e sua posição em relação à origem do objeto.</summary>
sealed record Sprite(Imagem Imagem, int X, int Y);

/// <summary>Arquivo .nitro do HabboAssets: uma folha de imagens com o mapa dela.</summary>
sealed class Pacote
{
    readonly record struct Recorte(string? Fonte, bool Virado, int X, int Y);
    readonly record struct Quadro(int X, int Y, int W, int H, int Dx, int Dy, int Largura, int Altura);

    readonly Dictionary<string, Recorte> recortes = [];
    readonly Dictionary<string, Quadro> quadros = [];
    readonly Dictionary<(string, int?), Sprite?> prontos = [];
    readonly Imagem folha;
    public readonly string Nome;
    public readonly JsonElement Json;

    public Pacote(byte[] dados)
    {
        byte[]? json = null, png = null;
        int p = 2;
        for (int i = dados[0] << 8 | dados[1]; i > 0; i--)
        {
            int n = dados[p] << 8 | dados[p + 1]; p += 2;
            string nome = Encoding.UTF8.GetString(dados, p, n); p += n;
            int t = dados[p] << 24 | dados[p + 1] << 16 | dados[p + 2] << 8 | dados[p + 3]; p += 4;
            using var saida = new MemoryStream();
            using (var z = new ZLibStream(new MemoryStream(dados, p, t), CompressionMode.Decompress)) z.CopyTo(saida);
            p += t;
            if (nome.EndsWith(".json")) json ??= saida.ToArray(); else if (nome.EndsWith(".png")) png ??= saida.ToArray();
        }
        folha = Imagem.DePng(png ?? throw new InvalidDataException("Pacote sem imagem"));
        Json = JsonDocument.Parse(json ?? throw new InvalidDataException("Pacote sem dados")).RootElement;
        Nome = Json.Texto("name") ?? "";
        foreach (var a in Json.GetProperty("assets").EnumerateObject())
            recortes[a.Name] = new(a.Value.Texto("source"), a.Value.Int("flipH") != 0, a.Value.Int("x"), a.Value.Int("y"));
        foreach (var q in Json.GetProperty("spritesheet").GetProperty("frames").EnumerateObject())
        {
            JsonElement f = q.Value.GetProperty("frame"), s = q.Value.GetProperty("spriteSourceSize"), o = q.Value.GetProperty("sourceSize");
            quadros[q.Name] = new(f.Int("x"), f.Int("y"), f.Int("w"), f.Int("h"), s.Int("x"), s.Int("y"), o.Int("w"), o.Int("h"));
        }
    }

    public Sprite? Sprite(string nome, int? cor = null)
    {
        if (prontos.TryGetValue((nome, cor), out var pronto)) return pronto;
        Sprite? s = null;
        if (recortes.TryGetValue(nome, out var a))
        {
            string fonte = a.Fonte ?? nome;
            if (quadros.TryGetValue($"{Nome}_{fonte}", out var q) || quadros.TryGetValue(fonte, out q))
            {
                var img = new Imagem(q.Largura, q.Altura);
                for (int y = 0; y < q.H; y++) for (int x = 0; x < q.W; x++)
                {
                    int dx = q.Dx + x, dy = q.Dy + y, fx = q.X + x, fy = q.Y + y;
                    if (dx < 0 || dy < 0 || dx >= img.W || dy >= img.H || fx >= folha.W || fy >= folha.H) continue;
                    img.P[dy * img.W + (a.Virado ? img.W - 1 - dx : dx)] = folha.P[fy * folha.W + fx];
                }
                if (cor is int c && c != 0xffffff) img.Tingir(c);
                s = new(img, a.Virado ? a.X - q.Largura : -a.X, -a.Y);
            }
        }
        return prontos[(nome, cor)] = s;
    }
}

/// <summary>Leitura tolerante do JSON: campo que falta ou vem em outro tipo não derruba o app.</summary>
static class J
{
    public static JsonElement? Campo(this JsonElement e, string nome) =>
        e.ValueKind == JsonValueKind.Object && e.TryGetProperty(nome, out var v) && v.ValueKind != JsonValueKind.Null ? v : null;

    public static double? Num(this JsonElement e, string nome) => e.Campo(nome) is not JsonElement v ? null : v.ValueKind switch
    {
        JsonValueKind.Number => v.GetDouble(),
        JsonValueKind.True => 1,
        JsonValueKind.False => 0,
        JsonValueKind.String when double.TryParse(v.GetString(), CultureInfo.InvariantCulture, out var n) => n,
        _ => null,
    };

    public static int Int(this JsonElement e, string nome, int padrao = 0) => e.Num(nome) is double n ? (int)n : padrao;
    public static string? Texto(this JsonElement e, string nome) => e.Campo(nome) is { ValueKind: JsonValueKind.String } v ? v.GetString() : null;
    public static IEnumerable<JsonElement> Lista(this JsonElement e, string nome) => e.Campo(nome) is { ValueKind: JsonValueKind.Array } v ? v.EnumerateArray() : [];

    /// <summary>Objeto de chaves numéricas (ou lista) em ordem crescente.</summary>
    public static IEnumerable<(int Chave, JsonElement Valor)> Itens(this JsonElement e, string nome)
    {
        if (e.Campo(nome) is not JsonElement v) return [];
        if (v.ValueKind == JsonValueKind.Array) return v.EnumerateArray().Select((x, i) => (i, x));
        if (v.ValueKind != JsonValueKind.Object) return [];
        return v.EnumerateObject().Where(p => int.TryParse(p.Name, out _)).Select(p => (Chave: int.Parse(p.Name), Valor: p.Value)).OrderBy(p => p.Chave);
    }
}
