using System.Runtime.InteropServices;

namespace HotelAurora;

sealed class Boneco(string nome, string figura, (int X, int Y) casa, int dir = 2)
{
    public string Nome = nome, Figura = figura, Lema = "", Base = "std";
    public string? Sessao, Gesto, Rosto, Estado;   // Sessao: quem é, para os outros; nula no seu próprio boneco
    public (int X, int Y) Casa = casa;
    public double X = casa.X, Y = casa.Y, Z, T, Andou, Aceno, Fala, Bebendo, Restante, RostoAte;
    public int Dir = dir, Danca, Item;
    public string? AcaoPendente, Recado;   // Recado: o que o agente está fazendo, mostrado no lugar do Estado
    public bool NoChao, Dormindo, Solto;   // Solto: agente de outra pessoa que está fora; passeia sozinho
    public List<(int X, int Y)> Caminho = [];
    public (double X, double Y, double Z)? De;
    public (double X, double Y, double Z) Para;
    // Postos pelo WIRED: transparência, o desenho pronto de um mascote e o brilho do teleporte.
    public uint Alfa = 255;
    public Imagem? Retrato;
    public (string Nome, double Inicio, double Fim)? Brilho;

    public void Levantar() { NoChao = Dormindo = false; Danca = 0; Gesto = null; }
}

/// <summary>Um pedaço da cena, já na posição do mundo.</summary>
readonly record struct Peca(Imagem Imagem, int X, int Y, double Prof, uint Alfa, bool Soma, bool Furado, Movel? Movel, Boneco? Boneco, string? Tag = null);

/// <summary>Um móvel na ponta do cursor: novo, do inventário, ou um da sala mudando de lugar.</summary>
sealed class Mira(Mobilia info, Movel? movel)
{
    public Mobilia Info => info;
    public Movel? Movel => movel;
    public Movel? Alvo;
    public int Dir = movel?.Dir ?? 2;
    public bool Valido;
}

/// <summary>Monta e anima a sala. As contas são as de regras/motor/motor.js.</summary>
sealed partial class Motor(Figurino figurino, Func<string, Task<byte[]>> baixar)
{
    public Figurino Roupas => figurino;
    const double ParedePx = 115, AlturaPorta = 84, Espessura = .25, Passo = .5;   // Passo: segundos por casa
    // Peso de cada eixo na ordem de desenho, segundo a câmera do Habbo.
    const double ProfCasa = 612, ProfZ = 408, ProfCamada = ProfCasa / 1000.0, ProfPe = 10, ProfDeitado = 1850 * ProfCamada, ProfAssento = 1000 * ProfCamada;

    readonly Dictionary<string, Mobi?> visuais = [];   // nulo enquanto carrega ou se falhou
    readonly Dictionary<object, ((double X, double Y, double Z) De, double Inicio, double Dura, double Curva)> deslizes = [];
    readonly Dictionary<object, (int Dir, double Inicio)> giros = [];
    readonly List<int> ordem = [];
    List<Peca> pecas = [], anteriores = [];
    (Imagem Tela, int X, int Y, int Revisao)? ultimoQuadro;
    readonly record struct Marca((int X, int Y) Casa, double Z, uint Borda, uint Fundo);
    List<Marca> marcas = [], marcasAntes = [];
    List<Parede> paredes = [];
    Imagem fundo = new(1, 1);
    byte[] mascaraParede = new byte[1];
    int fundoX, fundoY;

    public Sala? Sala;
    public List<Boneco> Bonecos = [];
    public double Tempo, CamX, CamY, Zoom = 1;
    public int Largura = 1, Altura = 1;   // tamanho da tela, em pixels
    public (double X, double Y)? Mouse;
    public Movel? Selecionado;
    public Mira? Colocando;
    // Postos pelo WIRED: os móveis escolhidos na janela dele (nulo com ela fechada), a área marcada no piso e o tremor da câmera.
    public HashSet<Movel>? Marcados;
    public List<(int X, int Y)> Area = [];
    public (double X, double Y) Tremor;
    public Dictionary<string, (Imagem Imagem, int X, int Y)[]> Efeitos = [];
    /// <summary>Um boneco terminou de passar de uma casa para outra.</summary>
    public event Action<Boneco, (int X, int Y), (int X, int Y)>? Passou;

    static int R(double v) => (int)Math.Floor(v + .5);
    public static (double X, double Y) NoMundo(double x, double y, double z = 0) => ((x - y) * 32, (x + y) * 16 - z * 32);
    static double Profundidade(double x, double y, double z) => (x + y) * ProfCasa + z * ProfZ;

    // ---------- Sala e câmera

    public void Entrar(Sala sala, Boneco eu)
    {
        rolando.Clear();
        anteriores.Clear(); pecas.Clear(); ordem.Clear();
        Sala = sala; Selecionado = null; Colocando = null; Bonecos = [eu]; Marcados = null; Area = []; Tremor = default; deslizes.Clear(); giros.Clear();
        PintarSala();
        eu.Caminho = []; eu.De = null; eu.Levantar(); Pousar(eu);
        Centralizar(eu);
    }

    /// <summary>A mesma sala, com a planta, as cores ou os móveis mudados. Quem estava nela continua onde estava, até no meio de um passo.</summary>
    public void Trocar(Sala nova)
    {
        Sala = nova; Selecionado = null; if (Colocando?.Movel is not null) Colocando = null;
        foreach (var b in Bonecos)
        {
            if (nova.Base(b.Casa.X, b.Casa.Y) is not null) continue;
            // O piso sumiu debaixo dele: vai para a casa livre mais perto.
            var livres = from x in Enumerable.Range(0, nova.Largura) from y in Enumerable.Range(0, nova.Fundo)
                         where nova.Apoio(x, y)?.Base == "std" && !Ocupada(x, y, b)
                         orderby (x - b.Casa.X) * (x - b.Casa.X) + (y - b.Casa.Y) * (y - b.Casa.Y) select (x, y);
            b.De = null; b.Caminho = []; b.Casa = livres.FirstOrDefault(nova.Porta);
        }
        PintarSala(); Assentar();
    }

    /// <summary>Mostra a sala inteira ou, se o boneco ficaria fora da tela, o boneco no centro.</summary>
    public void Centralizar(Boneco eu)
    {
        double cabe = Math.Min(Largura / (fundo.W + 40.0), Altura / (fundo.H + 40.0));
        Zoom = cabe >= 2 ? 2 : cabe >= 1 ? 1 : cabe >= .5 && fundo.W > Largura * 2 ? .5 : 1;
        CamX = fundoX + fundo.W / 2.0; CamY = fundoY + fundo.H / 2.0;
        var (mx, my) = NoMundo(eu.X, eu.Y, eu.Z); var (x, y) = ParaTela(mx, my);
        if (x < 40 || y < 100 || x > Largura - 40 || y > Altura - 20) { CamX = mx; CamY = my; }
    }

    public (double X, double Y) ParaTela(double x, double y) => ((x - CamX) * Zoom + Largura / 2.0, (y - CamY) * Zoom + Altura / 2.0);
    (double X, double Y) ParaMundo(double x, double y) => ((x - Largura / 2.0) / Zoom + CamX, (y - Altura / 2.0) / Zoom + CamY);

    // Só ampliações que mantêm o pixel inteiro.
    static readonly double[] Zooms = [.5, 1, 2, 3, 4];
    public void Aproximar(int sentido, double px, double py)
    {
        var (mx, my) = ParaMundo(px, py);
        // O cinema do WIRED pode ter deixado uma ampliação entre duas destas.
        Zoom = sentido > 0 ? Zooms.FirstOrDefault(z => z > Zoom + .01, Zooms[^1]) : Zooms.LastOrDefault(z => z < Zoom - .01, Zooms[0]);
        CamX = mx - (px - Largura / 2.0) / Zoom; CamY = my - (py - Altura / 2.0) / Zoom;
    }

    static uint Tom(int rgb, double f)
    {
        uint c = 0xff000000;
        for (int d = 0; d < 24; d += 8) c |= (uint)Math.Min(255, R(((rgb >> d) & 255) * f)) << d;
        return c;
    }

    // Polígono convexo sem suavização, linha a linha: o Habbo desenha a sala com pixels inteiros.
    static void Chapa(Imagem img, int ox, int oy, uint cor, params (double X, double Y)[] p)
    {
        for (int y = R(p.Min(q => q.Y)), fim = R(p.Max(q => q.Y)); y < fim; y++)
        {
            double m = y + .5, a = double.MaxValue, b = double.MinValue;
            for (int i = 0; i < p.Length; i++)
            {
                var (ax, ay) = p[i]; var (bx, by) = p[(i + 1) % p.Length];
                if (ay <= m == by <= m) continue;
                double x = ax + (bx - ax) * (m - ay) / (by - ay);
                a = Math.Min(a, x); b = Math.Max(b, x);
            }
            if (a <= b) img.Faixa(R(a) - ox, y - oy, R(b) - R(a), cor);
        }
    }

    static void MarcarChapa(byte[] mask, int w, int h, int ox, int oy, byte valor, params (double X, double Y)[] p)
    {
        for (int y = R(p.Min(q => q.Y)), fim = R(p.Max(q => q.Y)); y < fim; y++)
        {
            int my = y - oy;
            if (my < 0 || my >= h) continue;
            double m = y + .5, a = double.MaxValue, b = double.MinValue;
            for (int i = 0; i < p.Length; i++)
            {
                var (ax, ay) = p[i]; var (bx, by) = p[(i + 1) % p.Length];
                if (ay <= m == by <= m) continue;
                double x = ax + (bx - ax) * (m - ay) / (by - ay);
                a = Math.Min(a, x); b = Math.Max(b, x);
            }
            if (a > b) continue;
            int ix0 = Math.Max(0, R(a) - ox), ix1 = Math.Min(w, R(b) - ox);
            for (int ix = ix0; ix < ix1; ix++) mask[my * w + ix] = valor;
        }
    }

    internal byte MascaraParedeEm(int wx, int wy)
    {
        int mx = wx - fundoX, my = wy - fundoY;
        return mx >= 0 && my >= 0 && mx < fundo.W && my < fundo.H ? mascaraParede[my * fundo.W + mx] : (byte)0;
    }

    /// <summary>O que PintarSala deixou pronto, e onde fica no mundo.</summary>
    public (Imagem Imagem, int X, int Y) Pronta => (fundo, fundoX, fundoY);

    // Piso e paredes só mudam com a sala, então ficam prontos em uma imagem.
    public void PintarSala()
    {
        var s = Sala!; var casas = new List<(int X, int Y, int H)>();
        for (int y = 0; y < s.Fundo; y++) for (int x = 0; x < s.Largura; x++) if (s.Base(x, y) is int h) casas.Add((x, y, h));
        int maior = casas.Max(c => c.H);
        double paredePx = s.Planta.AlturaParede is double ap ? Math.Max(0, ap) * 32 : ParedePx;
        int x0 = casas.Min(c => (c.X - c.Y) * 32) - 48, y0 = casas.Min(c => (c.X + c.Y) * 16) - maior * 32 - (int)Math.Ceiling(paredePx) - 32;
        var img = new Imagem(casas.Max(c => (c.X - c.Y) * 32) + 48 - x0, casas.Max(c => (c.X + c.Y) * 16) + 32 - y0);
        Array.Fill(img.P, 0xff000000);
        ultimoQuadro = null;
        var mask = new byte[img.W * img.H];
        void C(uint cor, params (double, double)[] p) { Chapa(img, x0, y0, cor, p); MarcarChapa(mask, img.W, img.H, x0, y0, 0, p); }
        void CParede(uint cor, byte ladoMask, params (double, double)[] p) { Chapa(img, x0, y0, cor, p); MarcarChapa(mask, img.W, img.H, x0, y0, ladoMask, p); }

        paredes = s.ParedeOculta ? [] : s.Paredes();
        double alto = maior + paredePx / 32; const double e = .5, t = Espessura;
        foreach (var (lado, x, y, porta) in paredes)
        {
            bool esq = lado == 'e';
            double h = s.Base(x, y)!.Value, de = porta ? h + AlturaPorta / 32 : h - Espessura;
            // Tons medidos nos papéis de parede do Habbo: direita .97, esquerda .78, topo .6, pontas 1 e .8.
            (double X, double Y) a = esq ? (x - e, y + e) : (x - e, y - e), b = esq ? (x - e, y - e) : (x + e, y - e), q = esq ? a : b;
            double face = esq ? .78 : .97, tx = esq ? -t : 0, ty = esq ? 0 : -t;
            CParede(Tom(s.CorParede, face), esq ? (byte)1 : (byte)2, NoMundo(a.X, a.Y, de), NoMundo(b.X, b.Y, de), NoMundo(b.X, b.Y, alto), NoMundo(a.X, a.Y, alto));
            if (s.Trama)
            {
                uint cor = Tom(s.CorParede, face * .87);
                var (ax, topo) = NoMundo(a.X, a.Y, alto); double pe = NoMundo(a.X, a.Y, de).Y;
                for (int i = 0; i < 32; i++)
                {
                    int v = (int)(topo + (esq ? -1 : 1) * (i + .5) / 2);
                    for (int k = v + (v & 1) + ((i >> 1) + ((int)ax >> 5)) % 2; k < v + pe - topo; k += 2) img.Faixa((int)ax + i - x0, k - y0, 1, cor);
                }
            }
            C(Tom(s.CorParede, esq ? 1 : .8), NoMundo(q.X, q.Y, de), NoMundo(q.X, q.Y, alto), NoMundo(q.X + tx, q.Y + ty, alto), NoMundo(q.X + tx, q.Y + ty, de));
            C(Tom(s.CorParede, .6), NoMundo(a.X, a.Y, alto), NoMundo(b.X, b.Y, alto), NoMundo(b.X + tx, b.Y + ty, alto), NoMundo(a.X + tx, a.Y + ty, alto));
            // Fecha o topo no canto em que as duas paredes se encontram.
            if (!esq && paredes.Any(o => o.Lado == 'e' && o.X == x && o.Y == y))
                C(Tom(s.CorParede, .6), NoMundo(x - e - t, y - e - t, alto), NoMundo(x - e, y - e - t, alto), NoMundo(x - e, y - e, alto), NoMundo(x - e - t, y - e, alto));
        }

        void Bloco(double ax, double ay, double bx, double by, double z, double pe, int cor)
        {
            C(Tom(cor, .87), NoMundo(ax, by, z), NoMundo(bx, by, z), NoMundo(bx, by, pe), NoMundo(ax, by, pe));
            C(Tom(cor, .73), NoMundo(bx, ay, z), NoMundo(bx, by, z), NoMundo(bx, by, pe), NoMundo(bx, ay, pe));
            C(Tom(cor, 1), NoMundo(ax, ay, z), NoMundo(bx, ay, z), NoMundo(bx, by, z), NoMundo(ax, by, z));
        }
        foreach (var (x, y, h) in casas.OrderBy(c => c.X + c.Y))
        {
            int cor = (int)(Tom(s.CorPiso, s.Xadrez && (x + y) % 2 != 0 ? .88 : 1) & 0xffffff);
            // A lateral desce até o piso vizinho quando ele é mais baixo.
            double pe = Math.Min(h - Espessura, Math.Min(s.Base(x + 1, y) ?? 99, s.Base(x, y + 1) ?? 99));
            if (s.Degraus[x, y] is not (int X, int Y) d)
            {
                Bloco(x - e, y - e, x + e, y + e, h, pe, cor);
                // Rejunte de 1 pixel no contorno da casa.
                var (cx, cy) = NoMundo(x, y, h);
                for (int i = 0; i < 16; i++) for (int l = -1; l <= 1; l += 2) img.Faixa((int)cx - 1 + l * 2 * i - x0, (int)cy - 16 + i - y0, 2, Tom(cor, .935));
                continue;
            }
            // Quatro degraus subindo na direção do vizinho mais alto, de trás para a frente.
            for (int n = 0; n < 4; n++)
            {
                int i = d.X + d.Y < 0 ? 3 - n : n; double z = h + (i + 1) / 5.0, a = i / 4.0 - e, b = a + .25;
                if (d.X != 0) Bloco(x + (d.X > 0 ? a : -b), y - e, x + (d.X > 0 ? b : -a), y + e, z, pe, cor);
                else Bloco(x - e, y + (d.Y > 0 ? a : -b), x + e, y + (d.Y > 0 ? b : -a), z, pe, cor);
            }
        }
        (fundo, fundoX, fundoY, mascaraParede) = (img, x0, y0, mask);
    }

    // ---------- Bonecos

    (int X, int Y)[] Tomadas(Boneco a) => a.Base == "lay" ? Sala!.Lugar(a.Casa.X, a.Casa.Y) : [a.Casa];
    public bool Ocupada(int x, int y, Boneco? menos = null) => Bonecos.Any(a => a != menos && Tomadas(a).Contains((x, y)));

    public bool Andar(Boneco a, int x, int y)
    {
        if (Sala!.Lugar(x, y).Contains(a.Casa)) { a.Caminho = []; return true; }
        // No meio de um passo, termina a casa atual antes de seguir a rota nova.
        a.Caminho = Sala.Caminho(a.Casa, (x, y), (i, j) => Ocupada(i, j, a), Tomadas(a));
        if (a.Caminho.Count == 0) return false;
        a.Levantar();
        return true;
    }

    /// <summary>Leva o boneco para uma casa encostada no móvel, a mais perto a que ele consiga chegar. Falso se não há nenhuma.</summary>
    public bool AndarAte(Boneco a, int x, int y, int largura, int fundo)
    {
        var vagas = from i in Enumerable.Range(x - 1, largura + 2)
                    from j in Enumerable.Range(y - 1, fundo + 2)
                    where (i < x || i >= x + largura || j < y || j >= y + fundo) && Sala!.Apoio(i, j)?.Base == "std" && !Ocupada(i, j, a)
                    orderby Math.Abs(i - a.Casa.X) + Math.Abs(j - a.Casa.Y)
                    select (i, j);
        return vagas.ToList().Any(v => Andar(a, v.i, v.j));
    }

    public void Encarar(Boneco a, int x, int y, int largura, int fundo)
    {
        int dx = Math.Clamp(a.Casa.X, x, x + largura - 1) - a.Casa.X, dy = Math.Clamp(a.Casa.Y, y, y + fundo - 1) - a.Casa.Y;
        if (a.Base == "std" && (dx, dy) != (0, 0)) a.Dir = Sala.Direcao(dx, dy);
    }

    void Pousar(Boneco a)
    {
        var s = Sala!; var p = s.Apoio(a.Casa.X, a.Casa.Y);
        // Entra na cama por qualquer casa livre, mas deita com a cabeça no travesseiro.
        a.Casa = s.Lugar(a.Casa.X, a.Casa.Y)[0];
        (a.X, a.Y) = a.Casa;
        a.Base = p?.Base ?? "std"; a.Z = p?.Z ?? s.Base(a.Casa.X, a.Casa.Y) ?? 0;
        if (a.Base != "std") { a.Dir = a.Base == "lay" ? p!.Value.Movel!.Dir % 4 == 0 ? 4 : 2 : p!.Value.Movel!.Dir; a.Danca = 0; a.NoChao = false; }
        a.De = null;
    }

    public void Deslizar(object quem, (double, double, double) de, double ms, double curva = 0) { if (ms > 0) deslizes[quem] = (de, Tempo, ms / 1000, curva); }

    (double X, double Y, double Z) Onde(object quem, double x, double y, double z)
    {
        if (!deslizes.TryGetValue(quem, out var d)) return (x, y, z);
        double t = (Tempo - d.Inicio) / d.Dura;
        if (t >= 1) { deslizes.Remove(quem); return (x, y, z); }
        // O arco do pulo tem 8 pixels por ponto de curva; a altura vale 32 por casa.
        return (d.De.X + (x - d.De.X) * t, d.De.Y + (y - d.De.Y) * t, d.De.Z + (z - d.De.Z) * t + Math.Sin(Math.PI * t) * d.Curva / 4);
    }

    /// <summary>Leva o boneco direto para outra casa, sem andar.</summary>
    public void Levar(Boneco a, int x, int y, double ms = 250, double curva = 0)
    {
        var de = (a.X, a.Y, a.Z);
        a.Caminho = []; a.Levantar(); a.Casa = (x, y); Pousar(a); Deslizar(a, de, ms, curva);
    }

    public void Chegar(Boneco a) { Bonecos.Add(a); Pousar(a); }

    /// <summary>Depois de mexer nos móveis, todos se reacomodam.</summary>
    public void Assentar()
    {
        Sala!.Mudou();
        foreach (var a in Bonecos) if (a.De is not null) a.Caminho = []; else Pousar(a);
    }

    public void Atualizar(double dt)
    {
        Tempo += dt;
        foreach (var a in Bonecos)
        {
            a.Aceno = Math.Max(0, a.Aceno - dt); a.Fala = Math.Max(0, a.Fala - dt); a.Bebendo = Math.Max(0, a.Bebendo - dt);
            if (a.Gesto is not null && (a.Restante -= dt) <= 0) a.Gesto = null;
            for (double resto = dt; resto > 0;)
            {
                if (a.De is null)
                {
                    if (a.Caminho.Count == 0) break;
                    var prox = a.Caminho[0]; a.Caminho.RemoveAt(0);
                    // O mundo pode ter mudado desde que a rota foi traçada.
                    var destino = a.Caminho.Count > 0 ? a.Caminho[^1] : prox; var livre = Sala!.Apoio(prox.X, prox.Y);
                    if (livre is not Apoio l || Ocupada(prox.X, prox.Y, a)
                        || l.Base != "std" && l.Movel != Sala.Apoio(a.Casa.X, a.Casa.Y)?.Movel && l.Movel != Sala.Apoio(destino.X, destino.Y)?.Movel) { a.Caminho = []; Pousar(a); break; }
                    // Quem está deitado levanta pela casa da cama mais perto da saída.
                    var sai = Tomadas(a).MinBy(c => (c.X - prox.X) * (c.X - prox.X) + (c.Y - prox.Y) * (c.Y - prox.Y));
                    a.De = (sai.X, sai.Y, a.Z); a.Para = (prox.X, prox.Y, l.Z);
                    a.Dir = Sala.Direcao(prox.X - sai.X, prox.Y - sai.Y);
                    a.Casa = prox; a.Base = "wlk"; a.T = 0;
                }
                double u = Math.Min(resto, Passo - a.T); a.T += u; a.Andou += u; resto -= u;
                double f = a.T / Passo; var (de, para) = (a.De.Value, a.Para);
                (a.X, a.Y, a.Z) = (de.X + (para.X - de.X) * f, de.Y + (para.Y - de.Y) * f, de.Z + (para.Z - de.Z) * f);
                if (f >= .5 && a.T - u < Passo / 2) Chutar(a, (int)(para.X - de.X), (int)(para.Y - de.Y));
                if (a.T < Passo - 1e-9) continue;
                a.De = null;
                if (a.Caminho.Count == 0) Pousar(a); else (a.X, a.Y) = a.Casa;
                Passou?.Invoke(a, ((int)de.X, (int)de.Y), ((int)para.X, (int)para.Y));
            }
        }
        AtualizarBolas(dt);
    }

    Pose PoseDe(Boneco a)
    {
        int tick = (int)(Tempo * Mobi.Qps);
        string pose = a.NoChao ? "sit" : a.Base; int quadro = a.Base == "wlk" ? (int)(a.Andou * 8) % 4 : 0, beijo = 0, riso = 0;
        bool pisca = a.Dormindo || Tempo % 4 < .12; string? rosto = null; int fala = 0;
        Dictionary<string, PassoDanca>? danca = null;
        if (a.Danca > 0 && a.Danca <= figurino.Dancas.Count && a.Base == "std") { var d = figurino.Dancas[a.Danca - 1]; danca = d[tick / 2 % d.Length]; }
        if (a.Gesto == "Beijo" && a.Restante > .9) { beijo = a.Restante > 1.55 ? 1 : 2; rosto = "blw"; pisca = true; }
        else if (a.Gesto == "Rir")
        {
            int r = (int)((2 - a.Restante) * Mobi.Qps) % 6; rosto = "sml";
            if (a.Restante > .25) { riso = r >= 2 ? 1 : 2; pisca |= r < 3; }
        }
        else if (a.Rosto is not null && Tempo < a.RostoAte) rosto = a.Rosto;
        else if (a.Fala > 0) fala = tick / 4 % 2 + 1;
        return new(pose, quadro, a.Aceno > 0 ? tick / 4 % 2 + 1 : 0, beijo, riso, a.Gesto == "Curtir", rosto, fala, pisca, a.Item > 0, a.Bebendo > 0, danca);
    }

    // ---------- Cena

    readonly Dictionary<string, Task> pedidos = [];
    async Task Pedir(string classe)
    {
        visuais[classe] = null;
        try { var bytes = await baixar($"/assets/furni/{Uri.EscapeDataString(classe)}.nitro"); visuais[classe] = await Task.Run(() => new Mobi(new Pacote(bytes))); }
        catch (Exception) { }   // móvel sem arquivo na origem: fica invisível, como na versão web
    }

    Mobi? Visual(string classe)
    {
        int cor = classe.IndexOf('*');
        string b = cor < 0 ? classe : classe[..cor];
        if (!pedidos.ContainsKey(b)) pedidos[b] = Pedir(b);
        return visuais[b];
    }

    /// <summary>O desenho do móvel, já carregado; nulo se ele não tem.</summary>
    public async Task<Mobi?> Abrir(string classe) { Visual(classe); string b = classe.Split('*')[0]; await pedidos[b]; return visuais[b]; }

    /// <summary>O mesmo desenho, se já chegou; quem chama não quer esperar.</summary>
    public Mobi? Pronto(string classe) => Visual(classe);

    public static int Cor(string classe) => classe.Contains('*') && classe.Split('*') is [_, var c, ..] && int.TryParse(c, out int n) ? n : 0;

    // Tapetes ficam um pouco para trás e móveis grandes um pouco para a frente, para não brigarem com os vizinhos.
    double ProfMovel(Movel m, double x, double y, double z) => ProfMovel(Sala!.Info(m), x, y, z);

    static double ProfMovel(Mobilia i, double x, double y, double z, double chao = 0)
    {
        double prof = Profundidade(x, y, z);
        if (Rente(i))
        {
            // Rente ao chão, vale a pilha e não a casa: senão o piso da casa da frente cobre o tapete que está em cima dele.
            double pilha = Math.Max(0, z - chao);
            return pilha <= .1001 ? -4e5 + pilha * 2e6 + (i.Cat == "rug" ? 3000 : 0) + x + y : prof - 30;
        }
        if (i.Senta || i.Deita || i.X <= 1 && i.Y <= 1) return prof;
        double extra = (i.X + i.Y - 2) * .5 * ProfCasa;
        return prof + (i.Empilha ? Math.Min(extra, Math.Max(0, i.Altura * ProfZ - 40)) : extra);
    }

    /// <summary>
    /// Móveis largos fatiados em camadas Nitro (ex.: noticeboard 3x1 com z = -1, 200, 1900) já vêm
    /// ordenados casa a casa: somar o viés extra de ProfMovel empurrava a frente sobre quem fica na frente.
    /// </summary>
    internal static double ProfundidadeCamadaMovel(Mobilia i, double x, double y, double z, double camadaZ, bool fatiado, double chao = 0)
    {
        double baseProf = !Rente(i) && !i.Senta && !i.Deita && (i.X > 1 || i.Y > 1) && fatiado
            ? Profundidade(x, y, z)
            : ProfMovel(i, x, y, z, chao);
        return baseProf + camadaZ * ProfCamada;
    }

    static bool Rente(Mobilia i) => i.Pisa && i.Altura <= .1;

    /// <summary>O pulinho do giro: mostra o lado antigo até a metade e depois o novo.</summary>
    public static (int Dir, int X, int Y) QuadroGiro(int dir, int anterior, double segundos)
    {
        double t = segundos / .2;
        return t >= 1 ? (dir, 0, 0) : (t < .5 ? anterior : dir, R(4 * Math.Sin(2 * Math.PI * t)), -R(32 * t * (1 - t)));
    }

    public void Pular(object quem, int anterior) { if (System.Windows.SystemParameters.ClientAreaAnimation) giros[quem] = (anterior, Tempo); }

    void Juntar(List<Peca> lista, Movel m, uint? fantasma = null)
    {
        if (Visual(m.Classe) is not Mobi v) return;
        int dir = m.Dir, dx = 0, dy = 0; object quem = fantasma is null ? m : Colocando!;
        if (giros.TryGetValue(quem, out var giro))
        {
            (dir, dx, dy) = QuadroGiro(dir, giro.Dir, Tempo - giro.Inicio);
            if (Tempo - giro.Inicio >= .2) giros.Remove(quem);
        }
        var camadas = v.Camadas(dir, m.Estado, Cor(m.Classe), (long)((Tempo - m.Desde) * Mobi.Qps));
        // Se todas as camadas ignoram o mouse, o móvel ainda precisa poder ser clicado.
        bool furado = !camadas.All(c => c.Furado);
        bool fatiado = camadas.Any(c => !c.Sombra && c.Z >= 500);
        int x, y; double prof, profSombra, baseX = 0, baseY = 0, baseZ = 0, chao = 0; Mobilia? infoMovel = null;
        if (m.Lado is not null)
        {
            // Itens de parede são guardados pelo centro do desenho.
            var l = v.Limites(v.Direcao(m.Dir)); var (cx, cy) = m.Lado == "e" ? NoMundo(m.Linha - .5, m.Pos) : NoMundo(m.Pos, m.Linha - .5);
            x = R(cx - l.X - l.W / 2.0); y = R(cy - m.Alt - l.Y - l.H / 2.0);
            prof = profSombra = -1e6 + m.Ordem * 100 + (m.Linha + m.Pos) * .1;
        }
        else
        {
            (baseX, baseY, baseZ) = Onde(m, m.X, m.Y, m.Z); var (mx, my) = NoMundo(baseX, baseY, baseZ);
            infoMovel = Sala!.Info(m);
            chao = Sala.Base(R(baseX), R(baseY)) ?? baseZ;
            x = R(mx); y = R(my); prof = ProfMovel(infoMovel, baseX, baseY, baseZ, chao); profSombra = prof < -1e5 ? prof : Profundidade(baseX, baseY, baseZ) - 500;
        }
        int voo = rolando.TryGetValue(m, out var bola) ? R(bola.Altura * 32) : 0;
        bool marcado = Marcados?.Contains(m) == true, pintado = marcado || m.Tinta is not null; uint alfa = fantasma ?? (marcado ? 255 : m.Alfa);
        foreach (var c in camadas)
        {
            double pCamada = c.Sombra
                ? profSombra + c.Z * ProfCamada
                : infoMovel is not null
                    ? ProfundidadeCamadaMovel(infoMovel, baseX, baseY, baseZ, c.Z, fatiado, chao)
                    : prof + c.Z * ProfCamada;
            lista.Add(new(pintado && !c.Soma && !c.Sombra ? Pintada(c.Imagem, marcado ? null : m.Tinta, m.Forca) : c.Imagem, x + c.X + dx, y + c.Y + dy - (c.Sombra ? 0 : voo), pCamada, c.Alfa * alfa / 255, c.Soma,
                fantasma is not null || c.Sombra || furado && c.Furado || m.Atravessa && Marcados is null, m, null, c.Tag));
        }
    }

    readonly System.Runtime.CompilerServices.ConditionalWeakTable<Imagem, Dictionary<(uint?, double), Imagem>> pintadas = [];

    /// <summary>O desenho coberto por uma cor ou, sem ela, no cinza de contorno branco dos móveis escolhidos em uma peça WIRED.</summary>
    Imagem Pintada(Imagem i, uint? cor, double forca)
    {
        var feitas = pintadas.GetOrCreateValue(i);
        if (feitas.TryGetValue((cor, forca), out var pronta)) return pronta;
        if (feitas.Count > 8) feitas.Clear();
        return feitas[(cor, forca)] = i.Cobrir(cor, forca);
    }

    void Juntar(List<Peca> lista, Boneco a)
    {
        if (a.Retrato is Imagem mascote)
        {
            var (px, py, pz) = Onde(a, a.X, a.Y, a.Z); var (mx, my) = NoMundo(px, py, pz);
            lista.Add(new(mascote, R(mx) - 32, R(my) - 54, Profundidade(px, py, pz) + ProfPe, 255, false, false, null, a));
            return;
        }
        if (figurino.Compor(a.Figura, a.NoChao ? (a.Dir + 1) / 2 * 2 % 8 : a.Dir, PoseDe(a)) is not Imagem img) return;
        var (ax, ay, az) = Onde(a, a.X, a.Y, a.Z); var (x, y) = NoMundo(ax, ay, az);
        double prof = Profundidade(ax, ay, az) + ProfPe;
        var m = Sala!.Apoio(a.Casa.X, a.Casa.Y)?.Movel;
        // Ajuste, em pixels, do corpo sentado e do deitado em relação ao assento e ao colchão.
        if (a.NoChao || a.Base == "sit")
        {
            y += 16;
            if (!a.NoChao && m is not null) prof = Profundidade(m.X, m.Y, m.Z) + (a.X + a.Y - m.X - m.Y) * ProfAssento + ProfPe;
        }
        else if (a.Base == "lay")
        {
            x += a.Dir == 2 ? 31 : -31; y += 22;
            if (m is not null) prof = Profundidade(m.X, m.Y, m.Z) + ProfDeitado + (a.X + a.Y - m.X - m.Y) * ProfCasa;
        }
        if (a.Gesto == "Pular") y -= 112 * a.Restante * (1 - a.Restante);
        lista.Add(new(img, R(x) - Figurino.OrigemX - 32, R(y) - Figurino.OrigemY, prof, a.Alfa, false, false, null, a));
        if (a.Brilho is var (nome, inicio, fim) && Tempo < fim && Efeitos.TryGetValue(nome, out var quadros) && (int)((Tempo - inicio) * Mobi.Qps / 2) is var q && q < quadros.Length)
            lista.Add(new(quadros[q].Imagem, R(x) - 32 + quadros[q].X, R(y) + quadros[q].Y, prof + .1, 255, true, true, null, null));
    }

    // Inclui o lugar antigo para apagar o rastro e o novo para refazer as sobreposições.
    void RecortarMudancas(Imagem tela, int x0, int y0, bool mesmasMarcas)
    {
        int x = tela.W, y = tela.H, fimX = 0, fimY = 0;
        void Incluir(int px, int py, int w, int h)
        {
            x = Math.Min(x, px - x0); y = Math.Min(y, py - y0);
            fimX = Math.Max(fimX, px - x0 + w);
            fimY = Math.Max(fimY, py - y0 + h);
        }
        for (int i = 0; i < pecas.Count; i++)
        {
            Peca a = pecas[i], b = anteriores[i];
            if (a == b) continue;
            Incluir(a.X, a.Y, a.Imagem.W, a.Imagem.H); Incluir(b.X, b.Y, b.Imagem.W, b.Imagem.H);
        }
        if (!mesmasMarcas)
            foreach (var m in marcas.Concat(marcasAntes)) { var (cx, cy) = NoMundo(m.Casa.X, m.Casa.Y, m.Z); Incluir(R(cx) - 32, R(cy) - 16, 64, 32); }
        x = Math.Max(0, x); y = Math.Max(0, y);
        fimX = Math.Min(tela.W, fimX); fimY = Math.Min(tela.H, fimY);
        tela.Recorte = x < fimX && y < fimY ? new(x, y, fimX - x, fimY - y) : default;
    }

    /// <summary>Monta a cena em "tela", que mostra o mundo sem ampliação a partir de (x0, y0).</summary>
    public bool Desenhar(Imagem tela, int x0, int y0, bool filtrar = false)
    {
        var lista = pecas;
        lista.Clear();
        Mirar();
        foreach (var m in Sala!.Moveis) if (m != Colocando?.Movel) Juntar(lista, m);
        if (Colocando?.Alvo is Movel alvo) Juntar(lista, alvo, Colocando.Valido ? 180u : 80u);
        foreach (var a in Bonecos) Juntar(lista, a);
        // Compare antes de ordenar. O filtro do cinema altera os pixels da própria tela.
        var quadro = (tela, x0, y0, Sala.Revisao);
        bool iguais = CollectionsMarshal.AsSpan(lista).SequenceEqual(CollectionsMarshal.AsSpan(anteriores));
        if (!iguais)
        {
            (pecas, anteriores) = (anteriores, pecas);
            if (ordem.Count != anteriores.Count)
            {
                ordem.Clear();
                for (int i = 0; i < anteriores.Count; i++) ordem.Add(i);
            }
            // O índice desempata camadas na mesma profundidade, inclusive na seleção pelo mouse.
            ordem.Sort((a, b) => (anteriores[a].Prof, a).CompareTo((anteriores[b].Prof, b)));
        }
        // Depois de ordenar: a casa destacada depende do que está por cima sob o mouse.
        (marcas, marcasAntes) = (marcasAntes, marcas);
        ListarMarcas();
        bool mesmasMarcas = CollectionsMarshal.AsSpan(marcas).SequenceEqual(CollectionsMarshal.AsSpan(marcasAntes));
        tela.Recorte = new(0, 0, tela.W, tela.H);
        if (!filtrar && ultimoQuadro == quadro)
        {
            if (iguais && mesmasMarcas) return false;
            if (pecas.Count == anteriores.Count) RecortarMudancas(tela, x0, y0, mesmasMarcas);
        }
        ultimoQuadro = filtrar ? null : quadro;
        if (tela.Recorte.IsEmpty) return false;
        tela.CopiarFundo(fundo, fundoX - x0, fundoY - y0);
        bool marcou = false;
        foreach (int indice in ordem)
        {
            var p = anteriores[indice];
            // A casa marcada fica sobre o piso e os quadros da parede, atrás do resto.
            if (!marcou && p.Prof >= -5e5) { Marcar(tela, x0, y0); marcou = true; }
            tela.Desenhar(p.Imagem, p.X - x0, p.Y - y0, false, p.Alfa, p.Soma);
        }
        if (!marcou) Marcar(tela, x0, y0);
        return true;
    }

    /// <summary>O quarto inteiro e só ele: sem bonecos, sem a casa marcada e sem depender da câmera. Nulo se a sala trocou enquanto os móveis carregavam.</summary>
    public async Task<Imagem?> Foto()
    {
        string id = Sala!.Id;
        await Task.WhenAll(Sala!.Moveis.Select(m => Abrir(m.Classe)).ToList());
        if (Sala?.Id != id) return null;
        const int Folga = 60;   // móveis que passam da parede
        var foto = new Imagem(fundo.W + 2 * Folga, fundo.H + 2 * Folga);
        var (bonecos, mouse, colocando) = (Bonecos, Mouse, Colocando);
        (Bonecos, Mouse, Colocando) = ([], null, null);
        try { Desenhar(foto, fundoX - Folga, fundoY - Folga); }
        finally { (Bonecos, Mouse, Colocando) = (bonecos, mouse, colocando); }
        return foto;
    }

    void Marcar(Imagem tela, int x0, int y0)
    {
        foreach (var m in marcas) Losango(tela, x0, y0, m.Casa, m.Z, m.Borda, m.Fundo);
    }

    // Casas destacadas: a área do WIRED, onde o móvel da mão cairia e, sem móvel na mão, o que está sob o mouse.
    void ListarMarcas()
    {
        marcas.Clear();
        foreach (var ponto in Area) if (Sala!.Base(ponto.X, ponto.Y) is int h) marcas.Add(new(ponto, h, 0xffffd24a, 0x60604f1c));
        if (Colocando is Mira g)
        {
            if (g.Alvo is not { Lado: null } a) return;
            foreach (var livre in Sala!.Casas(a)) marcas.Add(new(livre, a.Z, g.Valido ? 0xff8dff9a : 0xffff6b6b, g.Valido ? 0x301b301du : 0x30301414u));
            return;
        }
        if (Mouse is not (double px, double py)) return;
        var m = AlvoEm(px, py)?.Movel; var c = CasaEm(px, py);
        (int X, int Y)[] casas = m is { Lado: null } ? LugaresPerto(m, px, py).FirstOrDefault() ?? (c is null ? [] : [c.Value]) : c is null ? [] : [c.Value];
        if (casas.Length == 0) return;
        var apoio = Sala!.Apoio(casas[0].X, casas[0].Y); double z = apoio?.Movel?.Z ?? apoio?.Z ?? Sala.Base(casas[0].X, casas[0].Y) ?? 0;
        foreach (var casa in casas) marcas.Add(new(casa, z, 0xffffffff, 0x30303030));
    }

    static void Losango(Imagem tela, int x0, int y0, (int X, int Y) casa, double z, uint borda, uint fundo)
    {
        var (cx, cy) = NoMundo(casa.X, casa.Y, z);
        for (int i = 0; i < 32; i++)
        {
            int meia = 2 * (i < 16 ? i + 1 : 32 - i), linha = R(cy) - 16 + i - y0, esq = R(cx) - meia - x0;
            tela.Faixa(esq, linha, meia * 2, fundo);
            tela.Faixa(esq, linha, 3, borda); tela.Faixa(esq + meia * 2 - 3, linha, 3, borda);
        }
    }

    // ---------- Mexer nos móveis

    // Onde o móvel da ponta do cursor ficaria. Sem o mouse na sala, vale o último lugar.
    void Mirar()
    {
        if (Colocando is not Mira g || Mouse is not (double px, double py)) return;
        string classe = g.Info.Classe; int estado = g.Movel?.Estado ?? 0;
        if (g.Info.Parede)
        {
            var p = ParedeEm(px, py);
            if (p is not null) { p.Classe = classe; p.Estado = estado; p.Ordem = 100_000; }
            g.Alvo = Manter(g.Alvo, p); g.Valido = p is not null;
            return;
        }
        if (CasaEm(px, py) is not (int x, int y)) { g.Alvo = null; g.Valido = false; return; }
        var v = Visual(classe); int dir = v?.Direcao(g.Dir) ?? g.Dir; var z = Sala!.Encaixe(g.Info, x, y, dir, g.Movel, (i, j) => Ocupada(i, j));
        g.Alvo = Manter(g.Alvo, new() { Classe = classe, Estado = estado, X = x, Y = y, Dir = dir, Z = z ?? Sala.Base(x, y)!.Value }); g.Valido = z is not null && v is not null;
    }

    // No mesmo lugar, o fantasma continua sendo o mesmo objeto: assim o quadro não muda e não é redesenhado.
    static Movel? Manter(Movel? antes, Movel? novo) => antes is not null && novo is not null
        && (antes.X, antes.Y, antes.Z, antes.Dir, antes.Estado, antes.Lado, antes.Linha, antes.Pos, antes.Alt) == (novo.X, novo.Y, novo.Z, novo.Dir, novo.Estado, novo.Lado, novo.Linha, novo.Pos, novo.Alt) ? antes : novo;

    /// <summary>Ponto da parede sob o cursor; a altura é medida do chão da sala.</summary>
    Movel? ParedeEm(double px, double py)
    {
        var (mx, my) = ParaMundo(px, py); double alto = 0;
        for (int y = 0; y < Sala!.Fundo; y++) for (int x = 0; x < Sala.Largura; x++) alto = Math.Max(alto, (Sala.Base(x, y) ?? 0) * 32 + ParedePx);
        foreach (var (lado, x, y, porta) in Enumerable.Reverse(paredes))
        {
            bool esq = lado == 'e'; double linha = esq ? x : y, pos = esq ? linha - .5 - mx / 32 : mx / 32 + linha - .5, alt = (linha - .5 + pos) * 16 - my;
            if (Math.Abs(pos - (esq ? y : x)) <= .5 && alt >= Sala.Base(x, y) * 32 + (porta ? AlturaPorta : 0) && alt <= alto)
                return new() { Lado = esq ? "e" : "d", Linha = linha, Pos = pos, Alt = alt, Dir = esq ? 2 : 4 };
        }
        return null;
    }

    /// <summary>Gira o que está na ponta do cursor; falso se não há nada nela.</summary>
    public bool GirarMira()
    {
        if (Colocando is not Mira g) return false;
        if (!g.Info.Parede && Visual(g.Info.Classe) is { Gira: true } v) { Pular(g, g.Dir); g.Dir = v.ProximaDirecao(g.Dir); }
        return true;
    }

    /// <summary>Gira um móvel da sala; falso se ele só tem um lado ou se não cabe virado.</summary>
    public bool Girar(Movel m)
    {
        if (m.Lado is not null || Visual(m.Classe) is not { Gira: true } v) return false;
        int dir = v.ProximaDirecao(m.Dir);
        if (Sala!.Encaixe(Sala.Info(m), m.X, m.Y, dir, m, (x, y) => Ocupada(x, y)) is not double z) return false;
        Pular(m, m.Dir); m.Dir = dir; m.Z = z; Assentar();
        return true;
    }

    // ---------- Ponteiro

    /// <summary>Casa do piso sob um ponto da tela; se duas se sobrepõem, vale a da frente.</summary>
    public (int X, int Y)? CasaEm(double px, double py)
    {
        var (mx, my) = ParaMundo(px, py); (int X, int Y)? achada = null; var s = Sala!;
        for (int y = 0; y < s.Fundo; y++) for (int x = 0; x < s.Largura; x++)
        {
            if (s.Base(x, y) is not int h) continue;
            var (cx, cy) = NoMundo(x, y, h);
            if (Math.Abs(mx - cx) / 32 + Math.Abs(my - cy) / 16 <= 1 && (achada is not (int ax, int ay) || x + y >= ax + ay)) achada = (x, y);
        }
        return achada;
    }

    /// <summary>O que está desenhado sob o ponto, com precisão de pixel.</summary>
    public Peca? AlvoEm(double px, double py)
    {
        var (mx, my) = ParaMundo(px, py);
        for (int i = ordem.Count - 1; i >= 0; i--)
        {
            var p = anteriores[ordem[i]]; int x = (int)Math.Floor(mx - p.X), y = (int)Math.Floor(my - p.Y);
            if (p.Furado || x < 0 || y < 0 || x >= p.Imagem.W || y >= p.Imagem.H) continue;
            if (p.Imagem.P[y * p.Imagem.W + x] >> 24 > 40) return p;
        }
        return null;
    }

    /// <summary>Lugares do móvel, do mais perto ao mais longe do ponto da tela.</summary>
    public IEnumerable<(int X, int Y)[]> LugaresPerto(Movel m, double px, double py)
    {
        var (mx, my) = ParaMundo(px, py); double peso = Sala!.Info(m).Senta ? .25 : 2;
        // No assento vale quase só a posição lateral: o encosto e a frente pertencem ao mesmo lugar.
        double Longe((int X, int Y) c) { var q = NoMundo(c.X, c.Y, Sala.Apoio(c.X, c.Y)?.Z ?? 0); return Math.Sqrt(Math.Pow(q.X - mx, 2) + Math.Pow((q.Y - my) * peso, 2)); }
        return Sala.Lugares(m).OrderBy(l => l.Min(Longe));
    }

    /// <summary>Passa o móvel ao próximo estado; falso se ele só tem um ou se há alguém na porta.</summary>
    public bool Usar(Movel m)
    {
        if (Visual(m.Classe) is not { Estados.Length: > 1 } v) return false;
        if (Sala!.Aberto(m) && Sala.Casas(m).Any(c => Ocupada(c.X, c.Y))) return false;
        m.Estado = v.Estados[(Array.IndexOf(v.Estados, m.Estado) + 1) % v.Estados.Length];
        m.Desde = Tempo;
        Assentar();
        return true;
    }
}
