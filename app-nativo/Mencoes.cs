using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Controls.Primitives;
using System.Windows.Input;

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
}
