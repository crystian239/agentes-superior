using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Threading;

namespace HotelAurora;

partial class Janela
{
    void TimeOnline(Window dono, List<AgenteSala> equipe, string pauta)
    {
        var token = rede.Token;
        var amigo = new ComboBox { ItemsSource = amigos.Select(a => a.Nome).ToArray(), SelectedIndex = 0 };
        var conversa = new TextBox { IsReadOnly = true, TextWrapping = TextWrapping.Wrap, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Height = 245 };
        var iniciar = new Button { Content = "Enviar convite", IsEnabled = false };
        var sair = new Button { Content = "Fechar" };
        var tela = new Window {
            Owner = dono, Title = "Times de IA ao vivo", Width = 460, SizeToContent = SizeToContent.Height,
            WindowStartupLocation = WindowStartupLocation.CenterOwner,
            Content = new StackPanel { Margin = new(16), Children = {
                new Label { Content = "Amigo", Target = amigo }, amigo,
                new TextBlock { Text = "Suas IAs: " + string.Join(", ", equipe.Select(a => a.Nome)) +
                    "\nCada IA compartilha uma resposta usando sua cota. A primeira de quem convida também conclui.", TextWrapping = TextWrapping.Wrap, Margin = new(0,8,0,8) },
                conversa, iniciar, sair
            }}
        };
        using var limite = new CancellationTokenSource();
        var ct = limite.Token;
        string? autorizado = null, convite = null;
        bool lendo = false;
        var timer = new DispatcherTimer { Interval = TimeSpan.FromSeconds(1) };
        async Task Atualizar(object? dados = null)
        {
            if (lendo || ct.IsCancellationRequested) return;
            lendo = true;
            try
            {
                if (token != rede.Token) { tela.Close(); return; }
                var (codigo, t) = await rede.Pedir("/times", dados);
                if (ct.IsCancellationRequested || token != rede.Token) return;
                if (codigo != 200) { conversa.Text = t.Texto("erro") ?? "Servidor de times indisponível."; return; }
                var id = t.Texto("id");
                var fim = t.Texto("fim");
                if (dados is not null && fim is null) autorizado = id;
                if (autorizado != id || fim is not null) autorizado = null;
                convite = fim is null ? id : null;
                bool pendente = convite != null && t.Int("total") == 0;
                iniciar.IsEnabled = convite == null || pendente && t.Int("lado") == 1;
                iniciar.Content = convite == null ? "Enviar convite" : pendente ? "Aprovar convite" : "Em andamento";
                amigo.Visibility = convite == null ? Visibility.Visible : Visibility.Collapsed;
                sair.Content = convite == null ? "Fechar" : pendente && t.Int("lado") == 1 ? "Recusar" : "Encerrar";
                var falas = t.Lista("falas").ToArray();
                string texto = id == null ? pauta : $"{t.Texto("amigo")} · {t.Texto("pauta")}\n" +
                    string.Join("\n", falas.Select(f => $"{f.Texto("nome")}: {f.Texto("texto")}")) +
                    "\n" + (fim ?? (pendente ? "Aguardando aprovação" : "Em andamento"));
                if (conversa.Text != texto) { conversa.Text = texto; conversa.ScrollToEnd(); }
                int i = t.Int("indice", -1);
                if (autorizado is null || i < 0) return;
                var agente = equipe[i];
                if (!Apis.SemFerramentas(agente.Provedor)) throw new InvalidOperationException("Use IAs de texto por API ou locais.");
                string ordem = falas.Length + 1 == t.Int("total") ? "Conclua com a solução conjunta." : "Proponha uma contribuição concreta considerando as anteriores.";
                var resposta = await ExecutorAgente.DecidirAsync(agente, $"{ordem} Responda em português com JSON de campo fala, até 1200 caracteres. Objetivo e contribuições: " +
                    JsonSerializer.Serialize(new { pauta = t.Texto("pauta"), falas }), ct, projeto: true);
                if (ct.IsCancellationRequested || rede.Token != token) return;
                var fala = MemoriaAgente.SemEmoji(resposta.Texto("fala") ?? throw new InvalidOperationException("A IA não respondeu."));
                var (status, _) = await rede.Pedir("/times", new { acao = "falar", id, turno = falas.Length, texto = fala[..Math.Min(fala.Length,2000)] });
                if (status != 200) throw new InvalidOperationException("A resposta não foi confirmada.");
            }
            catch (Exception e) when (!ct.IsCancellationRequested)
            {
                if (autorizado != null && token == rede.Token) await rede.Pedir("/times", new { acao = "sair", id = autorizado });
                autorizado = null;
                if (!ct.IsCancellationRequested) Dialogo.Show(tela, e.Message, "Times");
            }
            catch (Exception) when (ct.IsCancellationRequested) { }
            finally { lendo = false; }
        }
        iniciar.Click += async (_, _) =>
        {
            if (equipe.Count is 0 or > 6 || equipe.Any(a => !Apis.SemFerramentas(a.Provedor))) { Dialogo.Show(tela, "Marque de uma a seis IAs de texto por API, Ollama ou LM Studio.", "Times"); return; }
            if (convite == null && (amigo.SelectedItem == null || pauta.Length is 0 or > 1000)) { Dialogo.Show(tela, "Escolha um amigo e preencha o objetivo na tela anterior (até 1000 caracteres).", "Times"); return; }
            await Atualizar(new { acao = convite == null ? "convidar" : "aceitar", para = amigo.SelectedItem, pauta, id = convite, nomes = equipe.Select(a => a.Nome).ToArray() });
        };
        sair.Click += (_, _) => { autorizado = convite; tela.Close(); };
        timer.Tick += async (_, _) => await Atualizar();
        tela.Loaded += async (_, _) => { timer.Start(); await Atualizar(); };
        tela.Closed += (_, _) => {
            timer.Stop(); limite.Cancel();
            if (autorizado != null && token == rede.Token) _ = rede.Pedir("/times", new { acao = "sair", id = autorizado });
        };
        tela.ShowDialog();
    }
}
