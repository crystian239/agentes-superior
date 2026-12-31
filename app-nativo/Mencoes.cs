using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Documents;
using System.Windows.Input;
using System.Windows.Media;

namespace HotelAurora;

/// <summary>Sugestões de comandos e menções no chat.</summary>
partial class Janela
{
    readonly Popup sugestoesChat = new() { Placement = PlacementMode.Top, AllowsTransparency = true };

    internal static IEnumerable<(string Nome, string Dica)> SugerirComandos(string texto)
    {
        if (!texto.StartsWith(':') || texto.Any(char.IsWhiteSpace)) yield break;
        string prefixo = Simples(texto);
        if (Atalhos.ContainsKey(prefixo) || ComandoSala(prefixo) != null || Agente.IsMatch(prefixo) ||
            prefixo is ":sussurrar" or ":whisper" or ":gritar" or ":shout" or ":parar" or ":forcar") yield break;
        bool Combina(string nome) => nome.StartsWith(prefixo, StringComparison.Ordinal);
        foreach (var c in ComandosSala)
            if (c.Nomes.FirstOrDefault(Combina) is string nome) yield return (nome, c.Dica);
        foreach (var (nome, gesto) in Atalhos)
            if (Combina(nome)) yield return (nome, gesto == "Dançar" ? "Dançar (0 a 4)" : gesto);
        foreach (var (nome, dica) in new[] {
            (":sussurrar", "Nome e mensagem"), (":whisper", "Nome e mensagem"),
            (":gritar", "Gritar mensagem"), (":shout", "Gritar mensagem"),
            (":parar", "Parar agentes"), (":forcar", "Mandar já a um agente ocupado"), (":claude", "Pedir ao Claude"), (":codex", "Pedir ao Codex"),
            (":antigravity", "Pedir ao Antigravity"), (":muse", "Pedir ao Muse"),
            (":plano", "Revisar plano pendente"), (":aprovar", "Aprovar plano do gerente"), (":rejeitar", "Rejeitar plano do gerente") })
            if (Combina(nome)) yield return (nome, dica);
    }

    void LigarMencoes()
    {
        var lista = new ListBox { MinWidth = 180, MaxHeight = 200, BorderThickness = new(0), FontSize = 13, Focusable = false };
        var aba = sugestoesChat;
        aba.PlacementTarget = Fala;
        aba.Child = new Border { Background = CorHex("#ffffff"), BorderBrush = CorHex("#14232a"), BorderThickness = new(2), CornerRadius = new(6), Padding = new(2), Child = lista };
        void Adicionar(string valor, string descricao)
        {
            var item = new ListBoxItem { Tag = valor, Content = descricao, Padding = new(8, 4, 8, 4), Focusable = false };
            item.PreviewMouseLeftButtonDown += (_, e) => { e.Handled = true; Escolher(item); };
            lista.Items.Add(item);
        }
        Match Termo() => Regex.Match(Fala.Text[..Fala.CaretIndex], @"(?<![\w@.])@([\p{L}\p{N}_-]*)$");

        void Atualizar()
        {
            var termo = Termo();
            var achados = new List<AgenteSala>();
            bool sugerirTodos = false;
            if (termo.Success && motor?.Sala is Sala sala && memoriaAgentes is not null)
            {
                string t = MemoriaAgente.Simples(termo.Groups[1].Value);
                var daSala = memoriaAgentes.ListarDaSala(sala.Id);
                achados = [.. daSala.Where(a => a.Apelido.StartsWith(t, StringComparison.OrdinalIgnoreCase) || MemoriaAgente.Simples(a.Nome).StartsWith(t, StringComparison.Ordinal))];
                sugerirTodos = daSala.Count > 1 && "todos".StartsWith(t, StringComparison.Ordinal);
                // Nome já completo: some, para o Enter enviar.
                if (t == "todos" || achados.Any(a => string.Equals(a.Apelido, t, StringComparison.OrdinalIgnoreCase))) { achados = []; sugerirTodos = false; }
            }
            lista.Items.Clear();
            if (sugerirTodos) Adicionar("@todos", "@todos (todos os agentes)");
            foreach (var a in achados)
                Adicionar($"@{a.Apelido}", string.IsNullOrWhiteSpace(a.Cargo) ? $"@{a.Apelido}" : $"@{a.Apelido}, {a.Cargo.Trim()}");
            bool comandos = !termo.Success && Fala.Text.StartsWith(':');
            if (comandos && motor?.Sala != null)
            {
                foreach (var (nome, dica) in SugerirComandos(Fala.Text))
                    Adicionar(nome, $"{nome}   —   {dica}");
            }
            System.Windows.Automation.AutomationProperties.SetName(lista, comandos ? "Comandos do chat" : "Agentes para chamar");
            lista.SelectedIndex = lista.Items.Count > 0 ? 0 : -1;
            if (lista.HasItems) lista.ScrollIntoView(lista.SelectedItem);
            aba.IsOpen = lista.Items.Count > 0;
        }

        void Escolher(ListBoxItem? item)
        {
            if (item?.Tag is not string valor) return;
            var termo = Termo();
            if (!valor.StartsWith(':') && !termo.Success) return;
            int fim = termo.Success ? Fala.CaretIndex : Fala.Text.Length;
            string inicio = Fala.Text[..termo.Index] + valor + " ";
            Fala.Text = inicio + Fala.Text[fim..].TrimStart();
            Fala.CaretIndex = inicio.Length;
            Fala.Focus();
            aba.IsOpen = false;
        }

        Fala.TextChanged += (_, _) => Atualizar();
        Fala.LostKeyboardFocus += (_, _) => aba.IsOpen = false;
        Fala.PreviewKeyDown += (_, e) =>
        {
            if (!aba.IsOpen) return;
            int n = lista.Items.Count;
            if (e.Key is Key.Down or Key.Up)
            {
                lista.SelectedIndex = (lista.SelectedIndex + (e.Key == Key.Down ? 1 : n - 1)) % n;
                lista.ScrollIntoView(lista.SelectedItem);
            }
            else if (e.Key is Key.Enter or Key.Tab) Escolher(lista.SelectedItem as ListBoxItem);
            else if (e.Key == Key.Escape) aba.IsOpen = false;
            else return;
            e.Handled = true;
        };
    }

    internal readonly record struct ParteMencao(string Texto, bool EhMencao, bool EhParaMim);

    static readonly Regex RegexMencaoSimples = new(@"\G@([\p{L}\p{N}_-]+)");

    /// <summary>Separa o texto em trechos comuns e menções (@nome, @apelido, @todos).</summary>
    internal static List<ParteMencao> SepararMencoes(string texto, string? meuNome, IReadOnlyCollection<string>? nomesPessoas = null)
    {
        var partes = new List<ParteMencao>();
        if (string.IsNullOrEmpty(texto)) return partes;

        var nomes = new List<string>();
        if (!string.IsNullOrWhiteSpace(meuNome)) nomes.Add(meuNome.Trim());
        if (nomesPessoas is not null)
            nomes.AddRange(nomesPessoas.Where(n => !string.IsNullOrWhiteSpace(n)).Select(n => n.Trim()));
        nomes = [.. nomes.Distinct(StringComparer.OrdinalIgnoreCase).OrderByDescending(n => n.Length)];

        string meuSimples = string.IsNullOrWhiteSpace(meuNome) ? "" : Simples(meuNome);
        string meuApelido = string.IsNullOrWhiteSpace(meuNome) ? "" : MemoriaAgente.NormalizarApelido(meuNome);
        int inicioComum = 0, i = 0;

        while (i < texto.Length)
        {
            if (texto[i] == '@' && (i == 0 || !EhCharAntesInvalido(texto[i - 1])))
            {
                int fimMencao = -1;
                string? alvo = null;

                foreach (string nome in nomes)
                {
                    if (i + 1 + nome.Length <= texto.Length &&
                        string.Compare(texto, i + 1, nome, 0, nome.Length, StringComparison.OrdinalIgnoreCase) == 0 &&
                        (i + 1 + nome.Length == texto.Length || !EhCharDePalavra(texto[i + 1 + nome.Length])))
                    {
                        alvo = texto.Substring(i + 1, nome.Length);
                        fimMencao = i + 1 + nome.Length;
                        break;
                    }
                }

                if (alvo is null && RegexMencaoSimples.Match(texto, i) is { Success: true } m)
                {
                    alvo = m.Groups[1].Value;
                    fimMencao = i + m.Length;
                }

                if (alvo is not null)
                {
                    if (i > inicioComum) partes.Add(new ParteMencao(texto[inicioComum..i], false, false));
                    string alvoSimples = Simples(alvo);
                    bool paraMim = alvoSimples == "todos" ||
                        (meuSimples.Length > 0 && (alvoSimples == meuSimples || MemoriaAgente.NormalizarApelido(alvo) == meuApelido));
                    partes.Add(new ParteMencao(texto[i..fimMencao], true, paraMim));
                    i = fimMencao;
                    inicioComum = i;
                    continue;
                }
            }
            i++;
        }

        if (inicioComum < texto.Length) partes.Add(new ParteMencao(texto[inicioComum..], false, false));
        return partes;

        static bool EhCharDePalavra(char c) => char.IsLetterOrDigit(c) || c == '_';
        static bool EhCharAntesInvalido(char c) => char.IsLetterOrDigit(c) || c is '_' or '@' or '.';
    }

    internal static bool MencionaEu(string texto, string? meuNome) =>
        SepararMencoes(texto, meuNome).Any(p => p.EhMencao && p.EhParaMim);

    internal static void AdicionarComMencoes(InlineCollection inlines, string texto, string? meuNome, IReadOnlyCollection<string>? nomesPessoas = null)
    {
        var br = new BrushConverter();
        Brush B(string cor) => (Brush)br.ConvertFromString(cor)!;
        foreach (var parte in SepararMencoes(texto, meuNome, nomesPessoas))
        {
            if (!parte.EhMencao) inlines.Add(new Run(parte.Texto));
            else if (parte.EhParaMim) inlines.Add(new Bold(new Run(parte.Texto)) { Foreground = B("#7a4400"), Background = B("#ffe082") });
            else inlines.Add(new Bold(new Run(parte.Texto)) { Foreground = B("#1b5e7a"), Background = B("#dff2f8") });
        }
    }
}
