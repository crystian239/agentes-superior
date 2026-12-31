namespace HotelAurora;

// Vida do agente parado: puxa assunto com o que está no quadro, sem gastar tokens.
public partial class Janela
{
    readonly Dictionary<string, System.Reflection.MethodInfo> ultimaAcaoLivre = [];

    // sorte escolhe o assunto; aFazer < 0 = quarto sem quadro.
    internal static (string Ida, string Volta) Papo(string amigo, int aFazer, string? feita, int sorte)
    {
        List<(string, string)> papos =
        [
            ($"Oi, {amigo}! Tudo certo?", "Tudo! E por aí?"),
            ($"{amigo}, já tomou café hoje?", "Ainda não, bora depois."),
            ($"Precisando de ajuda, {amigo}?", "Por enquanto não, valeu!"),
        ];
        // Tarefa pendente não vira assunto: quem avisa é o auxiliar, uma vez só.
        if (aFazer == 0) papos.Add(("O quadro está em dia.", "Boa! Dá pra respirar."));
        if (feita is { Length: > 0 }) papos.Add(($"Viu que «{(feita.Length > 40 ? feita[..39].TrimEnd() + "…" : feita)}» ficou pronta?", "Vi, mandaram bem!"));
        return papos[sorte % papos.Count];
    }

    (int AFazer, string? Feita) NovidadesDoQuadro(Sala sala)
    {
        if (quadroKanban is null || !SalaTemQuadro(sala)) return (-1, null);
        var tarefas = quadroKanban.Carregar(sala.Id).Tarefas;
        return (tarefas.Count(t => t.Coluna == ColunaKanban.AFazer), tarefas.Where(t => t.ConcluidoEm is not null).MaxBy(t => t.ConcluidoEm)?.Titulo);
    }

    static async Task ComentarAsync(Boneco b, string fala, int ms, CancellationToken ct)
    {
        b.Recado = fala;
        try { await Task.Delay(ms, ct); }
        finally { if (b.Recado == fala) b.Recado = null; }
    }

    async Task AndouAsync(Boneco b, CancellationToken ct)
    {
        for (int i = 0; i < 600 && (b.Caminho.Count > 0 || b.De is not null); i++) await Task.Delay(50, ct);
    }

    // Papo contextual usando BancoFalas em cache + perfil do cargo + novidades do quadro (0 tokens).
    internal static (string Ida, string Volta) PapoContextual(AgenteSala ag, string soulAg, AgenteSala? amigoAg, string soulAmigo, string pastaAg, string? pastaAmigo, string nomeAmigo, int aFazer, string? feita, int sorte)
    {
        var bancoAg = BancoFalas.CarregarOuPadrao(pastaAg, ag.Cargo, soulAg);
        var bancoAmigo = amigoAg is not null && pastaAmigo is not null
            ? BancoFalas.CarregarOuPadrao(pastaAmigo, amigoAg.Cargo, soulAmigo)
            : BancoFalas.Padrao(PerfilCargoAgente.Geral);

        var opcoesIda = new List<string>(bancoAg.Saudacoes);
        if (aFazer == 0) opcoesIda.Add("O quadro está em dia.");
        if (feita is { Length: > 0 })
        {
            string curta = feita.Length > 40 ? feita[..39].TrimEnd() + "…" : feita;
            opcoesIda.Add(BancoFalas.Formatar(bancoAg.Entrega, sorte, colega: nomeAmigo, tarefa: curta));
        }

        string ida = BancoFalas.Formatar(opcoesIda, sorte, colega: nomeAmigo);
        string volta = aFazer == 0 && ida == "O quadro está em dia."
            ? "Boa! Dá pra respirar."
            : BancoFalas.Formatar(bancoAmigo.Respostas, sorte + 1, colega: ag.Nome);
        return (ida, volta);
    }

    // Vai até o colega e os dois trocam uma fala.
    async Task ConversarAsync(Sala sala, Boneco b, Boneco amigo, CancellationToken ct)
    {
        var (aFazer, feita) = NovidadesDoQuadro(sala);
        var equipe = memoriaAgentes?.ListarDaSala(sala.Id) ?? [];
        var ag = equipe.FirstOrDefault(a => PrefixoAgenteLocal + a.Id == b.Sessao);
        var amigoAg = equipe.FirstOrDefault(a => PrefixoAgenteLocal + a.Id == amigo.Sessao);
        var (ida, volta) = ag is not null && memoriaAgentes is not null
            ? PapoContextual(
                ag,
                memoriaAgentes.LerArquivo(ag.Id, "SOUL.md"),
                amigoAg,
                amigoAg is not null ? memoriaAgentes.LerArquivo(amigoAg.Id, "SOUL.md") : "",
                memoriaAgentes.PastaAgente(ag.Id),
                amigoAg is not null ? memoriaAgentes.PastaAgente(amigoAg.Id) : null,
                amigo.Nome, aFazer, feita, Random.Shared.Next(1000))
            : Papo(amigo.Nome, aFazer, feita, Random.Shared.Next(1000));
        cumprimentos[Dupla(b.Sessao!, amigo.Sessao!)] = DateTimeOffset.UtcNow;
        b.Levantar();
        b.Estado = "Indo conversar";
        amigo.Estado = "Conversando";   // reserva o colega: outra rotina não o leva embora
        try
        {
            IrAoLado(b, amigo);
            await AndouAsync(b, ct);
            b.Estado = "Conversando";
            Encararem(b, amigo);
            b.Aceno = 1.1;
            await ComentarAsync(b, ida, 2200, ct);
            amigo.Aceno = .9;
            await ComentarAsync(amigo, volta, 2600, ct);
        }
        finally { if (amigo.Estado == "Conversando") amigo.Estado = null; }
    }

    // Dois colegas correm até o mesmo ponto: quem chega primeiro pula, o outro ri.
    async Task CorridaAsync(Boneco b, Boneco rival, (int X, int Y) chegada, CancellationToken ct)
    {
        var (x, y) = chegada;
        var sala = motor.Sala;
        b.Levantar(); rival.Levantar();
        b.Estado = rival.Estado = "Apostando corrida";
        try
        {
            Encararem(b, rival);
            await ComentarAsync(b, "Quem chega primeiro?", 1500, ct);
            if (motor.Sala != sala || !motor.Andar(b, x, y) || !motor.AndarAte(rival, x, y, 1, 1)) return;
            bool Correndo(Boneco p) => p.Caminho.Count > 0 || p.De is not null;
            for (int i = 0; i < 600 && Correndo(b) && Correndo(rival); i++) await Task.Delay(50, ct);
            var (venceu, perdeu) = Correndo(b) ? (rival, b) : (b, rival);
            Agir(motor, venceu, "pular");
            await ComentarAsync(venceu, "Ganhei!", 1400, ct);
            await AndouAsync(perdeu, ct);
            Agir(motor, perdeu, "rir");
            await ComentarAsync(perdeu, "Quero revanche!", 1800, ct);
        }
        finally
        {
            // Se foi chamado para trabalhar no meio, o caminho novo é dele.
            if (rival.Estado == "Apostando corrida")
            {
                rival.Estado = null;
                if (ct.IsCancellationRequested && !Preso(rival.Sessao![PrefixoAgenteLocal.Length..])) rival.Caminho.Clear();
            }
        }
    }

    // Quem tem gerente na sala presta conta a ele, não a você.
    internal static AgenteSala? Chefe(AgenteSala ag, IEnumerable<AgenteSala> agentes, Func<AgenteSala, bool> ehGerente) =>
        ehGerente(ag) ? null : agentes.FirstOrDefault(a => a.Id != ag.Id && ehGerente(a));

    AgenteSala? ChefeDe(AgenteSala ag) => memoriaAgentes is null ? null : Chefe(ag, memoriaAgentes.ListarDaSala(ag.SalaId), memoriaAgentes.EhGerente);

    // Só o gerente (ou quem trabalha sem gerente) vem falar com você.
    async Task OferecerAjudaAsync(Boneco b, CancellationToken ct)
    {
        cumprimentos[Dupla(b.Sessao!, "eu")] = DateTimeOffset.UtcNow;
        b.Levantar();
        b.Estado = "Indo até você";
        IrAoLado(b, eu);
        await AndouAsync(b, ct);
        Encararem(b, eu);
        var ag = memoriaAgentes?.ListarDaSala(motor?.Sala?.Id ?? "").FirstOrDefault(a => PrefixoAgenteLocal + a.Id == b.Sessao);
        string msg = ag is not null && memoriaAgentes is not null
            ? BancoFalas.Formatar(BancoFalas.CarregarOuPadrao(memoriaAgentes.PastaAgente(ag.Id), ag.Cargo, memoriaAgentes.LerArquivo(ag.Id, "SOUL.md")).Saudacoes, Random.Shared.Next(1000), colega: eu.Nome)
            : "Chefe, se precisar é só chamar.";
        await ComentarAsync(b, msg, 3200, ct);
    }
}
