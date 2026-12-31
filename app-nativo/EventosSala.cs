using System.IO;
using System.Text;
using System.Text.Json;
using System.Windows;

namespace HotelAurora;

/// <summary>
/// Controla cooldowns e regras dos eventos reativos do quarto (sem dependências de WPF para testes).
/// </summary>
sealed class CoordenadorEventosSala
{
    public static readonly TimeSpan IntervaloBoasVindas = TimeSpan.FromMinutes(30);
    public static readonly TimeSpan CooldownMovelNovo = TimeSpan.FromSeconds(45);
    public static readonly TimeSpan CooldownTarefaConcluida = TimeSpan.FromSeconds(30);

    static readonly JsonSerializerOptions JsonOpts = new() { WriteIndented = true };
    readonly string? caminhoVisitas;
    readonly Lock trava = new();
    readonly Dictionary<string, DateTimeOffset> visitas;
    readonly Dictionary<string, DateTimeOffset> ultimoMovel = [];
    readonly Dictionary<string, DateTimeOffset> ultimaConclusao = [];

    public CoordenadorEventosSala(string? caminhoVisitas = null)
    {
        this.caminhoVisitas = caminhoVisitas;
        visitas = CarregarVisitas(caminhoVisitas);
    }

    static Dictionary<string, DateTimeOffset> CarregarVisitas(string? arq)
    {
        if (string.IsNullOrEmpty(arq) || !File.Exists(arq)) return [];
        try { return JsonSerializer.Deserialize<Dictionary<string, DateTimeOffset>>(File.ReadAllText(arq, Encoding.UTF8)) ?? []; }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or JsonException) { return []; }
    }

    void SalvarVisitas()
    {
        if (string.IsNullOrEmpty(caminhoVisitas)) return;
        try
        {
            Directory.CreateDirectory(Path.GetDirectoryName(caminhoVisitas)!);
            string tmp = $"{caminhoVisitas}.{Guid.NewGuid():N}.tmp";
            File.WriteAllText(tmp, JsonSerializer.Serialize(visitas, JsonOpts), Encoding.UTF8);
            File.Move(tmp, caminhoVisitas, overwrite: true);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { }
    }

    /// <summary>Retorna true se faz 30+ minutos desde a última visita registrada à sala (ou primeira visita com novidades).</summary>
    public bool AvaliarBoasVindas(string salaId, DateTimeOffset agora, bool temNovidadesQuadro)
    {
        lock (trava)
        {
            bool temAnterior = visitas.TryGetValue(salaId, out var anterior);
            visitas[salaId] = agora;
            SalvarVisitas();
            if (!temAnterior) return temNovidadesQuadro;
            return agora - anterior >= IntervaloBoasVindas;
        }
    }

    public bool PodeReagirMovelNovo(string salaId, DateTimeOffset agora)
    {
        lock (trava)
        {
            if (ultimoMovel.TryGetValue(salaId, out var antes) && agora - antes < CooldownMovelNovo)
                return false;
            ultimoMovel[salaId] = agora;
            return true;
        }
    }

    public bool PodeReagirConclusao(string salaId, DateTimeOffset agora)
    {
        lock (trava)
        {
            if (ultimaConclusao.TryGetValue(salaId, out var antes) && agora - antes < CooldownTarefaConcluida)
                return false;
            ultimaConclusao[salaId] = agora;
            return true;
        }
    }

    public static string MontarResumoBoasVindas(string chefe, int afazer, int concluido, int notas)
    {
        var partes = new List<string>();
        if (concluido > 0) partes.Add(concluido == 1 ? "1 tarefa concluida" : $"{concluido} tarefas concluidas");
        if (afazer > 0) partes.Add(afazer == 1 ? "1 pendente" : $"{afazer} pendentes");
        if (notas > 0) partes.Add(notas == 1 ? "1 recado no quadro" : $"{notas} recados no quadro");
        string nome = string.IsNullOrWhiteSpace(chefe) ? "chefe" : chefe;
        return partes.Count == 0
            ? $"Bem-vindo de volta, {nome}! Tudo tranquilo por aqui."
            : $"Bem-vindo de volta, {nome}! Quadro agora: {string.Join(", ", partes)}.";
    }

    public static string ComentarioMovelNovo(string nomeMovel, string categoria, BancoFalas? banco, int sorte)
    {
        string n = MemoriaAgente.Simples(nomeMovel);
        if (categoria is "vending_machine" or "food" || n.Contains("cafe") || n.Contains("coffee") || n.Contains("espresso"))
            return "Boa! Agora tem cafe fresquinho na sala.";
        if (n.Contains("computador") || n.Contains("laptop") || n.Contains("notebook") || n.Contains("monitor") || n.Contains("pc"))
            return "Estacao nova! Isso vai acelerar o trabalho.";
        if (n.Contains("quadro") || n.Contains("lousa") || n.Contains("mural"))
            return "Quadro novo! Bom lugar para alinhar as tarefas.";
        if (n.Contains("sofa") || n.Contains("poltrona"))
            return "Conforto subiu de nivel com esse sofa!";
        if (n.Contains("cama"))
            return "Um cantinho para recarregar as energias.";
        if (n.Contains("tv") || n.Contains("televis") || n.Contains("fliperama"))
            return "Agora a pausa vai render ainda mais!";
        if (n.Contains("estante") || n.Contains("livro"))
            return "Boa estante para consultar umas ideias.";
        if (n.Contains("planta") || n.Contains("flor") || n.Contains("bonsai") || n.Contains("vaso"))
            return "Esse verde deu outra vida para o quarto!";
        if (banco is not null && banco.ReacoesMovel.Count > 0)
            return BancoFalas.Formatar(banco.ReacoesMovel, sorte, movel: nomeMovel);
        return $"Gostei desse {nomeMovel} novo!";
    }
}

partial class Janela
{
    CoordenadorEventosSala? eventosSala;

    void InicializarEventosSala(string pastaProjeto)
    {
        eventosSala = new CoordenadorEventosSala(Path.Combine(pastaProjeto, "cache", "agentes", "visitas.json"));
    }

    void AgendarBoasVindas(Sala sala)
    {
        if (eventosSala is null || memoriaAgentes is null || quadroKanban is null) return;
        var agentes = memoriaAgentes.ListarDaSala(sala.Id);
        if (agentes.Count == 0) return;

        bool temQuadro = SalaTemQuadro(sala) || quadroKanban.TemConteudo(sala.Id);
        var resumo = temQuadro ? quadroKanban.Resumo(sala.Id) : default;
        bool novidades = temQuadro && (resumo.AFazer > 0 || resumo.Concluidas > 0 || resumo.Notas > 0);
        if (!eventosSala.AvaliarBoasVindas(sala.Id, DateTimeOffset.UtcNow, novidades)) return;

        var gerente = agentes.OrderByDescending(memoriaAgentes.EhGerente).First();
        _ = BoasVindasAsync(sala, gerente, resumo.AFazer, resumo.Concluidas, resumo.Notas);
    }

    async Task BoasVindasAsync(Sala sala, AgenteSala gerente, int afazer, int concluido, int notas)
    {
        try
        {
            await Task.Delay(2500);
            if (motor?.Sala != sala || WindowState == WindowState.Minimized) return;
            if (agentesRodando.ContainsKey(gerente.Id) || OcupadoComAgentes) return;
            var boneco = motor.Bonecos.FirstOrDefault(b => b.Sessao == PrefixoAgenteLocal + gerente.Id);
            if (boneco is null) return;
            boneco.Aceno = 1.5;
            Encararem(boneco, eu);
            string msg = CoordenadorEventosSala.MontarResumoBoasVindas(eu.Nome, afazer, concluido, notas);
            await ComentarAsync(boneco, msg, 4200, CancellationToken.None);
        }
        catch (Exception) { }
    }

    void ReagirMovelNovo(Sala sala, Movel movel)
    {
        if (eventosSala is null || memoriaAgentes is null || WindowState == WindowState.Minimized) return;
        if (agentesRodando.Count > 0 || OcupadoComAgentes) return;
        if (!eventosSala.PodeReagirMovelNovo(sala.Id, DateTimeOffset.UtcNow)) return;

        var info = sala.Info(movel);
        var agentes = memoriaAgentes.ListarDaSala(sala.Id)
            .Select(a => (Ag: a, Boneco: motor.Bonecos.FirstOrDefault(b => b.Sessao == PrefixoAgenteLocal + a.Id)))
            .Where(x => x.Boneco is { Estado: null })
            .OrderBy(x => DistCasa(x.Boneco!.Casa, (movel.X, movel.Y)))
            .FirstOrDefault();
        if (agentes.Boneco is null) return;

        var (ag, b) = agentes;
        var banco = BancoFalas.CarregarOuPadrao(memoriaAgentes.PastaAgente(ag.Id), ag.Cargo, memoriaAgentes.LerArquivo(ag.Id, "SOUL.md"));
        string comentario = CoordenadorEventosSala.ComentarioMovelNovo(info.Nome, info.Cat, banco, Random.Shared.Next(1000));
        b.Dir = RepositorioQuadro.DirecaoParaQuadro(sala, movel, b.Casa);
        b.Aceno = 1.0;
        _ = ComentarAsync(b, comentario, 3200, CancellationToken.None);
    }

    void ReagirConclusaoTarefa(string salaId, AgenteSala autorAg, string tituloTarefa)
    {
        if (eventosSala is null || memoriaAgentes is null || motor?.Sala?.Id != salaId || WindowState == WindowState.Minimized) return;
        if (!eventosSala.PodeReagirConclusao(salaId, DateTimeOffset.UtcNow)) return;

        var autorBoneco = motor.Bonecos.FirstOrDefault(b => b.Sessao == PrefixoAgenteLocal + autorAg.Id);
        var colega = memoriaAgentes.ListarDaSala(salaId)
            .Where(a => a.Id != autorAg.Id && !agentesRodando.ContainsKey(a.Id))
            .Select(a => (Ag: a, Boneco: motor.Bonecos.FirstOrDefault(b => b.Sessao == PrefixoAgenteLocal + a.Id)))
            .Where(x => x.Boneco is { Estado: null })
            .OrderBy(x => autorBoneco is null ? 0 : DistCasa(x.Boneco!.Casa, autorBoneco.Casa))
            .FirstOrDefault();
        if (colega.Boneco is null) return;

        var (ag, b) = colega;
        var banco = BancoFalas.CarregarOuPadrao(memoriaAgentes.PastaAgente(ag.Id), ag.Cargo, memoriaAgentes.LerArquivo(ag.Id, "SOUL.md"));
        string curta = tituloTarefa.Length > 36 ? tituloTarefa[..35].TrimEnd() + "…" : tituloTarefa;
        string fala = BancoFalas.Formatar(banco.Entrega, Random.Shared.Next(1000), colega: autorAg.Nome, tarefa: curta);
        b.Aceno = 1.2;
        if (Random.Shared.Next(2) == 0) { b.Gesto = "Rir"; b.Restante = 1.5; }
        _ = ComentarAsync(b, fala, 3200, CancellationToken.None);
    }

    void RegistrarFalhaEReagir(string salaId, AgenteSala ag, TarefaQuadro tarefa, string motivo = "Não foi possível concluir automaticamente.")
    {
        if (quadroKanban is null) return;
        int falhas = quadroKanban.RegistrarFalhaTarefa(salaId, tarefa.Id);
        if (falhas < 2) return;

        var banco = memoriaAgentes is not null
            ? BancoFalas.CarregarOuPadrao(memoriaAgentes.PastaAgente(ag.Id), ag.Cargo, memoriaAgentes.LerArquivo(ag.Id, "SOUL.md"))
            : null;
        string textoNota = $"A tarefa #{tarefa.Id} (\"{tarefa.Titulo}\") falhou {falhas} vezes consecutivas.\nUltimo motivo: {motivo}\nPrecisa de revisao ou contexto adicional.";
        var nota = quadroKanban.CriarNota(
            salaId,
            ag.Nome,
            textoNota,
            titulo: $"Bloqueio na tarefa #{tarefa.Id}",
            cor: "rosa",
            para: eu.Nome,
            fixada: true);
        quadroKanban.MarcarNotasVistas(salaId, [nota]);

        string aviso = banco is not null && banco.Falha.Count > 0
            ? BancoFalas.Formatar(banco.Falha, Random.Shared.Next(1000), tarefa: $"#{tarefa.Id}")
            : $"A tarefa #{tarefa.Id} falhou {falhas} vezes. Deixei uma nota rosa fixada no quadro.";
        var boneco = motor?.Bonecos.FirstOrDefault(b => b.Sessao == PrefixoAgenteLocal + ag.Id);
        FalarNaConversa(salaId, ag.Nome, aviso, boneco);
        Avisar($"Bloqueio na tarefa #{tarefa.Id}: nota fixada no quadro.", 8);
    }
}
