using System.Text.Json;
using System.Text.RegularExpressions;
using System.Windows;

namespace HotelAurora;

partial class Janela
{
    CancellationTokenSource? decisaoAtiva;
    readonly Dictionary<string, string> ordens = [];

    static bool Local(Boneco b) => b.Sessao?.StartsWith(PrefixoAgenteLocal, StringComparison.Ordinal) == true;

    static string ErroDecisao(Exception e) => e switch
    {
        OperationCanceledException => "A IA demorou demais.",
        JsonException => "A IA devolveu uma escolha inválida.",
        _ => e.Message
    };

    void InterromperIniciativa(bool pararTodos = false)
    {
        decisaoAtiva?.Cancel();
        if (motor is null) return;
        foreach (var b in motor.Bonecos.Where(Local))
        {
            if (!pararTodos && b.Estado is not null) continue;
            b.AcaoPendente = null;
            b.Caminho.Clear();
            b.Levantar();
            b.Aceno = 0;
        }
    }

    internal static (string Acao, string Fala) LerDecisao(JsonElement dados)
    {
        string acao = dados.Texto("acao")?.Trim() ?? "";
        string fala = dados.Texto("fala")?.Trim() ?? "";
        if (!Regex.IsMatch(acao, @"\A(esperar|parar|acenar|rir|pular|dancar [1-4]|ir [0-9]{1,4} [0-9]{1,4})\z") ||
            fala.Length > 220 || fala.Any(char.IsControl) || fala.Contains('[') || fala.StartsWith(':'))
            throw new JsonException();
        return (acao, fala);
    }

    internal static void AnimarAgentes(Motor motor)
    {
        foreach (var b in motor.Bonecos)
        {
            if (b.AcaoPendente is not string acao || b.Estado is not null || b.De is not null || b.Caminho.Count != 0) continue;
            b.AcaoPendente = null;
            Agir(motor, b, acao);
        }
    }

    // Agentes de outra pessoa que saiu: continuam passeando, como no site (docs/hotel/ponte-mobile.js).
    internal static void PassearSoltos(Motor motor)
    {
        foreach (var b in motor.Bonecos)
        {
            if (!b.Solto || b.De is not null || b.Caminho.Count != 0 || Random.Shared.Next(8) != 0) continue;
            int x = b.Casa.X + Random.Shared.Next(-3, 4), y = b.Casa.Y + Random.Shared.Next(-3, 4);
            if (motor.Sala!.Apoio(x, y)?.Base != "std" || motor.Ocupada(x, y, b) || !motor.Andar(b, x, y)) b.Aceno = 2;
        }
    }

    // O site desenha os agentes daqui onde eles estão; em sala particular o servidor ignora.
    string agentesContados = "";
    DateTime proximaContagem;
    void ContarAgentesAoSite()
    {
        if (rede?.Chave is not string chave) return;
        var lista = motor.Bonecos.Where(Local).Select(b => new { id = b.Sessao![PrefixoAgenteLocal.Length..], casa = b.Caminho.Count > 0 ? new[] { b.Caminho[^1].X, b.Caminho[^1].Y } : [b.Casa.X, b.Casa.Y] }).ToList();
        string agora = chave + JsonSerializer.Serialize(lista);
        // Cada aviso gasta uma mensagem do Supabase: passeio de folga conta no máximo a cada dez segundos.
        if (agora == agentesContados || agentesRodando.Count == 0 && DateTime.UtcNow < proximaContagem) return;
        proximaContagem = DateTime.UtcNow.AddSeconds(10);
        agentesContados = agora;
        if (lista.Count > 0) _ = rede.Pedir("/presenca", new { tipo = "agentes", chave, lista });
    }

    async Task ExecutarPedidoAvulsoAsync(AgenteSala ag, bool organizar)
    {
        if (motor?.Sala is not Sala sala || memoriaAgentes is null || executorAgente is null) return;
        if (decisaoAtiva is not null || EmConversa || agentesRodando.Count > 0)
        {
            Avisar("Há uma tarefa em andamento. Aguarde ou use :parar.");
            return;
        }
        var a = motor.Bonecos.FirstOrDefault(b => b.Sessao == PrefixoAgenteLocal + ag.Id);
        if (a is null) return;
        using var cts = new CancellationTokenSource();
        decisaoAtiva = cts;
        a.Estado = "Pensando";
        DesenharPainelAgentes();
        try
        {
            if (organizar)
            {
                bool ok = await executorAgente.OrganizarMemoriaAsync(ag, ag.PedidosSemOrganizar, cts.Token);
                if (!cts.IsCancellationRequested) Avisar(ok ? "Memória organizada." : "Não foi possível organizar a memória.");
                return;
            }
            var equipe = memoriaAgentes.ListarDaSala(sala.Id);
            var colegas = equipe.Where(c => c.Id != ag.Id).ToList();
            var contexto = new
            {
                ag.Nome, ag.Apelido, ag.Cargo, sala = sala.Nome, chefe = eu.Nome, ordemDoChefe = ordens.GetValueOrDefault(ag.Id),
                personalidade = memoriaAgentes.LerArquivo(ag.Id, "SOUL.md"),
                instrucoes = memoriaAgentes.LerArquivo(ag.Id, "INSTRUCTIONS.md"),
                x = a.Casa.X, y = a.Casa.Y, pose = a.Base, danca = a.Danca,
                colegas = colegas.Select(c => {
                    var b = motor.Bonecos.FirstOrDefault(b => b.Sessao == PrefixoAgenteLocal + c.Id);
                    return new { c.Nome, c.Apelido, c.Cargo, x = b?.Casa.X, y = b?.Casa.Y, danca = b?.Danca };
                }),
                conversa = ConversaDaSala(sala.Id)
            };
            var mapa = new List<string>();
            for (int y = 0; y < sala.Fundo; y++)
            {
                var linha = new char[sala.Largura];
                for (int x = 0; x < linha.Length; x++)
                    linha[x] = sala.Apoio(x, y)?.Base switch { "std" => '.', "sit" => 's', _ => '#' };
                mapa.Add(new string(linha));
            }
            string pedido = """
                Decida livremente o que fazer agora. Respeite as ordens vigentes do chefe. Não repita tarefas já cumpridas.
                Retorne JSON com acao e fala. acao deve ser esperar (manter), parar, acenar, rir, pular, dancar N (1 a 4) ou ir X Y.
                Mapa a partir de zero, X coluna, Y linha, . piso, s assento, # bloqueado. Evite casas ocupadas.
                fala pode ser vazia. Se quiser conversar, crie uma fala sua, em português, até 220 caracteres numa linha.
                conversa traz as últimas falas públicas do quarto, da mais antiga para a mais nova. Leia antes de falar: continue o assunto atual, responda a quem ficou sem resposta e não repita pergunta, cumprimento ou ideia que já apareceu.
                Para chamar um colega use @apelido. Se não tiver nada novo a dizer, deixe fala vazia e a conversa terminar.
                Não finja falar pelos outros. Não execute tarefas, obras ou comandos neste turno.
                """ + "\n" + JsonSerializer.Serialize(contexto) + "\n" + string.Join('\n', mapa);
            var (acao, fala) = LerDecisao(await ExecutorAgente.DecidirAsync(ExecutorAgente.ParaEtapaLeve(ag), pedido, cts.Token));
            if (cts.IsCancellationRequested || motor.Sala != sala || !motor.Bonecos.Contains(a)) return;
            a.AcaoPendente = acao;
            if (fala.Length == 0) return;
            // Só a conversa solta vai para o site: resposta a um pedido pode citar arquivos deste PC.
            _ = rede.Pedir("/presenca", new { tipo = "agente-fala", chave = rede.Chave, agente = ag.Id, texto = fala });
            await FalarEntreAgentesAsync(sala.Id, ag.Nome, fala, a, cts.Token);
        }
        catch (Exception e)
        {
            if (!cts.IsCancellationRequested) Avisar($"{a.Nome} não decidiu. {ErroDecisao(e)}");
        }
        finally
        {
            a.Estado = null;
            decisaoAtiva = null;
            DesenharPainelAgentes();
        }
    }
    internal static void Agir(Motor motor, Boneco b, string acao)
    {
        if (acao == "esperar") return;
        b.Levantar();
        if (acao.StartsWith("ir ", StringComparison.Ordinal))
        {
            var partes = acao.Split(' ');
            motor.Andar(b, int.Parse(partes[1]), int.Parse(partes[2]));
        }
        else if (acao.StartsWith("dancar", StringComparison.Ordinal) && b.Base == "std") b.Danca = acao == "dancar" ? 1 : acao[^1] - '0';
        else if (acao == "acenar") b.Aceno = 2;
        else if (acao == "rir") { b.Gesto = "Rir"; b.Restante = 2; }
        else if (acao == "pular" && b.Base == "std") { b.Gesto = "Pular"; b.Restante = 1; }
    }
}
