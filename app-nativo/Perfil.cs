using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;

namespace HotelAurora;

// Clique num boneco, como no Habbo antigo: cartão dele no canto (nome, boneco, lema) e as ações num balão sobre a cabeça.
public partial class Janela
{
    Boneco? vendo;   // quem está no cartão
    bool balaoAberto, balaoRecolhido;
    string paginaBalao = "";   // no seu boneco: "", "Dançar" ou "Expressões"

    void LigarPerfil()
    {
        FecharCartao.Content = Icone.Novo("Fechar", 7, Brushes.White);
        FecharCartao.Click += (_, _) => FecharPerfil();
        RecolherBalao.Click += (_, _) => { balaoRecolhido = !balaoRecolhido; DesenharPerfil(); };
        LapisLema.Content = Icone.Novo("Lapis", 12, new SolidColorBrush(Color.FromRgb(0xff, 0xd2, 0x3f)));
        LapisLema.Click += (_, _) => EditarLema();
        LemaCartao.MouseLeftButtonUp += (_, _) => { if (vendo == eu) EditarLema(); };
        CampoLema.LostKeyboardFocus += async (_, _) => await SalvarLema();
        // Preview: o Esc daqui não pode chegar ao atalho da sala.
        CampoLema.PreviewKeyDown += async (_, e) =>
        {
            if (e.Key is not (Key.Enter or Key.Escape)) return;
            e.Handled = true;
            if (e.Key == Key.Escape) CampoLema.Text = eu.Lema;
            await SalvarLema();
        };
    }

    void MostrarPerfil(Boneco b)
    {
        _ = SalvarLema();
        Alternar(null);   // os painéis ocupam o mesmo canto
        vendo = b; balaoAberto = true; paginaBalao = "";
        PainelPerfil.Visibility = Visibility.Visible;
        DesenharPerfil();
        _ = AtualizarAmigos();
    }

    void FecharPerfil()
    {
        _ = SalvarLema();
        vendo = null;
        PainelPerfil.Visibility = BalaoBoneco.Visibility = Visibility.Collapsed;
    }

    void EditarLema()
    {
        CampoLema.Text = eu.Lema;
        LemaCartao.Visibility = Visibility.Collapsed; CampoLema.Visibility = Visibility.Visible;
        CampoLema.Focus(); CampoLema.SelectAll();
    }

    async Task SalvarLema()
    {
        if (CampoLema.Visibility != Visibility.Visible) return;
        CampoLema.Visibility = Visibility.Collapsed; LemaCartao.Visibility = Visibility.Visible;
        string lema = CampoLema.Text.Trim();
        if (lema == eu.Lema) return;
        eu.Lema = lema;
        DesenharPerfil();
        rede.EnviarBoneco(eu);   // quem está no quarto vê na hora
        var (codigo, _) = await rede.Pedir("/conta", new { acao = "salvar", estado = new { lema } });
        if (codigo != 200) Avisar("O lema não foi salvo no hotel.");
    }

    void DesenharPerfil()
    {
        if (vendo is not Boneco b) return;
        if (!motor.Bonecos.Contains(b)) { FecharPerfil(); return; }   // saiu do quarto
        bool meu = b == eu;
        NomeCartao.Text = NomeBalao.Text = b.Nome;
        CorpoCartao.Child = Retrato(b.Figura, 4, new Int32Rect(48, 48, 64, 104));
        LemaCartao.Text = b.Lema.Length > 0 ? b.Lema : meu ? "Clique para escrever" : "";
        LemaCartao.Cursor = meu ? Cursors.IBeam : Cursors.Arrow;
        LapisLema.Visibility = meu ? Visibility.Visible : Visibility.Collapsed;
        CaixaLema.Visibility = meu || b.Lema.Length > 0 ? Visibility.Visible : Visibility.Collapsed;
        bool agente = b.Sessao?.StartsWith(PrefixoAgenteLocal, StringComparison.Ordinal) == true;
        InfoCartao.Text = agente && AgenteDaChave(b.Sessao!) is AgenteSala ag && agentesRodando.ContainsKey(ag.Id) ? "Trabalhando agora" : "";
        InfoCartao.Visibility = InfoCartao.Text.Length > 0 ? Visibility.Visible : Visibility.Collapsed;

        AcoesBalao.Children.Clear();
        if (meu) MinhasAcoes();
        else if (agente) AcoesDoAgente(b.Sessao!);
        else if (b.Sessao is not null && !b.Sessao.StartsWith(PrefixoWired, StringComparison.Ordinal)) AcoesDaPessoa(b.Nome);
        AcoesBalao.Visibility = balaoRecolhido ? Visibility.Collapsed : Visibility.Visible;
        RecolherBalao.Content = Icone.Novo(balaoRecolhido ? "Cima" : "Baixo", 9, Brushes.White);
        AutomationProperties.SetName(RecolherBalao, balaoRecolhido ? "Mostrar ações" : "Recolher ações");
        BalaoBoneco.Visibility = balaoAberto ? Visibility.Visible : Visibility.Collapsed;
        PosicionarBalao();
    }

    // Acompanha o boneco pela sala, sem sair da janela.
    void PosicionarBalao()
    {
        if (vendo is not Boneco b || !BalaoBoneco.IsVisible) return;
        var (x, y) = Cabeca(b);
        double largura = BalaoBoneco.Width, altura = BalaoBoneco.ActualHeight;
        Canvas.SetLeft(BalaoBoneco, Math.Round(Math.Clamp(x - largura / 2, 4, Math.Max(4, Palco.ActualWidth - largura - 4))));
        double folga = estados.TryGetValue(b, out var e) ? e.ActualHeight + 4 : 2;   // não tampa o "trabalhando..."
        Canvas.SetTop(BalaoBoneco, Math.Round(Math.Max(4, y - altura - folga)));
    }

    void MinhasAcoes()
    {
        if (paginaBalao == "Dançar")
            for (int i = 0; i <= 4; i++) { int n = i; LinhaBalao(n == 0 ? "Parar de dançar" : $"Dança {n}", () => Agir("Dançar", n)); }
        else if (paginaBalao == "Expressões")
            foreach (var g in new[] { eu.Dormindo ? "Acordar" : "Dormir", "Beijo", "Rir", "Curtir", "Pular" }) LinhaBalao(g, () => Agir(g));
        else
        {
            LinhaBalao("Dançar", () => AbrirPagina("Dançar"), fecha: false, icone: "Direita");
            LinhaBalao("Expressões", () => AbrirPagina("Expressões"), fecha: false, icone: "Direita");
            LinhaBalao("Visual", AbrirVisual);
            if (eu.Item > 0) LinhaBalao("Largar item", () => { eu.Item = 0; rede.EnviarBoneco(eu); });
            foreach (var g in new[] { "Acenar", eu.NoChao || eu.Base != "std" ? "Levantar" : "Sentar" }) LinhaBalao(g, () => Agir(g));
            for (int i = 0; i < menuDoBoneco.Length; i++) { int k = i; LinhaBalao(menuDoBoneco[i], () => MandarAoWired("menu", new() { ["onde"] = "avatar", ["k"] = k })); }
            LinhaBalao("Centralizar", () => { if (!cameraTravada) motor.Centralizar(eu); });
            return;
        }
        LinhaBalao("Voltar", () => AbrirPagina(""), fecha: false, icone: "Esquerda");
    }

    void AbrirPagina(string pagina) { paginaBalao = pagina; DesenharPerfil(); }

    void AcoesDoAgente(string chave)
    {
        if (AgenteDaChave(chave) is not AgenteSala ag) return;
        LinhaBalao("Mensagem", () => Conversar(chave));
        LinhaBalao("Chamar no chat", () => NoChat($"@{ag.Apelido} "));
        if (agentesRodando.ContainsKey(ag.Id)) LinhaBalao("Parar", () => PararAgente(ag));
        LinhaBalao("Memória", () => AbrirDialogoMemoria(ag));
        LinhaBalao("Editar", () => AbrirDialogoAgente(ag));
    }

    void AcoesDaPessoa(string nome)
    {
        if (dono && paginaBalao == "Moderar") { AcoesDeModerador(nome); return; }
        if (amigos.Any(a => MesmoNome(a.Nome, nome))) LinhaBalao("Mensagem", () => Conversar(nome));
        else if (pedidos.Any(p => MesmoNome(p, nome))) LinhaBalao("Aceitar amizade", () => _ = Amizade("aceitar", nome));
        else if (enviados.Any(p => MesmoNome(p, nome))) LinhaBalao("Pedido enviado", null);
        else LinhaBalao("Adicionar amigo", () => _ = Amizade("pedir", nome, $"Pedido enviado para {nome}."));
        LinhaBalao("Sussurrar", () => NoChat($":sussurrar {nome} "));
        if (vendo?.Sessao is string sessao) LinhaBalao("Trocar móveis", () => _ = IniciarTroca(sessao));
        if (dono) LinhaBalao("Moderar", () => AbrirPagina("Moderar"), fecha: false, icone: "Direita");
    }

    // Uma linha do balão; escolhida a ação, o balão some e o cartão fica.
    void LinhaBalao(string texto, Action? faz, bool fecha = true, string? icone = null)
    {
        var botao = new Button { Content = icone is null ? texto : Icone.Com(icone, texto, 9, Brushes.White), Style = (Style)FindResource("LinhaBalao"), IsEnabled = faz is not null };
        AutomationProperties.SetName(botao, texto);
        botao.Click += (_, _) =>
        {
            if (fecha) { balaoAberto = false; BalaoBoneco.Visibility = Visibility.Collapsed; }
            faz!();
        };
        AcoesBalao.Children.Add(botao);
    }

    void NoChat(string texto)
    {
        Fala.Text = texto;
        Fala.CaretIndex = Fala.Text.Length;
        Fala.Focus();
    }
}
