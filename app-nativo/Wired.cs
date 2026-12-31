using System.ComponentModel;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Media;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Threading.Channels;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Effects;

namespace HotelAurora;

/// <summary>O processo Node com as regras do WIRED (wired.mjs). Uma linha JSON por mensagem, nos dois sentidos.</summary>
sealed class ProcessoWired : IDisposable
{
    readonly Process processo;
    readonly Channel<string> saida = Channel.CreateUnbounded<string>();
    public event Action<JsonElement>? Chegou;
    public event Action? Parou;

    public ProcessoWired(string pasta)
    {
        var inicio = new ProcessStartInfo("node")
        {
            WorkingDirectory = pasta, UseShellExecute = false, CreateNoWindow = true, RedirectStandardInput = true, RedirectStandardOutput = true, RedirectStandardError = true,
            StandardInputEncoding = new UTF8Encoding(false), StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8,
        };
        inicio.ArgumentList.Add(Path.Combine(pasta, "app-nativo", "wired.mjs"));
        if (!SystemParameters.ClientAreaAnimation) inicio.ArgumentList.Add("--reduzir");
        processo = new Process { StartInfo = inicio, EnableRaisingEvents = true };
        processo.ErrorDataReceived += (_, e) => Debug.WriteLine(e.Data);
        processo.Exited += (_, _) => Parou?.Invoke();
        processo.Start(); processo.BeginErrorReadLine();
        _ = Task.Run(Ler); _ = Task.Run(Escrever);
    }

    async Task Ler()
    {
        while (await processo.StandardOutput.ReadLineAsync() is string linha)
            try { Chegou?.Invoke(JsonDocument.Parse(linha).RootElement); } catch (JsonException e) { Debug.WriteLine(e.Message); }
    }

    // Fora da tela: uma sala grande não pode travar o desenho enquanto o Node a lê.
    async Task Escrever()
    {
        try
        {
            await foreach (var linha in saida.Reader.ReadAllAsync()) { await processo.StandardInput.WriteLineAsync(linha); await processo.StandardInput.FlushAsync(); }
            processo.StandardInput.Close();   // sem entrada, o Node sai sozinho
        }
        catch (Exception e) when (e is IOException or InvalidOperationException) { }
    }

    public void Mandar(object mensagem) => saida.Writer.TryWrite(JsonSerializer.Serialize(mensagem));

    public void Dispose()
    {
        Parou = null; Chegou = null; saida.Writer.TryComplete();
        if (!processo.WaitForExit(2000)) processo.Kill();
    }
}

/// <summary>O que o WIRED desenha por cima da cena: efeitos, barras, etiquetas e escuridão. As posições vêm em pixels da tela.</summary>
sealed class Tinta : FrameworkElement
{
    static readonly Typeface Verdana = new(new FontFamily("Verdana"), FontStyles.Normal, FontWeights.Bold, FontStretches.Normal);
    static readonly Dictionary<string, Color> cores = [];
    JsonElement[] comandos = [];
    public void Mostrar(JsonElement lista) { comandos = [.. lista.EnumerateArray()]; InvalidateVisual(); }
    public void Limpar() { comandos = []; InvalidateVisual(); }

    protected override void OnRender(DrawingContext dc)
    {
        if (comandos.Length == 0) return;
        double k = 1 / VisualTreeHelper.GetDpi(this).DpiScaleX;
        dc.PushTransform(new ScaleTransform(k, k));
        Pintar(dc, comandos, ActualWidth / k, ActualHeight / k);
        dc.Pop();
    }

    /// <summary>Largura de cada letra em corpo 1, para o Node medir textos igual ao app.</summary>
    public static double[] Larguras()
    {
        Verdana.TryGetGlyphTypeface(out var g);
        return [.. Enumerable.Range(0, 0x250).Select(c => g is not null && g.CharacterToGlyphMap.TryGetValue(c, out var i) ? g.AdvanceWidths[i] : .7)];
    }

    public static Imagem Retratar(JsonElement comandos, int w, int h)
    {
        var v = new DrawingVisual();
        using (var dc = v.RenderOpen()) Pintar(dc, [.. comandos.EnumerateArray()], w, h);
        var alvo = new System.Windows.Media.Imaging.RenderTargetBitmap(w, h, 96, 96, PixelFormats.Pbgra32); alvo.Render(v);
        var img = new Imagem(w, h); alvo.CopyPixels(img.P, w * 4, 0);
        return img;
    }

    static double N(JsonElement e) => e.ValueKind == JsonValueKind.Number ? e.GetDouble() : 0;

    /// <summary>Cor escrita como em CSS.</summary>
    public static Color Cor(string css)
    {
        if (cores.TryGetValue(css, out var pronta)) return pronta;
        if (cores.Count > 2000) cores.Clear();
        var c = Colors.Black; string t = css.Trim();
        if (t.StartsWith('#'))
        {
            string h = t[1..]; if (h.Length is 3 or 4) h = string.Concat(h.Select(l => $"{l}{l}"));
            if (h.Length is 6 or 8 && uint.TryParse(h, NumberStyles.HexNumber, null, out uint n))
                c = h.Length == 6 ? Color.FromRgb((byte)(n >> 16), (byte)(n >> 8), (byte)n) : Color.FromArgb((byte)n, (byte)(n >> 24), (byte)(n >> 16), (byte)(n >> 8));
        }
        else if (t.StartsWith("rgb"))
        {
            var p = Regex.Matches(t, @"[\d.]+").Select(x => double.Parse(x.Value, CultureInfo.InvariantCulture)).ToArray();
            if (p.Length >= 3) c = Color.FromArgb((byte)Math.Clamp((p.Length > 3 ? p[3] : 1) * 255, 0, 255), (byte)p[0], (byte)p[1], (byte)p[2]);
        }
        else try { c = (Color)ColorConverter.ConvertFromString(t); } catch (FormatException) { }
        return cores[css] = c;
    }

    static Brush? Pincel(JsonElement t)
    {
        if (t.ValueKind == JsonValueKind.String) return new SolidColorBrush(Cor(t.GetString()!));
        if (t.ValueKind != JsonValueKind.Object) return null;
        var p = t.Lista("p").Select(N).ToArray(); var s = t.Lista("s").Select(x => (N(x[0]), Cor(x[1].GetString()!)));
        if (t.Texto("g") == "l") return new LinearGradientBrush([.. s.Select(x => new GradientStop(x.Item2, x.Item1))]) { MappingMode = BrushMappingMode.Absolute, StartPoint = new(p[0], p[1]), EndPoint = new(p[2], p[3]) };
        return Roda(p[0], p[1], p[2], p[3], s);
    }

    // O degradê do canvas começa no raio menor; o do WPF, no centro.
    static RadialGradientBrush Roda(double x, double y, double menor, double maior, IEnumerable<(double, Color)> s) =>
        new([.. s.Select(q => new GradientStop(q.Item2, maior > 0 ? (menor + (maior - menor) * q.Item1) / maior : 1))]) { MappingMode = BrushMappingMode.Absolute, Center = new(x, y), GradientOrigin = new(x, y), RadiusX = maior, RadiusY = maior };

    static Geometry Caminho(JsonElement itens)
    {
        var g = new StreamGeometry { FillRule = FillRule.Nonzero }; using var c = g.Open(); bool aberto = false; Point inicio = default;
        void Ir(Point p) { if (aberto) c.LineTo(p, true, true); else { c.BeginFigure(inicio = p, true, false); aberto = true; } }
        foreach (var i in itens.EnumerateArray()) switch (i[0].GetString())
        {
            case "M": aberto = false; Ir(new(N(i[1]), N(i[2]))); break;
            case "L": Ir(new(N(i[1]), N(i[2]))); break;
            case "Z": if (aberto) c.LineTo(inicio, true, true); aberto = false; break;
            case "A":
                double x = N(i[1]), y = N(i[2]), rx = N(i[3]), ry = N(i[4]), de = N(i[5]), giro = Math.Clamp(N(i[6]) - de, -2 * Math.PI, 2 * Math.PI);
                Point P(double a) => new(x + rx * Math.Cos(a), y + ry * Math.Sin(a));
                Ir(P(de));
                for (int k = 1; k <= 3; k++) c.ArcTo(P(de + giro * k / 3), new(rx, ry), 0, false, giro > 0 ? SweepDirection.Clockwise : SweepDirection.Counterclockwise, true, true);
                break;
        }
        return g;
    }

    static void Pintar(DrawingContext dc, JsonElement[] comandos, double largura, double altura)
    {
        foreach (var c in comandos)
        {
            string tipo = c[0].GetString()!;
            if (tipo == "e")
            {
                // O véu escuro com furos macios, um por pessoa ou móvel iluminado.
                int furos = 0;
                foreach (var f in c[2].EnumerateArray()) { double r = N(f[2]); dc.PushOpacityMask(Roda(N(f[0]), N(f[1]), r * .2, r, [(0, Colors.Transparent), (1, Colors.Black)])); furos++; }
                dc.DrawRectangle(new SolidColorBrush(Color.FromArgb((byte)Math.Clamp(N(c[1]) * 255, 0, 255), 0, 0, 0)), null, new(0, 0, largura, altura));
                for (; furos > 0; furos--) dc.Pop();
                continue;
            }
            double alfa = N(c[tipo switch { "p" => 4, "t" or "T" => 8, _ => 6 }]);
            if (alfa < 1) dc.PushOpacity(Math.Max(0, alfa));
            if (tipo == "r") dc.DrawRectangle(Pincel(c[5]), null, new(N(c[1]), N(c[2]), N(c[3]), N(c[4])));
            else if (tipo == "b") dc.DrawRectangle(null, new(Pincel(c[5]), N(c[7])), new(N(c[1]), N(c[2]), N(c[3]), N(c[4])));
            else if (tipo == "p") dc.DrawGeometry(Pincel(c[2]), Pincel(c[3]) is Brush b ? new(b, N(c[5])) : null, Caminho(c[1]));
            else if (N(c[4]) > 0)
            {
                var t = new FormattedText(c[1].GetString()!, CultureInfo.InvariantCulture, FlowDirection.LeftToRight, Verdana, N(c[4]), Pincel(c[7]), 1);
                double x = N(c[2]) - c[5].GetString() switch { "center" => t.Width / 2, "right" or "end" => t.Width, _ => 0 }, y = N(c[3]) - c[6].GetString() switch { "middle" => t.Height / 2, "top" => 0, "bottom" => t.Height, _ => t.Baseline };
                if (tipo == "t") dc.DrawText(t, new(x, y)); else dc.DrawGeometry(null, new(Pincel(c[7]), N(c[9])) { LineJoin = PenLineJoin.Round }, t.BuildGeometry(new(x, y)));
            }
            if (alfa < 1) dc.Pop();
        }
    }
}

/// <summary>Uma janela do WIRED: a árvore que o Node manda, montada com peças do Windows. Se só os valores mudam, as peças continuam as mesmas.</summary>
sealed class PainelWired(Action<int, string, object?> evento, Func<string, Image> icone)
{
    readonly Dictionary<int, Action<JsonElement>> mudar = [];
    readonly Dictionary<int, FrameworkElement> focaveis = [];
    string forma = "";
    bool montando;
    public UIElement? Conteudo { get; private set; }

    static IEnumerable<JsonElement> Todos(JsonElement n) => n.Lista("f").SelectMany(Todos).Prepend(n);

    /// <summary>Verdadeiro se a janela foi montada de novo.</summary>
    public bool Atualizar(JsonElement a)
    {
        var nos = Todos(a).ToList(); string nova = string.Join(",", nos.Select(n => n.Int("i"))); bool outra = nova != forma;
        montando = true;
        if (outra) { forma = nova; mudar.Clear(); focaveis.Clear(); Conteudo = Montar(a); }
        foreach (var n in nos) if (mudar.TryGetValue(n.Int("i"), out var faz)) faz(n);
        montando = false;
        return outra;
    }

    public void Focar() => focaveis.Values.OfType<TextBox>().FirstOrDefault()?.Focus();

    static Visibility Ver(JsonElement n) => n.Int("hidden") != 0 ? Visibility.Collapsed : Visibility.Visible;
    static string Nome(JsonElement n) => (n.Texto("ariaLabel") ?? "").TrimEnd(':');
    static double? N(string? v) => double.TryParse(v, NumberStyles.Float, CultureInfo.InvariantCulture, out double n) ? n : null;

    FrameworkElement Montar(JsonElement n)
    {
        int i = n.Int("i"); string t = n.Texto("t")!, classe = n.Texto("className") ?? "", tipo = n.Texto("type") ?? "text"; var filhos = n.Lista("f").ToList();
        FrameworkElement e = t switch
        {
            "input" when tipo == "range" => Regua(i, n),
            "input" when tipo is "checkbox" or "radio" => Marca(i, n, null),
            "input" or "textarea" => Campo(i, n, t == "textarea", tipo),
            "label" => Marca(filhos[0].Int("i"), filhos[0], filhos.Count > 1 ? filhos[1].Texto("x")?.Trim() : null),
            "select" => Lista(i, n),
            "button" => Botao(i, n, classe),
            "img" => icone(n.Texto("classe") ?? ""),
            _ when filhos.Count == 0 => Texto(i, t, classe),
            _ => Caixa(n, t, classe, filhos),
        };
        if (e.Margin == default) e.Margin = new(0, 0, 0, t is "fieldset" ? 0 : 6);
        if (t != "label" && t != "input" && filhos.Count > 0) mudar[i] = x => e.Visibility = Ver(x);
        return e;
    }

    TextBlock Texto(int i, string t, string classe)
    {
        var b = new TextBlock { TextWrapping = TextWrapping.Wrap, FontWeight = t is "strong" or "b" or "legend" or "h2" or "h3" ? FontWeights.Bold : FontWeights.Normal, FontSize = t == "h2" ? 14 : 12, VerticalAlignment = VerticalAlignment.Center };
        mudar[i] = n => { b.Text = n.Texto("x")?.Trim() ?? ""; b.Visibility = b.Text == "" ? Visibility.Collapsed : Ver(n); };
        return b;
    }

    FrameworkElement Caixa(JsonElement n, string t, string classe, List<JsonElement> filhos)
    {
        if (t == "details")
        {
            var dentro = new StackPanel { Margin = new(0, 8, 0, 0) }; foreach (var f in filhos.Skip(1)) dentro.Children.Add(Montar(f));
            return new Expander { Header = filhos[0].Texto("x"), FontWeight = FontWeights.Bold, Content = new ContentControl { FontWeight = FontWeights.Normal, Content = dentro } };
        }
        if (classe is "barra" or "pet-barra")
        {
            // A largura e a cor vêm escritas como em CSS: "width:40%;background:#c33".
            var g = new Grid { Height = 10, Background = new SolidColorBrush(Tinta.Cor("#2c383e")) }; var cheio = new Border(); Grid.SetColumn(cheio, 0);
            g.ColumnDefinitions.Add(new()); g.ColumnDefinitions.Add(new()); g.Children.Add(cheio);
            mudar[filhos[0].Int("i")] = f =>
            {
                string s = f.Texto("style") ?? ""; double p = Math.Clamp(N(Regex.Match(s, @"width:\s*([\d.]+)%").Groups[1].Value) ?? 0, 0, 100);
                g.ColumnDefinitions[0].Width = new(p, GridUnitType.Star); g.ColumnDefinitions[1].Width = new(100 - p, GridUnitType.Star);
                cheio.Background = new SolidColorBrush(Tinta.Cor(Regex.Match(s, @"background:\s*([^;]+)").Groups[1].Value is { Length: > 0 } c ? c : "#c0281c"));
            };
            return g;
        }
        if (classe == "vizinhos")
        {
            var g = new System.Windows.Controls.Primitives.UniformGrid { Columns = 5, Width = 110, Margin = new(12, 24, 12, 24), HorizontalAlignment = HorizontalAlignment.Center, LayoutTransform = new RotateTransform(45) };
            foreach (var f in filhos) g.Children.Add(Montar(f));
            return g;
        }
        if (classe is "abas" or "emb-grade")
        {
            var g = new WrapPanel(); foreach (var f in filhos) { var x = Montar(f); x.Margin = new(0, 0, 4, 4); g.Children.Add(x); }
            return g;
        }
        if (t is "header" or "li" || classe == "com-item")
        {
            var d = new DockPanel(); foreach (var f in filhos.Skip(1).Reverse()) { var x = Montar(f); DockPanel.SetDock(x, Dock.Right); d.Children.Add(x); }
            d.Children.Add(Montar(filhos[0])); return d;
        }
        if (classe is "acoes" or "lado" or "eco-saldos")
        {
            var g = new System.Windows.Controls.Primitives.UniformGrid { Rows = 1, Margin = new(-3, 4, -3, 0) };
            foreach (var f in filhos) { var x = Montar(f); x.Margin = new(3, 0, 3, 0); g.Children.Add(x); }
            return g;
        }
        if (filhos[0].Texto("t") == "img")
        {
            var d = new DockPanel(); foreach (var f in filhos) { var x = Montar(f); x.Margin = new(0, 0, 8, 6); d.Children.Add(x); }
            return d;
        }
        var p = new StackPanel(); foreach (var f in filhos) p.Children.Add(Montar(f));
        if (t is not "fieldset") return p;
        return new Border { BorderBrush = Brushes.Black, BorderThickness = new(0, 1, 0, 0), Padding = new(0, 8, 0, 4), Child = p };
    }

    Button Botao(int i, JsonElement n, string classe)
    {
        var b = new Button { Background = classe == "primario" || n.Texto("type") is null ? new SolidColorBrush(Tinta.Cor("#b4e48b")) : new SolidColorBrush(Tinta.Cor("#e9e6dc")), Padding = classe == "fechar" ? new(7, 0, 7, 1) : new(7, 5, 7, 5), HorizontalAlignment = classe == "fechar" ? HorizontalAlignment.Right : HorizontalAlignment.Stretch };
        b.Click += (_, _) => evento(i, "clique", null);
        mudar[i] = x => { b.Content = new TextBlock { Text = x.Texto("x"), TextWrapping = TextWrapping.Wrap }; b.IsEnabled = x.Int("disabled") == 0; b.Visibility = Ver(x); b.ToolTip = x.Texto("title"); if (x.Int("ariaPressed") != 0) b.Background = new SolidColorBrush(Tinta.Cor("#b4e48b")); else if (classe == "" && x.Texto("type") is not null) b.Background = new SolidColorBrush(Tinta.Cor("#e9e6dc")); System.Windows.Automation.AutomationProperties.SetName(b, Nome(x) is { Length: > 0 } a ? a : x.Texto("x") ?? ""); };
        return b;
    }

    FrameworkElement Marca(int i, JsonElement n, string? texto)
    {
        System.Windows.Controls.Primitives.ToggleButton m = n.Texto("type") == "radio" ? new RadioButton { GroupName = $"wired-{n.Texto("name")}" } : new CheckBox();
        m.VerticalContentAlignment = VerticalAlignment.Center; m.FontSize = 12;
        if (texto is not null) m.Content = new TextBlock { Text = texto, TextWrapping = TextWrapping.Wrap };
        else if (n.Texto("className") == "centro") { m.BorderBrush = Brushes.Firebrick; m.BorderThickness = new(2); }
        System.Windows.Automation.AutomationProperties.SetName(m, texto ?? Nome(n));
        m.Click += (_, _) => evento(i, "marcar", m.IsChecked == true);
        mudar[i] = x => { m.IsChecked = x.Int("checked") != 0; m.Visibility = Ver(x); };
        return m;
    }

    Slider Regua(int i, JsonElement n)
    {
        double passo = N($"{n.Campo("step")}") ?? 1;
        var s = new Slider { Minimum = n.Num("min") ?? 0, Maximum = n.Num("max") ?? 100, TickFrequency = passo, SmallChange = passo, LargeChange = passo, IsSnapToTickEnabled = true };
        System.Windows.Automation.AutomationProperties.SetName(s, Nome(n)); focaveis[i] = s;
        s.ValueChanged += (_, e) => { if (!montando) evento(i, "valor", Math.Round(e.NewValue, 4).ToString(CultureInfo.InvariantCulture)); };
        mudar[i] = x => { if (!s.IsMouseCaptureWithin && !s.IsKeyboardFocusWithin && N(x.Texto("v")) is double v) s.Value = v; };
        return s;
    }

    ListBox Lista(int i, JsonElement n)
    {
        var c = Paleta.Fichas(Nome(n)); c.FontSize = 12; c.MaxHeight = 128;
        foreach (var o in n.Lista("f")) c.Items.Add(new ListBoxItem { Content = o.Texto("x"), Tag = o.Texto("v") });
        c.SelectionChanged += (_, _) => { if (!montando && c.SelectedItem is ListBoxItem o) evento(i, "valor", o.Tag); };
        mudar[i] = x => { c.SelectedItem = c.Items.Cast<ListBoxItem>().FirstOrDefault(o => (string?)o.Tag == x.Texto("v")); };
        return c;
    }

    FrameworkElement Campo(int i, JsonElement n, bool linhas, string tipo)
    {
        var c = new TextBox { FontSize = 12, MaxLength = n.Int("maxLength"), AcceptsReturn = linhas, TextWrapping = linhas ? TextWrapping.Wrap : TextWrapping.NoWrap };
        if (linhas) { c.MinLines = c.MaxLines = Math.Max(3, n.Int("rows")); c.VerticalScrollBarVisibility = ScrollBarVisibility.Auto; c.VerticalContentAlignment = VerticalAlignment.Top; }
        string dica = tipo == "datetime-local" ? "2026-12-31T18:00" : n.Texto("placeholder") ?? "";
        var fantasma = new TextBlock { Text = dica, Opacity = .55, FontSize = 12, Margin = new(10, 7, 6, 0), IsHitTestVisible = false }; var caixa = new Grid { Children = { c, fantasma } };
        System.Windows.Automation.AutomationProperties.SetName(c, Nome(n) is { Length: > 0 } a ? a : dica); focaveis[i] = c;
        void Aparencia() { fantasma.Visibility = c.Text == "" ? Visibility.Visible : Visibility.Collapsed; if (tipo == "color") c.BorderBrush = new SolidColorBrush(Tinta.Cor(c.Text)); }
        if (tipo == "color") c.BorderThickness = new(24, 2, 2, 2);
        c.TextChanged += (_, _) => { Aparencia(); if (!montando) evento(i, "valor", c.Text.Replace("\r\n", "\n")); };
        if (!linhas) c.KeyDown += (_, e) => { if (e.Key == System.Windows.Input.Key.Enter) { e.Handled = true; evento(i, "enviar", null); } };
        // Campo de cor: amostras prontas embaixo; o texto continua valendo para qualquer outra cor.
        Panel? comPaleta = null;
        if (tipo == "color")
        {
            var paleta = Paleta.Nova("Cores prontas");
            paleta.Margin = new(0, 4, 0, 0);
            foreach (var hex in "#000000 #ffffff #9aa7a4 #c0281c #e8662a #f0b429 #ffefac #2e9e4f #b4e48b #1c8a8f #2b6cb0 #7c4dbe #d9468f #8b5a2b".Split(' '))
                paleta.Items.Add(Paleta.Cor(hex, hex, hex));
            paleta.SelectionChanged += (_, _) => { if (paleta.SelectedItem is ListBoxItem { Tag: string hex }) c.Text = hex; };
            c.TextChanged += (_, _) => paleta.SelectedItem = paleta.Items.Cast<ListBoxItem>().FirstOrDefault(o => string.Equals((string)o.Tag, c.Text, StringComparison.OrdinalIgnoreCase));
            comPaleta = new StackPanel { Children = { caixa, paleta } };
        }
        // Quem está digitando manda no campo: o que volta do Node pode ser de uma letra atrás.
        mudar[i] = x => { (comPaleta ?? (FrameworkElement)caixa).Visibility = Ver(x); if (!c.IsKeyboardFocused && c.Text.Replace("\r\n", "\n") != x.Texto("v")) c.Text = x.Texto("v") ?? ""; Aparencia(); };
        return comPaleta ?? (FrameworkElement)caixa;
    }
}

// O WIRED na janela: conta ao Node o que acontece no quarto e obedece ao que volta. As regras são as da versão web (regras/wired.js).
public partial class Janela
{
    const string PrefixoWired = "wired:";
    static readonly Regex ConfiguraWired = new("^wf_(trg|cnd|act|xtra|slc|var|ui|contract)_|^wf_storage_(coins|furni)|^wf_label$");
    // Valem mesmo depois de sair do quarto; o resto é só do quarto em que nasceu.
    static readonly HashSet<string> SempreValem = ["salvar", "perfil", "premiar", "pedir", "rede"];

    ProcessoWired? wired;
    JsonElement? contaDoWired;
    readonly Dictionary<string, JsonElement> perfilNovo = [];
    static readonly string[] DoPerfil = ["moedas", "grupos", "emblemas", "efeitos", "conquistas", "xp", "progresso", "conquistasGanhas", "missoes", "emblemasDesbloqueados"];
    int vezWired, ultimaOrdem, pedidosDeFala;
    bool noWired, contaNoWired, cameraTravada, presoPeloWired, marcaCasas;
    string[] menuDoBoneco = [];
    string retratoAnterior = "";
    double pulsoAnterior;
    (double[] Mistura, double Mais)? filtroCinema;
    readonly Dictionary<string, (int X, int Y, double Z, int Dir, int Estado, string? Lado, double Linha, double Pos, double Alt)> moveisNoWired = [];
    readonly HashSet<string> desenhosNoWired = [];
    readonly Dictionary<int, TaskCompletionSource<bool>> falasNoWired = [];
    readonly Dictionary<string, (Border Moldura, PainelWired Painel, int Fechar)> janelasWired = [];
    Task gravacaoWired = Task.CompletedTask;
    SoundPlayer? somWired;

    void LigarWired() => Palco.SizeChanged += (_, _) => { foreach (var j in janelasWired.Values) j.Moldura.MaxHeight = Math.Max(120, Palco.ActualHeight - 90); };

    static int[] Casa((int X, int Y) c) => [c.X, c.Y];
    string? NoWired(Boneco b) => b == eu ? "eu" : b.Sessao;
    Boneco? DoWired(string? id) => id == "eu" ? eu : motor.Bonecos.FirstOrDefault(b => b.Sessao is not null && b.Sessao == id);
    static (int, int, double, int, int, string?, double, double, double) Situacao(Movel m) => (m.X, m.Y, m.Z, m.Dir, m.Estado, m.Lado, m.Linha, m.Pos, m.Alt);

    ProcessoWired? AbrirWired()
    {
        if (wired is not null) return wired;
        ProcessoWired p;
        if (Servidor.Pasta() is not string pasta) return null;
        try { p = new(pasta); } catch (Win32Exception) { return null; }
        p.Chegou += m => Dispatcher.BeginInvoke(() => { if (wired == p) DoNode(m); });
        p.Parou += () => Dispatcher.BeginInvoke(() =>
        {
            if (wired != p) return;
            wired = null; noWired = false; LimparWired(); Avisar("O WIRED parou. Entre de novo no quarto para ligar.", 8);
        });
        desenhosNoWired.Clear(); contaNoWired = false;
        p.Mandar(new { t = "letras", larguras = Tinta.Larguras() });
        return wired = p;
    }

    async Task EntrarNoWired(Sala sala, JsonElement? cru, int pedido)
    {
        if (AbrirWired() is null) { Avisar("Não consegui ligar o WIRED.", 8); return; }
        // Uma vez por processo: mandar de novo a cada quarto desfaria o que ele já mudou.
        if (!contaNoWired && contaDoWired is JsonElement c)
        {
            contaNoWired = true;
            wired!.Mandar(new { t = "conta", origem = rede.Endereco, nome = eu.Nome, perfil = DoPerfil.Where(k => c.Campo(k) is not null).ToDictionary(k => k, k => c.Campo(k)!.Value).Concat(perfilNovo).GroupBy(p => p.Key).ToDictionary(g => g.Key, g => g.Last().Value) });
        }
        // As regras perguntam para que lados cada móvel gira e que estados tem: isso vem com o desenho.
        await Task.WhenAny(Task.WhenAll(sala.Moveis.Select(m => motor.Abrir(m.Classe)).ToList()), Task.Delay(8000));
        if (pedido != entrada || motor.Sala?.Id != sala.Id || wired is null) return;
        object dados = cru is JsonElement s ? s : new
        {
            id = sala.Id, nome = sala.Nome, publica = true, planta = new { porta = Casa(sala.Porta), mapa = sala.Planta.Mapa }, piso = new { }, parede = new { },
            moveis = sala.Moveis.Select(Resumo),
        };
        moveisNoWired.Clear();
        foreach (var m in cru?.Lista("moveis").Select(Movel.De) ?? sala.Moveis) moveisNoWired[m.Id] = Situacao(m);
        noWired = true; ultimaOrdem = 0;
        var entrar = Retrato("entrar", false);
        entrar["vez"] = ++vezWired; entrar["sala"] = dados; entrar["salas"] = quartos.Select(q => new { id = q.Id, nome = q.Nome });
        wired.Mandar(entrar);
    }

    void SairDoWired()
    {
        if (noWired) MandarAoWired("sair");
        noWired = false; vezWired++; LimparWired();
    }

    void LimparWired()
    {
        foreach (var j in janelasWired.Values) JanelasWired.Children.Remove(j.Moldura);
        janelasWired.Clear(); TintaWired.Limpar(); MenuWired.Children.Clear(); menuDoBoneco = [];
        cameraTravada = presoPeloWired = marcaCasas = false; filtroCinema = null; Cena.Effect = null; retratoAnterior = "";
        foreach (var f in falasNoWired.Values) f.TrySetResult(false);
        if (motor is not null) { motor.Marcados = null; motor.Area = []; motor.Tremor = default; }
        eu.Alfa = 255; eu.Brilho = null;
    }

    static Dictionary<string, object?> Resumo(Movel m)
    {
        var r = new Dictionary<string, object?> { ["idMobi"] = m.Id, ["classe"] = m.Classe, ["dir"] = m.Dir, ["estado"] = m.Estado };
        if (m.Lado is null) (r["x"], r["y"], r["z"]) = (m.X, m.Y, m.Z); else (r["lado"], r["linha"], r["pos"], r["alt"]) = (m.Lado, m.Linha, m.Pos, m.Alt);
        return r;
    }

    // O quarto como está agora. "mudancas": junto vai o que mudou nos móveis desde a última mensagem.
    Dictionary<string, object?> Retrato(string t, bool mudancas = true)
    {
        static double R(double v) => Math.Round(v, 3);
        var sala = motor.Sala!;
        var r = new Dictionary<string, object?>
        {
            ["t"] = t, ["n"] = ultimaOrdem, ["tela"] = new[] { motor.Largura, motor.Altura }, ["cam"] = new[] { motor.CamX, motor.CamY, motor.Zoom },
            ["sel"] = motor.Selecionado?.Id, ["col"] = motor.Colocando?.Movel?.Id,
            ["b"] = motor.Bonecos.Select(b => new object?[] { NoWired(b), b.Nome, b.Figura, b.Casa.X, b.Casa.Y, R(b.X), R(b.Y), R(b.Z), b.Dir, b.Base, b.De is not null || b.Caminho.Count > 0 ? 1 : 0,
                b.Danca, b.Gesto, b.Aceno > 0 ? 1 : 0, b.NoChao ? 1 : 0, b.Dormindo ? 1 : 0, b.Item, b.Bebendo > 0 ? 1 : 0 }).ToList(),
        };
        var visuais = new Dictionary<string, object>();
        foreach (var m in sala.Moveis) if (m.Classe.Split('*')[0] is var c && !desenhosNoWired.Contains(c) && motor.Pronto(c) is Mobi v) { visuais[c] = new object[] { v.Direcoes, v.Estados }; desenhosNoWired.Add(c); }
        if (visuais.Count > 0) r["visuais"] = visuais;
        if (!mudancas) return r;
        var moveis = new List<object>(); var vivos = new HashSet<string>();
        foreach (var m in sala.Moveis)
        {
            vivos.Add(m.Id); bool novo = !moveisNoWired.TryGetValue(m.Id, out var antes);
            if (!novo && antes == Situacao(m)) continue;
            if (novo && m.Cru is JsonElement cru) moveis.Add(cru);
            var resumo = Resumo(m); if (!novo && antes.Estado == m.Estado) resumo.Remove("estado");
            moveis.Add(resumo); moveisNoWired[m.Id] = Situacao(m);
        }
        var sairam = moveisNoWired.Keys.Where(id => !vivos.Contains(id)).ToList();
        foreach (var id in sairam) moveisNoWired.Remove(id);
        if (moveis.Count > 0) r["moveis"] = moveis;
        if (sairam.Count > 0) r["sairam"] = sairam;
        return r;
    }

    /// <summary>Conta ao WIRED o que a pessoa fez. Falso se ele não está ligado neste quarto.</summary>
    bool MandarAoWired(string t, Dictionary<string, object?>? mais = null)
    {
        if (!noWired || wired is null || motor.Sala is null) return false;
        var m = Retrato(t);
        foreach (var (k, v) in mais ?? []) m[k] = v;
        wired.Mandar(m);
        return true;
    }

    void PulsoDoWired(double agora)
    {
        if (!noWired || agora - pulsoAnterior < .05) return;
        pulsoAnterior = agora;
        var m = Retrato("retrato"); string texto = JsonSerializer.Serialize(m);
        if (texto == retratoAnterior) return;
        retratoAnterior = texto; wired!.Mandar(m);
    }

    void ReformarNoWired(JsonElement cru, Sala nova)
    {
        moveisNoWired.Clear(); foreach (var m in nova.Moveis) moveisNoWired[m.Id] = Situacao(m);
        MandarAoWired("reformar", new() { ["sala"] = cru });
    }

    /// <summary>O WIRED ouve a fala antes dos outros e pode escondê-la.</summary>
    async Task<bool> WiredOculta(string fala)
    {
        int r = ++pedidosDeFala; var resposta = falasNoWired[r] = new(TaskCreationOptions.RunContinuationsAsynchronously);
        if (!MandarAoWired("fala", new() { ["r"] = r, ["fala"] = fala })) { falasNoWired.Remove(r); return false; }
        await Task.WhenAny(resposta.Task, Task.Delay(1000));
        falasNoWired.Remove(r);
        return resposta.Task.IsCompletedSuccessfully && resposta.Task.Result;
    }

    // ---------- O que o Node manda

    void DoNode(JsonElement m)
    {
        string t = m.Texto("t") ?? "";
        if (SempreValem.Contains(t)) { _ = Servir(t, m); return; }
        if (!noWired || motor.Sala is not Sala sala || m.Int("vez") != vezWired) return;
        ultimaOrdem = m.Int("n");
        var b = DoWired(m.Texto("id"));
        switch (t)
        {
            case "moveis": MoverPeloWired(sala, m); break;
            case "deslizar":
                var de = m.Lista("de").Select(v => v.GetDouble()).ToArray(); object? quem = (object?)b ?? sala.Moveis.FirstOrDefault(x => x.Id == m.Texto("id"));
                if (quem is not null && de.Length == 3) motor.Deslizar(quem, (de[0], de[1], de[2]), m.Num("ms") ?? 0, m.Num("curva") ?? 0);
                break;
            case "assentar": motor.Assentar(); break;
            case "andar": if (b is not null && motor.Andar(b, m.Int("x"), m.Int("y")) && b == eu) rede.EnviarBoneco(eu, (m.Int("x"), m.Int("y"))); break;
            case "levar": if (b is not null) { motor.Levar(b, m.Int("x"), m.Int("y"), m.Num("ms") ?? 0, m.Num("curva") ?? 0); if (b == eu) rede.EnviarBoneco(eu); } break;
            case "parar": if (b is not null) b.Caminho = []; break;
            case "jeito":
                if (b is null) break;
                b.Dir = m.Int("dir", b.Dir); b.Figura = m.Texto("figura") ?? b.Figura; if (m.Int("item") is int item && item != b.Item) { b.Item = item; b.Bebendo = item > 0 ? 1.6 : 0; } b.Alfa = (uint)((m.Num("alfa") ?? 1) * 255);
                if (b == eu) rede.EnviarBoneco(eu);
                break;
            case "nasce":
                if (b is null) motor.Chegar(new($"[{(m.Int("pet") != 0 ? "PET" : "BOT")}] {m.Texto("nome")}", m.Texto("figura") ?? VisualPadrao, (m.Int("x"), m.Int("y")), m.Int("dir")) { Sessao = m.Texto("id") });
                break;
            case "mascote": if (b is not null) b.Retrato = Tinta.Retratar(m.Campo("c")!.Value, 64, 64); break;
            case "selecionar": Selecionar(sala.Moveis.FirstOrDefault(x => x.Id == m.Texto("id"))); break;
            case "centralizar": motor.Centralizar(eu); break;
            case "enquadrar":
                var (mx, my) = Motor.NoMundo(eu.X, eu.Y, eu.Z); var (px, py) = motor.ParaTela(mx, my);
                if (px < 40 || py < 100 || px > motor.Largura - 40 || py > motor.Altura - 20) (motor.CamX, motor.CamY) = (mx, my);
                break;
            case "camera": (motor.CamX, motor.CamY, motor.Zoom) = (m.Num("x") ?? motor.CamX, m.Num("y") ?? motor.CamY, Math.Clamp(m.Num("zoom") ?? 1, .25, 6)); break;
            case "tremor": motor.Tremor = (m.Num("x") ?? 0, m.Num("y") ?? 0); break;
            case "brilho": _ = Brilhar(m); break;
            case "desenho": TintaWired.Mostrar(m.Campo("c")!.Value); break;
            case "modo": Modos(sala, m); break;
            case "painel": JanelaDoWired(m.Texto("id")!, m.Campo("a")); break;
            case "avisar": Avisar(m.Texto("texto") ?? ""); break;
            case "balao": BalaoLocal("WIRED", m.Texto("texto") ?? "", null, "wired"); break;
            case "fecharPaineis": Alternar(null); break;
            case "falou": if (falasNoWired.TryGetValue(m.Int("r"), out var f)) f.TrySetResult(m.Int("ocultar") != 0); break;
            case "usou": if (sala.Moveis.FirstOrDefault(x => x.Id == m.Texto("id")) is Movel u) ContarUso(u); break;
            case "entrar": if (quartos.FirstOrDefault(q => q.Id == m.Texto("sala")) is Quarto destino) _ = EntrarNoQuarto(destino); else Avisar("Esta sala não está na sua lista de quartos."); break;
            case "som": Tocar(m.Lista("notas")); break;
        }
    }

    async Task Servir(string t, JsonElement m)
    {
        switch (t)
        {
            case "salvar":
                // Em ordem, uma por vez: a mais nova não pode ser coberta pela anterior. No quarto dos outros nada é gravado.
                if (!quartos.Any(q => q.Id == m.Texto("sala") && q.Meu)) return;
                var antes = gravacaoWired; gravacaoWired = Gravar(); await gravacaoWired;
                async Task Gravar()
                {
                    await antes;
                    var (codigo, _) = await rede.Pedir("/salas", new { acao = "wired", sala = m.Texto("sala"), moveis = m.Campo("moveis"), dados = m.Campo("dados") });
                    if (codigo != 200) wired?.Mandar(new { t = "naoSalvou", n = 0 });
                }
                return;
            case "perfil":
                // Se o Node abrir de novo, começa do que já mudou, e não do que valia no login.
                foreach (var p in m.Campo("perfil")!.Value.EnumerateObject()) perfilNovo[p.Name] = p.Value;
                await rede.Pedir("/conta", new { acao = "salvar", estado = m.Campo("perfil") });
                return;
            case "premiar":
                var (feito, r) = await rede.Pedir("/economia", new { acao = "premio", classe = m.Texto("classe") });
                if (feito == 200) { LerInventario(r); Avisar($"Você ganhou {catalogo.Ver(m.Texto("classe") ?? "")?.Nome}! Está no inventário."); } else Avisar("O prêmio não foi entregue. Tente de novo.");
                return;
            case "rede": if (rede.Chave is not null) await rede.Pedir("/presenca", new { chave = rede.Chave, tipo = "wired", evento = m.Campo("evento"), salaDestino = m.Texto("para") }); return;
            case "pedir":
                // A sessão fica aqui: o Node só alcança as variáveis do WIRED e os eventos.
                string url = m.Texto("url") ?? ""; if (!Regex.IsMatch(url, @"^/(wired-var|eventos)(\?|$)")) return;
                var (status, corpo) = await rede.Pedir(url, m.Campo("corpo") is JsonElement c ? c : null);
                wired?.Mandar(new { t = "resposta", n = 0, r = m.Int("r"), status, corpo = corpo.ValueKind == JsonValueKind.Undefined ? null : (object)corpo });
                return;
        }
    }

    void MoverPeloWired(Sala sala, JsonElement m)
    {
        foreach (var e in m.Lista("lista"))
        {
            string id = e.Texto("id") ?? ""; var x = sala.Moveis.FirstOrDefault(o => o.Id == id);
            if (x is null)
            {
                if (e.Texto("classe") is not string classe || catalogo.Ver(classe) is null) continue;
                sala.Moveis.Add(x = new() { Id = id, Classe = classe });
            }
            x.X = e.Int("x", x.X); x.Y = e.Int("y", x.Y); x.Z = e.Num("z") ?? x.Z; x.Dir = e.Int("dir", x.Dir); x.Estado = e.Int("estado", x.Estado);
            if (e.Int("desde") != 0) x.Desde = motor.Tempo;
            var a = e.Lista("a").ToArray();
            if (a.Length == 5)
            {
                x.Alfa = (uint)Math.Clamp(a[0].GetDouble() * 255, 0, 255); x.Atravessa = a[1].ValueKind == JsonValueKind.True; x.SemSelecao = a[4].ValueKind == JsonValueKind.True;
                x.Tinta = a[2].ValueKind == JsonValueKind.String && Tinta.Cor(a[2].GetString()!) is var c ? (uint)(c.R << 16 | c.G << 8 | c.B) : null; x.Forca = a[3].GetDouble();
            }
            moveisNoWired[id] = Situacao(x);
        }
        foreach (var id in m.Lista("saiu").Select(v => v.GetString()!))
        {
            sala.Moveis.RemoveAll(o => o.Id == id); moveisNoWired.Remove(id);
            if (motor.Selecionado?.Id == id) Selecionar(null);
        }
        sala.Mudou();
    }

    void Modos(Sala sala, JsonElement m)
    {
        var ids = m.Lista("marcados").Select(v => v.GetString()).ToHashSet();
        motor.Marcados = m.Campo("marcados") is { ValueKind: JsonValueKind.Array } ? [.. sala.Moveis.Where(x => ids.Contains(x.Id))] : null;
        motor.Area = [.. m.Lista("area").Select(c => (c[0].GetInt32(), c[1].GetInt32()))];
        marcaCasas = m.Int("casas") != 0; cameraTravada = m.Int("travada") != 0; presoPeloWired = m.Int("preso") != 0;
        menuDoBoneco = [.. m.Lista("menuBoneco").Select(v => v.GetString()!)];
        MenuWired.Children.Clear(); int n = 0;
        foreach (var rotulo in m.Lista("menuMovel").Select(v => v.GetString()!))
        {
            int k = n++; var b = new Button { Content = rotulo, Background = new SolidColorBrush(Tinta.Cor("#fff3cf")), Margin = new(0, 6, 6, 0) };
            b.Click += (_, _) => MandarAoWired("menu", new() { ["onde"] = "mobi", ["k"] = k, ["id"] = motor.Selecionado?.Id }); MenuWired.Children.Add(b);
        }
        // shortcut: o filtro do cinema pega a cena, não as etiquetas desenhadas por cima dela; juntar as duas se alguém notar.
        var f = Regex.Match(m.Texto("filtro") ?? "", @"^(\w+)\(([\d.]+)"); double v = f.Success ? double.Parse(f.Groups[2].Value, CultureInfo.InvariantCulture) : 0, s = 1 - v;
        filtroCinema = f.Groups[1].Value switch
        {
            "grayscale" => ([.2126 + .7874 * s, .7152 - .7152 * s, .0722 - .0722 * s, .2126 - .2126 * s, .7152 + .2848 * s, .0722 - .0722 * s, .2126 - .2126 * s, .7152 - .7152 * s, .0722 + .9278 * s], 0),
            "sepia" => ([.393 + .607 * s, .769 - .769 * s, .189 - .189 * s, .349 - .349 * s, .686 + .314 * s, .168 - .168 * s, .272 - .272 * s, .534 - .534 * s, .131 + .869 * s], 0),
            "invert" => ([1 - 2 * v, 0, 0, 0, 1 - 2 * v, 0, 0, 0, 1 - 2 * v], 255 * v),
            _ => null,
        };
        // O raio do WPF é cerca de três vezes o desvio que o CSS pede.
        Cena.Effect = f.Groups[1].Value == "blur" && v > 0 ? new BlurEffect { Radius = v * 3 } : null;
    }

    void FiltrarCinema(Imagem cena) { if (filtroCinema is var (mistura, mais)) cena.Filtrar(mistura, mais); }

    async Task Brilhar(JsonElement m)
    {
        if (motor.Efeitos.Count == 0)
            try
            {
                foreach (var e in (await rede.Dados("efeitos")).EnumerateObject())
                    motor.Efeitos[e.Name] = [.. e.Value.EnumerateArray().Select(q => (Imagem.DeRgba(Convert.FromBase64String(q.Texto("rgba")!), q.Int("w"), q.Int("h")), q.Int("x"), q.Int("y")))];
            }
            catch (Exception e) when (e is System.Net.Http.HttpRequestException or JsonException or FormatException) { return; }   // sem os efeitos, o teleporte funciona sem o brilho
        eu.Brilho = (m.Texto("nome") ?? "", motor.Tempo, motor.Tempo + (m.Num("dura") ?? 1));
    }

    // ---------- Janelas

    void Avancar(string conquista) => MandarAoWired("avancar", new() { ["chave"] = conquista });

    void FecharJanelaWired()
    {
        foreach (var id in new[] { "wired", "wired-ui", "jogos" }) if (janelasWired.TryGetValue(id, out var j) && j.Fechar > 0) MandarAoWired("tela", new() { ["i"] = j.Fechar, ["ev"] = "clique" });
    }

    void JanelaDoWired(string id, JsonElement? arvore)
    {
        if (arvore is not JsonElement a)
        {
            if (janelasWired.Remove(id, out var velha)) JanelasWired.Children.Remove(velha.Moldura);
            return;
        }
        bool nova = !janelasWired.TryGetValue(id, out var j);
        if (nova)
        {
            var painel = new PainelWired((i, ev, v) => MandarAoWired("tela", new() { ["i"] = i, ["ev"] = ev, ["v"] = v }), IconeWired);
            var m = new Border { Cursor = System.Windows.Input.Cursors.Arrow, Margin = new(12), MaxHeight = Math.Max(120, Palco.ActualHeight - 90), HorizontalAlignment = HorizontalAlignment.Center };
            if (id != "wired-pular-cena") { m.Style = (Style)FindResource("Painel"); }
            (m.HorizontalAlignment, m.VerticalAlignment, m.Width) = id switch
            {
                "wired" => (HorizontalAlignment.Left, VerticalAlignment.Top, 300.0), "wired-ui" => (HorizontalAlignment.Center, VerticalAlignment.Center, 360), "jogos" => (HorizontalAlignment.Left, VerticalAlignment.Top, 400),
                "wired-boss" => (HorizontalAlignment.Center, VerticalAlignment.Top, 360), "wired-placar" => (HorizontalAlignment.Right, VerticalAlignment.Top, 210),
                "wired-pular-cena" => (HorizontalAlignment.Right, VerticalAlignment.Bottom, double.NaN), _ => (HorizontalAlignment.Center, VerticalAlignment.Bottom, 560),
            };
            if (id is "wired" or "jogos") m.Margin = new(12, 64, 12, 12);
            m.IsHitTestVisible = id is not ("wired-boss" or "wired-placar");
            if (id is "wired-boss" or "wired-fala-cine") { m.Background = new SolidColorBrush(Tinta.Cor("#14232ae8")); TextBlock.SetForeground(m, Brushes.White); }
            j = janelasWired[id] = (m, painel, 0); JanelasWired.Children.Add(m);
        }
        if (id == "wired-fala-cine") j.Moldura.VerticalAlignment = a.Texto("className") == "topo" ? VerticalAlignment.Top : VerticalAlignment.Bottom;
        if (id == "wired-ui") j.Moldura.BorderBrush = a.Texto("className")?.Contains("aviso") == true ? Brushes.Firebrick : (Brush)FindResource("Linha");
        if (!j.Painel.Atualizar(a)) return;
        var fechar = a.Lista("f").FirstOrDefault(f => f.Texto("t") == "header").Lista("f").LastOrDefault();
        janelasWired[id] = j with { Fechar = fechar.Int("i") };
        // O corpo rola; o título com o botão de fechar fica à vista.
        if (j.Painel.Conteudo is StackPanel { Children: [DockPanel titulo, ..] } tudo && a.Lista("f").First().Texto("t") == "header")
        {
            tudo.Children.Remove(titulo); var d = new DockPanel(); DockPanel.SetDock(titulo, Dock.Top); d.Children.Add(titulo);
            d.Children.Add(new ScrollViewer { VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Content = tudo }); tudo.Margin = new(0, 0, 6, 0);
            j.Moldura.Child = d;
        }
        else j.Moldura.Child = j.Painel.Conteudo;
        if (id is "wired" or "wired-ui" or "jogos") Dispatcher.BeginInvoke(j.Painel.Focar, System.Windows.Threading.DispatcherPriority.Loaded);
    }

    Image IconeWired(string classe)
    {
        var i = new Image { Width = 40, Height = 40, Stretch = Stretch.Uniform, StretchDirection = StretchDirection.DownOnly }; RenderOptions.SetBitmapScalingMode(i, BitmapScalingMode.NearestNeighbor);
        if (catalogo.Ver(classe) is not Mobilia info) return i;
        var item = new Item(info, 0, false); i.SetBinding(Image.SourceProperty, new System.Windows.Data.Binding(nameof(Item.Icone)) { Source = item }); _ = PorIcone(item);
        return i;
    }

    // ---------- Som: as notas viram um WAV pequeno

    // shortcut: um som corta o anterior, porque o SoundPlayer toca um por vez; trocar por MediaPlayer se fizer falta.
    void Tocar(IEnumerable<JsonElement> notas)
    {
        var wav = Onda(notas); somWired?.Dispose();
        somWired = new(new MemoryStream(wav)); somWired.Play();
    }

    internal static byte[] Onda(IEnumerable<JsonElement> notas)
    {
        const int Taxa = 22050; var l = notas.Select(n => (Tipo: n.Texto("tipo"), De: n.Num("de") ?? 440, Ate: n.Num("ate") ?? 440, Inicio: Math.Max(0, n.Num("inicio") ?? 0), Dura: Math.Clamp(n.Num("dura") ?? .1, .01, 10), Vol: n.Num("vol") ?? 0)).ToList();
        var s = new double[(int)(Taxa * Math.Min(30, l.Select(n => n.Inicio + n.Dura).DefaultIfEmpty(0).Max())) + 1];
        foreach (var n in l)
        {
            double fase = 0; int inicio = (int)(n.Inicio * Taxa), quantos = (int)(n.Dura * Taxa);
            for (int i = 0; i < quantos && inicio + i < s.Length; i++)
            {
                double t = (double)i / quantos, f = fase % 1; fase += n.De * Math.Pow(n.Ate / n.De, t) / Taxa;
                double onda = n.Tipo switch { "square" => f < .5 ? 1 : -1, "sawtooth" => 2 * f - 1, "triangle" => 1 - 4 * Math.Abs(f - .5), _ => Math.Sin(2 * Math.PI * f) };
                if (n.Vol > 0) s[inicio + i] += onda * n.Vol * Math.Pow(.0001 / n.Vol, t);
            }
        }
        var m = new MemoryStream(); using var w = new BinaryWriter(m);
        w.Write("RIFF"u8); w.Write(36 + s.Length * 2); w.Write("WAVEfmt "u8); w.Write(16); w.Write((short)1); w.Write((short)1); w.Write(Taxa); w.Write(Taxa * 2); w.Write((short)2); w.Write((short)16);
        w.Write("data"u8); w.Write(s.Length * 2); foreach (var v in s) w.Write((short)(Math.Clamp(v, -1, 1) * 32767));
        w.Flush(); return m.ToArray();
    }
}
