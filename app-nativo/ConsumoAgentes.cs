using System.IO;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace HotelAurora;

sealed class DadosConsumo
{
    public string Data { get; set; } = DateTime.Now.ToString("yyyy-MM-dd");
    public Dictionary<string, long> TokensPorAgente { get; set; } = [];
    public Dictionary<string, int> ChamadasPorAgente { get; set; } = [];
    public Dictionary<string, int> FerramentasPorAgente { get; set; } = [];
    public long LimiteDiarioTokensLiberdade { get; set; }
}

/// <summary>
/// Controla consumo diário de tokens, chamadas e ferramentas por agente com escrita atômica e reset automático por data.
/// </summary>
sealed class ControladorConsumo
{
    static readonly JsonSerializerOptions JsonOpts = new() { WriteIndented = true };
    readonly string? caminhoArquivo;
    readonly Lock trava = new();
    DadosConsumo dados;

    public ControladorConsumo(string? caminhoArquivo = null)
    {
        this.caminhoArquivo = caminhoArquivo;
        dados = Carregar(caminhoArquivo);
    }

    static DadosConsumo Carregar(string? arq)
    {
        if (string.IsNullOrEmpty(arq) || !File.Exists(arq)) return new();
        try
        {
            var lido = JsonSerializer.Deserialize<DadosConsumo>(File.ReadAllText(arq, Encoding.UTF8)) ?? new();
            lido.TokensPorAgente ??= [];
            lido.ChamadasPorAgente ??= [];
            lido.FerramentasPorAgente ??= [];
            return lido;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or JsonException)
        {
            return new();
        }
    }

    void GarantirDia(DateTime? agora)
    {
        string hoje = (agora ?? DateTime.Now).ToString("yyyy-MM-dd");
        if (dados.Data == hoje) return;
        long limite = dados.LimiteDiarioTokensLiberdade;
        dados = new DadosConsumo
        {
            Data = hoje,
            LimiteDiarioTokensLiberdade = limite,
        };
    }

    void Salvar()
    {
        if (string.IsNullOrEmpty(caminhoArquivo)) return;
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(caminhoArquivo)!);
            string tmp = $"{caminhoArquivo}.{Guid.NewGuid():N}.tmp";
            File.WriteAllText(tmp, JsonSerializer.Serialize(dados, JsonOpts), Encoding.UTF8);
            File.Move(tmp, caminhoArquivo, overwrite: true);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
    }

    public long LimiteLiberdade
    {
        get { lock (trava) return dados.LimiteDiarioTokensLiberdade; }
    }

    public void DefinirLimiteLiberdade(long limite)
    {
        lock (trava)
        {
            dados.LimiteDiarioTokensLiberdade = Math.Max(0, limite);
            Salvar();
        }
    }

    public void RegistrarUso(string agenteId, int tokens, int ferramentas = 0, DateTime? agora = null)
    {
        if (string.IsNullOrWhiteSpace(agenteId)) return;
        lock (trava)
        {
            GarantirDia(agora);
            int tok = Math.Max(0, tokens);
            int fer = Math.Max(0, ferramentas);
            dados.TokensPorAgente[agenteId] = dados.TokensPorAgente.GetValueOrDefault(agenteId) + tok;
            dados.ChamadasPorAgente[agenteId] = dados.ChamadasPorAgente.GetValueOrDefault(agenteId) + 1;
            dados.FerramentasPorAgente[agenteId] = dados.FerramentasPorAgente.GetValueOrDefault(agenteId) + fer;
            Salvar();
        }
    }

    public long TokensHoje(string? agenteId = null, DateTime? agora = null)
    {
        lock (trava)
        {
            GarantirDia(agora);
            return agenteId is null
                ? dados.TokensPorAgente.Values.Sum()
                : dados.TokensPorAgente.GetValueOrDefault(agenteId);
        }
    }

    public int ChamadasHoje(string? agenteId = null, DateTime? agora = null)
    {
        lock (trava)
        {
            GarantirDia(agora);
            return agenteId is null
                ? dados.ChamadasPorAgente.Values.Sum()
                : dados.ChamadasPorAgente.GetValueOrDefault(agenteId);
        }
    }

    public int FerramentasHoje(string? agenteId = null, DateTime? agora = null)
    {
        lock (trava)
        {
            GarantirDia(agora);
            return agenteId is null
                ? dados.FerramentasPorAgente.Values.Sum()
                : dados.FerramentasPorAgente.GetValueOrDefault(agenteId);
        }
    }

    public bool LiberdadeExcedeuLimite(DateTime? agora = null)
    {
        lock (trava)
        {
            GarantirDia(agora);
            return dados.LimiteDiarioTokensLiberdade > 0 && dados.TokensPorAgente.Values.Sum() >= dados.LimiteDiarioTokensLiberdade;
        }
    }

    public string ResumoGeral(IEnumerable<AgenteSala>? agentes = null, DateTime? agora = null)
    {
        lock (trava)
        {
            GarantirDia(agora);
            long totalTok = dados.TokensPorAgente.Values.Sum();
            int totalCham = dados.ChamadasPorAgente.Values.Sum();
            int totalFer = dados.FerramentasPorAgente.Values.Sum();
            var sb = new StringBuilder();
            sb.AppendLine($"Data: {dados.Data}");
            sb.AppendLine($"Total hoje: {totalTok:N0} tokens | {totalCham} chamada(s) | {totalFer} ferramenta(s)");
            sb.AppendLine(dados.LimiteDiarioTokensLiberdade > 0
                ? $"Limite diario da Liberdade: {dados.LimiteDiarioTokensLiberdade:N0} tokens"
                : "Limite diario da Liberdade: sem limite");
            var mapa = agentes?.ToDictionary(a => a.Id, a => a.Nome, StringComparer.Ordinal) ?? [];
            if (dados.ChamadasPorAgente.Count > 0)
            {
                sb.AppendLine();
                sb.AppendLine("Por agente:");
                foreach (var (id, cham) in dados.ChamadasPorAgente.OrderByDescending(kv => dados.TokensPorAgente.GetValueOrDefault(kv.Key)))
                {
                    string nome = mapa.GetValueOrDefault(id, id);
                    long t = dados.TokensPorAgente.GetValueOrDefault(id);
                    int f = dados.FerramentasPorAgente.GetValueOrDefault(id);
                    sb.AppendLine($"- {nome}: {t:N0} tokens, {cham} chamada(s), {f} ferramenta(s)");
                }
            }
            return sb.ToString().TrimEnd();
        }
    }
}

/// <summary>
/// Seleciona candidatos reserva (multi-modelo na mesma API ou provedor reserva) quando há erro 429/quota/timeout/5xx.
/// </summary>
static class RoteadorFallback
{
    static readonly HashSet<string> ProvedoresConhecidos = new(StringComparer.OrdinalIgnoreCase)
    {
        "claude", "codex", "antigravity", "gemini", "grok", "cursor", "opencode", "cline", "kimi", "ollama", "lmstudio",
    };

    static bool EhProvedorValido(string id) => ProvedoresConhecidos.Contains(id) || Apis.De(id) is not null;

    public static bool EhErroFallbackavel(Exception e)
    {
        if (e is TimeoutException) return true;
        string msg = MemoriaAgente.Simples(e.Message);
        if (Regex.IsMatch(msg, @"\b(429|502|503|504|529)\b")) return true;
        return msg.Contains("rate limit") ||
               msg.Contains("quota") ||
               msg.Contains("cota") ||
               msg.Contains("overloaded") ||
               msg.Contains("demorou demais") ||
               msg.Contains("timeout") ||
               msg.Contains("temporarily unavailable") ||
               msg.Contains("too many requests");
    }

    public static List<AgenteSala> MontarCandidatos(AgenteSala principal)
    {
        var lista = new List<AgenteSala> { principal };
        var vistos = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
        {
            $"{principal.Provedor.Trim()}|{principal.Modelo.Trim()}",
        };

        void Adicionar(string provedor, string modelo)
        {
            string p = provedor.Trim().ToLowerInvariant();
            string m = modelo.Trim();
            if (p.Length == 0 || !EhProvedorValido(p)) return;
            string chave = $"{p}|{m}";
            if (!vistos.Add(chave)) return;
            lista.Add(new AgenteSala
            {
                Id = principal.Id,
                Nome = principal.Nome,
                Apelido = principal.Apelido,
                SalaId = principal.SalaId,
                SalaNome = principal.SalaNome,
                Provedor = p,
                Modelo = m,
                ModeloRapido = principal.ModeloRapido,
                Raciocinio = principal.Raciocinio,
                Cargo = principal.Cargo,
                Figura = principal.Figura,
                Lema = principal.Lema,
                Autonomia = principal.Autonomia,
                PastaSessao = principal.PastaSessao,
                SessaoId = string.Equals(p, principal.Provedor, StringComparison.OrdinalIgnoreCase) ? principal.SessaoId : null,
            });
        }

        if (principal.ModelosReserva is { Count: > 0 })
        {
            foreach (var bruto in principal.ModelosReserva)
            {
                string item = (bruto ?? "").Trim();
                if (item.Length == 0) continue;
                int sep = item.IndexOf(':');
                if (sep > 0 && EhProvedorValido(item[..sep].Trim()))
                {
                    Adicionar(item[..sep], item[(sep + 1)..]);
                }
                else
                {
                    Adicionar(principal.Provedor, item);
                }
            }
        }

        string provRes = (principal.ProvedorReserva ?? "").Trim();
        if (provRes.Length > 0 && !string.Equals(provRes, principal.Provedor, StringComparison.OrdinalIgnoreCase))
            Adicionar(provRes, "");

        return lista;
    }
}
