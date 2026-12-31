using System.IO;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;

namespace HotelAurora;

// Liga o visual próprio (Tema.xaml) e substitui as caixas do Windows: avisos, confirmações e escolha de pasta.
static class Tema
{
    public static void Ligar(Application app)
    {
        app.Resources.MergedDictionaries.Add(new() { Source = new Uri("/HotelAurora;component/Tema.xaml", UriKind.Relative) });
        void Comando(ICommand comando, Action<Window> faz) =>
            CommandManager.RegisterClassCommandBinding(typeof(Window), new CommandBinding(comando, (janela, _) => faz((Window)janela)));
        Comando(SystemCommands.CloseWindowCommand, SystemCommands.CloseWindow);
        Comando(SystemCommands.MaximizeWindowCommand, SystemCommands.MaximizeWindow);
        Comando(SystemCommands.RestoreWindowCommand, SystemCommands.RestoreWindow);
        Comando(SystemCommands.MinimizeWindowCommand, SystemCommands.MinimizeWindow);
        // Com barra própria o WPF erra o tamanho de janelas que se ajustam ao conteúdo: pede outra medida.
        EventManager.RegisterClassHandler(typeof(Window), FrameworkElement.LoadedEvent, new RoutedEventHandler((janela, _) =>
        {
            var j = (Window)janela;
            if (j.SizeToContent != SizeToContent.Manual) j.Dispatcher.BeginInvoke(j.InvalidateMeasure);
        }));
    }
}

// Escolhas à vista: um ListBox comum (SelectedItem, SelectionChanged, teclado) desenhado como amostras ou fichas.
static class Paleta
{
    public static ListBox Fichas(string nome) => Nova(nome, "Fichas");

    public static ListBox Nova(string nome, string estilo = "Paleta")
    {
        var p = new ListBox { Style = (Style)Application.Current.FindResource(estilo) };
        // Lista longa rola sozinha até o que está marcado.
        p.SelectionChanged += (_, _) => { if (p.SelectedItem is { } marcado) p.Dispatcher.BeginInvoke(() => p.ScrollIntoView(marcado)); };
        System.Windows.Automation.AutomationProperties.SetName(p, nome);
        return p;
    }

    public static ListBoxItem Cor(object tag, string hex, string nome)
    {
        var item = new ListBoxItem { Tag = tag, ToolTip = nome, Background = (System.Windows.Media.Brush)new System.Windows.Media.BrushConverter().ConvertFromString(hex)! };
        System.Windows.Automation.AutomationProperties.SetName(item, nome);
        return item;
    }
}

static class Icone
{
    public static System.Windows.Shapes.Path Novo(string nome, double tamanho = 11, System.Windows.Media.Brush? cor = null)
    {
        cor ??= (System.Windows.Media.Brush)Application.Current.FindResource("Linha");
        return new()
        {
            Data = (System.Windows.Media.Geometry)Application.Current.FindResource("Ico" + nome),
            Stroke = cor, StrokeThickness = 2, Fill = nome is "Tocar" or "Parar" ? cor : null,
            StrokeLineJoin = System.Windows.Media.PenLineJoin.Round, StrokeStartLineCap = System.Windows.Media.PenLineCap.Round, StrokeEndLineCap = System.Windows.Media.PenLineCap.Round,
            Width = 16, Height = 16, LayoutTransform = new System.Windows.Media.ScaleTransform(tamanho / 16, tamanho / 16), VerticalAlignment = VerticalAlignment.Center,
        };
    }

    public static StackPanel Com(string nome, string texto, double tamanho = 11, System.Windows.Media.Brush? cor = null)
    {
        var icone = Novo(nome, tamanho, cor);
        icone.Margin = new(0, 0, 5, 0);
        return new() { Orientation = Orientation.Horizontal, Children = { icone, new TextBlock { Text = texto, VerticalAlignment = VerticalAlignment.Center } } };
    }

    // Botão com ícone continua tendo o texto como nome para leitor de tela.
    public static void Por(ContentControl controle, string nome, string texto)
    {
        controle.Content = Com(nome, texto);
        System.Windows.Automation.AutomationProperties.SetName(controle, texto);
    }
}

static class Dialogo
{
    static Window Nova(Window? dono, string titulo, double largura, UIElement conteudo)
    {
        var janela = new Window
        {
            Title = titulo, Width = largura, SizeToContent = SizeToContent.Height, ResizeMode = ResizeMode.NoResize, FontSize = 12, Content = conteudo,
            WindowStartupLocation = dono is null ? WindowStartupLocation.CenterScreen : WindowStartupLocation.CenterOwner,
        };
        if (dono is not null) janela.Owner = dono;
        return janela;
    }

    static Button Botao(string rotulo, bool principal = false) =>
        new() { Content = rotulo, MinWidth = 76, Margin = new(8, 0, 0, 0), Background = principal ? (System.Windows.Media.Brush)Application.Current.FindResource("Verde") : (System.Windows.Media.Brush)Application.Current.FindResource("Chapa") };

    // Mesmos parâmetros do MessageBox, para quem chama não precisar saber da troca.
    public static MessageBoxResult Show(Window? dono, string texto, string titulo = "Hotel Aurora", MessageBoxButton botoes = MessageBoxButton.OK, MessageBoxImage icone = MessageBoxImage.None)
    {
        bool pergunta = botoes == MessageBoxButton.YesNo;
        var acoes = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, Margin = new(0, 16, 0, 0) };
        var janela = Nova(dono, titulo, 360, new StackPanel
        {
            Margin = new(16),
            Children = { new ScrollViewer { MaxHeight = 300, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Content = new TextBlock { Text = texto, TextWrapping = TextWrapping.Wrap } }, acoes },
        });
        var resposta = pergunta ? MessageBoxResult.No : MessageBoxResult.OK;
        if (pergunta)
        {
            var nao = Botao("Não"); nao.IsCancel = true; acoes.Children.Add(nao);
        }
        var sim = Botao(pergunta ? "Sim" : "OK", principal: true);
        sim.IsDefault = true; sim.IsCancel = !pergunta;
        sim.Click += (_, _) => { resposta = pergunta ? MessageBoxResult.Yes : MessageBoxResult.OK; janela.Close(); };
        acoes.Children.Add(sim);
        janela.Loaded += (_, _) => sim.Focus();
        janela.ShowDialog();
        return resposta;
    }

    public static MessageBoxResult Show(string texto, string titulo, MessageBoxButton botoes, MessageBoxImage icone) => Show(null, texto, titulo, botoes, icone);

    public static string CriarSubpasta(string pai, string nome)
    {
        nome = nome.Trim().TrimEnd('.');   // o Windows descarta ponto no fim
        if (nome.Length == 0 || nome.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0) throw new ArgumentException("Nome de pasta inválido.");
        return Directory.CreateDirectory(Path.Combine(pai, nome)).FullName;
    }

    // Janelinha de um campo só; null se cancelar.
    static string? PedirNome(Window dono, string titulo)
    {
        var campo = new TextBox { MaxLength = 100 };
        System.Windows.Automation.AutomationProperties.SetName(campo, "Nome da pasta");
        var cancelar = Botao("Cancelar"); cancelar.IsCancel = true;
        var criar = Botao("Criar", principal: true); criar.IsDefault = true;
        var acoes = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, Margin = new(0, 12, 0, 0), Children = { cancelar, criar } };
        var janela = Nova(dono, titulo, 340, new StackPanel { Margin = new(16), Children = { campo, acoes } });
        string? nome = null;
        criar.Click += (_, _) => { nome = campo.Text; janela.Close(); };
        janela.Loaded += (_, _) => campo.Focus();
        janela.ShowDialog();
        return nome;
    }

    /// <summary>Escolha de pasta. Digitar um caminho que não existe cria a pasta, depois de confirmar.</summary>
    public static string? EscolherPasta(Window dono, string titulo)
    {
        string? escolhida = null;
        var caminho = new TextBox();
        System.Windows.Automation.AutomationProperties.SetName(caminho, "Caminho da pasta");
        var lista = new ListBox { Height = 260, Margin = new(0, 8, 0, 12) };
        ScrollViewer.SetHorizontalScrollBarVisibility(lista, ScrollBarVisibility.Disabled);
        System.Windows.Automation.AutomationProperties.SetName(lista, "Pastas");
        var subir = Botao("Subir"); subir.Margin = new(0);
        var cancelar = Botao("Cancelar"); cancelar.IsCancel = true;
        var escolher = Botao("Escolher", principal: true);
        var nova = Botao("Nova pasta");
        var rodape = new DockPanel { LastChildFill = false, Children = { subir, nova, escolher, cancelar } };
        DockPanel.SetDock(subir, Dock.Left); DockPanel.SetDock(nova, Dock.Left); DockPanel.SetDock(escolher, Dock.Right); DockPanel.SetDock(cancelar, Dock.Right);
        var janela = Nova(dono, titulo, 460, new StackPanel { Margin = new(16), Children = { caminho, lista, rodape } });

        string atual = "";
        // Vazio mostra os discos.
        void Ir(string pasta)
        {
            List<string> dentro;
            try
            {
                dentro = pasta.Length == 0
                    ? [.. DriveInfo.GetDrives().Where(d => d.IsReady).Select(d => d.Name)]
                    : [.. new DirectoryInfo(pasta).EnumerateDirectories().Where(d => (d.Attributes & (FileAttributes.Hidden | FileAttributes.System)) == 0).Select(d => d.FullName).Order(StringComparer.OrdinalIgnoreCase)];
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException or ArgumentException) { Show(janela, "Não dá para abrir essa pasta.", titulo); return; }
            atual = pasta; nova.IsEnabled = pasta.Length > 0;   // na lista de discos não há onde criar
            caminho.Text = pasta; caminho.CaretIndex = pasta.Length;
            lista.Items.Clear();
            foreach (var d in dentro) lista.Items.Add(new ListBoxItem { Tag = d, Content = Path.GetFileName(d) is { Length: > 0 } n ? n : d, Padding = new(8, 4, 8, 4) });
        }
        void Entrar() { if (lista.SelectedItem is ListBoxItem { Tag: string d }) { Ir(d); lista.Focus(); } }

        lista.MouseDoubleClick += (_, _) => Entrar();
        lista.KeyDown += (_, e) => { if (e.Key == Key.Enter) { Entrar(); e.Handled = true; } };
        caminho.KeyDown += (_, e) => { if (e.Key == Key.Enter) { Ir(caminho.Text.Trim()); e.Handled = true; } };
        subir.Click += (_, _) => Ir(caminho.Text.Length == 0 ? "" : Path.GetDirectoryName(caminho.Text) ?? "");
        nova.Click += (_, _) =>
        {
            if (PedirNome(janela, "Nova pasta") is not string nome) return;
            // Já entra na pasta criada: falta só clicar em Escolher.
            try { Ir(CriarSubpasta(atual, nome)); }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException) { Show(janela, e.Message, titulo); }
        };
        escolher.Click += (_, _) =>
        {
            // Uma pasta só selecionada na lista vale como escolha, como no seletor do Windows.
            string pasta = lista.SelectedItem is ListBoxItem { Tag: string marcada } ? marcada : caminho.Text.Trim();
            if (!Path.IsPathFullyQualified(pasta)) { Show(janela, "Escolha uma pasta.", titulo); return; }
            try
            {
                if (!Directory.Exists(pasta))
                {
                    if (Show(janela, $"Criar a pasta {pasta}?", titulo, MessageBoxButton.YesNo) != MessageBoxResult.Yes) return;
                    Directory.CreateDirectory(pasta);
                }
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException or ArgumentException or NotSupportedException) { Show(janela, e.Message, titulo); return; }
            escolhida = Path.GetFullPath(pasta);
            janela.Close();
        };
        // Digitar um caminho novo vale mais que a pasta marcada antes.
        caminho.TextChanged += (_, _) => { if (caminho.IsKeyboardFocused) lista.SelectedIndex = -1; };
        Ir(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile));
        janela.ShowDialog();
        return escolhida;
    }
}
