using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Media;

namespace HotelAurora;

sealed class PaginaQuadro
{
    public int Id { get; set; }
    public string Titulo { get; set; } = "";
    public string Texto { get; set; } = "";
    public string Autor { get; set; } = "";
    public DateTimeOffset AtualizadoEm { get; set; } = DateTimeOffset.UtcNow;
}

// Páginas do Kanban: os trabalhos longos dos agentes, para ler como um documento.
sealed partial class RepositorioQuadro
{
    const int MaxPagina = 60_000;

    public PaginaQuadro CriarPagina(string salaId, string autor, string titulo, string texto)
    {
        PaginaQuadro pagina;
        lock (trava)
        {
            var d = LerInterno(salaId);
            pagina = new() { Id = d.ProximoIdPagina++, Autor = autor, Titulo = Cortar(titulo.Trim(), 100), Texto = Cortar(texto.Trim(), MaxPagina) };
            d.Paginas.Add(pagina);
            RegistrarEvento(d, autor, $"Escreveu a página \"{pagina.Titulo}\".");
            SalvarInterno(salaId, d);
        }
        Notificar(salaId);
        return pagina;
    }

    public void SalvarPagina(string salaId, int id, string titulo, string texto)
    {
        lock (trava)
        {
            var d = LerInterno(salaId);
            if (d.Paginas.FirstOrDefault(p => p.Id == id) is not PaginaQuadro pagina) return;
            pagina.Titulo = Cortar(titulo.Trim(), 100);
            pagina.Texto = Cortar(texto, MaxPagina);
            pagina.AtualizadoEm = DateTimeOffset.UtcNow;
            SalvarInterno(salaId, d);
        }
        Notificar(salaId);
    }

    public void ExcluirPagina(string salaId, int id)
    {
        lock (trava)
        {
            var d = LerInterno(salaId);
            if (d.Paginas.RemoveAll(p => p.Id == id) == 0) return;
            SalvarInterno(salaId, d);
        }
        Notificar(salaId);
    }
}

sealed partial class QuadroJanela
{
    ListBox listaPaginas = null!;
    TextBox tituloPagina = null!, textoPagina = null!;
    DockPanel editorPagina = null!;
    (string Sala, int Id) paginaAberta;
    bool paginaMexida, desenhandoPaginas;

    TabItem CriarAbaPaginas()
    {
        var aba = new DockPanel { Margin = new(8) };
        listaPaginas = new ListBox { Width = 250, Margin = new(0, 0, 8, 0), HorizontalContentAlignment = HorizontalAlignment.Stretch };
        ScrollViewer.SetHorizontalScrollBarVisibility(listaPaginas, ScrollBarVisibility.Disabled);
        AutomationProperties.SetName(listaPaginas, "Páginas");
        listaPaginas.SelectionChanged += (_, _) =>
        {
            if (desenhandoPaginas || listaPaginas.SelectedItem is not ListBoxItem { Tag: int id }) return;
            paginaMexida = false;
            paginaAberta = (salaId, id);
            DesenharPaginas(repo.Carregar(salaId));
        };
        DockPanel.SetDock(listaPaginas, Dock.Left);
        aba.Children.Add(listaPaginas);

        editorPagina = new DockPanel();
        tituloPagina = new TextBox { FontSize = 16, FontWeight = FontWeights.Bold, Padding = new(8, 5, 8, 5), BorderBrush = Cor("#14232a"), BorderThickness = new(2), Margin = new(0, 0, 0, 6) };
        AutomationProperties.SetName(tituloPagina, "Título da página");
        DockPanel.SetDock(tituloPagina, Dock.Top);
        editorPagina.Children.Add(tituloPagina);

        var rodape = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, Margin = new(0, 6, 0, 0) };
        var excluir = Botao("Excluir", "#e9e6dc", () =>
        {
            if (Dialogo.Show(this, "Excluir esta página?", "Páginas", MessageBoxButton.YesNo, MessageBoxImage.Question) != MessageBoxResult.Yes) return;
            paginaMexida = false;
            repo.ExcluirPagina(salaId, paginaAberta.Id);
        }, padding: new(10, 4, 10, 4));
        excluir.Margin = new(0, 0, 8, 0);
        rodape.Children.Add(excluir);
        rodape.Children.Add(Botao("Salvar", "#b4e48b", () =>
        {
            paginaMexida = false;
            repo.SalvarPagina(salaId, paginaAberta.Id, tituloPagina.Text, textoPagina.Text);
        }, padding: new(12, 4, 12, 4)));
        DockPanel.SetDock(rodape, Dock.Bottom);
        editorPagina.Children.Add(rodape);

        textoPagina = new TextBox { AcceptsReturn = true, TextWrapping = TextWrapping.Wrap, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, VerticalContentAlignment = VerticalAlignment.Top, Padding = new(14, 10, 14, 10), FontSize = 13, Background = Brushes.White, BorderBrush = Cor("#14232a"), BorderThickness = new(2) };
        AutomationProperties.SetName(textoPagina, "Texto da página");
        editorPagina.Children.Add(textoPagina);
        aba.Children.Add(editorPagina);

        tituloPagina.TextChanged += (_, _) => { if (!desenhandoPaginas) paginaMexida = true; };
        textoPagina.TextChanged += (_, _) => { if (!desenhandoPaginas) paginaMexida = true; };
        return new TabItem { Header = "Páginas", Content = aba };
    }

    void DesenharPaginas(DadosQuadro dados)
    {
        if (paginaAberta.Sala != salaId) { paginaAberta = (salaId, 0); paginaMexida = false; }
        var paginas = dados.Paginas.OrderByDescending(p => p.AtualizadoEm).ToList();
        var aberta = paginas.FirstOrDefault(p => p.Id == paginaAberta.Id) ?? paginas.FirstOrDefault();

        desenhandoPaginas = true;
        listaPaginas.Items.Clear();
        foreach (var p in paginas)
        {
            var linha = new StackPanel();
            linha.Children.Add(new TextBlock { Text = p.Titulo, FontWeight = FontWeights.Bold, TextWrapping = TextWrapping.Wrap });
            linha.Children.Add(new TextBlock { Text = $"{p.Autor}, {p.AtualizadoEm.ToLocalTime():dd/MM HH:mm}", FontSize = 10, Foreground = Cor("#6b797e") });
            var item = new ListBoxItem { Content = linha, Tag = p.Id, Padding = new(6, 5, 6, 5), IsSelected = p.Id == aberta?.Id };
            AutomationProperties.SetName(item, $"{p.Titulo}, por {p.Autor}");
            listaPaginas.Items.Add(item);
        }
        editorPagina.Visibility = aberta is null ? Visibility.Hidden : Visibility.Visible;
        // Quem está escrevendo não perde o texto quando o quadro muda.
        if (aberta is not null && (!paginaMexida || aberta.Id != paginaAberta.Id))
        {
            paginaAberta = (salaId, aberta.Id);
            tituloPagina.Text = aberta.Titulo;
            textoPagina.Text = aberta.Texto;
            paginaMexida = false;
        }
        desenhandoPaginas = false;
    }
}

public partial class Janela
{
    const int RespostaLonga = 600;   // acima disso vira página em vez de encher o chat

    internal static bool PedidoLongo(string pedido)
    {
        string p = MemoriaAgente.Simples(pedido);
        return !Regex.IsMatch(p, @"\btarefas?\b", RegexOptions.IgnoreCase)   // "cria uma tarefa para..." se resolve na hora
            && Regex.IsMatch(p, @"\b(relatorio|pesquis\w*|documento|artigo|redacao|resumo completo|texto sobre|plano|guia|tutorial|manual|roteiro|proposta|analise|estudo|apostila|lista completa)\b", RegexOptions.IgnoreCase);
    }

    // A primeira linha do documento, se for um título; senão, o que foi pedido.
    internal static string TituloDaPagina(string resposta, string pedido)
    {
        string primeira = resposta.Trim().Split('\n')[0].Trim().Trim('#', '*', ' ', ':');
        string titulo = primeira.Length is > 0 and <= 90 ? primeira : pedido.ReplaceLineEndings(" ").Trim();
        return titulo.Length > 90 ? titulo[..89].TrimEnd() + "…" : titulo;
    }
}
