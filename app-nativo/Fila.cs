using System.Text.RegularExpressions;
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
    bool despachando;
    readonly HashSet<string> furando = [];   // agentes sendo parados para receber uma mensagem na hora: ninguém mais os chama
    bool Preso(string id) => agentesRodando.ContainsKey(id) || emPv.Contains(id) || furando.Contains(id);

    /// <summary>O que vem depois de ":forcar"; vazio para o comando sozinho e nulo se não for ele.</summary>
    internal static string? Forcada(string texto) =>
        Regex.Match(texto, @"\A\s*:for[cç]ar(?:\s+(.*))?\z", RegexOptions.IgnoreCase | RegexOptions.Singleline) is { Success: true } m ? m.Groups[1].Value.Trim() : null;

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
        bool esperar = projetoAtivo is not null || quem.Any(a => Preso(a.Id) || NaFila(a.Id) > 0);
        if (!esperar) return false;
        fila.Add(new(quem, texto, particular));
        string nomes = string.Join(", ", quem.Select(a => a.Nome));
        Avisar($"Na fila de {nomes} ({quem.Max(a => NaFila(a.Id))}ª). Para não esperar, escreva :forcar.");
        FilaMudou();
        return true;
    }

    int NaFila(string agenteId) => fila.Count(p => p.Quem.Any(a => a.Id == agenteId));

    void FilaMudou()
    {
        DesenharPainelAgentes();
        MostrarFilaNoQuadro();
    }

    async void PulsoFila()
    {
        MostrarFilaNoQuadro();
        if (fila.Count == 0 || motor?.Sala is not Sala sala || conversaAtivaCts is not null || projetoAtivo is not null) return;
        if (ProximaDaFila(fila, sala.Id, Preso) is Pendente p) await DespacharAsync(p);
    }

    async Task DespacharAsync(Pendente p)
    {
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

    /// <summary>":forcar mensagem" manda na hora; ":forcar" sozinho adianta a última que ficou esperando.</summary>
    async Task ForcarPedidoAsync(string mensagem, List<AgenteSala> quem, bool particular, Func<Pendente, bool> daqui)
    {
        Pendente? p = mensagem.Length == 0 ? fila.LastOrDefault(daqui) : quem.Count > 0 ? new(quem, mensagem, particular) : null;
        if (p is null) { Avisar(mensagem.Length == 0 ? "Nenhuma mensagem esperando." : "Escreva :forcar @nome mensagem."); return; }
        if (mensagem.Length > 0) { fila.Add(p); FilaMudou(); }
        await ForcarAsync(p);
    }

    /// <summary>Para quem está ocupado, espera a IA dele fechar e manda a mensagem na frente das outras. Se algo impedir, ela continua na fila.</summary>
    async Task ForcarAsync(Pendente p)
    {
        if (p.Quem.Any(a => furando.Contains(a.Id))) return;
        bool NoQuarto() => p.Particular || motor.Sala?.Id == p.SalaId;
        if (!NoQuarto()) { Avisar($"Vá até o quarto de {p.Quem[0].Nome} para mandar agora."); return; }
        if (projetoAtivo is not null && !Confirmar("Mandar agora", "Isso interrompe o projeto da equipe. Mandar mesmo assim?")) return;
        if (!fila.Remove(p)) return;   // já saiu enquanto a pergunta estava aberta
        fila.Insert(0, p);
        var presos = p.Quem.Where(a => Preso(a.Id)).ToList();
        if (presos.Count > 0 || projetoAtivo is not null)
        {
            furando.UnionWith(p.Quem.Select(a => a.Id));
            try
            {
                if (projetoAtivo is not null) conversaAtivaCts?.Cancel();
                foreach (var a in presos) if (agentesRodando.TryGetValue(a.Id, out var cts)) cts.Cancel();
                Avisar(presos.Count > 0 ? $"Parando {string.Join(", ", presos.Select(a => a.Nome))} para mandar sua mensagem." : "Parando o projeto para mandar sua mensagem.");
                bool Parando() => projetoAtivo is not null || p.Quem.Any(a => agentesRodando.ContainsKey(a.Id) || emPv.Contains(a.Id));
                for (int i = 0; i < 100 && Parando(); i++) await Task.Delay(100);
                if (Parando()) { Avisar("Não parou a tempo. Sua mensagem é a primeira da fila."); return; }
            }
            finally { furando.ExceptWith(p.Quem.Select(a => a.Id)); FilaMudou(); }
        }
        if (NoQuarto() && fila.Contains(p)) await DespacharAsync(p);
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
            p => { fila.Remove(p); FilaMudou(); },
            p => _ = ForcarAsync(p));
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

    public void Mostrar(List<AgenteSala> agentes, string trabalhando, List<Pendente> fila, Action<Pendente> tirar, Action<Pendente> forcar)
    {
        // Chamado a cada segundo: só redesenha quando algo muda, para não roubar o foco.
        string agora = string.Join('\n', [.. agentes.Select(a => $"{a.Id} {a.Nome}"), trabalhando, .. fila.Select(p => $"{p.GetHashCode()}")]);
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
        if (fila.Count == 0) Frase("Nada esperando. O que você mandar para um agente ocupado aparece aqui, na ordem.");
        for (int i = 0; i < fila.Count; i++)
        {
            var p = fila[i];
            var linha = new DockPanel();
            var sair = new Button { Content = "Tirar", Padding = new(8, 2, 8, 2), FontSize = 11, VerticalAlignment = VerticalAlignment.Center, Margin = new(8, 0, 0, 0) };
            sair.Click += (_, _) => tirar(p);
            SetDock(sair, Dock.Right); linha.Children.Add(sair);
            var ja = new Button { Content = "Mandar agora", Background = Cor("#ffefac"), Padding = new(8, 2, 8, 2), FontSize = 11, VerticalAlignment = VerticalAlignment.Center, Margin = new(8, 0, 0, 0), ToolTip = "Para o que o agente está fazendo e manda esta mensagem" };
            ja.Click += (_, _) => forcar(p);
            SetDock(ja, Dock.Right); linha.Children.Add(ja);
            var corpo = new StackPanel();
            corpo.Children.Add(new TextBlock { Text = $"{i + 1}. {string.Join(", ", p.Quem.Select(a => a.Nome))}{(p.Particular ? " (particular)" : "")}", FontWeight = FontWeights.Bold, FontSize = 11 });
            corpo.Children.Add(new TextBlock { Text = p.Texto, TextWrapping = TextWrapping.Wrap });
            linha.Children.Add(corpo);
            itens.Children.Add(new Border { Child = linha, Background = Brushes.White, BorderBrush = Cor("#14232a"), BorderThickness = new(1), CornerRadius = new(6), Padding = new(10, 6, 10, 6), Margin = new(0, 0, 0, 6) });
        }
    }
}
