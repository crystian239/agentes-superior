using System.IO;
using System.Runtime.InteropServices;
using System.Windows;
using System.Windows.Media;

namespace HotelAurora;

public record Estacao(string Nome, string Url);

// Os sons originais do Habbo (embutidos do fonte-v4.00) e as rádios. A lista é a mesma de docs/hotel/som.js.
static class Som
{
    public static readonly Estacao[] Radios =
    [
        new("Sertanejo (Radio Skol)", "https://stream.zeno.fm/sczeexhc1eruv"),
        new("Pop (Positividade FM)", "https://27573.live.streamtheworld.com/POSITIVIDADE_FM_SC"),
        new("Disney 91.3 FM", "https://playerservices.streamtheworld.com/api/livestream-redirect/DISNEY_BRA_SP.mp3"),
        new("Rap Brasil", "https://stream.zeno.fm/7c83b37e32quv"),
        new("Forró e brega", "https://stream.zeno.fm/38zc8xggntzuv"),
        new("Flashback (Bateu Saudade)", "https://kauankubaski.stream.laut.fm/kauankubaski"),
        new("Rock clássico", "https://stream.zeno.fm/nbq1aq62gd0uv"),
        new("Anime (Animu)", "https://stream.animu.moe/192"),
    ];

    static readonly Dictionary<string, string> Arquivos = new()
    {
        ["mensagem"] = "sound_console_new_message", ["enviada"] = "sound_console_message_sent", ["convite"] = "sound_guide_received_invitation",
        ["campainha"] = "sound_guide_help_requested", ["respeito"] = "sound_respect_received", ["moeda"] = "sound_catalogue_duckets", ["foto"] = "sound_camera_shutter",
    };

    static readonly Dictionary<string, MediaPlayer> tocadores = [];
    static dynamic? radio;   // Windows Media Player: o MediaPlayer do WPF não abre rádio ao vivo.

    static string Preferencias => Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "HotelAurora", "som.txt");

    public static bool Ligados = true;
    public static int Volume = 60;

    static Som()
    {
        try
        {
            var partes = File.ReadAllText(Preferencias).Split(';');
            Ligados = partes[0] != "0"; if (partes.Length > 1 && int.TryParse(partes[1], out int v)) Volume = Math.Clamp(v, 0, 100);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
    }

    public static void Gravar()
    {
        if (radio is not null) radio.settings.volume = Volume;
        try { Directory.CreateDirectory(Path.GetDirectoryName(Preferencias)!); File.WriteAllText(Preferencias, $"{(Ligados ? 1 : 0)};{Volume}"); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
    }

    public static void Tocar(string nome)
    {
        if (!Ligados) return;
        if (!tocadores.TryGetValue(nome, out var tocador))
        {
            // O MediaPlayer só toca arquivo do disco, não recurso embutido.
            string pasta = Path.Combine(Path.GetTempPath(), "HotelAurora-sons"), arquivo = Path.Combine(pasta, Arquivos[nome] + ".mp3");
            try
            {
                Directory.CreateDirectory(pasta);
                using var origem = typeof(Som).Assembly.GetManifestResourceStream($"sons.{Arquivos[nome]}.mp3")!;
                using var destino = File.Create(arquivo);
                origem.CopyTo(destino);
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException) { if (!File.Exists(arquivo)) return; }
            tocadores[nome] = tocador = new MediaPlayer();
            tocador.Open(new Uri(arquivo));
        }
        tocador.Stop(); tocador.Play();
    }

    // Falso quando o Windows está sem o Media Player.
    public static bool Ouvir(string url)
    {
        try
        {
            if (radio is null)
            {
                if (Type.GetTypeFromProgID("WMPlayer.OCX") is not Type tipo) return false;
                radio = Activator.CreateInstance(tipo);
            }
            radio!.settings.volume = Volume; radio.URL = url;
            return true;
        }
        catch (COMException) { return false; }
    }

    // 3 é "tocando" no Windows Media Player.
    public static bool Tocando => radio is not null && (int)radio.playState == 3;

    public static void Calar() => radio?.controls.stop();
}
