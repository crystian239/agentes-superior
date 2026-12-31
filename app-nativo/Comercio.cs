using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Data;

namespace HotelAurora;

internal sealed record Oferta(string Id, string Classe, string Nome, string Vendedor, string VendedorId, int Preco, double Criada);

internal sealed record LadoTroca(string Id, string Nome, List<string> Itens, int Creditos, bool Aceito, bool Confirmado)
{
    public static LadoTroca Ler(JsonElement l) => new(l.Texto("id") ?? "", l.Texto("nome") ?? "", [.. l.Lista("itens").Select(i => i.ToString())], l.Int("creditos"), l.Int("aceito") != 0, l.Int("confirmado") != 0);
}

/// <summary>A troca ao vivo vista de um dos lados. Quem confere e move os móveis é o servidor.</summary>
internal sealed record EstadoTroca(string Id, LadoTroca Eu, LadoTroca Outro, bool Concluida, bool Cancelada)
{
    public bool PodeConfirmar => Eu.Aceito && Outro.Aceito && !Eu.Confirmado && !Concluida && !Cancelada;

    public static EstadoTroca? Ler(JsonElement t, string? meuId)
    {
        if (t.Texto("id") is not string id || t.Campo("a") is not JsonElement a || t.Campo("b") is not JsonElement b) return null;
        var (ladoA, ladoB) = (LadoTroca.Ler(a), LadoTroca.Ler(b));
        if (meuId is null || ladoA.Id != meuId && ladoB.Id != meuId) return null;
        var (eu, outro) = ladoA.Id == meuId ? (ladoA, ladoB) : (ladoB, ladoA);
        return new(id, eu, outro, t.Int("concluida") != 0, t.Int("cancelada") != 0);
    }
}

// Mercado e troca ao vivo. Os móveis saem e entram no inventário pelo servidor ("entregar"): aqui só se mostra o que ele devolve.
partial class Janela
{
    Window? janelaMercado, janelaTroca;
    EstadoTroca? troca;
    string? trocaFechada;
    Action<EstadoTroca>? desenharTroca;

    internal static List<Oferta> FiltrarOfertas(IEnumerable<Oferta> ofertas, string texto, string ordem)
    {
        string busca = Simples(texto);
        var achadas = ofertas.Where(o => Simples($"{o.Nome} {o.Classe}").Contains(busca));
        return [.. ordem == "barato" ? achadas.OrderBy(o => o.Preco) : ordem == "caro" ? achadas.OrderByDescending(o => o.Preco) : achadas.OrderByDescending(o => o.Criada)];
    }

    sealed record Opcao(Mobilia Info, int Quantos)
    {
        public override string ToString() => $"{Info.Nome} ({Quantos})";
    }

    void EncherInventario(ComboBox caixa)
    {
        string? antes = (caixa.SelectedItem as Opcao)?.Info.Classe;
        caixa.Items.Clear();
        foreach (var (info, n, _) in inventario) caixa.Items.Add(new Opcao(info, n));
        caixa.SelectedItem = caixa.Items.Cast<Opcao>().FirstOrDefault(o => o.Info.Classe == antes) ?? caixa.Items.Cast<Opcao>().FirstOrDefault();
    }

    async Task<bool> AtualizarInventario()
    {
        var (codigo, r) = await rede.Pedir("/economia", new { acao = "inventario" });
        if (codigo != 200) return false;
        Carteira(r); LerInventario(r); Listar();
        return true;
    }

    // ---------- Mercado

    void AbrirMercado()
    {
        if (motor?.Sala is null) return;
        if (janelaMercado is not null) { janelaMercado.Activate(); return; }
        List<Oferta> ofertas = [];
        bool negociando = false;
        var saldo = new TextBlock { Foreground = CorHex("#56666c"), Margin = new(0, 0, 0, 8) };
        var busca = Nomeado(new TextBox { Width = 270, Margin = new(0, 0, 8, 0) }, "Buscar no mercado");
        busca.ToolTip = "Buscar no mercado";
        var ordem = Nomeado(new ComboBox { Width = 140 }, "Ordem");
        foreach (var o in new[] { "Mais barato", "Mais caro", "Recente" }) ordem.Items.Add(o);
        ordem.SelectedIndex = 0;
        var lista = new StackPanel();
        var meus = Nomeado(new ComboBox { Width = 230, Margin = new(0, 0, 8, 0) }, "Móvel para anunciar");
        var preco = Nomeado(new TextBox { Width = 60, MaxLength = 6, Text = "5", Margin = new(0, 0, 8, 0) }, "Preço em créditos");
        var anunciar = new Button { Content = "Anunciar", Background = CorHex("#b4e48b") };
        var estado = LinhaDeEstado();

        void Desenhar()
        {
            saldo.Text = Saldo.Text;
            lista.Children.Clear();
            var achadas = FiltrarOfertas(ofertas, busca.Text, ordem.SelectedIndex switch { 0 => "barato", 1 => "caro", _ => "recente" });
            if (achadas.Count == 0) lista.Children.Add(new TextBlock { Text = "Nenhuma oferta encontrada." });
            foreach (var o in achadas.Take(PorVez))
            {
                bool meu = o.VendedorId == minhaConta;
                var icone = new Image { Width = 36, Height = 36, StretchDirection = StretchDirection.DownOnly, Margin = new(0, 0, 8, 0) };
                if (catalogo.Ver(o.Classe) is Mobilia info)
                {
                    var item = new Item(info, 0, false);
                    icone.SetBinding(Image.SourceProperty, new Binding(nameof(Item.Icone)) { Source = item });
                    _ = PorIcone(item);
                }
                var botao = Nomeado(new Button { Content = meu ? "Cancelar" : "Comprar", IsEnabled = !negociando, VerticalAlignment = VerticalAlignment.Center }, $"{(meu ? "Cancelar anúncio de" : "Comprar")} {o.Nome} por {o.Preco} créditos");
                botao.Click += async (_, _) => await Negociar(new { acao = meu ? "cancelar_mercado" : "comprar_mercado", id = o.Id, entregar = true },
                    meu ? "Anúncio cancelado; o móvel voltou ao inventário." : $"Você comprou {o.Nome} por {o.Preco}c.", meu ? null : "moeda");
                var linha = new DockPanel { Margin = new(0, 0, 0, 6), Children = { icone, botao, new StackPanel { VerticalAlignment = VerticalAlignment.Center, Children = {
                    new TextBlock { Text = o.Nome, FontWeight = FontWeights.Bold, TextTrimming = TextTrimming.CharacterEllipsis },
                    new TextBlock { Text = $"{o.Preco}c, {o.Vendedor}", Foreground = CorHex("#56666c"), FontSize = 11 } } } } };
                DockPanel.SetDock(icone, Dock.Left); DockPanel.SetDock(botao, Dock.Right);
                lista.Children.Add(linha);
            }
            anunciar.IsEnabled = !negociando && meus.Items.Count > 0;
        }

        async Task Atualizar()
        {
            var (codigo, r) = await rede.Pedir("/economia");
            if (codigo != 200) { estado.Text = "O mercado não respondeu."; return; }
            ofertas = LerOfertas(r);
            Carteira(r);
            if (!await AtualizarInventario()) estado.Text = "Não consegui ler o seu inventário.";
            EncherInventario(meus);
            Desenhar();
        }

        async Task Negociar(object corpo, string feito, string? som = null)
        {
            if (negociando) return;
            negociando = true; Desenhar();
            var (codigo, r) = await rede.Pedir("/economia", corpo);
            negociando = false;
            if (codigo is 200 or 201)
            {
                ofertas = LerOfertas(r);
                Carteira(r); LerInventario(r); Listar(); EncherInventario(meus);
                if (som is not null) { Som.Tocar(som); Avancar("comerciante"); }
                estado.Text = feito;
                Desenhar();
                return;
            }
            estado.Text = r.Texto("erro") ?? "O mercado não respondeu. Confira o inventário antes de tentar de novo.";
            await Atualizar();
        }

        busca.TextChanged += (_, _) => Desenhar();
        ordem.SelectionChanged += (_, _) => Desenhar();
        anunciar.Click += async (_, _) =>
        {
            if (meus.SelectedItem is not Opcao o) return;
            if (!int.TryParse(preco.Text, out int valor)) { estado.Text = "Escreva o preço em créditos."; return; }
            await Negociar(new { acao = "anunciar", classe = o.Info.Classe, nome = o.Info.Nome, preco = valor, entregar = true }, $"{o.Info.Nome} anunciado por {valor}c.");
        };

        janelaMercado = JanelaSolta("Mercado", 470, new StackPanel
        {
            Margin = new(16),
            Children =
            {
                saldo,
                new StackPanel { Orientation = Orientation.Horizontal, Margin = new(0, 0, 0, 8), Children = { busca, ordem } },
                new ScrollViewer { Height = 320, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Content = lista },
                new TextBlock { Text = "Anunciar um móvel do inventário", FontWeight = FontWeights.Bold, Margin = new(0, 8, 0, 6) },
                new StackPanel { Orientation = Orientation.Horizontal, Children = { meus, preco, anunciar } },
                estado,
            },
        });
        janelaMercado.Closed += (_, _) => janelaMercado = null;
        janelaMercado.Show();
        _ = Atualizar();
    }

    static List<Oferta> LerOfertas(JsonElement r) =>
        [.. r.Lista("mercado").Select(o => new Oferta(o.Texto("id") ?? "", o.Texto("classe") ?? "", o.Texto("nome") ?? "", o.Texto("vendedor") ?? "", o.Texto("vendedorId") ?? "", o.Int("preco"), o.Num("criada") ?? 0))];

    // ---------- Troca ao vivo

    async Task IniciarTroca(string paraId)
    {
        if (janelaTroca is not null) { janelaTroca.Activate(); Avisar("Termine a troca que já está aberta."); return; }
        if (rede.Chave is null) { Avisar("Sem conexão com o hotel. Tente de novo em instantes."); return; }
        var (codigo, r) = await rede.Pedir("/troca", new { acao = "iniciar", chave = rede.Chave, paraId });
        if (codigo != 201) Avisar(r.Texto("erro") ?? (codigo == 404 ? "Essa pessoa não pode trocar agora." : "Não deu para começar a troca."));
    }

    void CancelarTroca(string id)
    {
        if (rede.Chave is not null) _ = rede.Pedir("/troca", new { acao = "cancelar", chave = rede.Chave, id });
    }

    // Some com a janela sem mandar nada: a troca já acabou do lado do servidor.
    void EsquecerTroca()
    {
        trocaFechada = troca?.Id ?? trocaFechada;
        troca = null;
        janelaTroca?.Close();
    }

    void ReceberTroca(JsonElement t)
    {
        if (EstadoTroca.Ler(t, rede.Id) is not { } e || e.Id == trocaFechada) return;
        bool acabou = e.Concluida || e.Cancelada;
        if (troca is not null && troca.Id != e.Id)
        {
            if (!acabou) CancelarTroca(e.Id);
            return;
        }
        if (acabou)
        {
            if (troca is null) return;
            EsquecerTroca();
            Avisar(e.Concluida ? $"Troca com {e.Outro.Nome} concluída!" : "A troca foi cancelada.");
            if (e.Concluida) { Avancar("comerciante"); _ = AtualizarInventario(); }
            return;
        }
        if (troca is null)
        {
            if (bloqueados.Contains(Simples(e.Outro.Nome))) { CancelarTroca(e.Id); return; }
            troca = e;
            AbrirJanelaTroca();
        }
        troca = e;
        desenharTroca?.Invoke(e);
    }

    void AbrirJanelaTroca()
    {
        string NomeDe(string classe) => catalogo.Ver(classe)?.Nome ?? classe;
        var tituloMeu = new TextBlock { FontWeight = FontWeights.Bold, Margin = new(0, 0, 0, 4) };
        var minhas = new WrapPanel { MinHeight = 30 };
        var tituloDele = new TextBlock { FontWeight = FontWeights.Bold, Margin = new(0, 10, 0, 4), TextWrapping = TextWrapping.Wrap };
        var dele = new WrapPanel { MinHeight = 30 };
        var meus = Nomeado(new ComboBox { Width = 240, Margin = new(0, 0, 8, 0) }, "Móvel para ofertar");
        var ofertar = new Button { Content = "Ofertar" };
        var creditos = Nomeado(new TextBox { Width = 80, MaxLength = 9, Text = "0", Margin = new(0, 0, 8, 0) }, "Créditos que você oferece");
        var definir = new Button { Content = "Definir créditos" };
        var estado = LinhaDeEstado();
        var aceitar = new Button { Content = "Aceitar", Margin = new(0, 0, 8, 0) };
        var confirmar = new Button { Content = "Confirmar troca", Background = CorHex("#b4e48b"), Margin = new(0, 0, 8, 0), IsEnabled = false };
        var cancelar = new Button { Content = "Cancelar", Background = CorHex("#ffd2d2") };

        async Task Agir(object corpo)
        {
            var (codigo, r) = await rede.Pedir("/troca", corpo);
            if (codigo != 200) estado.Text = r.Texto("erro") ?? "O hotel não respondeu.";
        }
        ofertar.Click += async (_, _) => { if (troca is { } t && meus.SelectedItem is Opcao o) await Agir(new { acao = "adicionar", chave = rede.Chave, id = t.Id, classe = o.Info.Classe }); };
        definir.Click += async (_, _) =>
        {
            if (troca is not { } t) return;
            if (!int.TryParse(creditos.Text, out int valor) || valor < 0) { estado.Text = "Escreva quantos créditos."; return; }
            await Agir(new { acao = "creditos", chave = rede.Chave, id = t.Id, valor });
        };
        aceitar.Click += async (_, _) => { if (troca is { } t) await Agir(new { acao = "aceitar", chave = rede.Chave, id = t.Id }); };
        confirmar.Click += async (_, _) => { if (troca is { } t) await Agir(new { acao = "confirmar", chave = rede.Chave, id = t.Id }); };

        desenharTroca = e =>
        {
            tituloMeu.Text = $"Sua oferta ({e.Eu.Creditos}c, {(e.Eu.Confirmado ? "confirmada" : e.Eu.Aceito ? "aceita" : "pendente")})";
            tituloDele.Text = $"Oferta de {e.Outro.Nome} ({e.Outro.Creditos}c, {(e.Outro.Confirmado ? "confirmada" : e.Outro.Aceito ? "aceita" : "pendente")})";
            minhas.Children.Clear();
            for (int i = 0; i < e.Eu.Itens.Count; i++)
            {
                int indice = i;
                var b = Nomeado(new Button { Content = NomeDe(e.Eu.Itens[i]), ToolTip = "Tirar da oferta", Margin = new(0, 0, 4, 4) }, $"Tirar {NomeDe(e.Eu.Itens[i])} da oferta");
                b.Click += async (_, _) => await Agir(new { acao = "remover", chave = rede.Chave, id = e.Id, indice });
                minhas.Children.Add(b);
            }
            dele.Children.Clear();
            foreach (var c in e.Outro.Itens) dele.Children.Add(new Border { BorderBrush = CorHex("#14232a"), BorderThickness = new(1), CornerRadius = new(5), Padding = new(6, 3, 6, 3), Margin = new(0, 0, 4, 4), Child = new TextBlock { Text = NomeDe(c) } });
            ofertar.IsEnabled = meus.Items.Count > 0 && e.Eu.Itens.Count < 9;
            aceitar.Content = e.Eu.Aceito ? "Desfazer aceite" : "Aceitar";
            confirmar.IsEnabled = e.PodeConfirmar;
            estado.Text = e.Eu.Confirmado ? "Esperando a outra pessoa confirmar." : "";
        };

        var janela = JanelaSolta($"Troca com {troca!.Outro.Nome}", 420, new StackPanel
        {
            Margin = new(16),
            Children =
            {
                tituloMeu, minhas,
                new StackPanel { Orientation = Orientation.Horizontal, Margin = new(0, 6, 0, 6), Children = { meus, ofertar } },
                new StackPanel { Orientation = Orientation.Horizontal, Children = { creditos, definir } },
                tituloDele, dele,
                new StackPanel { Orientation = Orientation.Horizontal, Margin = new(0, 12, 0, 0), Children = { aceitar, confirmar, cancelar } },
                estado,
            },
        });
        cancelar.Click += (_, _) => janela.Close();
        janela.Closed += (_, _) =>
        {
            if (troca is { } t) { trocaFechada = t.Id; troca = null; CancelarTroca(t.Id); }
            janelaTroca = null; desenharTroca = null;
        };
        janelaTroca = janela;
        janela.Show();
        _ = Carregar();

        async Task Carregar()
        {
            if (!await AtualizarInventario()) { estado.Text = "Não consegui ler o seu inventário."; return; }
            EncherInventario(meus);
            if (troca is { } t) desenharTroca?.Invoke(t);
        }
    }
}
