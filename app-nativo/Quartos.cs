using System.Text.Json;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Threading;

namespace HotelAurora;

sealed record Quarto(string Id, string Nome, string Dono, JsonElement? Publica)
{
    public bool Meu => Dono == "Seu quarto";
    public string Desc { get; init; } = "";
    public string Categoria { get; init; } = "";
    public string Etiquetas { get; init; } = "";
    public string Acesso { get; init; } = "aberta";
    public int Pessoas { get; init; }
    public int Max { get; init; } = 50;
    public bool Favorito { get; init; }
    public ImageSource? Desenho { get; init; }

    // O que a lista mostra.
    public string Linha => Categoria.Length > 0 ? $"{Dono} · {Categoria}" : Dono;
    public string Gente => $"{Pessoas}/{Max}";
    public string CorGente => Pessoas >= Max * .92 ? "#b3261e" : Pessoas >= Max * .5 ? "#8a5a00" : Pessoas > 0 ? "#2c6e2f" : "#56666c";
    public string? Dica => string.Join("\n", new[] { Desc, Etiquetas }.Where(t => t.Length > 0)) is { Length: > 0 } d ? d : null;
    public Geometry? Tranca => Acesso switch { "senha" => Icone("Cadeado"), "campainha" => Icone("Sino"), "invisivel" => Icone("Olho"), _ => null };
    public string? ComoEntra => Acesso switch { "senha" => "Pede senha", "campainha" => "Toque a campainha", "invisivel" => "Invisível para visitantes", _ => null };
    public string NomeEstrela => Favorito ? $"Tirar {Nome} dos favoritos" : $"Pôr {Nome} nos favoritos";
    public string NomeEngrenagem => $"Configurar {Nome}";
    static Geometry Icone(string nome) => (Geometry)Application.Current.FindResource("Ico" + nome);
    public override string ToString() => $"{Nome}, {Linha}, {Pessoas} de {Max} pessoas" + (ComoEntra is string c ? $", {c}" : "");
}

// Navegador de quartos: abas, busca, lotação e favoritos.
public partial class Janela
{
    string? minhaConta;
    HashSet<string> favoritas = [];
    readonly Dictionary<string, ImageSource> miniaturas = [];
    readonly DispatcherTimer relogioQuartos = new() { Interval = TimeSpan.FromSeconds(10) };

    void LigarQuartos()
    {
        AbrirQuartos.Click += async (_, _) => { Alternar(Quartos); if (Quartos.IsVisible) { Busca.Focus(); await ListarQuartos(); } };
        CriarQuarto.Click += async (_, _) => await AbrirEditorQuarto(null);
        var engrenagem = Icone.Novo("Engrenagem", 19, new SolidColorBrush(Color.FromRgb(0xcf, 0xe0, 0xe3)));
        engrenagem.StrokeThickness = 1.3;
        ConfigurarSala.Content = engrenagem;
        AutomationProperties.SetName(ConfigurarSala, "Configurar este quarto");
        ConfigurarSala.Click += async (_, _) => { if (motor.Sala is Sala s) await AbrirEditorQuarto(s.Id); };
        AbasQuartos.SelectedIndex = 0;
        AbasQuartos.SelectionChanged += (_, _) => Filtrar();
        Busca.TextChanged += (_, _) => Filtrar();
        // Só o clique numa linha abre: a barra de rolagem também fica dentro da lista.
        ListaQuartos.MouseLeftButtonUp += async (_, e) => { if (ItemsControl.ContainerFromElement(ListaQuartos, (DependencyObject)e.OriginalSource) is ListBoxItem) await AbrirEscolhido(); };
        ListaQuartos.KeyDown += async (_, e) => { if (e.Key == Key.Enter && e.OriginalSource is ListBoxItem) await AbrirEscolhido(); };
        // Com o mouse na lista ela não muda de ordem, para o clique não cair em outro quarto.
        relogioQuartos.Tick += async (_, _) => { if (Quartos.IsVisible && !ListaQuartos.IsMouseOver) await ListarQuartos(); };
        relogioQuartos.Start();
    }

    async Task ListarQuartos()
    {
        var (codigo, r) = await rede.Pedir("/salas");
        if (codigo != 200 && quartos.Count > 0) return;   // sem conexão, vale a lista que já está na tela
        var gente = r.Campo("lotacao");
        var salas = r.Lista("salas").Where(s => s.Texto("id") is not null).Select(s => new Quarto(s.Texto("id")!, s.Texto("nome") ?? "Quarto", s.Texto("donoId") == minhaConta ? "Seu quarto" : $"de {s.Texto("donoNome")}", null)
        {
            Desc = s.Texto("desc") ?? "", Categoria = s.Texto("categoria") ?? "", Etiquetas = string.Join(" ", s.Lista("etiquetas").Select(e => "#" + e)), Acesso = s.Texto("acesso") ?? "aberta",
            Pessoas = s.Int("lotacao"), Max = s.Int("maxPessoas", 50), Favorito = favoritas.Contains(s.Texto("id")!), Desenho = Miniatura(s.Campo("planta"), s.Campo("piso")?.Texto("cor")),
        });
        quartos = [.. salas.OrderBy(q => !q.Meu), .. publicas.Select(p => new Quarto(p.Texto("id")!, p.Texto("nome")!, "Espaço público", p)
        {
            Desc = p.Texto("desc") ?? "", Categoria = p.Texto("categoria") ?? "", Pessoas = gente?.Int(p.Texto("id")!) ?? 0, Max = p.Int("maxPessoas", 50),
            Favorito = favoritas.Contains(p.Texto("id")!), Desenho = Miniatura(p.Campo("planta"), p.Texto("piso")),
        })];
        Filtrar();
    }

    void Filtrar()
    {
        var termos = Simples(Busca.Text).Split(' ', StringSplitOptions.RemoveEmptyEntries); string aba = (AbasQuartos.SelectedItem as ListBoxItem)?.Content as string ?? "Todos";
        string? antes = (ListaQuartos.SelectedItem as Quarto)?.Id;
        var lista = quartos.Where(q => aba switch { "Meus" => q.Meu, "Favoritos" => q.Favorito, "Públicos" => q.Publica is not null, _ => true })
            .Where(q => { string tudo = Simples($"{q.Nome} {q.Dono} {q.Categoria} {q.Desc} {q.Etiquetas}"); return termos.All(tudo.Contains); })
            .OrderByDescending(q => q.Pessoas).ToList();
        // Trocar a lista inteira levaria a rolagem de volta ao topo.
        if (ListaQuartos.ItemsSource is not List<Quarto> atual || !atual.SequenceEqual(lista))
        {
            var rolagem = VisualTreeHelper.GetChildrenCount(ListaQuartos) > 0 ? AcharRolagem(ListaQuartos) : null; double onde = rolagem?.VerticalOffset ?? 0;
            ListaQuartos.ItemsSource = lista;
            ListaQuartos.SelectedItem = lista.FirstOrDefault(q => q.Id == antes);
            rolagem?.ScrollToVerticalOffset(onde);
        }
        SemQuartos.Visibility = lista.Count == 0 ? Visibility.Visible : Visibility.Collapsed;
        SemQuartos.Text = termos.Length > 0 ? "Nenhum quarto encontrado." : aba switch { "Meus" => "Você ainda não tem quarto. Crie o primeiro.", "Favoritos" => "Clique na estrela de um quarto para guardá-lo aqui.", _ => "Nenhum quarto." };
    }

    static ScrollViewer? AcharRolagem(DependencyObject o)
    {
        if (o is ScrollViewer s) return s;
        for (int i = 0; i < VisualTreeHelper.GetChildrenCount(o); i++) if (AcharRolagem(VisualTreeHelper.GetChild(o, i)) is ScrollViewer achada) return achada;
        return null;
    }

    async Task AbrirEscolhido()
    {
        if (ListaQuartos.SelectedItem is not Quarto q) return;
        Quartos.Visibility = Visibility.Collapsed;
        await EntrarNoQuarto(q);
    }

    async void FavoritarDaLista(object botao, RoutedEventArgs e)
    {
        if (((FrameworkElement)botao).DataContext is not Quarto q) return;
        if (!favoritas.Remove(q.Id)) favoritas.Add(q.Id);
        quartos = [.. quartos.Select(o => o.Id == q.Id ? o with { Favorito = !q.Favorito } : o)]; Filtrar();
        var (codigo, _) = await rede.Pedir("/conta", new { acao = "salvar", estado = new { favoritas } });
        if (codigo != 200) Avisar("O favorito não foi salvo no hotel.");
    }

    async void ConfigurarDaLista(object botao, RoutedEventArgs e) { if (((FrameworkElement)botao).DataContext is Quarto q) await AbrirEditorQuarto(q.Id); }

    // Desenho pequeno da planta, na cor do piso.
    ImageSource? Miniatura(JsonElement? planta, string? cor)
    {
        if (planta is not JsonElement p) return null;
        string chave = $"{p}|{cor}";
        if (miniaturas.TryGetValue(chave, out var pronta)) return pronta;
        var desenho = p.ValueKind == JsonValueKind.String ? plantas.GetValueOrDefault(p.GetString()!) : Planta.De(p);
        return desenho is null || desenho.Mapa.Length == 0 ? null : miniaturas[chave] = Miniatura(desenho.Mapa, cor);
    }

    static ImageSource Miniatura(string[] mapa, string? cor)
    {
        const double L = 4;
        Geometry Casas(double desce)
        {
            var g = new StreamGeometry { FillRule = FillRule.Nonzero };
            using (var c = g.Open())
                for (int y = 0; y < mapa.Length; y++) for (int x = 0; x < mapa[y].Length; x++)
                {
                    if (mapa[y][x] == 'x') continue;
                    double cx = (x - y) * L, cy = (x + y) * L / 2 - Desenho.Alturas.IndexOf(mapa[y][x]) * L + desce;
                    c.BeginFigure(new(cx - L, cy), true, true); c.PolyLineTo([new(cx, cy - L / 2), new(cx + L, cy), new(cx, cy + L / 2)], true, false);
                }
            return g;
        }
        var tinta = (SolidColorBrush)CorHex(cor is { Length: 7 } ? cor : "#989865");
        var grupo = new DrawingGroup { Children = { new GeometryDrawing(new SolidColorBrush(Color.Multiply(tinta.Color, .6f) with { A = 255 }), null, Casas(3)), new GeometryDrawing(tinta, new Pen(new SolidColorBrush(Color.FromArgb(50, 0, 0, 0)), .5), Casas(0)) } };
        var imagem = new DrawingImage(grupo); imagem.Freeze();
        return imagem;
    }

    // ---------- Moderação do seu quarto

    async Task<bool> Moderar(string acao, string sala, string nome, int minutos, string feito)
    {
        var (codigo, r) = await rede.Pedir("/moderacao", new { acao, sala, alvo = nome, minutos });
        Avisar(codigo == 204 ? feito : r.Texto("erro") ?? "O hotel não respondeu. Tente de novo.");
        return codigo == 204;
    }

    void AcoesDeModerador(string nome)
    {
        string sala = motor.Sala!.Id;
        LinhaBalao("Expulsar", () => _ = Moderar("expulsar", sala, nome, 0, $"{nome} foi expulso."));
        foreach (int min in new[] { 5, 30 }) LinhaBalao($"Silenciar {min} min", () => _ = Moderar("silenciar", sala, nome, min, $"{nome} foi silenciado por {min} minutos."));
        LinhaBalao("Banir", () => { if (Confirmar("Banir", $"Banir {nome} deste quarto? Dá para desfazer em Configurar, na aba Moderação.")) _ = Moderar("banir", sala, nome, 0, $"{nome} foi banido."); });
        LinhaBalao("Voltar", () => AbrirPagina(""), fecha: false, icone: "Esquerda");
    }
}
