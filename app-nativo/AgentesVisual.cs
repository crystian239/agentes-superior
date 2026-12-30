using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;

namespace HotelAurora;

partial class Janela
{
    Action<string> MontarEditorVisual(StackPanel painel, string visual, Action<string> selecionar, Button? novo = null)
    {
        var roupas = motor.Roupas;
        var linha = new StackPanel { Orientation = Orientation.Horizontal, Margin = new(0, 10, 0, 0) };
        var foto = new Image { Width = 106, Height = 136 };
        RenderOptions.SetBitmapScalingMode(foto, BitmapScalingMode.NearestNeighbor);
        linha.Children.Add(new Border { Background = CorHex("#c5e6ed"), CornerRadius = new(6), Child = foto, VerticalAlignment = VerticalAlignment.Top });
        var opcoes = new StackPanel { Margin = new(12, 0, 0, 0), Width = 310 };
        linha.Children.Add(opcoes);
        painel.Children.Add(linha);
        opcoes.Children.Add(new TextBlock { Text = "Visual", FontWeight = FontWeights.Bold });
        if (novo is not null) opcoes.Children.Add(novo);
        var categoria = Paleta.Fichas("Peça");
        foreach (var peca in new[] { "Rosto", "Cabelo", "Blusa", "Calça", "Calçado" }) categoria.Items.Add(peca);
        categoria.SelectedIndex = 0;
        // Há centenas de modelos: miniaturas do próprio boneco, uma página por vez.
        const int PorPagina = 15;
        int[] modelos = [];
        int escolhido = -1, pagina = 0;
        int Total() => Math.Max(1, (modelos.Length + PorPagina - 1) / PorPagina);
        var pendentes = new List<(Image Alvo, string Figura, Int32Rect Corte)>();
        var miniaturas = Paleta.Fichas("Modelos");
        miniaturas.Margin = new(0, 2, 0, 0);
        var posicao = new TextBlock { Width = 64, TextAlignment = TextAlignment.Center, VerticalAlignment = VerticalAlignment.Center };
        Button Seta(string icone, string nome)
        {
            var seta = new Button { Content = Icone.Novo(icone), ToolTip = nome };
            System.Windows.Automation.AutomationProperties.SetName(seta, nome);
            return seta;
        }
        var anterior = Seta("Esquerda", "Página anterior");
        var proxima = Seta("Direita", "Próxima página");
        var barra = new Slider { IsSnapToTickEnabled = true, TickFrequency = 1, IsMoveToPointEnabled = true, Width = 160, Margin = new(6, 0, 6, 0), VerticalAlignment = VerticalAlignment.Center };
        var passo = new StackPanel { Orientation = Orientation.Horizontal, Margin = new(0, 0, 0, 4), Children = { anterior, barra, proxima, posicao } };
        System.Windows.Automation.AutomationProperties.SetName(barra, "Página");
        var cor = Paleta.Nova("Cor");
        cor.MaxHeight = 80; cor.Margin = new(0, 4, 0, 0);
        foreach (var parte in new FrameworkElement[] { categoria, miniaturas, passo, cor }) opcoes.Children.Add(parte);
        var dica = new TextBlock { Margin = new(0, 7, 0, 0), TextWrapping = TextWrapping.Wrap, Foreground = CorHex("#37515a") };
        opcoes.Children.Add(dica);

        var parado = new Pose { Base = "std" };
        var timer = new DispatcherTimer { Interval = TimeSpan.FromMilliseconds(120) };
        timer.Tick += (_, _) =>
        {
            for (int k = pendentes.Count - 1; k >= 0; k--)
            {
                var (alvo, figura, corte) = pendentes[k];
                if (roupas.Compor(figura, 2, parado) is not Imagem pronta) continue;
                alvo.Source = new CroppedBitmap(pronta.ParaWpf(), corte);
                pendentes.RemoveAt(k);
            }
            if (roupas.Compor(visual, 2, parado) is not Imagem img) return;
            foto.Source = new CroppedBitmap(img.ParaWpf(), new Int32Rect(34, 40, 92, 118));
            dica.Text = "";
            if (pendentes.Count == 0) timer.Stop();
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
            modelos = [.. roupas.Modelos(tipo)];
            escolhido = int.TryParse(atual?.ElementAtOrDefault(1), out int id) ? Array.IndexOf(modelos, id) : -1;
            pagina = Math.Max(0, escolhido) / PorPagina;
            cor.Items.Clear();
            foreach (var c in roupas.Cores(tipo))
            {
                string hex = "#" + c.Texto("hex");
                var item = Paleta.Cor(c.Int("id"), hex, hex);
                cor.Items.Add(item);
                if (atual?.ElementAtOrDefault(2) == item.Tag.ToString()) cor.SelectedItem = item;
            }
            carregando = false;
            Folhear();
        }
        string Vestir(string tipo, int id)
        {
            string peca = $"{tipo}-{id}" + (cor.SelectedItem is ListBoxItem item ? $"-{item.Tag}" : "");
            return string.Join('.', visual.Split('.').Where(p => !p.StartsWith(tipo + "-")).Append(peca));
        }
        void Folhear()
        {
            carregando = true;
            string tipo = Tipo();
            // Recorte do boneco (160 x 176) na altura da peça; o calçado é pequeno e sai com o dobro do tamanho.
            var corte = tipo == "sh" ? new Int32Rect(70, 128, 24, 24) : new Int32Rect(56, tipo switch { "ch" => 82, "lg" => 98, _ => 54 }, 48, 48);
            miniaturas.Items.Clear();
            pendentes.Clear();
            for (int k = pagina * PorPagina; k < Math.Min(modelos.Length, (pagina + 1) * PorPagina); k++)
            {
                var desenho = new Image { Width = 48, Height = 48 };
                RenderOptions.SetBitmapScalingMode(desenho, BitmapScalingMode.NearestNeighbor);
                var item = new ListBoxItem { Tag = k, Content = desenho, Padding = new(1), ToolTip = $"Modelo {k + 1}" };
                System.Windows.Automation.AutomationProperties.SetName(item, $"Modelo {k + 1}");
                miniaturas.Items.Add(item);
                if (k == escolhido) miniaturas.SelectedItem = item;
                pendentes.Add((desenho, Vestir(tipo, modelos[k]), corte));
            }
            posicao.Text = $"{pagina + 1} de {Total()}";
            barra.Maximum = Total() - 1;
            barra.Value = pagina;
            carregando = false;
            timer.Start();
        }
        void Alterar()
        {
            if (carregando || escolhido < 0) return;
            visual = Vestir(Tipo(), modelos[escolhido]);
            Mostrar();
        }
        void Passar(int quanto)
        {
            pagina = (pagina + quanto + Total()) % Total();
            Folhear();
        }
        miniaturas.SelectionChanged += (_, _) =>
        {
            if (carregando || miniaturas.SelectedItem is not ListBoxItem { Tag: int k }) return;
            escolhido = k;
            Alterar();
        };
        barra.ValueChanged += (_, _) => { if (!carregando && (int)barra.Value != pagina) { pagina = (int)barra.Value; Folhear(); } };
        anterior.Click += (_, _) => Passar(-1);
        proxima.Click += (_, _) => Passar(1);
        // Cor nova: veste o boneco e repinta as miniaturas.
        cor.SelectionChanged += (_, _) => { if (carregando) return; Alterar(); Folhear(); };
        categoria.SelectionChanged += (_, _) => Preencher();
        Preencher();
        Mostrar();
        return escolha => { visual = escolha; Preencher(); Mostrar(); };
    }
}
