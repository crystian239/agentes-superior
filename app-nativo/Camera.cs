using System.IO;
using System.Text.Json;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace HotelAurora;

// Câmera do hotel, como a do site (docs/hotel/camera.js): o álbum é o mesmo campo "fotos" da conta.
partial class Janela
{
    static readonly (string Id, string Nome)[] FiltrosFoto = [("normal", "Normal"), ("sepia", "Sépia"), ("pb", "Preto e branco"), ("vintage", "Vintage"), ("quente", "Quente"), ("noturno", "Noturno")];
    Window? janelaCamera;

    /// <summary>As mesmas contas dos filtros CSS do site, na mesma ordem.</summary>
    internal static void FiltrarFoto(Imagem img, string filtro)
    {
        void Brilho(double b) => img.Filtrar([b, 0, 0, 0, b, 0, 0, 0, b], 0);
        void Contraste(double c) => img.Filtrar([c, 0, 0, 0, c, 0, 0, 0, c], 127.5 * (1 - c));
        void Saturar(double s) => img.Filtrar([.213 + .787 * s, .715 - .715 * s, .072 - .072 * s, .213 - .213 * s, .715 + .285 * s, .072 - .072 * s, .213 - .213 * s, .715 - .715 * s, .072 + .928 * s], 0);
        void Sepia(double a)
        {
            double r = 1 - a;
            img.Filtrar([.393 + .607 * r, .769 - .769 * r, .189 - .189 * r, .349 - .349 * r, .686 + .314 * r, .168 - .168 * r, .272 - .272 * r, .534 - .534 * r, .131 + .869 * r], 0);
        }
        void Girar(double graus)
        {
            double c = Math.Cos(graus * Math.PI / 180), s = Math.Sin(graus * Math.PI / 180);
            img.Filtrar([.213 + .787 * c - .213 * s, .715 - .715 * c - .715 * s, .072 - .072 * c + .928 * s,
                .213 - .213 * c + .143 * s, .715 + .285 * c + .140 * s, .072 - .072 * c - .283 * s,
                .213 - .213 * c - .787 * s, .715 - .715 * c + .715 * s, .072 + .928 * c + .072 * s], 0);
        }
        switch (filtro)
        {
            case "sepia": Sepia(.85); Contraste(1.05); break;
            case "pb": Saturar(0); Contraste(1.15); break;
            case "vintage": Sepia(.45); Contraste(1.2); Saturar(.8); break;
            case "quente": Saturar(1.35); Brilho(1.06); break;
            case "noturno": Brilho(.75); Contraste(1.2); Girar(190); Saturar(.85); break;
        }
    }

    static Imagem Redimensionar(BitmapSource fonte, int w, int h)
    {
        var menor = new FormatConvertedBitmap(new TransformedBitmap(fonte, new ScaleTransform(w / (double)fonte.PixelWidth, h / (double)fonte.PixelHeight)), PixelFormats.Pbgra32, null, 0);
        var img = new Imagem(w, h);
        menor.CopyPixels(new Int32Rect(0, 0, Math.Min(w, menor.PixelWidth), Math.Min(h, menor.PixelHeight)), img.P, w * 4, 0);
        return img;
    }

    // Só a cena (móveis e bonecos) como está na tela, cortada em 3 por 2.
    Imagem? CapturarCena()
    {
        if (mapa is null || motor.Sala is null) return null;
        int w = Math.Max(1, (int)Math.Min(mapa.PixelWidth, mapa.PixelHeight * 1.5)), h = Math.Max(1, (int)(w / 1.5));
        return Redimensionar(new CroppedBitmap(mapa, new Int32Rect((mapa.PixelWidth - w) / 2, (mapa.PixelHeight - h) / 2, w, h)), 480, 320);
    }

    Window JanelaSolta(string titulo, double largura, UIElement conteudo)
    {
        var janela = new Window
        {
            Owner = this, Title = titulo, Width = largura, SizeToContent = SizeToContent.Height, ResizeMode = ResizeMode.NoResize, MaxHeight = SystemParameters.WorkArea.Height,
            WindowStartupLocation = WindowStartupLocation.CenterOwner, Background = CorHex("#e9e6dc"), FontFamily = new FontFamily("Verdana"), FontSize = 12,
            Content = new ScrollViewer { VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Content = conteudo },
        };
        janela.PreviewKeyDown += (_, e) => { if (e.Key == Key.Escape) janela.Close(); };
        return janela;
    }

    static TextBlock LinhaDeEstado()
    {
        var t = new TextBlock { TextWrapping = TextWrapping.Wrap, Margin = new(0, 8, 0, 0), Foreground = CorHex("#56666c") };
        AutomationProperties.SetLiveSetting(t, AutomationLiveSetting.Polite);
        return t;
    }

    static T Nomeado<T>(T controle, string nome) where T : DependencyObject { AutomationProperties.SetName(controle, nome); return controle; }

    // Nulo quando o hotel não responde: sem ler o álbum antes, salvar apagaria as fotos que já estão lá.
    async Task<List<JsonElement>?> LerAlbum()
    {
        var (codigo, r) = await rede.Pedir("/conta");
        return codigo == 200 && r.Campo("estado") is JsonElement e ? [.. e.Lista("fotos")] : null;
    }

    async Task<bool> SalvarAlbum(IEnumerable<object> fotos) => (await rede.Pedir("/conta", new { acao = "salvar", estado = new { fotos } })).Codigo == 200;

    static BitmapSource? FotoDoAlbum(string? img)
    {
        if (img is null || img.IndexOf(";base64,", StringComparison.Ordinal) is not (> 0 and var i) || !img.StartsWith("data:image/", StringComparison.Ordinal)) return null;
        try { return BitmapFrame.Create(new MemoryStream(Convert.FromBase64String(img[(i + 8)..])), BitmapCreateOptions.None, BitmapCacheOption.OnLoad); }
        catch (Exception e) when (e is FormatException or NotSupportedException or FileFormatException) { return null; }
    }

    void AbrirCamera()
    {
        if (motor?.Sala is null) return;
        if (janelaCamera is not null) { janelaCamera.Activate(); return; }
        Imagem? capturada = null, pronta = null;
        var previa = Nomeado(new Image { Width = 480, Height = 320 }, "Prévia da foto");
        var filtro = Nomeado(new ComboBox { Width = 160, Margin = new(0, 0, 8, 0) }, "Filtro");
        foreach (var f in FiltrosFoto) filtro.Items.Add(f.Nome);
        filtro.SelectedIndex = 0;
        var legenda = Nomeado(new TextBox { MaxLength = 60, Width = 312 }, "Legenda da foto");
        legenda.ToolTip = "Legenda da foto";
        var atualizar = new Button { Content = "Atualizar", Margin = new(0, 0, 8, 0) };
        var tirar = new Button { Content = "Tirar foto", Background = CorHex("#b4e48b"), Margin = new(0, 0, 8, 0) };
        var salvar = new Button { Content = "Salvar PNG" };
        var estado = LinhaDeEstado();
        var album = new WrapPanel();

        void Mostrar()
        {
            if (capturada is null) return;
            pronta = new Imagem(capturada.W, capturada.H);
            capturada.P.CopyTo(pronta.P, 0);
            FiltrarFoto(pronta, FiltrosFoto[filtro.SelectedIndex].Id);
            previa.Source = pronta.ParaWpf();
        }
        void Capturar() { capturada = CapturarCena() ?? capturada; Mostrar(); }

        void DesenharAlbum(List<JsonElement> fotos)
        {
            album.Children.Clear();
            if (fotos.Count == 0) album.Children.Add(new TextBlock { Text = "Nenhuma foto no álbum ainda." });
            foreach (var f in fotos)
            {
                string nome = f.Texto("legenda") is { Length: > 0 } l ? l : "Foto do hotel";
                var excluir = Nomeado(new Button { Content = Icone.Novo("Fechar", 7), Padding = new(4), ToolTip = "Excluir foto" }, $"Excluir foto {nome}");
                excluir.Click += async (_, _) =>
                {
                    if (!Confirmar("Excluir foto", $"Excluir \"{nome}\" do álbum?")) return;
                    excluir.IsEnabled = false;
                    var atuais = await LerAlbum();
                    atuais?.RemoveAll(x => x.GetRawText() == f.GetRawText());
                    if (atuais is null || !await SalvarAlbum(atuais.Cast<object>())) { estado.Text = "Não consegui excluir a foto. Tente de novo."; excluir.IsEnabled = true; return; }
                    DesenharAlbum(atuais);
                };
                var rodape = new DockPanel { Children = { excluir, new TextBlock { Text = nome, TextTrimming = TextTrimming.CharacterEllipsis, VerticalAlignment = VerticalAlignment.Center } } };
                DockPanel.SetDock(excluir, Dock.Right);
                album.Children.Add(new StackPanel { Width = 150, Margin = new(0, 0, 8, 8), Children = { Nomeado(new Image { Source = FotoDoAlbum(f.Texto("img")), Width = 150, Height = 100 }, nome), rodape } });
            }
        }

        filtro.SelectionChanged += (_, _) => Mostrar();
        atualizar.Click += (_, _) => Capturar();
        tirar.Click += async (_, _) =>
        {
            if (pronta is null) Capturar();
            if (pronta is null) return;
            tirar.IsEnabled = false;
            Som.Tocar("foto");
            var jpeg = new JpegBitmapEncoder { QualityLevel = 68, Frames = { BitmapFrame.Create(Redimensionar(pronta.ParaWpf(), 320, 214).ParaWpf()) } };
            using var fluxo = new MemoryStream();
            jpeg.Save(fluxo);
            var nova = JsonSerializer.SerializeToElement(new { img = "data:image/jpeg;base64," + Convert.ToBase64String(fluxo.ToArray()), legenda = legenda.Text.Trim(), filtro = FiltrosFoto[filtro.SelectedIndex].Id, hora = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds() });
            var fotos = await LerAlbum();
            fotos?.Insert(0, nova);
            if (fotos?.Count > 12) fotos.RemoveRange(12, fotos.Count - 12);
            if (fotos is not null && await SalvarAlbum(fotos.Cast<object>())) { DesenharAlbum(fotos); Avancar("fotografo"); estado.Text = "Foto salva no álbum."; }
            else estado.Text = "Não consegui salvar a foto. Tente de novo.";
            tirar.IsEnabled = true;
        };
        salvar.Click += (_, _) =>
        {
            if (pronta is null || Dialogo.EscolherPasta(janelaCamera!, "Salvar PNG em qual pasta?") is not string pasta) return;
            string arquivo = Path.Combine(pasta, $"aurora-foto-{DateTime.Now:yyyyMMdd-HHmmss-fff}.png");
            try
            {
                var png = new PngBitmapEncoder { Frames = { BitmapFrame.Create(pronta.ParaWpf()) } };
                using var destino = new FileStream(arquivo, FileMode.CreateNew);
                png.Save(destino);
                estado.Text = $"Salva em {arquivo}";
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException) { estado.Text = "Não deu para salvar nessa pasta."; }
        };

        janelaCamera = JanelaSolta("Câmera", 530, new StackPanel
        {
            Margin = new(16),
            Children =
            {
                new Border { Background = Brushes.Black, Width = 480, Height = 320, Child = previa },
                new StackPanel { Orientation = Orientation.Horizontal, Margin = new(0, 8, 0, 8), Children = { filtro, legenda } },
                new StackPanel { Orientation = Orientation.Horizontal, Children = { atualizar, tirar, salvar } },
                estado,
                new TextBlock { Text = "Álbum", FontWeight = FontWeights.Bold, Margin = new(0, 8, 0, 6) },
                new ScrollViewer { MaxHeight = 240, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Content = album },
            },
        });
        janelaCamera.Closed += (_, _) => janelaCamera = null;
        Capturar();
        janelaCamera.Show();
        _ = Carregar();

        async Task Carregar()
        {
            if (await LerAlbum() is { } fotos) DesenharAlbum(fotos);
            else estado.Text = "Não consegui ler o álbum.";
        }
    }
}
