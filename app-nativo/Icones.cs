using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;

namespace HotelAurora;

// Ícones da barra (pasta icones): os originais do Habbo (Sulake), tirados de github.com/billsonnn/nitro-react,
// em src/assets/images/toolbar/icons. Cada um é mostrado no tamanho dele.
static class IconeBarra
{
    static readonly Dictionary<string, string> Arquivos = new()
    {
        ["Quartos"] = "quartos", ["Catálogo"] = "catalogo", ["Inventário"] = "inventario", ["Conversa"] = "conversa",
        ["Ações"] = "acoes", ["Rádio"] = "radio", ["Agentes"] = "agentes", ["Jogos"] = "jogos", ["Sair"] = "sair",
        ["Amigos"] = "amigos", ["Procurar"] = "procurar", ["Mensagens"] = "mensagens", ["Conversar"] = "recado", ["Seguir"] = "seguir",
        ["Aceitar"] = "aceitar", ["Recusar"] = "recusar", ["Remover"] = "recusar", ["Adicionar"] = "adicionar",
    };

    // Botão sem texto: o nome fica na dica e no leitor de tela. "desenho" troca o ícone padrão (a sua cabeça em Ações).
    public static void Por(Button botao, string nome, int quantos = 0, BitmapSource? desenho = null)
    {
        // O "!" do balão de mensagens só aparece quando há o que ler.
        string arquivo = nome == "Mensagens" && quantos == 0 ? "mensagens-vazio" : Arquivos[nome];
        desenho ??= new BitmapImage(new Uri($"pack://application:,,,/HotelAurora;component/icones/{arquivo}.png"));
        var imagem = new Image { Source = desenho, Width = desenho.PixelWidth, Height = desenho.PixelHeight };
        RenderOptions.SetBitmapScalingMode(imagem, BitmapScalingMode.NearestNeighbor);
        var grade = new Grid { Children = { imagem } };
        if (quantos > 0) grade.Children.Add(new Border
        {
            Background = new SolidColorBrush(Color.FromRgb(0xd9, 0x50, 0x3c)), CornerRadius = new(7), MinWidth = 14, Height = 14, Padding = new(3, 0, 3, 0),
            HorizontalAlignment = HorizontalAlignment.Right, VerticalAlignment = VerticalAlignment.Top, Margin = new(0, -2, -4, 0),
            Child = new TextBlock { Text = quantos.ToString(), Foreground = Brushes.White, FontSize = 9, HorizontalAlignment = HorizontalAlignment.Center, VerticalAlignment = VerticalAlignment.Center },
        });
        botao.Style = (Style)Application.Current.FindResource("BotaoBarra");
        botao.Content = grade;
        botao.ToolTip = quantos > 0 ? $"{nome} ({quantos})" : nome;
        AutomationProperties.SetName(botao, (string)botao.ToolTip);
    }
}
