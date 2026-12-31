using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;
using System.Windows.Media.Animation;
using System.Windows.Shapes;

namespace HotelAurora;

// O mensageiro do Habbo: janela própria, com quem está aberto à esquerda e a conversa em balões à direita.
public partial class Janela
{
    readonly List<string> abertas = [];   // nomes e chaves de agente com conversa aberta
    string conversaRolada = "";
    // Um só, reaproveitado, para os pontinhos não recomeçarem a cada passo do agente.
    readonly StackPanel pontos = new() { Orientation = Orientation.Horizontal, Height = 14 };

    void LigarConversas()
    {
        AutomationProperties.SetName(pontos, "escrevendo");
        for (int i = 0; i < 3; i++)
        {
            var pulo = new TranslateTransform();
            pontos.Children.Add(new Ellipse { Width = 6, Height = 6, Margin = new(0, 0, 4, 1), VerticalAlignment = VerticalAlignment.Bottom, Fill = (Brush)FindResource("Texto"), RenderTransform = pulo });
            // Cada um sobe um pouco depois do anterior.
            pulo.BeginAnimation(TranslateTransform.YProperty, new DoubleAnimationUsingKeyFrames
            {
                BeginTime = TimeSpan.FromSeconds(i * .15), Duration = TimeSpan.FromSeconds(1), RepeatBehavior = RepeatBehavior.Forever,
                KeyFrames = { new LinearDoubleKeyFrame(0, KeyTime.FromPercent(0)), new LinearDoubleKeyFrame(-6, KeyTime.FromPercent(.2)), new LinearDoubleKeyFrame(0, KeyTime.FromPercent(.4)) },
            });
        }
        FecharConversas.Content = Icone.Novo("Fechar", 9);
        FecharConversa.Content = Icone.Novo("Fechar", 9);
        FecharConversas.Click += (_, _) => PainelConversas.Visibility = Visibility.Collapsed;
        FecharConversa.Click += (_, _) =>
        {
            abertas.RemoveAll(c => MesmoNome(c, conversaCom));
            conversaCom = abertas.FirstOrDefault() ?? "";
            DesenharConversas();
        };
        FalarRecado.Click += async (_, _) => await MandarRecado();
        Recado.KeyDown += async (_, e) => { if (e.Key == Key.Enter) await MandarRecado(); };
        Recado.TextChanged += (_, _) => DicaRecado.Visibility = Recado.Text.Length == 0 ? Visibility.Visible : Visibility.Collapsed;

        // Arrasta pelo título.
        var movida = new TranslateTransform();
        Point? pego = null;
        PainelConversas.RenderTransform = movida;
        CabecaConversas.MouseLeftButtonDown += (_, e) => { var p = e.GetPosition(Palco); pego = new(p.X - movida.X, p.Y - movida.Y); CabecaConversas.CaptureMouse(); };
        CabecaConversas.MouseMove += (_, e) => { if (pego is Point i) { var p = e.GetPosition(Palco); movida.X = p.X - i.X; movida.Y = p.Y - i.Y; } };
        CabecaConversas.MouseLeftButtonUp += (_, _) => CabecaConversas.ReleaseMouseCapture();
        CabecaConversas.LostMouseCapture += (_, _) => pego = null;
        // Fechada arrastada para fora, volta ao meio na próxima vez.
        PainelConversas.IsVisibleChanged += (_, _) => { if (!PainelConversas.IsVisible) movida.X = movida.Y = 0; };
    }

    void ZerarConversas()
    {
        abertas.Clear(); conversaRolada = "";
        Recado.Clear(); ListaConversas.Children.Clear(); FalasConversa.Children.Clear();
        PainelConversas.Visibility = Visibility.Collapsed;
    }

    void AbrirConversa(string chave)
    {
        if (!abertas.Any(c => MesmoNome(c, chave))) abertas.Add(chave);
    }

    void Conversar(string chave)
    {
        AbrirConversa(chave);
        conversaCom = chave;
        PainelConversas.Visibility = Visibility.Visible;
        DesenharConversas();
        Recado.Focus();
    }

    // Botão de mensagens da barra: abre com o que chegou e, sem nada aberto, com o histórico.
    void AlternarConversas()
    {
        if (PainelConversas.IsVisible) { PainelConversas.Visibility = Visibility.Collapsed; return; }
        var agentes = Agentes();
        foreach (var chave in novos.Keys.Select(n => Quem(n).Nome).Concat(novosAgentes.Keys)) AbrirConversa(chave);
        if (abertas.Count == 0)
            foreach (var chave in conversas.Keys.Select(n => Quem(n).Nome).Concat(agentes.Where(a => LerPv(a.Agente!).Count > 0).Select(a => a.Chave))) AbrirConversa(chave);
        conversaCom = abertas.FirstOrDefault(c => NaoLidas(c) > 0) ?? (abertas.Any(c => MesmoNome(c, conversaCom)) ? conversaCom : abertas.FirstOrDefault() ?? "");
        PainelConversas.Visibility = Visibility.Visible;
        DesenharConversas();
        Recado.Focus();
    }

    (string Nome, string Figura) Quem(string chave)
    {
        if (AgenteDaChave(chave) is AgenteSala ag) return (ag.Nome, ag.Figura);
        if (amigos.FirstOrDefault(a => MesmoNome(a.Nome, chave)) is Amigo amigo) return (amigo.Nome, amigo.Figura);
        return (conversas.GetValueOrDefault(chave.ToLowerInvariant())?.Select(m => m.De).FirstOrDefault(de => MesmoNome(de, chave)) ?? chave, "");
    }

    void DesenharConversas()
    {
        if (!PainelConversas.IsVisible) return;
        abertas.RemoveAll(c => c.StartsWith(PrefixoAgenteLocal, StringComparison.Ordinal) && AgenteDaChave(c) is null);
        if (!abertas.Any(c => MesmoNome(c, conversaCom))) conversaCom = abertas.FirstOrDefault() ?? "";
        TituloConversas.Text = abertas.Count == 0 ? "Conversas" : $"Conversas ({abertas.Count})";

        // A que está na tela conta como lida.
        if (conversaCom.Length > 0 && NaoLidas(conversaCom) > 0)
        {
            if (AgenteDaChave(conversaCom) is null) { novos.Remove(conversaCom.ToLowerInvariant()); _ = Amizade("lido", conversaCom); }
            else novosAgentes.Remove(conversaCom);
            Selos(); DesenharBarraAmigos();
        }

        ListaConversas.Children.Clear();
        foreach (var chave in abertas)
        {
            var (nome, figura) = Quem(chave);
            int quantos = NaoLidas(chave);
            var dentro = new DockPanel();
            var cabeca = Cabeca(figura); cabeca.Margin = new(0, 0, 6, 0);
            DockPanel.SetDock(cabeca, Dock.Left); dentro.Children.Add(cabeca);
            dentro.Children.Add(new TextBlock { Text = quantos > 0 ? $"{nome} ({quantos})" : nome, TextTrimming = TextTrimming.CharacterEllipsis, VerticalAlignment = VerticalAlignment.Center });
            var botao = new Button { Content = dentro, Padding = new(4, 2, 4, 2), FontSize = 11, Margin = new(0, 0, 0, 4), HorizontalContentAlignment = HorizontalAlignment.Left };
            if (MesmoNome(chave, conversaCom)) botao.Background = (Brush)FindResource("Verde");
            botao.Click += (_, _) => Conversar(chave);
            AutomationProperties.SetName(botao, $"Conversa com {nome}");
            ListaConversas.Children.Add(botao);
        }

        FalasConversa.Children.Clear(); AcoesConversa.Children.Clear();
        bool temConversa = conversaCom.Length > 0;
        Conversa.Visibility = temConversa ? Visibility.Visible : Visibility.Hidden;
        SemConversa.Visibility = temConversa ? Visibility.Collapsed : Visibility.Visible;
        if (!temConversa) return;

        var (com, figuraDele) = Quem(conversaCom);
        var agente = AgenteDaChave(conversaCom);
        ComQuem.Text = $"Conversa com {com}";
        DicaRecado.Text = $"Escreva para {com}";
        AutomationProperties.SetName(Recado, $"Mensagem para {com}");
        Recado.MaxLength = agente is null ? 200 : 1014;   // o mesmo limite do chat para pedidos a agentes

        bool trabalhando = agente is not null && agentesRodando.ContainsKey(agente.Id);
        if (TodosOsAmigos().FirstOrDefault(a => MesmoNome(a.Chave, conversaCom)) is Amigo amigo && PodeSeguir(amigo))
            AcoesConversa.Children.Add(BotaoIcone("Seguir", () => Seguir(amigo)));
        if (trabalhando)
        {
            var parar = new Button { Content = "Parar", Padding = new(10, 3, 10, 3), FontSize = 11, Margin = new(4, 0, 0, 0) };
            parar.Click += async (_, _) => await MandarAoAgente(agente!, ":parar");
            AcoesConversa.Children.Add(parar);
        }

        var falas = agente is null ? conversas.GetValueOrDefault(conversaCom.ToLowerInvariant()) ?? [] : LerPv(agente).Select(f => (f.De, f.Texto)).ToList();
        // Falas seguidas da mesma pessoa vão no mesmo balão.
        for (int i = 0; i < falas.Count;)
        {
            string de = falas[i].De;
            List<string> textos = [];
            while (i < falas.Count && falas[i].De == de) { var fala = falas[i++].Texto; textos.Add(agente is null ? fala : SemMencao(fala, eu.Nome)); }
            bool minha = MesmoNome(de, eu.Nome);
            FalasConversa.Children.Add(Balao(minha ? eu.Figura : figuraDele, de, textos, minha));
        }
        string passo = "";
        if (trabalhando)
        {
            passo = passoPv.GetValueOrDefault(agente!.Id, "");
            (pontos.Parent as Panel)?.Children.Remove(pontos);
            FalasConversa.Children.Add(Balao(figuraDele, com, passo.Length > 0 ? [passo] : [], false, pontos));
        }

        // Só rola quando entrou coisa nova, para não puxar quem está lendo lá em cima.
        string agora = $"{conversaCom}|{falas.Count}|{falas.LastOrDefault().Texto}|{trabalhando}|{passo}";
        if (agora != conversaRolada) { conversaRolada = agora; RolagemConversa.ScrollToEnd(); }
    }

    // Em particular o agente já fala com você: o "@seu-nome" no começo sobra.
    internal static string SemMencao(string texto, string nome)
    {
        var resto = System.Text.RegularExpressions.Regex.Replace(texto, $@"^\s*@{System.Text.RegularExpressions.Regex.Escape(nome)}(?![\p{{L}}\p{{N}}_])[\s,:!–—-]*", "", System.Text.RegularExpressions.RegexOptions.IgnoreCase);
        return resto.Length == 0 || resto == texto ? texto : char.ToUpper(resto[0]) + resto[1..];
    }

    // O boneco do lado do balão: o outro à esquerda, você à direita.
    FrameworkElement Balao(string figura, string nome, List<string> textos, bool minha, UIElement? fim = null)
    {
        var linha = new DockPanel { Margin = new(0, 0, 0, 8) };
        var cabeca = Cabeca(figura, minha ? 4 : 2); cabeca.VerticalAlignment = VerticalAlignment.Top;
        DockPanel.SetDock(cabeca, minha ? Dock.Right : Dock.Left); linha.Children.Add(cabeca);
        var dentro = new StackPanel();
        dentro.Children.Add(new TextBlock { Text = nome, FontWeight = FontWeights.Bold });
        // Caixa só de leitura: dá para selecionar e copiar o que o agente entregou.
        foreach (var texto in textos)
            dentro.Children.Add(new TextBox { Text = texto, IsReadOnly = true, TextWrapping = TextWrapping.Wrap, Style = (Style)FindResource("TextoDaLista") });
        if (fim is not null) dentro.Children.Add(fim);
        linha.Children.Add(new Border
        {
            Child = dentro, CornerRadius = new(6), Padding = new(8, 4, 8, 4),
            Margin = minha ? new(28, 0, 4, 0) : new(4, 0, 28, 0),
            HorizontalAlignment = minha ? HorizontalAlignment.Right : HorizontalAlignment.Left,
            Background = new SolidColorBrush(minha ? Color.FromRgb(0xdc, 0xee, 0xf7) : Color.FromRgb(0xee, 0xee, 0xee)),
        });
        return linha;
    }
}
