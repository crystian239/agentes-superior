using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;

namespace HotelAurora;

/// <summary>Janela de atualização do Hotel Aurora com notas da release e barra de progresso.</summary>
sealed class TelaAtualizacao : Window
{
    readonly ReleaseDisponivel release;
    readonly ProgressBar barra;
    readonly TextBlock status;
    readonly Button btnAtualizar;
    readonly Button btnCancelar;
    readonly Button btnPagina;
    CancellationTokenSource? cts;
    bool atualizando;
    public bool ReiniciarAgora { get; private set; }

    public TelaAtualizacao(Window? dono, ReleaseDisponivel release)
    {
        this.release = release;
        Title = "Atualização do Hotel Aurora";
        Width = 500;
        Height = 420;
        MinWidth = 420;
        MinHeight = 320;
        ResizeMode = ResizeMode.NoResize;
        WindowStartupLocation = dono is null ? WindowStartupLocation.CenterScreen : WindowStartupLocation.CenterOwner;
        if (dono is not null) Owner = dono;

        bool podeAuto = Atualizacao.PodeSubstituirExecutavel() && !string.IsNullOrWhiteSpace(release.ExecutavelUrl);
        string versaoAtual = "v" + Atualizacao.VersaoAtual().ToString(3);

        var raiz = new Grid { Margin = new(16) };
        raiz.RowDefinitions.Add(new() { Height = GridLength.Auto });
        raiz.RowDefinitions.Add(new() { Height = new(1, GridUnitType.Star) });
        raiz.RowDefinitions.Add(new() { Height = GridLength.Auto });
        raiz.RowDefinitions.Add(new() { Height = GridLength.Auto });

        // Cabeçalho com versões
        var cabecalho = new StackPanel { Margin = new(0, 0, 0, 12) };
        cabecalho.Children.Add(new TextBlock
        {
            Text = "Nova versão disponível",
            FontSize = 16,
            FontWeight = FontWeights.SemiBold,
        });
        cabecalho.Children.Add(new TextBlock
        {
            Text = $"Da {versaoAtual} para a {release.Tag}",
            Margin = new(0, 4, 0, 0),
            Opacity = 0.85,
        });
        Grid.SetRow(cabecalho, 0);
        raiz.Children.Add(cabecalho);

        // Notas da versão
        string textoNotas = LimparMarkdown(!string.IsNullOrWhiteSpace(release.NotasCompletas) ? release.NotasCompletas
            : !string.IsNullOrWhiteSpace(release.Notas) ? release.Notas
            : "Sem notas adicionais para esta versão.");
        var caixaNotas = new TextBox
        {
            Text = textoNotas,
            IsReadOnly = true,
            TextWrapping = TextWrapping.Wrap,
            VerticalScrollBarVisibility = ScrollBarVisibility.Auto,
            Padding = new(10),
            FontFamily = new FontFamily("Verdana, Segoe UI"),
            FontSize = 11.5,
            Margin = new(0, 0, 0, 12),
        };
        Grid.SetRow(caixaNotas, 1);
        raiz.Children.Add(caixaNotas);

        // Barra de progresso e status
        var painelProgresso = new StackPanel { Margin = new(0, 0, 0, 14) };
        barra = new ProgressBar { Height = 16, Minimum = 0, Maximum = 100, Value = 0 };
        status = new TextBlock
        {
            Text = podeAuto
                ? "Pronto para baixar e instalar a atualização automaticamente."
                : "Abra a página da release para baixar manualmente.",
            Margin = new(0, 6, 0, 0),
            TextWrapping = TextWrapping.Wrap,
            Opacity = 0.9,
        };
        painelProgresso.Children.Add(barra);
        painelProgresso.Children.Add(status);
        Grid.SetRow(painelProgresso, 2);
        raiz.Children.Add(painelProgresso);

        // Botões
        var botoes = new DockPanel { LastChildFill = false };
        btnPagina = new Button { Content = "Abrir no GitHub", Padding = new(12, 6, 12, 6) };
        btnPagina.Click += (_, _) => Atualizacao.AbrirPagina(release);
        DockPanel.SetDock(btnPagina, Dock.Left);
        botoes.Children.Add(btnPagina);

        btnAtualizar = new Button
        {
            Content = podeAuto ? "Atualizar agora" : "Baixar no GitHub",
            Padding = new(14, 6, 14, 6),
            Margin = new(8, 0, 0, 0),
            IsDefault = true,
        };
        btnAtualizar.Click += async (_, _) =>
        {
            if (!podeAuto) { Atualizacao.AbrirPagina(release); return; }
            await IniciarDownloadAsync();
        };
        DockPanel.SetDock(btnAtualizar, Dock.Right);
        botoes.Children.Add(btnAtualizar);

        btnCancelar = new Button { Content = "Agora não", Padding = new(12, 6, 12, 6), IsCancel = true };
        btnCancelar.Click += (_, _) =>
        {
            if (atualizando) { cts?.Cancel(); return; }
            Close();
        };
        DockPanel.SetDock(btnCancelar, Dock.Right);
        botoes.Children.Add(btnCancelar);

        Grid.SetRow(botoes, 3);
        raiz.Children.Add(botoes);

        Content = raiz;
        Closing += (_, _) => cts?.Cancel();
    }

    async Task IniciarDownloadAsync()
    {
        atualizando = true;
        btnAtualizar.IsEnabled = false;
        btnPagina.IsEnabled = false;
        btnCancelar.Content = "Cancelar";
        barra.IsIndeterminate = false;
        barra.Value = 0;
        status.Text = "Conectando ao GitHub…";
        cts = new CancellationTokenSource();

        var progresso = new Progress<(long Baixado, long? Total)>(p =>
        {
            if (p.Total is long total && total > 0)
            {
                double pct = Math.Min(100, p.Baixado * 100.0 / total);
                barra.IsIndeterminate = false;
                barra.Value = pct;
                status.Text = $"Baixando… {FormatarBytes(p.Baixado)} / {FormatarBytes(total)} ({pct:0}%)";
            }
            else
            {
                barra.IsIndeterminate = true;
                status.Text = $"Baixando… {FormatarBytes(p.Baixado)}";
            }
        });

        try
        {
            await Atualizacao.BaixarEAplicarAsync(release, progresso, cts.Token);
            barra.IsIndeterminate = false;
            barra.Value = 100;
            status.Text = "Download concluído. Reiniciando para aplicar a atualização…";
            ReiniciarAgora = true;
            await Task.Delay(500);
            Close();
        }
        catch (OperationCanceledException)
        {
            barra.IsIndeterminate = false;
            barra.Value = 0;
            status.Text = "Download cancelado.";
        }
        catch (Exception ex)
        {
            barra.IsIndeterminate = false;
            status.Text = $"Erro ao atualizar: {ex.Message}";
        }
        finally
        {
            atualizando = false;
            cts?.Dispose();
            cts = null;
            if (!ReiniciarAgora)
            {
                btnAtualizar.IsEnabled = true;
                btnPagina.IsEnabled = true;
                btnCancelar.Content = "Agora não";
            }
        }
    }

    static string LimparMarkdown(string texto)
    {
        string limpo = texto.Replace("\r\n", "\n");
        limpo = Regex.Replace(limpo, @"^#{1,6}\s*", "", RegexOptions.Multiline);
        limpo = Regex.Replace(limpo, @"\*\*(.+?)\*\*", "$1");
        limpo = Regex.Replace(limpo, @"\*(.+?)\*", "$1");
        limpo = limpo.Replace("`", "");
        limpo = Regex.Replace(limpo, @"^[-*]\s+", "• ", RegexOptions.Multiline);
        return limpo.Trim();
    }

    static string FormatarBytes(long bytes)
    {
        if (bytes < 1024) return $"{bytes} B";
        if (bytes < 1024 * 1024) return $"{bytes / 1024.0:0.0} KB";
        return $"{bytes / (1024.0 * 1024.0):0.0} MB";
    }
}
