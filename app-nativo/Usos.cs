using System.Text.Json;
using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;

namespace HotelAurora;

// Móveis que o próprio app usa: teleportes em par, móveis de crédito e presentes. Dados e máquinas ficam em wired.mjs.
public partial class Janela
{
    bool viajando;

    /// <summary>Casa do teleporte por onde se entra e a casa em frente a ela (regras/motor/teleporte.js).</summary>
    internal static ((int X, int Y) Dentro, (int X, int Y) Frente) EntradaDe(Movel m, Mobilia info)
    {
        int a = m.X + (m.Dir == 2 ? info.Y - 1 : 0), b = m.Y + (m.Dir == 4 ? info.Y - 1 : 0);
        return ((a, b), m.Dir switch { 0 => (a, b - 1), 2 => (a + 1, b), 4 => (a, b + 1), _ => (a - 1, b) });
    }

    // Estado do teleporte: 0 fechado, 1 aberto, 2 em viagem. Só esta tela vê a animação, como na versão web.
    async Task Teleportar(Movel escolhido)
    {
        if (viajando || presoPeloWired) return;
        string sala = motor.Sala!.Id, id = escolhido.Id; var info = motor.Sala.Info(escolhido); var (dentro, frente) = EntradaDe(escolhido, info);
        // A sala pode ser recarregada, e o móvel mudar de lugar, enquanto o boneco anda.
        Movel? Aqui() => motor.Sala?.Id == sala && motor.Sala.Moveis.FirstOrDefault(o => o.Id == id) is Movel m && EntradaDe(m, info) == (dentro, frente) ? m : null;
        Task<(int, JsonElement)> Par() => rede.Pedir("/salas", new { acao = "par", salaId = sala, movelId = id });
        bool Ir((int X, int Y) casa) { if (!motor.Andar(eu, casa.X, casa.Y)) return false; rede.EnviarBoneco(eu, casa); return true; }
        async Task Parar() { do await Task.Delay(50); while (eu.De is not null || eu.Caminho.Count > 0); }
        void Estado(Movel? m, int estado) { if (m is not null) (m.Estado, m.Desde) = (estado, motor.Tempo); }

        viajando = true; string? chegada = null, destino = null;
        Movel? Do(string? sala, string? movel) => motor.Sala is Sala s && s.Id == sala ? s.Moveis.FirstOrDefault(o => o.Id == movel) : null;
        try
        {
            var (codigo, r) = await Par();
            if (codigo != 200) { Avisar(codigo == 0 ? "O hotel não respondeu." : r.Texto("erro") ?? "Este teleporte não funciona agora."); return; }
            if (Aqui() is null) return;
            if (eu.Casa != dentro && !Ir(frente) && !(info.Pisa && Ir(dentro))) { Avisar("Não dá para chegar na frente do teleporte."); return; }
            await Parar();
            if (Aqui() is null || eu.Casa != frente && eu.Casa != dentro) return;
            Selecionar(null);
            if (eu.Casa != dentro) { Estado(Aqui(), 1); await Task.Delay(200); if (Aqui() is null) return; Ir(dentro); await Parar(); }
            if (Aqui() is null || eu.Casa != dentro) return;
            Estado(Aqui(), 2); await Task.Delay(700);
            (codigo, r) = await Par();   // o par pode ter saído do lugar nesse meio-tempo
            if (codigo != 200 || Aqui() is null) { if (codigo != 200) Avisar(r.Texto("erro") ?? "O hotel não respondeu."); return; }
            Estado(Aqui(), 0); (destino, chegada) = (r.Texto("sala"), r.Texto("movelId"));
            if (destino == sala)
            {
                if (Do(destino, chegada) is not Movel outro) return;
                var casa = EntradaDe(outro, motor.Sala!.Info(outro)).Dentro;
                Estado(outro, 2); motor.Levar(eu, casa.X, casa.Y, 0); eu.Dir = outro.Dir; rede.EnviarBoneco(eu);
            }
            else
            {
                if (!quartos.Any(q => q.Id == destino)) await ListarQuartos();
                if (quartos.FirstOrDefault(q => q.Id == destino) is not Quarto q) { Avisar("O outro lado está em um quarto fechado para visitantes."); return; }
                var entrando = EntrarNoQuarto(q, chegada);
                while (motor.Sala?.Id != destino && !entrando.IsCompleted) await Task.Delay(50);
            }
            if (Do(destino, chegada) is null) return;
            await Task.Delay(700); Estado(Do(destino, chegada), 1);
            await Task.Delay(200);
            if (Do(destino, chegada) is Movel saida && Ir(EntradaDe(saida, motor.Sala!.Info(saida)).Frente)) await Parar();
        }
        finally
        {
            foreach (var m in new[] { Do(sala, id), Do(destino, chegada) }) if (m is not null) m.Estado = 0;
            viajando = false;
        }
    }

    static bool ParaAbrir(Movel m) => Regex.IsMatch(m.Classe, @"^CF_\d+_", RegexOptions.IgnoreCase) || m.Cru?.Campo("presente")?.Texto("item") is not null;

    async Task AbrirMovel(Movel m)
    {
        if (!dono) { Avisar("Só o dono pode abrir."); return; }
        var (codigo, r) = await rede.Pedir("/salas", new { acao = "abrir", salaId = motor.Sala!.Id, movelId = m.Id });
        if (codigo != 200) { Avisar(codigo == 0 ? "O hotel não respondeu." : r.Texto("erro") ?? "Não abriu. Tente de novo."); return; }
        LerInventario(r);
        Avisar(r.Texto("classe") is string classe ? $"Presente de {r.Texto("de") ?? "alguém"}: {catalogo.Ver(classe)?.Nome ?? classe}! Está no inventário." : $"Você resgatou {r.Int("creditos")} créditos.");
    }

    void AbrirVisual()
    {
        string visual = eu.Figura; var pilha = new StackPanel { Margin = new(16, 6, 16, 0) };
        var cancelar = new Button { Content = "Cancelar", IsCancel = true, Margin = new(0, 0, 8, 0) }; var salvar = new Button { Content = "Salvar", IsDefault = true, Background = CorHex("#b4e48b") };
        var acoes = new StackPanel { Orientation = Orientation.Horizontal, HorizontalAlignment = HorizontalAlignment.Right, Margin = new(16, 12, 16, 14), Children = { cancelar, salvar } };
        var dlg = new Window
        {
            Owner = this, Title = "Seu visual", Width = 520, SizeToContent = SizeToContent.Height, ResizeMode = ResizeMode.NoResize, WindowStartupLocation = WindowStartupLocation.CenterOwner,
            Background = CorHex("#e9e6dc"), FontFamily = new("Verdana"), FontSize = 12, Content = new StackPanel { Children = { pilha, acoes } },
        };
        MontarEditorVisual(pilha, visual, v => visual = v);
        salvar.Click += async (_, _) =>
        {
            salvar.IsEnabled = false;
            var (codigo, _) = await rede.Pedir("/conta", new { acao = "salvar", estado = new { figura = visual } });
            salvar.IsEnabled = true;
            if (codigo != 200) { Dialogo.Show(dlg, "O visual não foi salvo. Tente de novo.", "Seu visual"); return; }
            eu.Figura = visual; rede.EnviarBoneco(eu); CabecaEmAcoes(); DesenharPerfil(); Avancar("estiloso"); dlg.Close();
        };
        dlg.ShowDialog();
    }
}
