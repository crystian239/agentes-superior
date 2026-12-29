using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Documents;
using System.Windows.Input;
using System.Windows.Media;

namespace HotelAurora;

/// <summary>Ao digitar @ no chat, aparecem os agentes do quarto para escolher.</summary>
partial class Janela
{
    void LigarMencoes()
    {
        var lista = new ListBox { MinWidth = 180, MaxHeight = 200, BorderThickness = new(0), FontSize = 13, Focusable = false };
        System.Windows.Automation.AutomationProperties.SetName(lista, "Agentes para chamar");
        var aba = new Popup
        {
            PlacementTarget = Fala, Placement = PlacementMode.Top, AllowsTransparency = true,
            Child = new Border { Background = CorHex("#ffffff"), BorderBrush = CorHex("#14232a"), BorderThickness = new(2), CornerRadius = new(6), Padding = new(2), Child = lista },
        };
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
            if (sugerirTodos)
            {
                var item = new ListBoxItem { Tag = "todos", Content = "@todos · Todos os agentes", Padding = new(8, 4, 8, 4), Focusable = false };
                item.PreviewMouseLeftButtonDown += (_, e) => { e.Handled = true; Escolher(item); };
                lista.Items.Add(item);
            }
            foreach (var a in achados)
            {
                var item = new ListBoxItem { Tag = a.Apelido, Content = string.IsNullOrWhiteSpace(a.Cargo) ? $"@{a.Apelido}" : $"@{a.Apelido} · {a.Cargo.Trim()}", Padding = new(8, 4, 8, 4), Focusable = false };
                item.PreviewMouseLeftButtonDown += (_, e) => { e.Handled = true; Escolher(item); };
                lista.Items.Add(item);
            }
            lista.SelectedIndex = lista.Items.Count > 0 ? 0 : -1;
            aba.IsOpen = lista.Items.Count > 0;
        }

        void Escolher(ListBoxItem? item)
        {
            if (item is null || Termo() is not { Success: true } termo) return;
            int fim = Fala.CaretIndex; string inicio = Fala.Text[..termo.Index] + $"@{item.Tag} ";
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
            if (e.Key is Key.Down or Key.Up) lista.SelectedIndex = (lista.SelectedIndex + (e.Key == Key.Down ? 1 : n - 1)) % n;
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
