using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Media;

namespace HotelAurora;

// Comentários do Kanban por inteiro, com a foto de quem escreveu.
public partial class Janela
{
    // No chat, a tarefa feita é só um aviso: o resultado fica no cartão.
    internal static string AvisoDaTarefa(int id, ColunaKanban coluna) => coluna switch
    {
        ColunaKanban.Concluido => $"Fiz a tarefa #{id}. O resultado está no Kanban.",
        ColunaKanban.Revisao => $"Fiz a tarefa #{id} e deixei em revisão no Kanban.",
        _ => $"Não consegui concluir a tarefa #{id}. Anotei no Kanban.",
    };

    void LerComentarios(Window dono, string salaId, TarefaQuadro tarefa)
    {
        var lista = new StackPanel { Margin = new(14) };
        lista.Children.Add(new TextBlock { Text = $"#{tarefa.Id} {tarefa.Titulo}", FontSize = 15, FontWeight = FontWeights.Bold, TextWrapping = TextWrapping.Wrap, Margin = new(0, 0, 0, 10) });
        var agentes = memoriaAgentes?.ListarDaSala(salaId) ?? [];
        foreach (var c in tarefa.Comentarios)
        {
            var ag = agentes.FirstOrDefault(a => a.Nome == c.Autor);
            var foto = Cabeca(ag?.Figura ?? (c.Autor == eu.Nome ? eu.Figura : ""));
            foto.VerticalAlignment = VerticalAlignment.Top;
            foto.Margin = new(0, 0, 10, 0);

            var quem = new TextBlock { TextWrapping = TextWrapping.Wrap };
            quem.Inlines.Add(new System.Windows.Documents.Run(c.Autor) { FontWeight = FontWeights.Bold, FontSize = 12.5 });
            string detalhe = string.Join(" · ", new[] { ag is null ? "" : ag.Cargo.Trim(), ag is null ? "" : $"@{ag.Apelido}", $"{c.Em.ToLocalTime():dd/MM HH:mm}" }.Where(t => t.Length > 0));
            quem.Inlines.Add(new System.Windows.Documents.Run($"   {detalhe}") { FontSize = 10.5, Foreground = CorHex("#6b797e") });

            var texto = new StackPanel();
            texto.Children.Add(quem);
            // TextBox só de leitura: dá para selecionar e copiar um link.
            var corpo = new TextBox { Text = c.Texto, IsReadOnly = true, TextWrapping = TextWrapping.Wrap, BorderThickness = new(0), Background = Brushes.Transparent, Padding = new(0), Margin = new(0, 3, 0, 0), FontSize = 12 };
            AutomationProperties.SetName(corpo, $"Comentário de {c.Autor}");
            texto.Children.Add(corpo);

            var linha = new DockPanel();
            DockPanel.SetDock(foto, Dock.Left);
            linha.Children.Add(foto);
            linha.Children.Add(texto);
            lista.Children.Add(new Border { Background = Brushes.White, BorderBrush = CorHex("#d8d3c8"), BorderThickness = new(1.5), CornerRadius = new(6), Padding = new(10, 8, 10, 8), Margin = new(0, 0, 0, 8), Child = linha });
        }

        var janela = new Window
        {
            Title = $"Comentários da tarefa #{tarefa.Id}", Owner = dono, Width = 560, Height = 520, MinWidth = 340, MinHeight = 240,
            WindowStartupLocation = WindowStartupLocation.CenterOwner, ShowInTaskbar = false,
            Content = new ScrollViewer { VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Content = lista },
        };
        janela.SetResourceReference(StyleProperty, "JanelaTema");
        janela.PreviewKeyDown += (_, e) => { if (e.Key == System.Windows.Input.Key.Escape) janela.Close(); };
        janela.ShowDialog();
    }
}
