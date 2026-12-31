using System.Globalization;
using System.Windows;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace HotelAurora;

/// <summary>A planta em edição. As regras são as de regras/motor/planta.js; "npm run app-teste" compara as duas.</summary>
sealed class Desenho(string[] mapa, (int X, int Y) porta)
{
    public const int MaxLado = 32;
    public const string Alturas = "0123456789abcdefghijklmnopqrstuvw";

    public string[] Mapa { get; private set; } = [.. mapa];
    public (int X, int Y) Porta { get; private set; } = porta;
    public int Largura => Mapa[0].Length;
    public int Fundo => Mapa.Length;
    // Algumas plantas prontas passam do tamanho que dá para desenhar: elas só podem ser usadas como são.
    public bool Grande => Largura > MaxLado || Fundo > MaxLado;
    public int Casas => Mapa.Sum(l => l.Count(c => c != 'x')) - 1;
    public string? Erro => Casas < 1 ? "A planta precisa de pelo menos 2 casas: a porta e uma de piso." : null;

    public bool Tem(int x, int y) => y >= 0 && y < Fundo && x >= 0 && x < Largura;
    void Por(int x, int y, char c) => Mapa[y] = Mapa[y][..x] + c + Mapa[y][(x + 1)..];
    public void Pintar(int x, int y, char c) { if (Tem(x, y) && !(c == 'x' && (x, y) == Porta)) Por(x, y, c); }

    public void Ajustar(int x, int y, int delta)
    {
        if (!Tem(x, y)) return;
        if (Mapa[y][x] == 'x') { if (delta > 0) Por(x, y, '0'); return; }
        Por(x, y, Alturas[Math.Clamp(Alturas.IndexOf(Mapa[y][x]) + delta, 0, Alturas.Length - 1)]);
    }

    public void MudarPorta(int x, int y) { if (Tem(x, y) && Mapa[y][x] != 'x') Porta = (x, y); }

    public void Redimensionar(int largura, int fundo)
    {
        int w = Math.Clamp(largura, 2, MaxLado), h = Math.Clamp(fundo, 2, MaxLado);
        Mapa = [.. Enumerable.Range(0, h).Select(y => (y < Fundo ? Mapa[y] : "").PadRight(w, '0')[..w])];
        Porta = (Math.Min(Porta.X, w - 1), Math.Min(Porta.Y, h - 1));
        if (Mapa[Porta.Y][Porta.X] == 'x') Por(Porta.X, Porta.Y, '0');
    }

    public static Desenho? Importar(string texto, (int X, int Y) porta)
    {
        var linhas = texto.Split('\n').Select(l => l.Trim().ToLowerInvariant()).Where(l => l.Length > 0).Take(MaxLado).ToArray();
        if (linhas.Length == 0) return null;
        int w = Math.Min(MaxLado, linhas.Max(l => l.Length));
        string[] mapa = [.. linhas.Select(l => string.Concat(l.PadRight(w, 'x')[..w].Select(c => Alturas.Contains(c) ? c : 'x')))];
        var d = new Desenho(mapa, porta);
        if (!d.Tem(porta.X, porta.Y) || mapa[porta.Y][porta.X] == 'x')
            d.Porta = (from x in Enumerable.Range(0, w) from y in Enumerable.Range(0, mapa.Length) where mapa[y][x] != 'x' select (x, y)).FirstOrDefault();
        return d.Erro is null ? d : null;
    }
}

enum Ferramenta { Pintar, Apagar, Subir, Descer, Porta }

/// <summary>A planta em 3D, pintada como o quarto. Desenha com o mouse, arrastando, ou com as setas e a barra de espaço.</summary>
sealed class GradePlanta : FrameworkElement
{
    static readonly Pen Contorno = new(new SolidColorBrush(Color.FromArgb(110, 255, 255, 255)), 1), LinhaCursor = new(Brushes.White, 3), LinhaPorta = new(new SolidColorBrush(Color.FromRgb(0xff, 0x6a, 0x50)), 3);

    readonly Motor cena = new(null!, _ => Task.FromResult(Array.Empty<byte>()));   // só pinta piso e parede, que não usam roupas nem arquivos
    /// <summary>A sala como está no diálogo: planta, cores e altura da parede.</summary>
    public Func<Desenho, Sala> Montar = d => new(new(d.Porta, d.Mapa, null), null!);
    BitmapSource? foto; Rect lugar, mundo; Sala? alvo;   // alvo: a sala de quando o arrasto começou, para o piso que sobe ou desce não fugir do mouse
    public Desenho Desenho { get; private set; } = new(["00"], (0, 0));
    public Ferramenta Ferramenta;
    public char Altura = '0';
    public event Action? Mudou;
    (int X, int Y) cursor; (int X, int Y)? ultima, sob;

    public GradePlanta() { Focusable = true; ClipToBounds = true; RenderOptions.SetBitmapScalingMode(this, BitmapScalingMode.HighQuality); Cursor = Cursors.Pen; System.Windows.Automation.AutomationProperties.SetName(this, "Desenho da planta. Setas movem, espaço usa a ferramenta."); FocusVisualStyle = null; }

    public void Mostrar(Desenho d) { Desenho = d; cursor = (Math.Min(cursor.X, d.Largura - 1), Math.Min(cursor.Y, d.Fundo - 1)); Repintar(); }
    public void Repintar() { foto = null; InvalidateVisual(); }

    double Escala => Math.Min(2, Math.Min(ActualWidth / mundo.Width, ActualHeight / mundo.Height));
    (double X, double Y) Origem => (ActualWidth / 2 - (mundo.X + mundo.Width / 2) * Escala, ActualHeight / 2 - (mundo.Y + mundo.Height / 2) * Escala);

    void Pintar()
    {
        cena.Sala = Montar(Desenho); cena.PintarSala();
        var (img, x, y) = cena.Pronta;
        foto = img.ParaWpf(); lugar = new(x, y, img.W, img.H);
        if (IsMouseCaptured) return;   // o quarto não muda de lugar no meio do arrasto
        mundo = lugar; mundo.Union(new Rect(-Desenho.Fundo * 32, -16, (Desenho.Largura + Desenho.Fundo) * 32, (Desenho.Largura + Desenho.Fundo) * 16));   // as casas vazias também aparecem
    }

    /// <summary>A casa em um ponto do mundo: a mais da frente com piso, contando a lateral do bloco, ou a vazia no nível do chão.</summary>
    internal static (int X, int Y)? CasaEm(Sala s, double px, double py)
    {
        (int X, int Y)? achou = null;
        for (int y = 0; y < s.Fundo; y++) for (int x = 0; x < s.Largura; x++)
        {
            if (s.Base(x, y) is not int h) continue;
            double topo = h + (s.Degraus[x, y] is null ? 0 : .5), pe = Math.Min(h - .25, Math.Min(s.Base(x + 1, y) ?? 99, s.Base(x, y + 1) ?? 99));
            var (cx, cy) = Motor.NoMundo(x, y, topo); double dx = Math.Abs(px - cx);
            if (dx <= 32 && py >= cy - 16 + dx / 2 && py <= cy + 16 - dx / 2 + (topo - pe) * 32 && (achou is not (int, int) a || x + y > a.X + a.Y)) achou = (x, y);
        }
        if (achou is not null) return achou;
        int i = (int)Math.Floor(px / 64 + py / 32 + .5), j = (int)Math.Floor(py / 32 - px / 64 + .5);
        return i >= 0 && j >= 0 && i < s.Largura && j < s.Fundo && s.Base(i, j) is null ? (i, j) : null;
    }

    static Geometry Losango(double cx, double cy)
    {
        var g = new StreamGeometry();
        using (var c = g.Open()) { c.BeginFigure(new(cx, cy - 16), true, true); c.PolyLineTo([new(cx + 32, cy), new(cx, cy + 16), new(cx - 32, cy)], true, false); }
        g.Freeze(); return g;
    }

    protected override void OnRender(DrawingContext c)
    {
        c.DrawRectangle(Brushes.Black, null, new(0, 0, ActualWidth, ActualHeight));
        if (ActualWidth < 1 || ActualHeight < 1) return;
        if (foto is null) Pintar();
        var s = cena.Sala!;
        Geometry Casa(int x, int y) { var (cx, cy) = Motor.NoMundo(x, y, s.Base(x, y) is int h ? h + (s.Degraus[x, y] is null ? 0 : .5) : 0); return Losango(cx, cy); }
        double k = Escala; var (ox, oy) = Origem;
        c.PushTransform(new MatrixTransform(k, 0, 0, k, ox, oy));
        c.DrawImage(foto, lugar);
        if (!Desenho.Grande) for (int y = 0; y < s.Fundo; y++) for (int x = 0; x < s.Largura; x++) if (s.Base(x, y) is null) c.DrawGeometry(null, Contorno, Casa(x, y));
        c.DrawGeometry(null, LinhaPorta, Casa(Desenho.Porta.X, Desenho.Porta.Y));
        void Escrever(string t, (int X, int Y) casa)
        {
            var f = new FormattedText(t, CultureInfo.InvariantCulture, FlowDirection.LeftToRight, new("Verdana"), 15, Brushes.White, VisualTreeHelper.GetDpi(this).PixelsPerDip);
            f.SetFontWeight(FontWeights.Bold);
            var b = Casa(casa.X, casa.Y).Bounds; var p = new Point(b.X + (b.Width - f.Width) / 2, b.Y + (b.Height - f.Height) / 2);
            c.DrawRoundedRectangle(new SolidColorBrush(Color.FromArgb(150, 0, 0, 0)), null, new(p.X - 4, p.Y, f.Width + 8, f.Height), 4, 4); c.DrawText(f, p);
        }
        Escrever("P", Desenho.Porta);
        if (!Desenho.Grande && (IsKeyboardFocused && !IsMouseOver ? cursor : sob) is (int, int) aqui && Desenho.Tem(aqui.X, aqui.Y))
        {
            c.DrawGeometry(null, LinhaCursor, Casa(aqui.X, aqui.Y));
            if (s.Base(aqui.X, aqui.Y) is int h && aqui != Desenho.Porta) Escrever($"{h}", aqui);
        }
        c.Pop();
    }

    void Usar(int x, int y)
    {
        if (!Desenho.Tem(x, y) || Desenho.Grande) return;
        cursor = (x, y);
        if (Ferramenta == Ferramenta.Porta) Desenho.MudarPorta(x, y);
        else if (Ferramenta == Ferramenta.Apagar) Desenho.Pintar(x, y, 'x');
        else if (Ferramenta == Ferramenta.Pintar) Desenho.Pintar(x, y, Altura);
        else Desenho.Ajustar(x, y, Ferramenta == Ferramenta.Subir ? 1 : -1);
        Repintar(); Mudou?.Invoke();
    }

    // Arrastar usa a ferramenta uma vez por casa.
    void Passar(MouseEventArgs e)
    {
        var p = e.GetPosition(this); var (ox, oy) = Origem;
        var casa = CasaEm(alvo ?? cena.Sala!, (p.X - ox) / Escala, (p.Y - oy) / Escala);
        if (casa != sob) { sob = casa; InvalidateVisual(); }
        if (alvo is null || casa is not (int, int) c || ultima == casa) return;
        ultima = casa; Usar(c.X, c.Y);
    }

    protected override void OnMouseLeftButtonDown(MouseButtonEventArgs e) { Focus(); if (foto is null) return; CaptureMouse(); (ultima, alvo) = (null, cena.Sala); Passar(e); e.Handled = true; }
    protected override void OnMouseMove(MouseEventArgs e) { if (cena.Sala is not null) Passar(e); }
    protected override void OnMouseLeave(MouseEventArgs e) { sob = null; InvalidateVisual(); }
    protected override void OnLostMouseCapture(MouseEventArgs e) { alvo = null; Repintar(); }
    protected override void OnMouseLeftButtonUp(MouseButtonEventArgs e) => ReleaseMouseCapture();
    protected override void OnGotKeyboardFocus(KeyboardFocusChangedEventArgs e) => InvalidateVisual();
    protected override void OnLostKeyboardFocus(KeyboardFocusChangedEventArgs e) => InvalidateVisual();

    protected override void OnKeyDown(KeyEventArgs e)
    {
        var (dx, dy) = e.Key switch { Key.Left => (-1, 0), Key.Right => (1, 0), Key.Up => (0, -1), Key.Down => (0, 1), _ => (0, 0) };
        if (e.Key == Key.Space) Usar(cursor.X, cursor.Y);
        else if ((dx, dy) == (0, 0)) return;
        else if (Desenho.Tem(cursor.X + dx, cursor.Y + dy)) cursor = (cursor.X + dx, cursor.Y + dy);
        InvalidateVisual(); e.Handled = true;
    }
}
