using System.Globalization;
using System.Windows;
using System.Windows.Input;
using System.Windows.Media;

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

/// <summary>A grade em que se desenha a planta: com o mouse, arrastando, ou com as setas e a barra de espaço.</summary>
sealed class GradePlanta : FrameworkElement
{
    static readonly Brush[] Cores = [.. "989865 87a86b 6ea88b 5d9fb0 5a82c4 746dc4 9e68b8 c46894 c96f62 d48d55 d9b54e b6c94f 72bd57 4fb8a3 4da2d4 6d7de0 9f71e0 d66ec7 e06e8c e38d66 e6b865 d2dc6e 92de7a 6adbc8 7cc7f0 97a7f5 c199f5 ed9ce0 f5a2b8 f5bc9c f5da9c e6e6c8 ffffff"
        .Split(' ').Select(c => (Brush)new BrushConverter().ConvertFromString("#" + c)!)];
    static readonly Brush Vazia = new SolidColorBrush(Color.FromRgb(0x1a, 0x1d, 0x21));
    static readonly Pen Linha = new(new SolidColorBrush(Color.FromArgb(90, 0, 0, 0)), 1), LinhaCursor = new(Brushes.White, 3), LinhaPorta = new(new SolidColorBrush(Color.FromRgb(0xd9, 0x50, 0x3c)), 3);

    public Desenho Desenho { get; private set; } = new(["00"], (0, 0));
    public Ferramenta Ferramenta;
    public char Altura = '0';
    public event Action? Mudou;
    (int X, int Y) cursor; (int X, int Y)? ultima;

    public GradePlanta() { Focusable = true; Cursor = Cursors.Pen; System.Windows.Automation.AutomationProperties.SetName(this, "Desenho da planta. Setas movem, espaço usa a ferramenta."); FocusVisualStyle = null; }

    public void Mostrar(Desenho d) { Desenho = d; cursor = (Math.Min(cursor.X, d.Largura - 1), Math.Min(cursor.Y, d.Fundo - 1)); InvalidateVisual(); }

    double Lado => Math.Min(ActualWidth / Desenho.Largura, ActualHeight / Desenho.Fundo);

    protected override void OnRender(DrawingContext c)
    {
        double l = Lado;
        c.DrawRectangle(Vazia, null, new(0, 0, l * Desenho.Largura, l * Desenho.Fundo));
        for (int y = 0; y < Desenho.Fundo; y++) for (int x = 0; x < Desenho.Largura; x++)
        {
            char a = Desenho.Mapa[y][x]; bool porta = (x, y) == Desenho.Porta; var r = new Rect(x * l, y * l, l, l);
            c.DrawRectangle(a == 'x' ? Vazia : Cores[Desenho.Alturas.IndexOf(a)], Linha, r);
            if (porta) c.DrawRectangle(null, LinhaPorta, Rect.Inflate(r, -1.5, -1.5));
            if (a == 'x' || l < 11) continue;
            var t = new FormattedText(porta ? "P" : $"{a}", CultureInfo.InvariantCulture, FlowDirection.LeftToRight, new("Verdana"), Math.Min(12, l * .6), Brushes.Black, VisualTreeHelper.GetDpi(this).PixelsPerDip);
            c.DrawText(t, new(x * l + (l - t.Width) / 2, y * l + (l - t.Height) / 2));
        }
        if (IsKeyboardFocused) c.DrawRectangle(null, LinhaCursor, new(cursor.X * l + 1.5, cursor.Y * l + 1.5, Math.Max(0, l - 3), Math.Max(0, l - 3)));
    }

    void Usar(int x, int y)
    {
        if (!Desenho.Tem(x, y) || Desenho.Grande) return;
        cursor = (x, y);
        if (Ferramenta == Ferramenta.Porta) Desenho.MudarPorta(x, y);
        else if (Ferramenta == Ferramenta.Apagar) Desenho.Pintar(x, y, 'x');
        else if (Ferramenta == Ferramenta.Pintar) Desenho.Pintar(x, y, Altura);
        else Desenho.Ajustar(x, y, Ferramenta == Ferramenta.Subir ? 1 : -1);
        InvalidateVisual(); Mudou?.Invoke();
    }

    // Arrastar usa a ferramenta uma vez por casa.
    void Passar(MouseEventArgs e)
    {
        var p = e.GetPosition(this); (int, int) casa = ((int)Math.Floor(p.X / Lado), (int)Math.Floor(p.Y / Lado));
        if (ultima == casa) return;
        ultima = casa; Usar(casa.Item1, casa.Item2);
    }

    protected override void OnMouseLeftButtonDown(MouseButtonEventArgs e) { Focus(); CaptureMouse(); ultima = null; Passar(e); e.Handled = true; }
    protected override void OnMouseMove(MouseEventArgs e) { if (IsMouseCaptured) Passar(e); }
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
