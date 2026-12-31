using System.ComponentModel;
using System.IO;
using System.Net.Http;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;

namespace HotelAurora;

sealed record Pagina(string Nome, string? Cat, string? Linha)
{
    public bool Tem(Mobilia m) => Cat is not null ? m.Cat == Cat : m.Linha == Linha;
    public override string ToString() => Nome;   // é o que o leitor de tela fala
}
sealed record Grupo(string Nome, List<Pagina> Paginas) { public override string ToString() => Nome; }

/// <summary>Um quadradinho da grade; o ícone chega depois.</summary>
sealed class Item(Mobilia info, int quantos, bool novo) : INotifyPropertyChanged
{
    ImageSource? icone;
    public Mobilia Info => info;
    public string Nome => quantos > 0 ? $"{info.Nome}, {quantos} no inventário" : info.Nome;
    public string Quantos => quantos > 0 ? $"{quantos}" : "";
    public FontWeight Peso => novo ? FontWeights.Black : FontWeights.Normal;
    public ImageSource? Icone { get => icone; set { icone = value; PropertyChanged?.Invoke(this, new(nameof(Icone))); } }
    public event PropertyChangedEventHandler? PropertyChanged;
    public override string ToString() => Nome;
}

// Catálogo, inventário e a mexida nos móveis. Quem cobra, entrega e guarda é o servidor: aqui fica só a cópia que ele devolve.
public partial class Janela
{
    const int PorVez = 150;
    readonly List<Grupo> indice = [];
    readonly Dictionary<string, ImageSource?> icones = [];
    List<(Mobilia Info, int N, bool Novo)> inventario = [];
    List<Mobilia> achados = [];
    bool noCatalogo = true, dono, ocupado;
    int exposicao;
    Item? Escolhido => Itens.SelectedItem as Item;

    void LigarLoja()
    {
        BotaoMercado.Click += (_, _) => AbrirMercado();
        AbrirCatalogo.Click += async (_, _) => await AbrirLoja(true);
        AbrirInventario.Click += async (_, _) => await AbrirLoja(false);
        // Janela baixa: as fichas de seção rolam em vez de empurrar as páginas para fora.
        Indice.SizeChanged += (_, e) => Grupos.MaxHeight = Math.Max(64, e.NewSize.Height * .4);
        Grupos.SelectionChanged += (_, _) => { Paginas.ItemsSource = (Grupos.SelectedItem as Grupo)?.Paginas; Paginas.SelectedIndex = 0; };
        Paginas.SelectionChanged += (_, _) => { if (Paginas.SelectedItem is null) return; if (BuscaMovel.Text != "") BuscaMovel.Clear(); else Listar(); };
        var espera = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(200) };
        espera.Tick += (_, _) => { espera.Stop(); Listar(); };
        BuscaMovel.TextChanged += (_, _) => { espera.Stop(); espera.Start(); };
        Itens.SelectionChanged += async (_, _) => await Expor();
        Itens.MouseDoubleClick += (_, _) => { if (!noCatalogo && Levar.IsEnabled) PegarDoInventario(); };
        Mais.Click += (_, _) => Mostrar(Itens.Items.Count);
        Levar.Click += async (_, _) => { if (noCatalogo) await Comprar(); else PegarDoInventario(); };
        Recolher.Click += async (_, _) => await RecolherTudo();
        FecharFicha.Content = Icone.Novo("Fechar", 7, Brushes.White);
        FecharFicha.Click += (_, _) => Selecionar(null);
        UsarMovel.Click += (_, _) =>{ if (motor.Selecionado is Movel m) Usar(m); };
        GirarMovel.Click += async (_, _) => await Girar();
        MoverMovel.Click += (_, _) => PegarDaSala();
        GuardarMovel.Click += async (_, _) => await Guardar();
        PreviewKeyDown += async (_, e) =>
        {
            if (motor?.Sala is null || sugestoesChat.IsOpen || Keyboard.FocusedElement is TextBox or PasswordBox or ListBoxItem && e.Key != Key.Escape) return;
            if (e.Key == Key.Escape) { FecharJanelaWired(); motor.Colocando = null; Selecionar(null); Alternar(null); }
            else if (Keyboard.Modifiers == ModifierKeys.None && !e.IsRepeat && motor.Marcados is null && !marcaCasas &&
                (motor.Colocando is not null ? e.Key == Key.R : motor.Selecionado != null && e.Key is Key.R or Key.M or Key.Delete))
            {
                e.Handled = true;
                await EditarMovel(e.Key);
            }
        };
    }

    // ---------- Loja: a mesma janela serve ao catálogo e ao inventário

    async Task AbrirLoja(bool catalogo)
    {
        if (motor.Sala is null) return;
        if (Loja.IsVisible && noCatalogo == catalogo) { Alternar(null); return; }
        noCatalogo = catalogo; motor.Colocando = null; Selecionar(null);
        if (!Loja.IsVisible) Alternar(Loja);
        static Visibility Ver(bool v) => v ? Visibility.Visible : Visibility.Collapsed;
        TituloLoja.Text = catalogo ? "Catálogo" : "Inventário"; Levar.Content = catalogo ? "Comprar" : "Colocar na sala";
        Indice.Visibility = Quantidade.Visibility = Ver(catalogo); Recolher.Visibility = Ver(!catalogo && dono);
        BuscaMovel.Text = "";
        if (catalogo && Grupos.ItemsSource is null) { Grupos.ItemsSource = indice; Grupos.SelectedIndex = 0; }
        var (codigo, r) = await rede.Pedir("/economia", new { acao = "inventario" });
        if (codigo != 200) { Avisar("Não consegui ler o seu inventário. Tente de novo."); return; }
        Carteira(r); LerInventario(r); Listar();
    }

    void Carteira(JsonElement r)
    {
        if (r.Campo("carteira") is JsonElement c) Saldo.Text = c.Int("ilimitada") == 1 ? "Moedas ilimitadas" : $"{c.Int("creditos")} créditos, {c.Int("duckets")} duckets, {c.Int("diamantes")} diamantes";
    }

    void LerInventario(JsonElement r)
    {
        if (r.Campo("inventario") is not { ValueKind: JsonValueKind.Object } l) return;
        // O mais recente fica no fim.
        inventario = [.. l.EnumerateObject().Reverse().Where(p => catalogo.Ver(p.Name) is not null).Select(p => (catalogo.Ver(p.Name)!, p.Value.Int("n"), p.Value.Int("novos") > 0))];
    }

    void Listar()
    {
        if (!Loja.IsVisible) return;
        var termos = Simples(BuscaMovel.Text).Split(' ', StringSplitOptions.RemoveEmptyEntries);
        var pagina = Paginas.SelectedItem as Pagina;
        achados = noCatalogo && termos.Length == 0 ? [.. catalogo.AVenda.Where(m => pagina?.Tem(m) == true)]
            : [.. (noCatalogo ? catalogo.AVenda : inventario.Select(i => i.Info)).Where(m => { string chave = m.Chave ??= Simples($"{m.Nome} {m.Classe}"); return termos.All(chave.Contains); })];
        TituloPagina.Text = noCatalogo && termos.Length == 0 ? pagina?.Nome ?? "" : achados.Count switch
        {
            0 => !noCatalogo && inventario.Count == 0 ? "Vazio. Compre móveis no catálogo." : "Nenhum móvel com esse nome", 1 => "1 móvel", int n => $"{n} móveis",
        };
        string? antes = Escolhido?.Info.Classe;
        Itens.Items.Clear(); Mostrar(0);
        Itens.SelectedItem = Itens.Items.Cast<Item>().FirstOrDefault(i => i.Info.Classe == antes) ?? (Itens.Items.Count > 0 ? Itens.Items[0] : null);
        if (Escolhido is Item e) Itens.ScrollIntoView(e);
    }

    // Aos poucos: há páginas com milhares de móveis.
    void Mostrar(int de)
    {
        foreach (var m in achados.Skip(de).Take(PorVez))
        {
            var (_, n, novo) = noCatalogo ? default : inventario.First(i => i.Info == m);
            var item = new Item(m, n, novo); Itens.Items.Add(item); _ = PorIcone(item);
        }
        Mais.Visibility = Itens.Items.Count < achados.Count ? Visibility.Visible : Visibility.Collapsed;
    }

    // O HabboAssets não tem o ícone avulso de todo móvel: na falta dele, vale o que vem no arquivo do desenho.
    async Task PorIcone(Item item)
    {
        string classe = item.Info.Classe;
        if (!icones.TryGetValue(classe, out var pronto))
        {
            try
            {
                var bytes = await rede.Baixar($"/assets/icones/{Uri.EscapeDataString(classe.Replace('*', '_'))}_icon.png");
                pronto = BitmapFrame.Create(new MemoryStream(bytes), BitmapCreateOptions.None, BitmapCacheOption.OnLoad);
            }
            catch (Exception e) when (e is HttpRequestException or IOException or NotSupportedException or FileFormatException)
            {
                pronto = (await motor.Abrir(classe))?.Icone(Motor.Cor(classe)) is Imagem i ? i.ParaWpf() : null;
            }
            icones[classe] = pronto;
        }
        item.Icone = pronto;
    }

    // Prévia, descrição e preço do escolhido.
    async Task Expor()
    {
        int esta = ++exposicao; Levar.IsEnabled = false; Previa.Source = null; Preco.Text = NomeMovel.Text = DescMovel.Text = "";
        if (Escolhido?.Info is not Mobilia m) return;
        NomeMovel.Text = m.Nome; DescMovel.Text = m.Desc;
        var preco = noCatalogo ? rede.Pedir("/economia", new { acao = "preco", classe = m.Classe, cat = m.Cat, linha = m.Linha }) : null;
        var v = await motor.Abrir(m.Classe);
        if (esta != exposicao) return;
        if (v is null) { DescMovel.Text = "Este móvel não tem desenho disponível."; return; }
        Previa.Source = v.Retrato(Motor.Cor(m.Classe)).ParaWpf();
        if (preco is not null)
        {
            var (codigo, p) = await preco;
            if (esta != exposicao) return;
            if (codigo != 200) { Preco.Text = "Sem conexão"; return; }
            Preco.Text = $"{p.Int("valor")} {(p.Texto("moeda") == "duckets" ? "duckets" : "créditos")}{(p.Int("diamantes") > 0 ? $" + {p.Int("diamantes")} diamantes" : "")}{(m.Cat == "teleport" ? " o par" : "")}";
        }
        Levar.IsEnabled = noCatalogo || dono;
        if (!noCatalogo && !dono) DescMovel.Text = "Você só pode colocar móveis nos seus quartos.";
    }

    async Task Comprar()
    {
        if (Escolhido?.Info is not Mobilia m || ocupado) return;
        if (!int.TryParse(Quantos.Text, out int n) || n is < 1 or > 100) { Avisar("Escolha de 1 a 100."); return; }
        ocupado = true; Levar.IsEnabled = false;
        var (codigo, r) = await rede.Pedir("/economia", new { acao = "comprar", classe = m.Classe, cat = m.Cat, linha = m.Linha, qtd = n, entregar = true });
        ocupado = false; Levar.IsEnabled = true;
        Carteira(r);
        if (codigo != 200) { Avisar(r.Texto("erro") ?? "A compra não foi confirmada. Veja o inventário antes de tentar de novo."); return; }
        LerInventario(r);
        Som.Tocar("moeda"); Avancar("colecionador");
        Avisar($"{n}× {m.Nome} no inventário.");
    }

    // ---------- Mexer nos móveis

    internal static Key AtalhoMovel(ModifierKeys teclas) => teclas switch
    {
        ModifierKeys.Shift => Key.R,
        ModifierKeys.Alt => Key.M,
        ModifierKeys.Control => Key.Delete,
        _ => Key.None
    };

    async Task EditarMovel(Key tecla)
    {
        switch (tecla)
        {
            case Key.R: if (!motor.GirarMira()) await Girar(); break;
            case Key.M: PegarDaSala(); break;
            case Key.Delete: await Guardar(); break;
        }
    }

    void Selecionar(Movel? m)
    {
        if (motor is null) return;
        motor.Selecionado = m; Ficha.Visibility = m is null ? Visibility.Collapsed : Visibility.Visible;
        if (m is null) return;
        FecharPerfil(); Alternar(null);   // o cartão do boneco e os painéis ocupam o mesmo canto
        _ = Retratar(m);
        var i = motor.Sala!.Info(m); NomeFicha.Text = i.Nome;
        bool ehQuadro = RepositorioQuadro.EhQuadro(i);
        DescFicha.Text = ehQuadro ? DescricaoQuadro(motor.Sala, m) : i.Desc;
        GirarMovel.Visibility = MoverMovel.Visibility = PodeArrumar ? Visibility.Visible : Visibility.Collapsed;
        GuardarMovel.Visibility = dono ? Visibility.Visible : Visibility.Collapsed;
        GirarMovel.IsEnabled = m.Lado is null;
        UsarMovel.Content = ehQuadro ? "Abrir quadro" : ConfiguraWired.IsMatch(m.Classe) ? "Configurar" : m.Classe.StartsWith("highscore_") ? "Ver recordes" : m.Classe == "wf_colorwheel" ? "Girar roda" : "Usar";
    }

    async Task Retratar(Movel m)
    {
        PreviaFicha.Source = null;
        var v = await motor.Abrir(m.Classe);
        if (motor.Selecionado == m) PreviaFicha.Source = v?.Retrato(Motor.Cor(m.Classe)).ParaWpf();
    }

    async void PegarDoInventario()
    {
        if (Escolhido?.Info is not Mobilia m || !dono) return;
        await motor.Abrir(m.Classe);   // sem o desenho pronto, o primeiro clique não valeria
        Alternar(null); Palco.Focus(); motor.Colocando = new(m, null);
        Avisar("Clique na sala para colocar. R gira, Esc cancela.");
    }

    // O móvel escolhido, se é seu e não tem nada em cima.
    Movel? Mexivel()
    {
        if (motor.Selecionado is not Movel m || ocupado) return null;
        if (!PodeArrumar) { Avisar("Apenas o dono pode editar esta sala."); return null; }
        if (motor.Sala!.TemEmCima(m)) { Avisar("Tire primeiro o que está em cima."); return null; }
        return m;
    }

    void PegarDaSala()
    {
        if (Mexivel() is not Movel m) return;
        Selecionar(null); Palco.Focus(); motor.Colocando = new(motor.Sala!.Info(m), m);
        Avisar("Clique no lugar novo. R gira, Esc cancela.");
    }

    /// <summary>Conta a mudança ao servidor. Se ele recusar, a sala volta a ser a que ele tem.</summary>
    async Task<JsonElement?> Mudar(Dictionary<string, object?> corpo)
    {
        if (ocupado) return null;
        string sala = motor.Sala!.Id;
        if (rede.Chave is null) { Avisar("Sem conexão com o hotel. Tente de novo em instantes."); return null; }
        corpo["acao"] = "movel"; corpo["chave"] = rede.Chave; corpo["sala"] = sala;
        ocupado = true;
        var (codigo, r) = await rede.Pedir("/salas", corpo);
        ocupado = false;
        if (motor.Sala?.Id != sala) return null;
        if (codigo == 200) { LerInventario(r); return r; }
        Avisar(r.Texto("erro") ?? "A mudança não foi salva. Tente de novo.");
        motor.Colocando = null; Selecionar(null); await Recarregar(sala);
        return null;
    }

    async Task Colocar()
    {
        if (motor.Colocando is not { Alvo: { } a, Valido: true } g || ocupado) return;
        var lugar = a.Lado is null ? new Dictionary<string, object?> { ["x"] = a.X, ["y"] = a.Y, ["z"] = a.Z, ["dir"] = a.Dir }
            : new() { ["lado"] = a.Lado, ["linha"] = a.Linha, ["pos"] = a.Pos, ["alt"] = a.Alt, ["dir"] = a.Dir };
        var sala = motor.Sala!;
        if (g.Movel is Movel m)
        {
            motor.Colocando = null;
            (m.X, m.Y, m.Z, m.Dir, m.Lado, m.Linha, m.Pos, m.Alt) = (a.X, a.Y, a.Z, a.Dir, a.Lado, a.Linha, a.Pos, a.Alt); motor.Assentar();
            await Mudar(new() { ["op"] = "mover", ["movelId"] = m.Id, ["lugar"] = lugar });
            return;
        }
        lugar["classe"] = g.Info.Classe; lugar["estado"] = 0;
        if (a.Lado is not null) lugar["ordem"] = sala.Moveis.Select(o => o.Ordem).DefaultIfEmpty(0).Max() + 1;
        if (await Mudar(new() { ["op"] = "colocar", ["inventario"] = true, ["movel"] = lugar }) is not JsonElement r || r.Campo("movel") is not JsonElement posto) return;
        // A sala pode ter sido recarregada enquanto o servidor respondia.
        var novo = Movel.De(posto); if (!motor.Sala!.Moveis.Any(o => o.Id == novo.Id)) motor.Sala.Moveis.Add(novo);
        motor.Assentar(); Avancar("arquiteto");
        DesenharPainelAgentes();
        // Como no Habbo: segue com o próximo igual e, quando acaba, volta ao inventário.
        if (motor.Colocando == g && !inventario.Any(i => i.Info == g.Info)) { motor.Colocando = null; await AbrirLoja(false); }
    }

    async Task Girar()
    {
        if (Mexivel() is not Movel m) return;
        if (!motor.Girar(m)) { Avisar("Não dá para girar aqui."); return; }
        await Mudar(new() { ["op"] = "girar", ["movelId"] = m.Id, ["dir"] = m.Dir, ["z"] = m.Z });
    }

    async Task Guardar()
    {
        if (Mexivel() is not Movel m) return;
        if (!dono) { Avisar("Apenas o dono pode guardar os móveis."); return; }
        Selecionar(null);
        if (await Mudar(new() { ["op"] = "guardar", ["inventario"] = true, ["movelId"] = m.Id }) is null) return;
        motor.Sala!.Moveis.RemoveAll(o => o.Id == m.Id); motor.Assentar();
        DesenharPainelAgentes();
        Avisar($"{motor.Sala.Info(m).Nome} foi para o inventário.");
    }

    async Task RecolherTudo()
    {
        var sala = motor.Sala!;
        if (!dono) { Avisar("Apenas o dono pode recolher os móveis."); return; }
        int n = sala.Moveis.Count;
        if (n == 0) { Avisar("Não há móveis nesta sala."); return; }
        if (Dialogo.Show(this, $"Recolher os {n} móveis de \"{sala.Nome}\" para o inventário?", "Recolher tudo", MessageBoxButton.YesNo, MessageBoxImage.Question) != MessageBoxResult.Yes || motor.Sala != sala) return;
        if (await Mudar(new() { ["op"] = "recolher_tudo", ["inventario"] = true }) is null) return;
        motor.Colocando = null; Selecionar(null);
        motor.Sala.Moveis.Clear(); motor.Assentar(); Listar();
        DesenharPainelAgentes();
        Avisar("Tudo está no inventário.");
    }
}
