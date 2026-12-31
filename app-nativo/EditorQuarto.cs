using System.Text.Json;
using System.Windows;
using System.Windows.Automation;
using System.Windows.Controls;
using System.Windows.Input;
using System.Windows.Media;

namespace HotelAurora;

// Criar e configurar quarto: dados, cores com prévia na própria sala, desenho da planta e moderação.
public partial class Janela
{
    static readonly string[] Categorias = ["Bate-papo", "Festas", "Jogos", "Casas", "Construção e decoração", "Outras"];
    static readonly (string Id, string Nome)[] Acessos = [("aberta", "Aberta a todos"), ("campainha", "Com campainha"), ("senha", "Com senha"), ("invisivel", "Invisível")];
    static readonly string[] CoresPiso = ["#989865", "#b9a77c", "#8a6b4a", "#6b4f3a", "#a65a4a", "#c98a5e", "#d9c27a", "#7f9a5a", "#4f7a5f", "#5d9fb0", "#4f6fa8", "#6f5f9f", "#a8769a", "#bdbdbd", "#6f757a", "#33383d"];
    static readonly string[] CoresParede = ["#bdbfce", "#f2efe4", "#e3d3b0", "#d9b98a", "#c98f7a", "#b5625a", "#e0b7c4", "#b9a3cf", "#8f9fd0", "#9cc3dc", "#a5d0c0", "#b6cf9a", "#7f9a6a", "#8a8f96", "#55606b", "#2f3640"];

    async Task AbrirEditorQuarto(string? id, bool abrirPlanta = false)
    {
        JsonElement q = default;
        if (id is not null)
        {
            if ((await rede.Pedir($"/salas?id={Uri.EscapeDataString(id)}")).Corpo.Campo("sala") is not JsonElement lido) { Avisar("Não consegui abrir este quarto. Tente de novo."); return; }
            q = lido;
        }
        bool tem = q.ValueKind == JsonValueKind.Object;
        string T(string campo, string padrao = "") => tem ? q.Texto(campo) ?? padrao : padrao;
        var dlg = new Window
        {
            Owner = this, Title = tem ? $"Configurar {T("nome")}" : "Criar quarto", Width = 660, Height = Math.Min(620, SystemParameters.WorkArea.Height - 40), ResizeMode = ResizeMode.NoResize,
            WindowStartupLocation = WindowStartupLocation.CenterOwner, Background = CorHex("#e9e6dc"), FontFamily = new("Verdana"), FontSize = 12,
        };
        var abas = new TabControl { Margin = new(16, 16, 16, 0) };
        StackPanel Aba(string nome)
        {
            var p = new StackPanel { Margin = new(14, 8, 14, 14) };
            abas.Items.Add(new TabItem { Header = nome, Content = new ScrollViewer { VerticalScrollBarVisibility = ScrollBarVisibility.Auto, HorizontalScrollBarVisibility = ScrollBarVisibility.Disabled, Content = p } });
            return p;
        }
        static T Rotulado<T>(StackPanel em, string rotulo, T controle) where T : FrameworkElement
        {
            em.Children.Add(new TextBlock { Text = rotulo, FontWeight = FontWeights.Bold, Margin = new(0, 8, 0, 3) });
            em.Children.Add(controle); AutomationProperties.SetName(controle, rotulo);
            return controle;
        }
        static ListBox Escolha(string rotulo, IEnumerable<(string Id, string Nome)> opcoes, string marcada)
        {
            var l = Paleta.Fichas(rotulo);
            foreach (var (valor, nome) in opcoes) l.Items.Add(new ListBoxItem { Tag = valor, Content = nome });
            l.SelectedItem = l.Items.Cast<ListBoxItem>().FirstOrDefault(i => (string)i.Tag == marcada) ?? l.Items[0];
            return l;
        }
        static string Marcada(ListBox l) => (string)((ListBoxItem?)l.SelectedItem ?? (ListBoxItem)l.Items[0]).Tag;
        static CheckBox Marca(StackPanel em, string texto, bool ligada) { var c = new CheckBox { Content = texto, IsChecked = ligada, Margin = new(0, 8, 0, 0) }; em.Children.Add(c); return c; }

        // ---------- Dados
        var dados = Aba("Dados");
        var nome = Rotulado(dados, "Nome", new TextBox { Text = T("nome"), MaxLength = 60 });
        var desc = Rotulado(dados, "Descrição", new TextBox { Text = T("desc"), MaxLength = 160, TextWrapping = TextWrapping.Wrap, Height = 52 });
        var categoria = Rotulado(dados, "Categoria", Escolha("Categoria", Categorias.Select(c => (c, c)), T("categoria")));
        var etiquetas = Rotulado(dados, "Etiquetas (até duas, separadas por vírgula)", new TextBox { Text = tem ? string.Join(", ", q.Lista("etiquetas").Select(e => e.ToString())) : "", MaxLength = 62 });
        var acesso = Rotulado(dados, "Quem entra", Escolha("Quem entra", Acessos, T("acesso", "aberta")));
        var caixaSenha = new StackPanel(); dados.Children.Add(caixaSenha);
        var senha = Rotulado(caixaSenha, "Senha do quarto", new TextBox { Text = T("senha"), MaxLength = 40 });
        void VerSenha() => caixaSenha.Visibility = Marcada(acesso) == "senha" ? Visibility.Visible : Visibility.Collapsed;
        acesso.SelectionChanged += (_, _) => VerSenha(); VerSenha();
        var rotuloMax = new TextBlock { FontWeight = FontWeights.Bold, Margin = new(0, 8, 0, 3) }; dados.Children.Add(rotuloMax);
        var maximo = new Slider { Minimum = 10, Maximum = 100, TickFrequency = 5, IsSnapToTickEnabled = true, IsMoveToPointEnabled = true, Value = tem ? q.Int("maxPessoas", 50) : 50 };
        AutomationProperties.SetName(maximo, "Lotação"); dados.Children.Add(maximo);
        void VerMax() => rotuloMax.Text = $"Lotação: {maximo.Value:0} pessoas";
        maximo.ValueChanged += (_, _) => VerMax(); VerMax();

        // ---------- Aparência
        var visual = Aba("Aparência");
        string corPiso = (tem ? q.Campo("piso")?.Texto("cor") : null) ?? "#989865", corParede = (tem ? q.Campo("parede")?.Texto("cor") : null) ?? "#bdbfce";
        bool pronto = false; Action? verPlanta = null; CheckBox xadrez = null!, trama = null!, oculta = null!;
        void EscolhaCor(string rotulo, string[] cores, string atual, Action<string> mudou)
        {
            var paleta = Rotulado(visual, rotulo, Paleta.Nova(rotulo));
            foreach (string c in cores.Append(atual).Distinct()) paleta.Items.Add(Paleta.Cor(c, c, c));
            var outra = new TextBox { Text = atual, MaxLength = 7, Width = 90, HorizontalAlignment = HorizontalAlignment.Left, Margin = new(0, 4, 0, 0), ToolTip = "Outra cor, como #aabbcc" };
            AutomationProperties.SetName(outra, $"{rotulo}: código da cor"); visual.Children.Add(outra);
            void Marcar() => paleta.SelectedItem = paleta.Items.Cast<ListBoxItem>().FirstOrDefault(i => (string)i.Tag == outra.Text.ToLowerInvariant());
            Marcar();
            paleta.SelectionChanged += (_, _) => { if (paleta.SelectedItem is ListBoxItem { Tag: string c } && c != outra.Text.ToLowerInvariant()) outra.Text = c; };
            outra.TextChanged += (_, _) => { if (!EhCor(outra.Text)) return; mudou(outra.Text.ToLowerInvariant()); Marcar(); Previa(); };
        }
        EscolhaCor("Piso", CoresPiso, corPiso, c => corPiso = c);
        xadrez = Marca(visual, "Piso xadrez", tem && q.Campo("piso")?.Int("xadrez") == 1);
        EscolhaCor("Parede", CoresParede, corParede, c => corParede = c);
        trama = Marca(visual, "Papel de parede listrado", tem && q.Campo("parede")?.Int("trama") == 1);
        oculta = Marca(visual, "Esconder as paredes", tem && q.Campo("parede")?.Int("oculta") == 1);
        var atravessar = Marca(visual, "Bonecos atravessam uns aos outros", tem && q.Int("atravessar") == 1);
        // Quem está no próprio quarto vê a cor nele antes de salvar.
        void Previa()
        {
            verPlanta?.Invoke();
            if (!pronto || id is null || motor.Sala is not Sala s || s.Id != id) return;
            (s.CorPiso, s.Xadrez, s.CorParede, s.Trama, s.ParedeOculta) = (Convert.ToInt32(corPiso[1..], 16), xadrez.IsChecked == true, Convert.ToInt32(corParede[1..], 16), trama.IsChecked == true, oculta.IsChecked == true);
            motor.PintarSala();
        }
        foreach (var c in new[] { xadrez, trama, oculta }) { c.Checked += (_, _) => Previa(); c.Unchecked += (_, _) => Previa(); }   // Click não vem de leitor de tela
        var salaAntes = motor.Sala; var antes = salaAntes is null ? default : (salaAntes.CorPiso, salaAntes.Xadrez, salaAntes.CorParede, salaAntes.Trama, salaAntes.ParedeOculta);
        pronto = true;

        // ---------- Planta
        var planta = Aba("Planta");
        if (abrirPlanta) abas.SelectedIndex = 2;
        string? modelo = tem ? q.Campo("planta") is { ValueKind: JsonValueKind.String } n ? n.GetString() : null : "pequena";
        var inicial = modelo is not null && plantas.TryGetValue(modelo, out var conhecida) ? conhecida : tem && q.Campo("planta") is { ValueKind: JsonValueKind.Object } p ? Planta.De(p) : plantas["pequena"];
        int dirEntrada = inicial.DirEntrada; bool plantaMudou = false;
        var modelos = Paleta.Fichas("Modelo pronto"); modelos.Height = 108;
        foreach (var (chave, m) in plantas)
        {
            var item = new ListBoxItem { Tag = chave, ToolTip = $"{m.Nome}, {m.Mapa[0].Length} × {m.Mapa.Length}", Content = new Image { Source = Miniatura(m.Mapa, "#989865"), Width = 60, Height = 40 } };
            AutomationProperties.SetName(item, (string)item.ToolTip); modelos.Items.Add(item);
            if (chave == modelo) modelos.SelectedItem = item;
        }
        Rotulado(planta, "Modelo pronto", modelos);
        var grade = new GradePlanta { Width = 360, Height = 300, HorizontalAlignment = HorizontalAlignment.Left, VerticalAlignment = VerticalAlignment.Top };
        var lado = new StackPanel { Margin = new(12, 0, 0, 0) };
        var linha = new DockPanel { Margin = new(0, 8, 0, 0) }; DockPanel.SetDock(grade, Dock.Left); linha.Children.Add(grade); linha.Children.Add(lado); planta.Children.Add(linha);
        var info = new TextBlock { TextWrapping = TextWrapping.Wrap, Foreground = CorHex("#37515a"), Margin = new(0, 6, 0, 0), MinHeight = 30 }; AutomationProperties.SetLiveSetting(info, AutomationLiveSetting.Polite);
        planta.Children.Add(info);
        var ferramentas = Rotulado(lado, "Ferramenta", Escolha("Ferramenta", [("Pintar", "Pintar"), ("Apagar", "Apagar"), ("Subir", "Subir"), ("Descer", "Descer"), ("Porta", "Porta")], "Pintar"));
        ferramentas.SelectionChanged += (_, _) => grade.Ferramenta = Enum.Parse<Ferramenta>(Marcada(ferramentas));
        var rotuloAltura = new TextBlock { FontWeight = FontWeights.Bold, Margin = new(0, 8, 0, 3), Text = "Altura do piso: 0" }; lado.Children.Add(rotuloAltura);
        var altura = new Slider { Maximum = Desenho.Alturas.Length - 1, TickFrequency = 1, IsSnapToTickEnabled = true, IsMoveToPointEnabled = true }; AutomationProperties.SetName(altura, "Altura do piso"); lado.Children.Add(altura);
        altura.ValueChanged += (_, _) => { grade.Altura = Desenho.Alturas[(int)altura.Value]; rotuloAltura.Text = $"Altura do piso: {altura.Value:0}"; };
        var medidas = new StackPanel { Orientation = Orientation.Horizontal };
        TextBox Medida(string rotulo) { var t = new TextBox { Width = 44, MaxLength = 2 }; AutomationProperties.SetName(t, rotulo); return t; }
        var (largura, fundo) = (Medida("Largura"), Medida("Fundo")); var mudarTamanho = new Button { Content = "Mudar", Padding = new(8, 4, 8, 4), Margin = new(6, 0, 0, 0) };
        foreach (UIElement e in new UIElement[] { largura, new TextBlock { Text = " × ", VerticalAlignment = VerticalAlignment.Center }, fundo, mudarTamanho }) medidas.Children.Add(e);
        Rotulado(lado, $"Tamanho (até {Desenho.MaxLado} × {Desenho.MaxLado})", medidas);
        var entrada = Rotulado(lado, "Quem entra olha para", Escolha("Quem entra olha para", [("0", "Cima, à direita"), ("2", "Baixo, à direita"), ("4", "Baixo, à esquerda"), ("6", "Cima, à esquerda")], $"{dirEntrada}"));
        foreach (ListBoxItem i in entrada.Items)
        {
            AutomationProperties.SetName(i, (string)i.Content); i.ToolTip = i.Content;
            var seta = Icone.Novo("Direita", 13); seta.RenderTransformOrigin = new(.5, .5); seta.RenderTransform = new RotateTransform(int.Parse((string)i.Tag) * 45 - 45); i.Content = seta;
        }
        var rotuloParede = new TextBlock { FontWeight = FontWeights.Bold, Margin = new(0, 8, 0, 3) }; lado.Children.Add(rotuloParede);
        var parede = new Slider { Maximum = 10, TickFrequency = .2, IsSnapToTickEnabled = true, IsMoveToPointEnabled = true, Value = inicial.AlturaParede ?? 3.6 }; AutomationProperties.SetName(parede, "Altura da parede"); lado.Children.Add(parede);
        void VerParede() => rotuloParede.Text = $"Altura da parede: {parede.Value:0.0}"; VerParede();
        grade.Montar = d => new(new(d.Porta, d.Mapa, parede.Value), null!)
        {
            CorPiso = Convert.ToInt32(corPiso[1..], 16), Xadrez = xadrez.IsChecked == true, CorParede = Convert.ToInt32(corParede[1..], 16), Trama = trama.IsChecked == true, ParedeOculta = oculta.IsChecked == true,
        };
        verPlanta = grade.Repintar;
        var texto = new TextBox { AcceptsReturn = true, Height = 110, FontFamily = new("Consolas"), VerticalScrollBarVisibility = ScrollBarVisibility.Auto }; AutomationProperties.SetName(texto, "Planta em texto");
        var ler = new Button { Content = "Usar este texto", HorizontalAlignment = HorizontalAlignment.Left, Margin = new(0, 6, 0, 0) };
        planta.Children.Add(new Expander { Header = "Planta em texto", Margin = new(0, 8, 0, 0), Content = new StackPanel { Margin = new(0, 6, 0, 0), Children = { texto, ler } } });
        void VerPlanta()
        {
            var d = grade.Desenho; largura.Text = $"{d.Largura}"; fundo.Text = $"{d.Fundo}"; texto.Text = string.Join("\n", d.Mapa);
            info.Text = d.Erro ?? (d.Grande ? "Grande demais para editar, mas dá para usar." : "P é a porta.");
            lado.IsEnabled = ler.IsEnabled = !d.Grande;
        }
        void Editou() { plantaMudou = true; modelo = null; modelos.SelectedItem = null; VerPlanta(); }
        grade.Mostrar(new(inicial.Mapa, inicial.Porta)); VerPlanta();
        grade.Mudou += Editou;
        entrada.SelectionChanged += (_, _) => { dirEntrada = int.Parse(Marcada(entrada)); Editou(); };
        parede.ValueChanged += (_, _) => { VerParede(); grade.Repintar(); if (lado.IsEnabled) Editou(); };
        mudarTamanho.Click += (_, _) =>
        {
            if (!int.TryParse(largura.Text, out int w) || !int.TryParse(fundo.Text, out int h) || w < 2 || h < 2 || w > Desenho.MaxLado || h > Desenho.MaxLado) { info.Text = $"O tamanho vai de 2 a {Desenho.MaxLado}."; return; }
            grade.Desenho.Redimensionar(w, h); grade.Mostrar(grade.Desenho); Editou();
        };
        ler.Click += (_, _) => { if (Desenho.Importar(texto.Text, grade.Desenho.Porta) is Desenho d) { grade.Mostrar(d); Editou(); } else info.Text = "Texto inválido: x é vazio, 0 a 9 e a até w são alturas."; };
        modelos.SelectionChanged += (_, _) =>
        {
            if (modelos.SelectedItem is not ListBoxItem { Tag: string chave }) return;
            modelo = chave; plantaMudou = true; var m = plantas[chave]; grade.Mostrar(new(m.Mapa, m.Porta)); VerPlanta();
        };

        // ---------- Moderação
        if (tem)
        {
            var moderacao = Aba("Moderação");
            async Task Listar()
            {
                var (codigo, r) = await rede.Pedir($"/moderacao?sala={Uri.EscapeDataString(id!)}");
                moderacao.Children.Clear();
                if (codigo != 200) { moderacao.Children.Add(new TextBlock { Text = "Não consegui ler a lista." }); return; }
                foreach (var (titulo, campo, desfaz, vazia) in new[] { ("Banidos", "banidos", "desbanir", "Ninguém está banido."), ("Silenciados", "silenciados", "dessilenciar", "Ninguém está silenciado.") })
                {
                    moderacao.Children.Add(new TextBlock { Text = titulo, FontWeight = FontWeights.Bold, Margin = new(0, 8, 0, 4) });
                    var pessoas = r.Lista(campo).ToList();
                    if (pessoas.Count == 0) moderacao.Children.Add(new TextBlock { Text = vazia });
                    foreach (var pessoa in pessoas)
                    {
                        string quem = pessoa.Texto("nome") ?? ""; var liberar = new Button { Content = "Liberar", Padding = new(8, 3, 8, 3) }; AutomationProperties.SetName(liberar, $"Liberar {quem}");
                        liberar.Click += async (_, _) => { if (await Moderar(desfaz, id!, quem, 0, $"{quem} foi liberado.")) await Listar(); };
                        DockPanel.SetDock(liberar, Dock.Right);
                        moderacao.Children.Add(new DockPanel { Margin = new(0, 0, 0, 4), Children = { liberar, new TextBlock { Text = quem, VerticalAlignment = VerticalAlignment.Center } } });
                    }
                }
                moderacao.Children.Add(new TextBlock { Text = "Para expulsar, silenciar ou banir, clique na pessoa dentro do quarto.", TextWrapping = TextWrapping.Wrap, Foreground = CorHex("#37515a"), Margin = new(0, 12, 0, 0) });
            }
            _ = Listar();
            _ = DesenharConvidados(Aba("Convidados"), id!);
        }

        // ---------- Salvar e excluir
        var erro = new TextBlock { Foreground = CorHex("#8c1d18"), TextWrapping = TextWrapping.Wrap, VerticalAlignment = VerticalAlignment.Center, Margin = new(10, 0, 10, 0) }; AutomationProperties.SetLiveSetting(erro, AutomationLiveSetting.Assertive);
        var cancelar = new Button { Content = "Cancelar", IsCancel = true, Margin = new(0, 0, 8, 0) };
        var salvar = new Button { Content = tem ? "Salvar" : "Criar quarto", IsDefault = true, Background = CorHex("#b4e48b") };
        var rodape = new DockPanel { Margin = new(16, 10, 16, 14) }; DockPanel.SetDock(rodape, Dock.Bottom);
        foreach (var b in new[] { salvar, cancelar }) { DockPanel.SetDock(b, Dock.Right); rodape.Children.Add(b); }
        bool guardou = false; JsonElement resposta = default;
        async Task<bool> Mandar(object corpo)
        {
            rodape.IsEnabled = false;
            var (codigo, r) = await rede.Pedir("/salas", corpo);
            rodape.IsEnabled = true;
            if (codigo is 200 or 201) { resposta = r; LerInventario(r); return true; }
            erro.Text = codigo == 0 ? "O hotel não respondeu. Tente de novo." : r.Texto("erro") ?? "Não foi salvo. Tente de novo.";
            return false;
        }
        if (tem)
        {
            var excluir = new Button { Content = "Excluir quarto" }; DockPanel.SetDock(excluir, Dock.Left); rodape.Children.Add(excluir);
            excluir.Click += async (_, _) =>
            {
                int moveis = q.Lista("moveis").Count();
                if (Dialogo.Show(dlg, $"Excluir \"{T("nome")}\"? {(moveis > 0 ? $"Os móveis ({moveis}) voltam para o seu inventário. " : "")}O quarto não pode ser recuperado.", "Excluir quarto", MessageBoxButton.YesNo, MessageBoxImage.Question) != MessageBoxResult.Yes) return;
                if (!await Mandar(new { acao = "excluir", salaId = id, inventario = true })) return;
                guardou = true; dlg.Close(); Avisar("O quarto foi excluído."); await ListarQuartos();
            };
        }
        rodape.Children.Add(erro);
        salvar.Click += async (_, _) =>
        {
            void Falta(int aba, Control campo, string aviso) { abas.SelectedIndex = aba; erro.Text = aviso; dlg.Dispatcher.BeginInvoke(() => campo.Focus()); }
            var marcas = etiquetas.Text.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
            if (nome.Text.Trim().Length == 0) { Falta(0, nome, "Dê um nome ao quarto."); return; }
            if (marcas.Length > 2) { Falta(0, etiquetas, "São até duas etiquetas."); return; }
            if (Marcada(acesso) == "senha" && senha.Text.Trim().Length == 0) { Falta(0, senha, "Escreva a senha do quarto."); return; }
            var d = grade.Desenho;
            if (plantaMudou && d.Erro is string e) { abas.SelectedIndex = 2; erro.Text = e; return; }
            if (tem && plantaMudou && q.Lista("moveis").Any() && Dialogo.Show(dlg, "Trocar a planta? Os móveis que não couberem voltam para o seu inventário.", "Planta", MessageBoxButton.YesNo, MessageBoxImage.Question) != MessageBoxResult.Yes) return;
            var quarto = new Dictionary<string, object?>
            {
                ["nome"] = nome.Text, ["desc"] = desc.Text, ["categoria"] = Marcada(categoria), ["etiquetas"] = marcas, ["acesso"] = Marcada(acesso), ["maxPessoas"] = (int)maximo.Value,
                ["piso"] = new { cor = corPiso, xadrez = xadrez.IsChecked == true }, ["parede"] = new { cor = corParede, trama = trama.IsChecked == true, oculta = oculta.IsChecked == true }, ["atravessar"] = atravessar.IsChecked == true,
            };
            if (Marcada(acesso) == "senha") quarto["senha"] = senha.Text;
            if (plantaMudou || !tem) quarto["planta"] = modelo is not null ? modelo : new { porta = Casa(d.Porta), mapa = d.Mapa, dirEntrada, alturaParede = Math.Round(parede.Value, 1) };
            if (!await Mandar(tem ? new { acao = "configurar", salaId = id, quarto } : (object)new { acao = "criar", quarto })) return;
            guardou = true; dlg.Close();
            await ListarQuartos();
            if (tem) Avisar(resposta.Int("saiu") is > 0 and int saiu ? $"Quarto salvo. {(saiu == 1 ? "1 móvel não coube e foi" : $"{saiu} móveis não couberam e foram")} para o inventário." : "Quarto salvo.", 6);
            else if (quartos.FirstOrDefault(o => o.Id == resposta.Texto("id")) is Quarto novo) { Alternar(null); await EntrarNoQuarto(novo); Avisar("Seu quarto está pronto. Abra o catálogo para mobiliar.", 6); }
        };
        dlg.Closed += (_, _) =>
        {
            if (guardou || salaAntes is null || motor.Sala != salaAntes) return;
            (salaAntes.CorPiso, salaAntes.Xadrez, salaAntes.CorParede, salaAntes.Trama, salaAntes.ParedeOculta) = antes; motor.PintarSala();
        };
        dlg.Content = new DockPanel { Children = { rodape, abas } };
        dlg.Loaded += (_, _) => nome.Focus();
        dlg.ShowDialog();
    }

    static bool EhCor(string t) => t.Length == 7 && t[0] == '#' && t.Skip(1).All(Uri.IsHexDigit);
}
