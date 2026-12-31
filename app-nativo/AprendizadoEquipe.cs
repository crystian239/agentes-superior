using System.Text.Json;
using System.Text.RegularExpressions;

namespace HotelAurora;

/// <summary>
/// Extrai regras duradouras a partir de ajustes de planos e falhas recuperadas para alimentar a memória da sala.
/// </summary>
static class AprendizadoEquipe
{
    static readonly Regex PalavrasDuradouras = new(
        @"\b(sempre|nunca|jamais|evite|evitar|prefiro|preferir|mantenha|manter|padrao|nao use|nao usar|obrigatori\w*)\b",
        RegexOptions.IgnoreCase);

    public static string PromptExtrairLicao(string origem, string detalhe) =>
        $$"""
        Analise o evento abaixo e decida se existe uma preferencia ou regra duradoura que a equipe da sala deve lembrar para futuros pedidos.
        Origem: {{origem}}
        Detalhe: {{MemoriaAvancada.AplicarOrcamentoTexto(detalhe, 1000, manterFim: false)}}
        Responda apenas com JSON:
        {"relevante": true ou false, "licao": "regra curta em uma frase, sem emojis"}
        Se for apenas um ajuste pontual deste pedido, retorne relevante: false.
        """;

    public static string? ExtrairLicaoValida(JsonElement json)
    {
        if (json.ValueKind != JsonValueKind.Object) return null;
        if (json.Campo("relevante")?.ValueKind != JsonValueKind.True) return null;
        string raw = json.Texto("licao") ?? "";
        string limpo = MemoriaAgente.SemEmoji(Regex.Replace(raw, @"\s+", " ").Trim());
        if (limpo.Length is < 10 or > 180) return null;
        return limpo;
    }

    public static string? LicaoHeuristicaDeAjuste(string? feedbackDono)
    {
        if (string.IsNullOrWhiteSpace(feedbackDono)) return null;
        string limpo = MemoriaAgente.SemEmoji(Regex.Replace(feedbackDono, @"\s+", " ").Trim());
        if (limpo.Length < 10) return null;
        if (!PalavrasDuradouras.IsMatch(MemoriaAgente.Simples(limpo))) return null;
        if (limpo.Length > 160) limpo = limpo[..159].TrimEnd() + "…";
        return limpo;
    }
}
