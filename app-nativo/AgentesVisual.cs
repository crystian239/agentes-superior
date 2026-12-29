using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;

namespace HotelAurora;

partial class Janela
{
    Action<string> MontarEditorVisual(StackPanel painel, string visual, Action<string> selecionar, Button novo)
    {
        var roupas = motor.Roupas;
        var linha = new StackPanel { Orientation = Orientation.Horizontal, Margin = new(0, 10, 0, 0) };
        var foto = new Image { Width = 106, Height = 136 };
        RenderOptions.SetBitmapScalingMode(foto, BitmapScalingMode.NearestNeighbor);
        linha.Children.Add(new Border { Background = CorHex("#c5e6ed"), CornerRadius = new(6), Child = foto });
        var opcoes = new StackPanel { Margin = new(12, 0, 0, 0), Width = 310 };
        linha.Children.Add(opcoes);
        painel.Children.Add(linha);
        opcoes.Children.Add(new TextBlock { Text = "Visual", FontWeight = FontWeights.Bold });
        opcoes.Children.Add(novo);
        var seletores = new StackPanel { Orientation = Orientation.Horizontal };
        var categoria = new ComboBox { ItemsSource = new[] { "Rosto", "Cabelo", "Blusa", "Calça", "Calçado" }, Width = 110, SelectedIndex = 0 };
        var modelo = new ComboBox { Width = 96, Margin = new(6, 0, 6, 0), ToolTip = "Modelo" };
        var cor = new ComboBox { Width = 92, ToolTip = "Cor", MaxDropDownHeight = 180 };
        foreach (var caixa in new[] { categoria, modelo, cor }) seletores.Children.Add(caixa);
        opcoes.Children.Add(seletores);
        var dica = new TextBlock { Margin = new(0, 7, 0, 0), TextWrapping = TextWrapping.Wrap, Foreground = CorHex("#37515a") };
        opcoes.Children.Add(dica);

        var timer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(120) };
        timer.Tick += (_, _) =>
        {
            if (roupas.Compor(visual, 2, new Pose { Base = "std" }) is not Imagem img) return;
            foto.Source = new CroppedBitmap(img.ParaWpf(), new Int32Rect(34, 40, 92, 118));
            dica.Text = "";
            timer.Stop();
        };
        painel.Unloaded += (_, _) => timer.Stop();
        void Mostrar()
        {
            selecionar(visual);
            dica.Text = "Carregando visual…";
            timer.Start();
        }

        string Tipo() => Figurino.Categorias[categoria.SelectedIndex];
        bool carregando = false;
        void Preencher()
        {
            carregando = true;
            string tipo = Tipo();
            var atual = visual.Split('.').FirstOrDefault(p => p.StartsWith(tipo + "-"))?.Split('-');
            modelo.ItemsSource = roupas.Modelos(tipo);
            if (int.TryParse(atual?.ElementAtOrDefault(1), out int id)) modelo.SelectedItem = id;
            cor.Items.Clear();
            foreach (var c in roupas.Cores(tipo))
            {
                string hex = "#" + c.Texto("hex");
                var amostra = new Border { Background = CorHex(hex), Width = 48, Height = 15, ToolTip = hex };
                var item = new ComboBoxItem { Tag = c.Int("id"), Content = amostra };
                System.Windows.Automation.AutomationProperties.SetName(item, hex);
                cor.Items.Add(item);
                if (atual?.ElementAtOrDefault(2) == item.Tag.ToString()) cor.SelectedItem = item;
            }
            carregando = false;
        }
        void Alterar(object sender, SelectionChangedEventArgs e)
        {
            if (carregando || modelo.SelectedItem is not int id) return;
            string tipo = Tipo();
            string peca = $"{tipo}-{id}" + (cor.SelectedItem is ComboBoxItem item ? $"-{item.Tag}" : "");
            visual = string.Join('.', visual.Split('.').Where(p => !p.StartsWith(tipo + "-")).Append(peca));
            Mostrar();
        }
        modelo.SelectionChanged += Alterar;
        cor.SelectionChanged += Alterar;
        categoria.SelectionChanged += (_, _) => Preencher();
        Preencher();
        Mostrar();
        return escolha => { visual = escolha; Preencher(); Mostrar(); };
    }
}
