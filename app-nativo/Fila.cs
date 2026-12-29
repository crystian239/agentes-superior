using System.Windows;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;

namespace HotelAurora;

/// <summary>Uma mensagem esperando o agente ficar livre. Particular: veio do mensageiro e a resposta volta para lá.</summary>
sealed class Pendente(List<AgenteSala> quem, string texto, bool particular = false)
{
    public List<AgenteSala> Quem => quem;
    public string Texto => texto;
    public bool Particular => particular;
    public string SalaId => quem[0].SalaId;
}

// Fila de pedidos: o que chega para um agente ocupado espera a vez, e a aba "Fila" do quadro mostra.
// shortcut: a fila fica só na memória e some ao fechar o app; gravar em disco se isso fizer falta.
partial class Janela
{
    readonly List<Pendente> fila = [];
    bool filaPausada, despachando;

    /// <summary>A primeira que já pode sair: agentes livres e nada deles esperando antes. No chat, só com o quarto deles aberto.</summary>
    internal static Pendente? ProximaDaFila(IReadOnlyList<Pendente> fila, string salaId, Func<string, bool> ocupado)
    {
        var antes = new HashSet<string>();
        foreach (var p in fila)
        {
            bool livre = !p.Quem.Any(a => ocupado(a.Id) || antes.Contains(a.Id));
            if (livre && (p.Particular || p.SalaId == salaId)) return p;
            foreach (var a in p.Quem) antes.Add(a.Id);
        }
        return null;
    }

    bool EntrouNaFila(List<AgenteSala> quem, string texto, bool particular = false)
    {
        if (despachando || quem.Count == 0) return false;
        bool esperar = projetoAtivo is not null || quem.Any(a => agentesRodando.ContainsKey(a.Id) || emPv.Contains(a.Id) || !filaPausada && NaFila(a.Id) > 0);
        if (!esperar) return false;
        fila.Add(new(quem, texto, particular));
        string nomes = string.Join(", ", quem.Select(a => a.Nome));
        Avisar($"Na fila de {nomes} ({quem.Max(a => NaFila(a.Id))}ª).{(filaPausada ? " A fila está pausada: retome no quadro." : " Veja na aba Fila do quadro.")}");
        FilaMudou();
        return true;
    }

    int NaFila(string agenteId) => fila.Count(p => p.Quem.Any(a => a.Id == agenteId));

    void FilaMudou()
    {
        if (fila.Count == 0) filaPausada = false;
        DesenharPainelAgentes();
        MostrarFilaNoQuadro();
    }

    async void PulsoFila()
    {
        MostrarFilaNoQuadro();
        if (filaPausada || fila.Count == 0 || motor?.Sala is not Sala sala || conversaAtivaCts is not null || projetoAtivo is not null) return;
        if (ProximaDaFila(fila, sala.Id, id => agentesRodando.ContainsKey(id) || emPv.Contains(id)) is not Pendente p) return;
        fila.Remove(p);
        FilaMudou();
        try
        {
            Task envio;
            despachando = true;
            try { envio = p.Particular ? MandarAoAgente(p.Quem[0], p.Texto) : PedirSemMexerNoChat(p.Texto); }
            finally { despachando = false; }
            await envio;
        }
        catch (Exception e) { Avisar($"A mensagem da fila falhou. {e.Message}"); }
    }

    // O pedido passa pelo caminho do chat sem apagar o que o jogador está digitando.
    Task PedirSemMexerNoChat(string texto)
    {
        string digitando = Fala.Text; int cursor = Fala.CaretIndex;
        var envio = TentarChamarAgenteDaSalaAsync(texto);
        Fala.Text = digitando; Fala.CaretIndex = cursor;
        return envio;
    }

    void MostrarFilaNoQuadro()
    {
        if (janelaQuadro is null || memoriaAgentes is null) return;
        string salaId = janelaQuadro.SalaId;
        var agentes = memoriaAgentes.ListarDaSala(salaId);
        janelaQuadro.Fila.Mandar ??= async (a, texto) =>
        {
            if (motor.Sala?.Id != a.SalaId) return;
            try { await PedirSemMexerNoChat($"@{a.Apelido} {texto}"); }
            catch (Exception e) { Avisar(e.Message); }
        };
        janelaQuadro.Fila.Mostrar(
            agentes,
            string.Join(", ", agentes.Where(a => agentesRodando.ContainsKey(a.Id)).Select(a => a.Nome)),
            [.. fila.Where(p => p.SalaId == salaId)],
            filaPausada,
            p => { fila.Remove(p); FilaMudou(); },
            () => { filaPausada = false; FilaMudou(); });
    }
}

/// <summary>A aba "Fila" do quadro: escreve para um agente e vê o que está esperando.</summary>
sealed class PainelFila : DockPanel
{
    public readonly TabItem Aba;
    public Action<AgenteSala, string>? Mandar;
    readonly ListBox para = Paleta.Fichas("Para qual agente");
    readonly TextBox texto = new() { Padding = new(6, 4, 6, 4), BorderThickness = new(2), MaxLength = 980, VerticalAlignment = VerticalAlignment.Center, ToolTip = "Enter envia. Se o agente estiver ocupado, entra na fila." };
    readonly StackPanel itens = new();
    string desenhado = "";

    static SolidColorBrush Cor(string hex) => new((Color)ColorConverter.ConvertFromString(hex));

    public PainelFila()
    {
        Margin = new(8);
        var enviar = new Button { Content = "Enviar", Background = Cor("#b4e48b"), Padding = new(12, 4, 12, 4), Margin = new(6, 0, 0, 0), VerticalAlignment = VerticalAlignment.Center };
        para.FontSize = 11; para.MaxWidth = 340; para.MaxHeight = 62; para.Margin = new(0, 0, 6, -4); para.VerticalAlignment = VerticalAlignment.Center;
        texto.BorderBrush = Cor("#14232a");
        var compositor = new DockPanel { Margin = new(0, 0, 0, 8) };
        SetDock(para, Dock.Left); compositor.Children.Add(para);
        SetDock(enviar, Dock.Right); compositor.Children.Add(enviar);
        compositor.Children.Add(texto);
        SetDock(compositor, Dock.Top); Children.Add(compositor);
        Children.Add(new ScrollViewer { Content = itens, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled });

        void Enviar()
        {
            string t = texto.Text.Trim();
            if (t.Length == 0 || (para.SelectedItem as ListBoxItem)?.Tag is not AgenteSala a) return;
            texto.Clear();
            Mandar?.Invoke(a, t);
        }
        enviar.Click += (_, _) => Enviar();
        texto.KeyDown += (_, e) => { if (e.Key == Key.Enter) { e.Handled = true; Enviar(); } };
        Aba = new TabItem { Header = "Fila", Content = this };
    }

    public void Mostrar(List<AgenteSala> agentes, string trabalhando, List<Pendente> fila, bool pausada, Action<Pendente> tirar, Action retomar)
    {
        // Chamado a cada segundo: só redesenha quando algo muda, para não roubar o foco.
        string agora = string.Join('\n', [.. agentes.Select(a => $"{a.Id} {a.Nome}"), trabalhando, $"{pausada}", .. fila.Select(p => $"{p.GetHashCode()}")]);
        if (agora == desenhado) return;
        desenhado = agora;

        string? marcado = ((para.SelectedItem as ListBoxItem)?.Tag as AgenteSala)?.Id;
        para.Items.Clear();
        foreach (var a in agentes) para.Items.Add(new ListBoxItem { Tag = a, Content = a.Nome });
        para.SelectedItem = para.Items.Cast<ListBoxItem>().FirstOrDefault(i => ((AgenteSala)i.Tag).Id == marcado) ?? (para.Items.Count > 0 ? para.Items[0] : null);
        Aba.Header = fila.Count > 0 ? $"Fila ({fila.Count})" : "Fila";

        itens.Children.Clear();
        void Frase(string t) => itens.Children.Add(new TextBlock { Text = t, Foreground = Cor("#56666c"), TextWrapping = TextWrapping.Wrap, Margin = new(4, 0, 4, 8) });
        if (trabalhando.Length > 0) Frase($"Trabalhando agora: {trabalhando}");
        if (pausada)
        {
            var b = new Button { Content = "Retomar fila", Background = Cor("#ffefac"), HorizontalAlignment = HorizontalAlignment.Left, Margin = new(0, 0, 0, 8) };
            b.Click += (_, _) => retomar();
            itens.Children.Add(b);
        }
        if (fila.Count == 0) Frase("Nada esperando. O que você mandar para um agente ocupado aparece aqui, na ordem.");
        for (int i = 0; i < fila.Count; i++)
        {
            var p = fila[i];
            var linha = new DockPanel();
            var sair = new Button { Content = "Tirar", Padding = new(8, 2, 8, 2), FontSize = 11, VerticalAlignment = VerticalAlignment.Center, Margin = new(8, 0, 0, 0) };
            sair.Click += (_, _) => tirar(p);
            SetDock(sair, Dock.Right); linha.Children.Add(sair);
            var corpo = new StackPanel();
            corpo.Children.Add(new TextBlock { Text = $"{i + 1}. {string.Join(", ", p.Quem.Select(a => a.Nome))}{(p.Particular ? " (particular)" : "")}", FontWeight = FontWeights.Bold, FontSize = 11 });
            corpo.Children.Add(new TextBlock { Text = p.Texto, TextWrapping = TextWrapping.Wrap });
            linha.Children.Add(corpo);
            itens.Children.Add(new Border { Child = linha, Background = Brushes.White, BorderBrush = Cor("#14232a"), BorderThickness = new(1), CornerRadius = new(6), Padding = new(10, 6, 10, 6), Margin = new(0, 0, 0, 6) });
        }
    }
}
