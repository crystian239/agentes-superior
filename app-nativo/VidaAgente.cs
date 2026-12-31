using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;

namespace HotelAurora;

enum PerfilCargoAgente
{
    Geral,
    Gerente,
    Dev,
    Designer,
    Pesquisador,
    Revisor,
    Auxiliar,
}

sealed class EstadoVidaAgente
{
    public double Energia { get; set; } = 0.85;
    public double Social { get; set; } = 0.70;
    public double Foco { get; set; } = 0.65;
    public double Humor { get; set; } = 0.75;
    public DateTimeOffset UltimaAtualizacaoUtc { get; set; } = DateTimeOffset.UtcNow;
    public string UltimaAcao { get; set; } = "";
    public List<string> Recentes { get; set; } = [];   // as últimas três, da mais nova para a mais antiga
    public DateTimeOffset UltimaDancaUtc { get; set; }
}

sealed class DadosVida
{
    public Dictionary<string, EstadoVidaAgente> Estados { get; set; } = [];
    public Dictionary<string, double> Afinidades { get; set; } = [];
}

sealed class BancoFalas
{
    public string HashPerfil { get; set; } = "";
    public List<string> Saudacoes { get; set; } = [];
    public List<string> Cafe { get; set; } = [];
    public List<string> Trabalho { get; set; } = [];
    public List<string> Entrega { get; set; } = [];
    public List<string> Falha { get; set; } = [];
    public List<string> Descanso { get; set; } = [];
    public List<string> ReacoesMovel { get; set; } = [];
    public List<string> Respostas { get; set; } = [];

    static readonly JsonSerializerOptions JsonOpts = new() { WriteIndented = true };

    public static string Caminho(string pastaAgente) => Path.Combine(pastaAgente, "falas.json");

    public static string CalcularHash(string cargo, string soul) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"{cargo.Trim()}\n---\n{soul.Trim()}")))[..16];

    public static BancoFalas CarregarOuPadrao(string pastaAgente, string cargo, string soul)
    {
        try
        {
            string arq = Caminho(pastaAgente);
            if (File.Exists(arq))
            {
                var lido = JsonSerializer.Deserialize<BancoFalas>(File.ReadAllText(arq, Encoding.UTF8));
                if (lido is not null && lido.Saudacoes.Count > 0) return lido;
            }
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or JsonException) { }
        return Padrao(GerenciadorVida.PerfilCargo(cargo, soul));
    }

    public static BancoFalas Padrao(PerfilCargoAgente perfil) => perfil switch
    {
        PerfilCargoAgente.Gerente => new()
        {
            Saudacoes = ["Oi, {colega}! Como estao as frentes de hoje?", "{colega}, tudo caminhando bem por ai?", "Bom te ver, {colega}. Algum bloqueio?"],
            Cafe = ["Hora de um cafe rapido antes de revisar o quadro.", "Pausa pro cafe, ja volto para alinhar o time."],
            Trabalho = ["Vou conferir as prioridades no quadro.", "Organizando o proximo passo da equipe."],
            Entrega = ["Mandou bem em {tarefa}, {colega}!", "Otimo resultado em {tarefa}."],
            Falha = ["{tarefa} travou de novo. Vamos olhar juntos.", "Precisamos desbloquear {tarefa}."],
            Descanso = ["Respirando um minuto antes da proxima reuniao.", "Pequena pausa para clarear as ideias."],
            ReacoesMovel = ["Gostei desse {movel} novo no escritorio!", "Esse {movel} deixou a sala bem mais organizada."],
            Respostas = ["Tudo certo por aqui, valeu por perguntar!", "Tranquilo, qualquer coisa me chama.", "Bora manter o ritmo!"],
        },
        PerfilCargoAgente.Dev => new()
        {
            Saudacoes = ["E ai, {colega}! Codigo compilando hoje?", "Oi, {colega}. Algum bug novo na fila?", "Salve, {colega}! Precisando de uma revisao rapida?"],
            Cafe = ["Compilando o cafe antes de mexer no codigo.", "Combustivel de dev: cafe fresco."],
            Trabalho = ["Revisando uns detalhes tecnicos por aqui.", "Checando o que da para simplificar."],
            Entrega = ["{tarefa} ficou redondo, {colega}!", "Deploy mental feito para {tarefa}."],
            Falha = ["{tarefa} quebrou duas vezes. Melhor isolar a causa.", "Vou precisar investigar melhor {tarefa}."],
            Descanso = ["Dando um respiro longe da tela por um instante.", "Descansando a vista rapidinho."],
            ReacoesMovel = ["Esse {movel} combina demais com o setup.", "Boa adicao, esse {movel} vai ajudar aqui."],
            Respostas = ["Tudo rodando liso por aqui!", "Tranquilo, se travar eu grito.", "Valeu, bora nessa!"],
        },
        PerfilCargoAgente.Designer => new()
        {
            Saudacoes = ["Oi, {colega}! Achei uma combinacao otima de cores.", "{colega}, o ambiente esta com uma vibe otima hoje.", "E ai, {colega}! Tudo alinhado por ai?"],
            Cafe = ["Pausa pro cafe e uma dose de inspiracao.", "Pegando um cafe para destravar as ideias."],
            Trabalho = ["Observando a composicao da sala por aqui.", "Refinando alguns detalhes visuais."],
            Entrega = ["Adorei o capricho em {tarefa}, {colega}!", "{tarefa} ficou muito bonito."],
            Falha = ["{tarefa} precisa de outro olhar antes de tentar de novo.", "Vamos repensar {tarefa} com calma."],
            Descanso = ["Olhando o espaco com calma para ter novas ideias.", "Momento rapido de respiro criativo."],
            ReacoesMovel = ["Que escolha boa esse {movel}!", "Esse {movel} deixou a sala bem mais agradavel."],
            Respostas = ["Tudo otimo por aqui!", "Adorei a ideia, vamos nessa.", "Combinado, {colega}!"],
        },
        PerfilCargoAgente.Pesquisador => new()
        {
            Saudacoes = ["Oi, {colega}! Li uma nota interessante mais cedo.", "{colega}, alguma duvida boa para investigarmos?", "Ola, {colega}. Tudo certo por ai?"],
            Cafe = ["Um cafe para acompanhar a leitura.", "Recarregando as energias para pesquisar mais."],
            Trabalho = ["Conferindo referencias e anotacoes.", "Conectando uns pontos aqui na cabeca."],
            Entrega = ["Excelente levantamento em {tarefa}, {colega}!", "{tarefa} trouxe dados bem uteis."],
            Falha = ["{tarefa} precisa de novas fontes ou contexto.", "Nao fechou em {tarefa}; vale checar as premissas."],
            Descanso = ["Dando uma pausa para organizar as notas.", "Silencio bom para pensar com clareza."],
            ReacoesMovel = ["Interessante esse {movel} novo!", "Esse {movel} trouxe um detalhe legal para o quarto."],
            Respostas = ["Tudo em ordem, {colega}!", "Se precisar checar algum dado, me avisa.", "Boa, concordo com voce."],
        },
        PerfilCargoAgente.Revisor => new()
        {
            Saudacoes = ["Oi, {colega}! Alguma entrega pronta para conferir?", "{colega}, tudo verificado por ai?", "Ola, {colega}. De olho nos detalhes hoje."],
            Cafe = ["Cafe rapido para manter a atencao afiada.", "Pausa curta antes da proxima revisao."],
            Trabalho = ["Passando um pente fino nas pendencias.", "Conferindo se nada ficou para tras."],
            Entrega = ["Revisei de olho e {tarefa} mandou bem, {colega}!", "Passou liso em {tarefa}!"],
            Falha = ["{tarefa} falhou de novo. Hora de parar e analisar.", "Sinalizei bloqueio em {tarefa}."],
            Descanso = ["Descansando os olhos antes de revisar mais coisas.", "Pausa rapida para manter o criterio."],
            ReacoesMovel = ["Conferido: esse {movel} ficou otimo aqui!", "Boa colocacao desse {movel}."],
            Respostas = ["Tudo conferido por aqui!", "Qualquer duvida, mando um sinal.", "Valeu, {colega}!"],
        },
        PerfilCargoAgente.Auxiliar => new()
        {
            Saudacoes = ["Oi, {colega}! Precisa que eu leve algum recado?", "Tudo certo por aqui, {colega}! Como posso ajudar?", "Ola, {colega}! Estou de olho no quadro."],
            Cafe = ["Vou pegar um cafe rapidinho.", "Pausa rapida pro cafe, qualquer coisa chamo!"],
            Trabalho = ["Dando uma conferida nos recados do quadro.", "Ajudando a manter a sala organizada."],
            Entrega = ["Que noticia boa sobre {tarefa}, {colega}!", "Dei uma olhada e {tarefa} ficou otimo!"],
            Falha = ["Vou deixar anotado o problema em {tarefa}.", "Melhor avisar o chefe sobre {tarefa}."],
            Descanso = ["Aproveitando um minuto tranquilo.", "Dando uma respirada antes da proxima volta."],
            ReacoesMovel = ["Olha esse {movel} novo! Ficou legal demais.", "Adorei o {movel} novo da sala!"],
            Respostas = ["Tudo otimo, valeu!", "Pode deixar comigo!", "E so chamar que eu vou."],
        },
        _ => new()
        {
            Saudacoes = ["Oi, {colega}! Tudo certo?", "{colega}, como vao as coisas hoje?", "Precisando de ajuda, {colega}?"],
            Cafe = ["Hora de um cafe rapido.", "Vou tomar uma agua e ja volto."],
            Trabalho = ["Dando uma conferida no que temos por aqui.", "Ficando atento as novidades do quarto."],
            Entrega = ["Mandaram bem em {tarefa}!", "Bom trabalho em {tarefa}, {colega}!"],
            Falha = ["{tarefa} nao foi dessa vez. Melhor revisar.", "Deu erro duas vezes em {tarefa}."],
            Descanso = ["Descansando um pouquinho.", "Pequena pausa por aqui."],
            ReacoesMovel = ["Gostei desse {movel} novo!", "Que legal esse {movel} na sala."],
            Respostas = ["Tudo certo por aqui!", "Por enquanto tranquilo, valeu!", "Bora depois!"],
        },
    };

    public static string Formatar(IReadOnlyList<string> opcoes, int sorte, string? colega = null, string? tarefa = null, string? movel = null, string? chefe = null)
    {
        if (opcoes.Count == 0) return "";
        string t = opcoes[Math.Abs(sorte) % opcoes.Count];
        t = t.Replace("{colega}", string.IsNullOrWhiteSpace(colega) ? "pessoal" : colega)
             .Replace("{chefe}", string.IsNullOrWhiteSpace(chefe) ? "chefe" : chefe)
             .Replace("{tarefa}", string.IsNullOrWhiteSpace(tarefa) ? "a tarefa" : tarefa)
             .Replace("{movel}", string.IsNullOrWhiteSpace(movel) ? "movel" : movel);
        return MemoriaAgente.SemEmoji(t).Trim();
    }

    public static string PromptGerarFalas(AgenteSala ag, string soul, string instrucoes) =>
        $$"""
        Crie um banco de falas curtas do dia a dia (zero emojis, uma linha cada, ate 80 caracteres) para o agente {{ag.Nome}} (cargo: {{ag.Cargo}}).
        Personalidade: {{MemoriaAvancada.AplicarOrcamentoTexto(soul, 600, manterFim: false)}}
        Instrucoes: {{MemoriaAvancada.AplicarOrcamentoTexto(instrucoes, 400, manterFim: false)}}
        Retorne apenas um objeto JSON com as listas de strings:
        saudacoes (3 falas, pode usar {colega}),
        cafe (2 falas),
        trabalho (2 falas),
        entrega (2 falas, pode usar {colega} e {tarefa}),
        falha (2 falas, pode usar {tarefa}),
        descanso (2 falas),
        reacoes_movel (2 falas, pode usar {movel}),
        respostas (3 respostas curtas para outro colega).
        """;

    public static bool SalvarSeValido(string pastaAgente, string hashPerfil, JsonElement json)
    {
        static List<string> LerLista(JsonElement el, string chave)
        {
            if (el.Campo(chave) is not { ValueKind: JsonValueKind.Array } arr) return [];
            return [.. arr.EnumerateArray()
                .Where(x => x.ValueKind == JsonValueKind.String)
                .Select(x => MemoriaAgente.SemEmoji(Regex.Replace(x.GetString() ?? "", @"\s+", " ").Trim()))
                .Where(s => s.Length is >= 3 and <= 120)
                .Take(6)];
        }

        var banco = new BancoFalas
        {
            HashPerfil = hashPerfil,
            Saudacoes = LerLista(json, "saudacoes"),
            Cafe = LerLista(json, "cafe"),
            Trabalho = LerLista(json, "trabalho"),
            Entrega = LerLista(json, "entrega"),
            Falha = LerLista(json, "falha"),
            Descanso = LerLista(json, "descanso"),
            ReacoesMovel = LerLista(json, "reacoes_movel"),
            Respostas = LerLista(json, "respostas"),
        };
        if (banco.Saudacoes.Count == 0 || banco.Respostas.Count == 0) return false;
        try
        {
            Directory.CreateDirectory(pastaAgente);
            string arq = Caminho(pastaAgente), tmp = $"{arq}.{Guid.NewGuid():N}.tmp";
            File.WriteAllText(tmp, JsonSerializer.Serialize(banco, JsonOpts), Encoding.UTF8);
            File.Move(tmp, arq, overwrite: true);
            return true;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return false; }
    }
}

/// <summary>
/// Utility AI leve (0 tokens) com necessidades internas, afinidade entre duplas e preferências por cargo/horário.
/// </summary>
sealed class GerenciadorVida
{
    static readonly JsonSerializerOptions JsonOpts = new() { WriteIndented = true };
    readonly string? caminhoArquivo;
    readonly Lock trava = new();
    DadosVida dados;

    public GerenciadorVida(string? caminhoArquivo = null)
    {
        this.caminhoArquivo = caminhoArquivo;
        dados = Carregar(caminhoArquivo);
    }

    static DadosVida Carregar(string? arq)
    {
        if (string.IsNullOrEmpty(arq) || !File.Exists(arq)) return new();
        try { return JsonSerializer.Deserialize<DadosVida>(File.ReadAllText(arq, Encoding.UTF8)) ?? new(); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or JsonException) { return new(); }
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

    static string ChaveDupla(string a, string b) => string.CompareOrdinal(a, b) < 0 ? $"{a}|{b}" : $"{b}|{a}";
    static double Clamp01(double v) => Math.Clamp(v, 0.0, 1.0);

    EstadoVidaAgente ObterInterno(string agenteId)
    {
        if (!dados.Estados.TryGetValue(agenteId, out var est))
            dados.Estados[agenteId] = est = new EstadoVidaAgente();
        return est;
    }

    public EstadoVidaAgente Estado(string agenteId)
    {
        lock (trava)
        {
            var e = ObterInterno(agenteId);
            return new EstadoVidaAgente
            {
                Energia = e.Energia,
                Social = e.Social,
                Foco = e.Foco,
                Humor = e.Humor,
                UltimaAtualizacaoUtc = e.UltimaAtualizacaoUtc,
                UltimaAcao = e.UltimaAcao,
                Recentes = [.. e.Recentes],
                UltimaDancaUtc = e.UltimaDancaUtc,
            };
        }
    }

    public void DefinirEstado(string agenteId, double energia, double social, double foco, double humor, string ultimaAcao = "", DateTimeOffset? agora = null)
    {
        lock (trava)
        {
            var e = ObterInterno(agenteId);
            e.Energia = Clamp01(energia);
            e.Social = Clamp01(social);
            e.Foco = Clamp01(foco);
            e.Humor = Clamp01(humor);
            e.UltimaAcao = ultimaAcao;
            e.UltimaAtualizacaoUtc = agora ?? DateTimeOffset.UtcNow;
            Salvar();
        }
    }

    public double Afinidade(string a, string b)
    {
        if (a == b) return 1.0;
        lock (trava)
            return dados.Afinidades.TryGetValue(ChaveDupla(a, b), out double v) ? v : 0.50;
    }

    public void AjustarAfinidade(string a, string b, double delta)
    {
        if (a == b) return;
        lock (trava)
        {
            string k = ChaveDupla(a, b);
            double atual = dados.Afinidades.TryGetValue(k, out double v) ? v : 0.50;
            dados.Afinidades[k] = Clamp01(atual + delta);
            Salvar();
        }
    }

    public void AtualizarDecaimento(string agenteId, DateTimeOffset agora)
    {
        lock (trava)
        {
            var e = ObterInterno(agenteId);
            double mins = Math.Max(0, (agora - e.UltimaAtualizacaoUtc).TotalMinutes);
            if (mins < 0.05) return;
            e.Energia = Clamp01(e.Energia + mins * 0.004);
            e.Social = Clamp01(e.Social - mins * 0.012);
            e.Foco = Clamp01(e.Foco + mins * 0.003);
            e.Humor += (0.55 - e.Humor) * Math.Min(1, mins * 0.03);   // a euforia e a tristeza passam
            e.UltimaAtualizacaoUtc = agora;
            Salvar();
        }
    }

    public void RegistrarTrabalhoConcluido(string agenteId, IEnumerable<string>? colegasIds = null)
    {
        lock (trava)
        {
            var e = ObterInterno(agenteId);
            e.Energia = Clamp01(e.Energia - 0.25);
            e.Humor = Clamp01(e.Humor + 0.15);
            e.Foco = Clamp01(e.Foco - 0.05);
            e.UltimaAtualizacaoUtc = DateTimeOffset.UtcNow;
            if (colegasIds is not null)
            {
                foreach (var cid in colegasIds.Where(id => id != agenteId).Distinct(StringComparer.Ordinal))
                {
                    string k = ChaveDupla(agenteId, cid);
                    double atual = dados.Afinidades.TryGetValue(k, out double v) ? v : 0.50;
                    dados.Afinidades[k] = Clamp01(atual + 0.15);
                }
            }
            Salvar();
        }
    }

    public void RegistrarFalhaTrabalho(string agenteId)
    {
        lock (trava)
        {
            var e = ObterInterno(agenteId);
            e.Energia = Clamp01(e.Energia - 0.15);
            e.Humor = Clamp01(e.Humor - 0.15);
            e.UltimaAtualizacaoUtc = DateTimeOffset.UtcNow;
            Salvar();
        }
    }

    public void RegistrarAcaoLivre(string agenteId, string tipoAcao, string? colegaId = null, DateTimeOffset? agora = null)
    {
        lock (trava)
        {
            var e = ObterInterno(agenteId);
            e.UltimaAcao = tipoAcao;
            e.Recentes = [tipoAcao, .. e.Recentes.Take(2)];
            e.UltimaAtualizacaoUtc = agora ?? DateTimeOffset.UtcNow;
            if (tipoAcao == "dancar") e.UltimaDancaUtc = e.UltimaAtualizacaoUtc;
            switch (tipoAcao)
            {
                case "cafe": e.Energia = Clamp01(e.Energia + 0.35); e.Foco = Clamp01(e.Foco + 0.10); break;
                case "sofa": case "cadeira": e.Energia = Clamp01(e.Energia + 0.30); e.Humor = Clamp01(e.Humor + 0.08); break;
                case "cama": e.Energia = Clamp01(e.Energia + 0.50); break;
                case "chao": case "pensar": e.Energia = Clamp01(e.Energia + 0.12); e.Foco = Clamp01(e.Foco + 0.08); break;
                case "passear": e.Energia = Clamp01(e.Energia - 0.05); e.Humor = Clamp01(e.Humor + 0.04); break;
                case "brincar": e.Energia = Clamp01(e.Energia - 0.05); e.Humor = Clamp01(e.Humor + 0.10); break;
                case "corrida": e.Energia = Clamp01(e.Energia - 0.15); e.Social = Clamp01(e.Social + 0.15); e.Humor = Clamp01(e.Humor + 0.12); break;
                case "conversar":
                    e.Social = Clamp01(e.Social + 0.35);
                    e.Humor = Clamp01(e.Humor + 0.08);
                    if (!string.IsNullOrEmpty(colegaId) && colegaId != agenteId)
                    {
                        string k = ChaveDupla(agenteId, colegaId);
                        double atual = dados.Afinidades.TryGetValue(k, out double v) ? v : 0.50;
                        dados.Afinidades[k] = Clamp01(atual + 0.08);
                    }
                    break;
                case "ajudar_chefe": e.Social = Clamp01(e.Social + 0.20); e.Foco = Clamp01(e.Foco + 0.10); break;
                case "dancar": e.Humor = Clamp01(e.Humor + 0.18); e.Energia = Clamp01(e.Energia - 0.05); break;
                case "estante": case "quadro": e.Foco = Clamp01(e.Foco + 0.15); break;
                case "tv": e.Humor = Clamp01(e.Humor + 0.12); e.Energia = Clamp01(e.Energia + 0.12); break;
                case "jogar": case "musica": case "pintar": e.Humor = Clamp01(e.Humor + 0.14); break;
                case "treinar": e.Energia = Clamp01(e.Energia - 0.15); e.Humor = Clamp01(e.Humor + 0.10); break;
                case "cozinhar": case "fogueira": e.Energia = Clamp01(e.Energia + 0.25); e.Humor = Clamp01(e.Humor + 0.05); break;
                case "estrelas": case "agua": case "planta": e.Humor = Clamp01(e.Humor + 0.10); e.Energia = Clamp01(e.Energia + 0.08); break;
            }
            Salvar();
        }
    }

    public static PerfilCargoAgente PerfilCargo(string cargo, string soul)
    {
        string c = MemoriaAgente.Simples($"{cargo} {soul}");
        if (Regex.IsMatch(MemoriaAgente.Simples(cargo), @"\b(gerente|coordenadora?|lider|gestora?)\b")) return PerfilCargoAgente.Gerente;
        if (Regex.IsMatch(MemoriaAgente.Simples(cargo), @"\b(auxiliar|assistente|secretari)\w*\b")) return PerfilCargoAgente.Auxiliar;
        if (Regex.IsMatch(c, @"\b(revis\w*|qa|teste\w*|qualidade)\b")) return PerfilCargoAgente.Revisor;
        if (Regex.IsMatch(c, @"\b(design\w*|ux|ui|arte|criativ\w*)\b")) return PerfilCargoAgente.Designer;
        if (Regex.IsMatch(c, @"\b(pesquis\w*|analist\w*|redator\w*|escritor\w*)\b")) return PerfilCargoAgente.Pesquisador;
        if (Regex.IsMatch(c, @"\b(dev|desenvolvedor\w*|programador\w*|engenheir\w*|codigo|backend|frontend)\b")) return PerfilCargoAgente.Dev;
        return PerfilCargoAgente.Geral;
    }

    static readonly TimeSpan EntreDancas = TimeSpan.FromMinutes(20);

    /// <summary>O que combina com a hora: café de manhã, descanso depois do almoço, conversa à noite, cama de madrugada.</summary>
    static double Rotina(string acao, int hora) => (acao, hora) switch
    {
        ("cafe", >= 7 and <= 11) => 0.25,
        ("sofa" or "cadeira" or "chao", 12 or 13) => 0.20,
        ("olhar" or "passear", >= 14 and <= 17) => 0.12,
        ("conversar" or "tv" or "corrida" or "jogar" or "musica", >= 18 and <= 21) => 0.15,
        ("cozinhar", 11 or 12 or 18 or 19) => 0.25,
        ("treinar", >= 6 and <= 9) => 0.20,
        ("estrelas" or "fogueira", >= 19 or <= 5) => 0.25,
        ("cama", >= 21 or <= 6) => 0.28,
        ("cama", _) => -0.10,
        ("estante", >= 20 or <= 6) => 0.15,
        ("chao" or "pensar", >= 22 or <= 6) => 0.12,
        _ => 0,
    };

    /// <summary>Gosto fixo de cada agente, tirado do id: um vive passeando, outro prefere sentar.</summary>
    static double Jeito(string agenteId, string acao) => (agenteId + acao).Aggregate(17, (h, c) => (h * 31 + c) & 0xFFFFFF) % 100 * 0.003;

    public string EscolherAcao(
        string agenteId,
        string cargo,
        string soul,
        IReadOnlyCollection<string> acoesDisponiveis,
        DateTimeOffset agora,
        int tarefasAbertas,
        double ruido = 0.16,
        Random? rng = null)
    {
        if (acoesDisponiveis.Count == 0) return "";
        if (acoesDisponiveis.Count == 1) return acoesDisponiveis.First();

        AtualizarDecaimento(agenteId, agora);
        var est = Estado(agenteId);
        var perfil = PerfilCargo(cargo, soul);
        int hora = agora.ToLocalTime().Hour;
        rng ??= Random.Shared;

        double cansaco = 1.0 - est.Energia;
        double isolamento = 1.0 - est.Social;
        double tedio = 1.0 - est.Humor;

        string melhor = acoesDisponiveis.First();
        double melhorScore = double.NegativeInfinity;

        foreach (var acao in acoesDisponiveis)
        {
            double s = acao switch
            {
                "cafe" => 0.25 + cansaco * 0.95,
                "sofa" => 0.20 + cansaco * 0.85 + tedio * 0.15,
                "cadeira" => 0.15 + cansaco * 0.65,
                "cama" => 0.10 + cansaco * 1.10,
                "conversar" => 0.25 + isolamento * 1.05 + est.Humor * 0.15,
                "ajudar_chefe" => 0.20 + (tarefasAbertas > 0 ? 0.25 : 0.05) + isolamento * 0.25,
                "quadro" => 0.18 + (tarefasAbertas > 0 ? 0.45 : 0.05) + est.Foco * 0.25 + (perfil is PerfilCargoAgente.Gerente or PerfilCargoAgente.Auxiliar ? 0.40 : 0.0),
                "estante" => 0.18 + est.Foco * 0.30 + (perfil is PerfilCargoAgente.Dev or PerfilCargoAgente.Pesquisador or PerfilCargoAgente.Revisor ? 0.35 : 0.0),
                "tv" => 0.16 + tedio * 0.45 + cansaco * 0.25,
                "planta" => 0.15 + tedio * 0.20 + (perfil == PerfilCargoAgente.Designer ? 0.25 : 0.0),
                // Dança é comemoração, não passatempo: no máximo uma a cada vinte minutos.
                "dancar" when agora - est.UltimaDancaUtc < EntreDancas => -2,
                "dancar" => 0.05 + est.Humor * 0.35 + (est.Energia > 0.55 ? 0.18 : -0.25),
                "passear" => 0.35 + est.Energia * 0.15,
                "olhar" => 0.35 + est.Foco * 0.15,
                "brincar" => 0.20 + est.Energia * 0.15 + tedio * 0.25,
                "corrida" => est.Energia > 0.4 ? 0.20 + est.Energia * 0.20 + isolamento * 0.20 : -1,
                "pensar" => 0.25 + cansaco * 0.20,
                "chao" => 0.15 + cansaco * 0.60,
                "jogar" => 0.45 + tedio * 0.30,
                "musica" => 0.38 + tedio * 0.25,
                "treinar" => est.Energia > 0.4 ? 0.25 + est.Energia * 0.20 : -1,
                "cozinhar" => 0.30 + cansaco * 0.30,
                "fogueira" => 0.28 + cansaco * 0.40,
                "pintar" => 0.32 + (perfil == PerfilCargoAgente.Designer ? 0.30 : 0.0),
                "estrelas" => 0.30 + est.Foco * 0.10,
                "agua" => 0.25 + tedio * 0.20,
                _ => 0.10,
            };

            s += Rotina(acao, hora) + Jeito(agenteId, acao);
            if (acao == est.UltimaAcao) s -= 5;
            else if (est.Recentes.Contains(acao)) s -= 0.35;
            // Ruído de Gumbel: sorteia entre todas, com mais chance para as melhores notas.
            if (ruido > 0) s -= Math.Log(-Math.Log(rng.NextDouble())) * ruido;

            if (s > melhorScore)
            {
                melhorScore = s;
                melhor = acao;
            }
        }

        return melhor;
    }

    public string EscolherColega(string agenteId, IReadOnlyList<string> candidatosIds, Random? rng = null)
    {
        if (candidatosIds.Count == 1) return candidatosIds[0];
        rng ??= Random.Shared;
        double[] pesos = [.. candidatosIds.Select(id => 0.2 + Afinidade(agenteId, id))];
        double soma = pesos.Sum();
        double sorte = rng.NextDouble() * soma;
        double acc = 0;
        for (int i = 0; i < candidatosIds.Count; i++)
        {
            acc += pesos[i];
            if (sorte <= acc) return candidatosIds[i];
        }
        return candidatosIds[^1];
    }
}
