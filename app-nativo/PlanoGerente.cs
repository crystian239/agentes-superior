using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;

namespace HotelAurora;

enum EstadoPlano
{
    AguardandoRevisao,
    Aprovado,
    AjusteSolicitado,
    Rejeitado,
    EmExecucao,
    Concluido,
}

sealed class EtapaPlano
{
    public int Ordem { get; set; }
    public string Titulo { get; set; } = "";
    public string Descricao { get; set; } = "";
    public string Responsavel { get; set; } = "";
    public string Criterio { get; set; } = "";
    public bool Incluir { get; set; } = true;
    public bool RequerConfirmacao { get; set; } = false;
    public int? TarefaKanbanId { get; set; }
}

sealed class PlanoPendente
{
    public string Id { get; set; } = Guid.NewGuid().ToString("N")[..10];
    public string SalaId { get; set; } = "";
    public string GerenteId { get; set; } = "";
    public string GerenteNome { get; set; } = "";
    public string GerenteApelido { get; set; } = "";
    public string PedidoOriginal { get; set; } = "";
    public string Titulo { get; set; } = "Plano proposto";
    public string Resumo { get; set; } = "";
    public List<EtapaPlano> Etapas { get; set; } = [];
    public List<string> Riscos { get; set; } = [];
    public string TextoEditavel { get; set; } = "";
    public EstadoPlano Estado { get; set; } = EstadoPlano.AguardandoRevisao;
    public string ObservacoesDono { get; set; } = "";
    public DateTimeOffset CriadoEm { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset AtualizadoEm { get; set; } = DateTimeOffset.UtcNow;
}

/// <summary>
/// Regras puras (sem dependência de WPF) para detecção de pedidos grandes, parsing de blocos [PLANO],
/// instruções ao gerente e atalhos de chat.
/// </summary>
static class PlanoGerente
{
    static readonly JsonDocumentOptions LeituraJsonOpts = new()
    {
        AllowTrailingCommas = true,
        CommentHandling = JsonCommentHandling.Skip,
    };

    public static readonly Regex Bloco = new(@"(?:```\w*\s*)?\[PLANO\]([\s\S]*?)(?:\[/PLANO\](?:\s*```)?|$)", RegexOptions.IgnoreCase);
    static readonly Regex CercaMarkdown = new(@"^\s*```[a-zA-Z0-9_-]*\s*|\s*```\s*$", RegexOptions.IgnoreCase);
    static readonly Regex VerboAcao = new(@"\b(cri[ea]\w*|fac[ao]\w*|constru\w*|desenvolv\w*|implement\w*|reform\w*|mont\w*|refator\w*|organiz\w*|migr\w*|reestrutur\w*|planej\w*|atualiz\w*|refaz\w*)\b", RegexOptions.IgnoreCase);
    static readonly Regex GatilhoEscopoGrande = new(@"\b(sistema completo|site completo|aplicativo completo|app completo|dashboard completo|ecommerce|e-commerce|loja virtual|reform[ae]\w*\b.*\b(quarto|sala|site|app|sistema)|refaz\w*\s+tudo|do zero|varias telas|varias paginas|multiplas?\s+(telas|paginas|partes|etapas|fases|funcoes)|arquitetura|migracao|migrar|reestrutur\w*)\b", RegexOptions.IgnoreCase);
    static readonly Regex LinhaEtapaMd = new(@"^\s*(?:(\d+)[.)]|[-*])\s+(.+)$");

    public static bool ContemBloco(string? texto) =>
        !string.IsNullOrWhiteSpace(texto) && Bloco.IsMatch(texto);

    public static string SemBloco(string? texto)
    {
        if (string.IsNullOrEmpty(texto)) return "";
        string limpo = Bloco.Replace(texto, "");
        return Regex.Replace(limpo, @"\n{3,}", "\n\n").Trim();
    }

    public static bool ParecePedidoGrande(string? pedido)
    {
        if (string.IsNullOrWhiteSpace(pedido)) return false;
        string bruto = pedido.Trim();
        if (bruto.StartsWith("[PLANO APROVADO", StringComparison.OrdinalIgnoreCase) ||
            bruto.StartsWith("[Reunião]", StringComparison.OrdinalIgnoreCase) ||
            bruto.StartsWith("[Reuniao]", StringComparison.OrdinalIgnoreCase))
            return false;

        string s = MemoriaAgente.Simples(bruto);
        if (s.Length < 14) return false;
        if (s.StartsWith(':') && !s.StartsWith(":forcar", StringComparison.Ordinal)) return false;

        if (GatilhoEscopoGrande.IsMatch(s)) return true;

        bool temVerbo = VerboAcao.IsMatch(s);
        if (!temVerbo) return false;

        if (s.Length >= 160) return true;

        // Três ou mais partes encadeadas (ex.: "cria um site com login, carrinho e painel")
        if (Regex.IsMatch(s, @"\bcom\s+[^,.]+,\s*[^,.]+\s+e\s+[^,.]+") ||
            Regex.IsMatch(s, @"\b(etapas?|fases?|modulos?|integrac\w*|autenticac\w*|banco de dados|backend e frontend|frontend e backend)\b"))
            return true;

        return false;
    }

    public static string? LerAtalhoChat(string? texto)
    {
        if (string.IsNullOrWhiteSpace(texto)) return null;
        string s = MemoriaAgente.Simples(texto).Trim();
        return s switch
        {
            ":plano" or "revisar plano" or "ver plano" => "revisar",
            ":aprovar" or "aprovar plano" => "aprovar",
            ":rejeitar" or "rejeitar plano" or "cancelar plano" => "rejeitar",
            _ => null,
        };
    }

    public static string InstrucoesPrompt(bool pareceGrande, bool comEquipe)
    {
        var sb = new StringBuilder();
        sb.AppendLine();
        sb.AppendLine("[Plano antes de executar]");
        if (pareceGrande)
            sb.AppendLine("[Sinal de pedido grande] Este pedido parece amplo ou multi-etapa; avalie propor um plano em [PLANO]...[/PLANO] para o chefe revisar e aprovar antes de começar.");
        sb.AppendLine("Quando perceber que o pedido é grande, envolve várias etapas, reforma ampla ou alto impacto, não execute nem delegue ainda: proponha primeiro um plano completo e detalhado para o chefe revisar e aprovar.");
        sb.AppendLine("Em cada etapa, explique claramente COMO implementar: arquivos ou módulos afetados, abordagem técnica, ordem de execução, dependências entre etapas e o que exatamente será entregue. Preencha também o critério de validação (como testar/conferir) e os riscos concretos.");
        sb.AppendLine(comEquipe
            ? "Ao propor um plano, não chame colegas com @, não use [QUARTO] e não altere arquivos neste turno."
            : "Ao propor um plano, não use [QUARTO] e não altere arquivos neste turno.");
        sb.AppendLine("Use exatamente este bloco JSON (ele será aberto em uma janela de revisão para o chefe aprovar, editar, pedir ajustes ou rejeitar):");
        sb.AppendLine("[PLANO]");
        sb.AppendLine("{\"titulo\":\"Resumo objetivo\",\"resumo\":\"Objetivo geral, arquitetura e estratégia de implementação\",\"etapas\":[{\"titulo\":\"Etapa 1\",\"descricao\":\"Como implementar: arquivos/módulos, lógica, mudanças e dependências\",\"responsavel\":\"apelido\",\"criterio\":\"Como testar e validar que ficou pronto\"}],\"riscos\":[\"Risco ou ponto de atenção concreto\"]}");
        sb.AppendLine("[/PLANO]");
        sb.AppendLine("Na fala visível fora do bloco, avise em uma frase curta que o plano está pronto para revisão. Para pedidos simples ou pequenos, responda e execute normalmente sem bloco [PLANO].");
        return sb.ToString().TrimEnd();
    }

    public static PlanoPendente? Extrair(string? resposta, AgenteSala gerente, string pedidoOriginal)
    {
        if (string.IsNullOrWhiteSpace(resposta)) return null;
        var match = Bloco.Match(resposta);
        if (!match.Success) return null;

        string bruto = CercaMarkdown.Replace(match.Groups[1].Value, "").Trim();
        if (bruto.Length < 15) return null;

        var agora = DateTimeOffset.UtcNow;
        var plano = new PlanoPendente
        {
            SalaId = gerente.SalaId,
            GerenteId = gerente.Id,
            GerenteNome = gerente.Nome,
            GerenteApelido = gerente.Apelido,
            PedidoOriginal = pedidoOriginal.Trim(),
            Estado = EstadoPlano.AguardandoRevisao,
            CriadoEm = agora,
            AtualizadoEm = agora,
        };

        bool leuJson = false;
        if (bruto.StartsWith('{'))
        {
            try
            {
                using var doc = JsonDocument.Parse(bruto, LeituraJsonOpts);
                if (doc.RootElement.ValueKind == JsonValueKind.Object)
                {
                    var root = doc.RootElement;
                    plano.Titulo = Limpar(root.Texto("titulo")) is { Length: > 0 } t ? t : "Plano proposto";
                    plano.Resumo = Limpar(root.Texto("resumo") ?? root.Texto("objetivo"));

                    var etapasEl = root.Campo("etapas") ?? root.Campo("passos");
                    if (etapasEl is { ValueKind: JsonValueKind.Array } arrEtapas)
                    {
                        int ordem = 1;
                        foreach (var item in arrEtapas.EnumerateArray())
                        {
                            if (item.ValueKind == JsonValueKind.String)
                            {
                                string txt = Limpar(item.GetString());
                                if (txt.Length == 0) continue;
                                plano.Etapas.Add(new EtapaPlano { Ordem = ordem++, Titulo = Cortar(txt, 100), Descricao = txt });
                            }
                            else if (item.ValueKind == JsonValueKind.Object)
                            {
                                string tit = Limpar(item.Texto("titulo") ?? item.Texto("nome"));
                                string desc = Limpar(item.Texto("descricao") ?? item.Texto("detalhe") ?? item.Texto("tarefa"));
                                if (tit.Length == 0 && desc.Length == 0) continue;
                                bool checkpoint = item.Campo("requer_confirmacao")?.ValueKind == JsonValueKind.True
                                    || item.Campo("checkpoint")?.ValueKind == JsonValueKind.True;
                                plano.Etapas.Add(new EtapaPlano
                                {
                                    Ordem = ordem++,
                                    Titulo = tit.Length > 0 ? Cortar(tit, 100) : Cortar(desc, 100),
                                    Descricao = desc,
                                    Responsavel = Limpar(item.Texto("responsavel") ?? item.Texto("agente")).TrimStart('@'),
                                    Criterio = Limpar(item.Texto("criterio") ?? item.Texto("aceitacao") ?? item.Texto("validacao")),
                                    Incluir = true,
                                    RequerConfirmacao = checkpoint,
                                });
                            }
                        }
                    }

                    if (root.Campo("riscos") is { ValueKind: JsonValueKind.Array } arrRiscos)
                    {
                        foreach (var r in arrRiscos.EnumerateArray())
                        {
                            string txt = Limpar(r.ValueKind == JsonValueKind.String ? r.GetString() : r.ToString());
                            if (txt.Length > 0) plano.Riscos.Add(txt);
                        }
                    }

                    plano.TextoEditavel = MontarTextoEditavel(plano);
                    leuJson = true;
                }
            }
            catch (JsonException) { }
        }

        if (!leuJson)
        {
            string limpo = MemoriaAgente.SemEmoji(bruto).Replace("\r\n", "\n").Trim();
            var linhas = limpo.Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
            if (linhas.Length == 0) return null;

            string primeira = linhas[0].Trim('#', '*', ' ', ':');
            plano.Titulo = primeira.Length is > 0 and <= 100 ? primeira : "Plano proposto";
            int ordem = 1;
            foreach (var linha in linhas.Skip(1))
            {
                var m = LinhaEtapaMd.Match(linha);
                if (!m.Success) continue;
                string txt = Limpar(m.Groups[2].Value);
                if (txt.Length == 0) continue;
                plano.Etapas.Add(new EtapaPlano { Ordem = ordem++, Titulo = Cortar(txt, 100), Descricao = txt });
            }
            plano.Resumo = plano.Etapas.Count == 0 ? Cortar(limpo, 300) : "";
            plano.TextoEditavel = limpo;
        }

        return plano;
    }

    public static string MontarTextoEditavel(PlanoPendente plano)
    {
        var sb = new StringBuilder();
        if (!string.IsNullOrWhiteSpace(plano.Resumo))
        {
            sb.AppendLine($"Objetivo: {plano.Resumo}");
            sb.AppendLine();
        }
        var incluidas = plano.Etapas.Where(e => e.Incluir).ToList();
        if (incluidas.Count > 0)
        {
            sb.AppendLine("Etapas:");
            for (int i = 0; i < incluidas.Count; i++)
            {
                var e = incluidas[i];
                string resp = string.IsNullOrWhiteSpace(e.Responsavel) ? "" : $" (@{e.Responsavel})";
                string cp = e.RequerConfirmacao ? " [CHECKPOINT: peça confirmação rápida do chefe antes de executar esta etapa]" : "";
                sb.AppendLine($"{i + 1}. {e.Titulo}{resp}{cp}");
                if (!string.IsNullOrWhiteSpace(e.Descricao) && e.Descricao != e.Titulo)
                    sb.AppendLine($"   {e.Descricao}");
                if (!string.IsNullOrWhiteSpace(e.Criterio))
                    sb.AppendLine($"   Criterio: {e.Criterio}");
            }
        }
        if (plano.Riscos.Count > 0)
        {
            sb.AppendLine();
            sb.AppendLine("Riscos e pontos de atencao:");
            foreach (var r in plano.Riscos)
                sb.AppendLine($"- {r}");
        }
        return sb.ToString().Trim();
    }

    public static string FormatarParaExecucao(PlanoPendente plano, string? observacoesExtras = null)
    {
        var sb = new StringBuilder();
        sb.AppendLine("[PLANO APROVADO PELO CHEFE]");
        sb.AppendLine($"O chefe aprovou o plano \"{plano.Titulo}\". Execute agora conforme o plano revisado abaixo.");
        sb.AppendLine("Não peça nova aprovação e não gere outro bloco [PLANO].");
        sb.AppendLine();
        sb.AppendLine($"Pedido original: {plano.PedidoOriginal}");
        sb.AppendLine();
        sb.AppendLine("[Plano aprovado]");
        sb.AppendLine(string.IsNullOrWhiteSpace(plano.TextoEditavel) ? MontarTextoEditavel(plano) : plano.TextoEditavel.Trim());
        string obs = (observacoesExtras ?? plano.ObservacoesDono ?? "").Trim();
        if (obs.Length > 0)
        {
            sb.AppendLine();
            sb.AppendLine($"Observacoes do chefe: {obs}");
        }
        return sb.ToString().Trim();
    }

    public static string FormatarParaAjuste(PlanoPendente plano, string feedbackDono)
    {
        var sb = new StringBuilder();
        sb.AppendLine("[AJUSTE DE PLANO SOLICITADO PELO CHEFE]");
        sb.AppendLine($"O chefe revisou o plano \"{plano.Titulo}\" e pediu ajustes antes de aprovar.");
        sb.AppendLine("Revise o plano incorporando o feedback abaixo e responda com a nova versão em [PLANO]...[/PLANO]. Não execute nem delegue ainda.");
        sb.AppendLine();
        sb.AppendLine($"Pedido original: {plano.PedidoOriginal}");
        sb.AppendLine();
        sb.AppendLine("[Plano atual]");
        sb.AppendLine(string.IsNullOrWhiteSpace(plano.TextoEditavel) ? MontarTextoEditavel(plano) : plano.TextoEditavel.Trim());
        sb.AppendLine();
        sb.AppendLine($"Feedback do chefe: {feedbackDono.Trim()}");
        return sb.ToString().Trim();
    }

    public static (int Concluidas, int Total) CalcularProgresso(PlanoPendente plano, DadosQuadro? dadosQuadro)
    {
        if (dadosQuadro is null) return (0, 0);
        var vinculadas = plano.Etapas.Where(e => e.Incluir && e.TarefaKanbanId is int).ToList();
        if (vinculadas.Count == 0) return (0, 0);
        var idsConcluidos = dadosQuadro.Tarefas
            .Where(t => t.Coluna == ColunaKanban.Concluido)
            .Select(t => t.Id)
            .ToHashSet();
        return (vinculadas.Count(e => idsConcluidos.Contains(e.TarefaKanbanId!.Value)), vinculadas.Count);
    }

    public static string NomeEstado(EstadoPlano estado) => estado switch
    {
        EstadoPlano.AguardandoRevisao => "Aguardando revisao",
        EstadoPlano.Aprovado => "Aprovado",
        EstadoPlano.AjusteSolicitado => "Ajuste solicitado",
        EstadoPlano.Rejeitado => "Rejeitado",
        EstadoPlano.EmExecucao => "Em execucao",
        EstadoPlano.Concluido => "Concluido",
        _ => estado.ToString(),
    };

    static string Limpar(string? t) => MemoriaAgente.SemEmoji(Regex.Replace(t ?? "", @"\s+", " ").Trim());
    static string Cortar(string t, int max) => t.Length <= max ? t : t[..(max - 1)].TrimEnd() + "…";
}

/// <summary>
/// Persistência thread-safe e atômica de planos propostos pelo gerente por sala.
/// </summary>
sealed class RepositorioPlanos
{
    static readonly JsonSerializerOptions JsonOpts = new() { WriteIndented = true };
    const int MaxPlanosPorSala = 25;
    readonly string raiz;
    readonly Lock trava = new();

    public RepositorioPlanos(string raiz)
    {
        this.raiz = raiz;
        Directory.CreateDirectory(raiz);
    }

    string Caminho(string salaId)
    {
        string hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(salaId ?? "")))[..16].ToLowerInvariant();
        return Path.Combine(raiz, $"planos_{hash}.json");
    }

    List<PlanoPendente> LerInterno(string salaId)
    {
        string arq = Caminho(salaId);
        if (!File.Exists(arq)) return [];
        try { return JsonSerializer.Deserialize<List<PlanoPendente>>(File.ReadAllText(arq, Encoding.UTF8)) ?? []; }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException or JsonException) { return []; }
    }

    void SalvarInterno(string salaId, List<PlanoPendente> lista)
    {
        Directory.CreateDirectory(raiz);
        if (lista.Count > MaxPlanosPorSala)
            lista = [.. lista.OrderByDescending(p => p.AtualizadoEm).Take(MaxPlanosPorSala)];
        string arq = Caminho(salaId), tmp = $"{arq}.{Guid.NewGuid():N}.tmp";
        File.WriteAllText(tmp, JsonSerializer.Serialize(lista, JsonOpts), Encoding.UTF8);
        File.Move(tmp, arq, overwrite: true);
    }

    public void Salvar(PlanoPendente plano)
    {
        lock (trava)
        {
            var lista = LerInterno(plano.SalaId);
            // Novo plano aguardando revisão substitui pendentes antigos para o mesmo gerente/sala? Mantemos o histórico marcando antigos como Rejeitado.
            if (plano.Estado == EstadoPlano.AguardandoRevisao)
            {
                foreach (var antigo in lista.Where(p => p.Id != plano.Id && p.Estado is EstadoPlano.AguardandoRevisao or EstadoPlano.AjusteSolicitado))
                {
                    antigo.Estado = EstadoPlano.Rejeitado;
                    antigo.AtualizadoEm = DateTimeOffset.UtcNow;
                }
            }
            plano.AtualizadoEm = DateTimeOffset.UtcNow;
            lista.RemoveAll(p => p.Id == plano.Id);
            lista.Add(plano);
            SalvarInterno(plano.SalaId, lista);
        }
    }

    public List<PlanoPendente> Listar(string salaId)
    {
        lock (trava) return [.. LerInterno(salaId).OrderByDescending(p => p.AtualizadoEm)];
    }

    public PlanoPendente? ObterPendente(string salaId)
    {
        lock (trava) return LerInterno(salaId).Where(p => p.Estado == EstadoPlano.AguardandoRevisao).OrderByDescending(p => p.AtualizadoEm).FirstOrDefault();
    }

    public PlanoPendente? ObterAtivo(string salaId)
    {
        lock (trava) return LerInterno(salaId).Where(p => p.Estado is EstadoPlano.AguardandoRevisao or EstadoPlano.EmExecucao).OrderByDescending(p => p.AtualizadoEm).FirstOrDefault();
    }

    public PlanoPendente? AtualizarEstado(string salaId, string planoId, EstadoPlano estado, string? textoEditavel = null, string? observacoes = null)
    {
        lock (trava)
        {
            var lista = LerInterno(salaId);
            var plano = lista.FirstOrDefault(p => p.Id == planoId);
            if (plano is null) return null;
            plano.Estado = estado;
            if (textoEditavel is not null) plano.TextoEditavel = textoEditavel;
            if (observacoes is not null) plano.ObservacoesDono = observacoes;
            plano.AtualizadoEm = DateTimeOffset.UtcNow;
            SalvarInterno(salaId, lista);
            return plano;
        }
    }
}

public partial class Janela
{
    RepositorioPlanos? repositorioPlanos;
    Window? janelaRevisaoPlano;

    void InicializarPlanos(string pastaProjeto)
    {
        repositorioPlanos = new RepositorioPlanos(Path.Combine(pastaProjeto, "cache", "agentes", "planos"));
    }

    void MostrarPlanoPendente(string salaId)
    {
        if (repositorioPlanos?.ObterAtivo(salaId) is not PlanoPendente plano) return;
        var (concluidas, total) = PlanoGerente.CalcularProgresso(plano, quadroKanban?.Carregar(salaId));
        if (plano.Estado == EstadoPlano.EmExecucao && total > 0 && concluidas == total)
        {
            repositorioPlanos.AtualizarEstado(salaId, plano.Id, EstadoPlano.Concluido);
            return;
        }
        bool aguardando = plano.Estado == EstadoPlano.AguardandoRevisao;
        string cor = aguardando ? "#fff0bf" : "#9ad4ff";
        string selo = aguardando ? "Revisar" : "Executando";
        string prog = total > 0 ? $" ({concluidas}/{total} etapas)" : "";
        string detalhe = $"@{plano.GerenteApelido} — {plano.Titulo}{prog}";
        ListaIAs.Children.Add(Cartao("Plano do gerente", cor, selo, detalhe, () => AbrirRevisaoPlano(plano)));
        if (aguardando)
        {
            var btnAprovarRapido = new Button
            {
                Content = "Aprovar plano",
                Background = CorHex("#b4e48b"),
                FontWeight = FontWeights.Bold,
                Margin = new(0, -4, 0, 8),
                ToolTip = "Aprova e inicia a execução do plano imediatamente.",
            };
            btnAprovarRapido.Click += (_, _) =>
            {
                bool criarKanban = quadroKanban is not null && plano.Etapas.Count > 0 &&
                    (SalaTemQuadro(motor?.Sala) || quadroKanban.TemConteudo(plano.SalaId));
                _ = AprovarEExecutarPlanoAsync(plano, null, null, criarKanban);
            };
            ListaIAs.Children.Add(btnAprovarRapido);
        }
    }

    void AbrirRevisaoPlano(PlanoPendente plano)
    {
        if (repositorioPlanos is null) return;
        if (janelaRevisaoPlano is not null)
        {
            janelaRevisaoPlano.Close();
            janelaRevisaoPlano = null;
        }

        // Busca a versão mais atual do disco.
        var atual = repositorioPlanos.Listar(plano.SalaId).FirstOrDefault(p => p.Id == plano.Id) ?? plano;
        bool editavel = atual.Estado == EstadoPlano.AguardandoRevisao;

        var janela = new Window
        {
            Owner = this,
            Title = "Revisar plano do gerente",
            Width = 560,
            Height = 560,
            MinWidth = 440,
            MinHeight = 400,
            WindowStartupLocation = WindowStartupLocation.CenterOwner,
            Background = CorHex("#e9e6dc"),
            FontFamily = new FontFamily("Verdana"),
            FontSize = 12,
        };
        janelaRevisaoPlano = janela;
        janela.Closed += (_, _) => { if (janelaRevisaoPlano == janela) janelaRevisaoPlano = null; };

        var root = new DockPanel { Margin = new(14) };

        var cabecalho = new StackPanel { Margin = new(0, 0, 0, 8) };
        cabecalho.Children.Add(new TextBlock { Text = atual.Titulo, FontSize = 15, FontWeight = FontWeights.Bold, TextWrapping = TextWrapping.Wrap });
        cabecalho.Children.Add(new TextBlock
        {
            Text = $"Gerente: {atual.GerenteNome} (@{atual.GerenteApelido}) · Status: {PlanoGerente.NomeEstado(atual.Estado)}",
            FontSize = 11,
            Foreground = CorHex("#56666c"),
            Margin = new(0, 2, 0, 4),
        });
        if (!string.IsNullOrWhiteSpace(atual.PedidoOriginal))
        {
            cabecalho.Children.Add(new Border
            {
                Background = CorHex("#f4f2eb"),
                BorderBrush = CorHex("#b9b5a8"),
                BorderThickness = new(1),
                CornerRadius = new(4),
                Padding = new(8, 5, 8, 5),
                Child = new TextBlock { Text = $"Pedido original: {atual.PedidoOriginal}", FontSize = 11, TextWrapping = TextWrapping.Wrap },
            });
        }
        DockPanel.SetDock(cabecalho, Dock.Top);
        root.Children.Add(cabecalho);

        var rodape = new StackPanel { Margin = new(0, 8, 0, 0) };
        bool podeKanban = editavel && quadroKanban is not null && atual.Etapas.Count > 0 &&
            (SalaTemQuadro(motor?.Sala) || quadroKanban.TemConteudo(atual.SalaId));
        var chkKanban = new CheckBox
        {
            Content = $"Criar {atual.Etapas.Count} tarefa(s) no Kanban ao aprovar",
            IsChecked = podeKanban,
            Visibility = podeKanban ? Visibility.Visible : Visibility.Collapsed,
            Margin = new(0, 0, 0, 8),
        };
        rodape.Children.Add(chkKanban);

        var botoes = new WrapPanel { HorizontalAlignment = HorizontalAlignment.Right };
        DockPanel.SetDock(rodape, Dock.Bottom);
        root.Children.Add(rodape);

        var corpo = new DockPanel();
        var obsPanel = new StackPanel { Margin = new(0, 8, 0, 0), Visibility = editavel ? Visibility.Visible : Visibility.Collapsed };
        obsPanel.Children.Add(new TextBlock { Text = "Observacoes ou ajustes para o gerente (opcional)", FontWeight = FontWeights.Bold, FontSize = 11, Margin = new(0, 0, 0, 3) });
        var obsBox = new TextBox
        {
            Text = atual.ObservacoesDono,
            AcceptsReturn = true,
            TextWrapping = TextWrapping.Wrap,
            Height = 64,
            VerticalScrollBarVisibility = ScrollBarVisibility.Auto,
            Padding = new(6),
            BorderBrush = CorHex("#14232a"),
            BorderThickness = new(2),
        };
        obsPanel.Children.Add(obsBox);
        DockPanel.SetDock(obsPanel, Dock.Bottom);
        corpo.Children.Add(obsPanel);

        var rotuloPlano = new TextBlock { Text = editavel ? "Plano proposto (voce pode editar antes de aprovar)" : "Plano", FontWeight = FontWeights.Bold, FontSize = 11, Margin = new(0, 0, 0, 3) };
        DockPanel.SetDock(rotuloPlano, Dock.Top);
        corpo.Children.Add(rotuloPlano);

        var planoBox = new TextBox
        {
            Text = string.IsNullOrWhiteSpace(atual.TextoEditavel) ? PlanoGerente.MontarTextoEditavel(atual) : atual.TextoEditavel,
            IsReadOnly = !editavel,
            AcceptsReturn = true,
            TextWrapping = TextWrapping.Wrap,
            VerticalScrollBarVisibility = ScrollBarVisibility.Auto,
            Padding = new(8),
            FontSize = 12,
            Background = editavel ? Brushes.White : CorHex("#f7f6f1"),
            BorderBrush = CorHex("#14232a"),
            BorderThickness = new(2),
        };

        if (editavel && atual.Etapas.Count > 0)
        {
            var colegasSala = memoriaAgentes?.ListarDaSala(atual.SalaId) ?? [];
            var listaEtapasPanel = new StackPanel();
            void RenderEtapas()
            {
                listaEtapasPanel.Children.Clear();
                for (int i = 0; i < atual.Etapas.Count; i++)
                {
                    int idx = i;
                    var etapa = atual.Etapas[idx];
                    var row = new DockPanel { Margin = new(0, 0, 0, 4) };
                    var controlesDir = new StackPanel { Orientation = Orientation.Horizontal };
                    var respBox = new ComboBox { Width = 96, FontSize = 11, Margin = new(4, 0, 4, 0), VerticalAlignment = VerticalAlignment.Center };
                    respBox.Items.Add("Livre");
                    foreach (var c in colegasSala) respBox.Items.Add(c.Apelido);
                    respBox.SelectedItem = !string.IsNullOrWhiteSpace(etapa.Responsavel) && respBox.Items.Contains(etapa.Responsavel) ? etapa.Responsavel : "Livre";
                    respBox.SelectionChanged += (_, _) =>
                    {
                        etapa.Responsavel = respBox.SelectedItem is string s && s != "Livre" ? s : "";
                        planoBox.Text = PlanoGerente.MontarTextoEditavel(atual);
                    };
                    var chkCp = new CheckBox { Content = "Checkpoint", IsChecked = etapa.RequerConfirmacao, FontSize = 10, VerticalAlignment = VerticalAlignment.Center, Margin = new(2, 0, 4, 0), ToolTip = "Pede confirmação antes desta etapa" };
                    chkCp.Checked += (_, _) => { etapa.RequerConfirmacao = true; planoBox.Text = PlanoGerente.MontarTextoEditavel(atual); };
                    chkCp.Unchecked += (_, _) => { etapa.RequerConfirmacao = false; planoBox.Text = PlanoGerente.MontarTextoEditavel(atual); };
                    var up = new Button { Content = "^", Padding = new(5, 1, 5, 1), FontSize = 10, IsEnabled = idx > 0, Margin = new(0, 0, 2, 0) };
                    var down = new Button { Content = "v", Padding = new(5, 1, 5, 1), FontSize = 10, IsEnabled = idx < atual.Etapas.Count - 1 };
                    up.Click += (_, _) => { (atual.Etapas[idx - 1], atual.Etapas[idx]) = (atual.Etapas[idx], atual.Etapas[idx - 1]); RenderEtapas(); planoBox.Text = PlanoGerente.MontarTextoEditavel(atual); };
                    down.Click += (_, _) => { (atual.Etapas[idx + 1], atual.Etapas[idx]) = (atual.Etapas[idx], atual.Etapas[idx + 1]); RenderEtapas(); planoBox.Text = PlanoGerente.MontarTextoEditavel(atual); };
                    controlesDir.Children.Add(respBox);
                    controlesDir.Children.Add(chkCp);
                    controlesDir.Children.Add(up);
                    controlesDir.Children.Add(down);
                    DockPanel.SetDock(controlesDir, Dock.Right);
                    row.Children.Add(controlesDir);

                    var chkInc = new CheckBox
                    {
                        Content = new TextBlock { Text = $"{idx + 1}. {etapa.Titulo}", TextTrimming = TextTrimming.CharacterEllipsis },
                        IsChecked = etapa.Incluir,
                        VerticalAlignment = VerticalAlignment.Center,
                    };
                    chkInc.Checked += (_, _) => { etapa.Incluir = true; planoBox.Text = PlanoGerente.MontarTextoEditavel(atual); chkKanban.Content = $"Criar {atual.Etapas.Count(e => e.Incluir)} tarefa(s) no Kanban ao aprovar"; };
                    chkInc.Unchecked += (_, _) => { etapa.Incluir = false; planoBox.Text = PlanoGerente.MontarTextoEditavel(atual); chkKanban.Content = $"Criar {atual.Etapas.Count(e => e.Incluir)} tarefa(s) no Kanban ao aprovar"; };
                    row.Children.Add(chkInc);
                    listaEtapasPanel.Children.Add(new Border { Background = Brushes.White, BorderBrush = CorHex("#b9b5a8"), BorderThickness = new(1), CornerRadius = new(4), Padding = new(6, 4, 6, 4), Margin = new(0, 0, 0, 4), Child = row });
                }
            }
            RenderEtapas();
            var expEtapas = new Expander
            {
                Header = $"Etapas ({atual.Etapas.Count}) — editar, reordenar e marcar checkpoints",
                IsExpanded = true,
                Margin = new(0, 0, 0, 6),
                Content = new ScrollViewer { MaxHeight = 140, VerticalScrollBarVisibility = ScrollBarVisibility.Auto, Content = listaEtapasPanel },
            };
            DockPanel.SetDock(expEtapas, Dock.Top);
            corpo.Children.Add(expEtapas);
        }

        corpo.Children.Add(planoBox);
        root.Children.Add(corpo);

        if (editavel)
        {
            var btnDepois = new Button { Content = "Revisar depois", Background = CorHex("#e9e6dc"), IsCancel = true, Padding = new(10, 5, 10, 5), Margin = new(0, 0, 6, 0) };
            var btnRejeitar = new Button { Content = "Rejeitar", Background = CorHex("#ffd2d2"), Padding = new(10, 5, 10, 5), Margin = new(0, 0, 6, 0) };
            var btnAjustes = new Button { Content = "Pedir ajustes", Background = CorHex("#ffefac"), Padding = new(10, 5, 10, 5), Margin = new(0, 0, 6, 0) };
            var btnAprovar = new Button { Content = "Aprovar e executar", Background = CorHex("#b4e48b"), FontWeight = FontWeights.Bold, IsDefault = true, Padding = new(12, 5, 12, 5) };

            btnRejeitar.Click += (_, _) =>
            {
                janela.Close();
                RejeitarPlano(atual);
            };
            btnAjustes.Click += (_, _) =>
            {
                string feedback = obsBox.Text.Trim();
                if (feedback.Length == 0)
                {
                    Dialogo.Show(janela, "Escreva nas observacoes o que voce quer ajustar no plano.", "Pedir ajustes");
                    obsBox.Focus();
                    return;
                }
                string textoEditado = planoBox.Text;
                janela.Close();
                _ = PedirAjustesPlanoAsync(atual, textoEditado, feedback);
            };
            btnAprovar.Click += (_, _) =>
            {
                string textoEditado = planoBox.Text;
                string obs = obsBox.Text.Trim();
                bool criarKanban = chkKanban.IsChecked == true;
                janela.Close();
                _ = AprovarEExecutarPlanoAsync(atual, textoEditado, obs, criarKanban);
            };

            botoes.Children.Add(btnDepois);
            botoes.Children.Add(btnRejeitar);
            botoes.Children.Add(btnAjustes);
            botoes.Children.Add(btnAprovar);
        }
        else
        {
            var btnFechar = new Button { Content = "Fechar", Background = CorHex("#e9e6dc"), IsCancel = true, Padding = new(12, 5, 12, 5) };
            botoes.Children.Add(btnFechar);
        }
        rodape.Children.Add(botoes);

        janela.Content = root;
        janela.Show();
    }

    async Task AprovarEExecutarPlanoAsync(PlanoPendente plano, string? textoEditado, string? observacoes, bool criarTarefasKanban)
    {
        if (repositorioPlanos is null || memoriaAgentes is null) return;
        if (OcupadoComAgentes || decisaoAtiva is not null)
        {
            Avisar("Aguarde a tarefa atual ou use :parar antes de executar o plano.");
            return;
        }
        var colegas = memoriaAgentes.ListarDaSala(plano.SalaId);
        var gerente = colegas.FirstOrDefault(a => a.Id == plano.GerenteId) ?? colegas.OrderByDescending(memoriaAgentes.EhGerente).FirstOrDefault();
        if (gerente is null)
        {
            Avisar("O gerente que criou este plano não está mais no quarto.");
            return;
        }

        string novoTexto = string.IsNullOrWhiteSpace(textoEditado) ? plano.TextoEditavel : textoEditado.Trim();
        string novasObs = (observacoes ?? plano.ObservacoesDono ?? "").Trim();
        plano = repositorioPlanos.AtualizarEstado(plano.SalaId, plano.Id, EstadoPlano.EmExecucao, novoTexto, novasObs) ?? plano;

        if (criarTarefasKanban && quadroKanban is not null && plano.Etapas.Count > 0)
        {
            var criadas = new List<TarefaQuadro>();
            foreach (var etapa in plano.Etapas.Where(e => e.Incluir))
            {
                string resp = RepositorioQuadro.NormalizarResponsavel(etapa.Responsavel, colegas);
                string desc = etapa.Descricao;
                if (!string.IsNullOrWhiteSpace(etapa.Criterio))
                    desc = string.IsNullOrWhiteSpace(desc) ? $"Criterio: {etapa.Criterio}" : $"{desc}\nCriterio: {etapa.Criterio}";
                if (etapa.RequerConfirmacao)
                    desc = string.IsNullOrWhiteSpace(desc) ? "[CHECKPOINT: confirmar antes de executar]" : $"{desc}\n[CHECKPOINT: confirmar antes de executar]";
                var criada = quadroKanban.CriarTarefa(plano.SalaId, eu.Nome, etapa.Titulo, desc, ColunaKanban.AFazer, "media", resp, ["plano"]);
                etapa.TarefaKanbanId = criada.Id;
                criadas.Add(criada);
            }
            quadroKanban.MarcarTarefasVistas(plano.SalaId, criadas);
            repositorioPlanos.Salvar(plano);
        }

        DesenharPainelAgentes();
        FalarNaConversa(plano.SalaId, eu.Nome, $"Plano aprovado: {plano.Titulo}. Pode executar.", eu, meu: true);

        InterromperIniciativa();
        using var cts = new CancellationTokenSource();
        andamento.Add(cts);
        reservados.Add(gerente.Id);
        bool concluiu = false;
        try
        {
            string promptExecucao = PlanoGerente.FormatarParaExecucao(plano, novasObs);
            var resposta = await ExecutarTurnoAgenteAsync(gerente, eu.Nome, promptExecucao, eu, [MaxTurnosEntreAgentes], [], [], cts.Token, planoAprovado: true);
            concluiu = !cts.IsCancellationRequested && resposta is not null;
        }
        catch (OperationCanceledException) { }
        finally
        {
            andamento.Remove(cts);
            reservados.Remove(gerente.Id);
            repositorioPlanos.AtualizarEstado(plano.SalaId, plano.Id, concluiu ? EstadoPlano.Concluido : EstadoPlano.AguardandoRevisao);
            if (!concluiu && !cts.IsCancellationRequested)
                Avisar($"Execução do plano \"{plano.Titulo}\" não foi concluída. Ele voltou para revisão.");
            DesenharPainelAgentes();
        }
    }

    async Task PedirAjustesPlanoAsync(PlanoPendente plano, string? textoEditado, string feedback)
    {
        if (repositorioPlanos is null || memoriaAgentes is null) return;
        if (OcupadoComAgentes || decisaoAtiva is not null)
        {
            Avisar("Aguarde a tarefa atual ou use :parar antes de pedir ajustes.");
            return;
        }
        var colegas = memoriaAgentes.ListarDaSala(plano.SalaId);
        var gerente = colegas.FirstOrDefault(a => a.Id == plano.GerenteId) ?? colegas.OrderByDescending(memoriaAgentes.EhGerente).FirstOrDefault();
        if (gerente is null)
        {
            Avisar("O gerente que criou este plano não está mais no quarto.");
            return;
        }

        string novoTexto = string.IsNullOrWhiteSpace(textoEditado) ? plano.TextoEditavel : textoEditado.Trim();
        plano = repositorioPlanos.AtualizarEstado(plano.SalaId, plano.Id, EstadoPlano.AjusteSolicitado, novoTexto, feedback) ?? plano;
        _ = RegistrarLicaoDeAjusteAsync(gerente, plano.SalaId, feedback);
        DesenharPainelAgentes();
        FalarNaConversa(plano.SalaId, eu.Nome, $"Ajustes no plano \"{plano.Titulo}\": {feedback}", eu, meu: true);

        InterromperIniciativa();
        using var cts = new CancellationTokenSource();
        andamento.Add(cts);
        reservados.Add(gerente.Id);
        try
        {
            string promptAjuste = PlanoGerente.FormatarParaAjuste(plano, feedback);
            await ExecutarTurnoAgenteAsync(gerente, eu.Nome, promptAjuste, eu, [MaxTurnosEntreAgentes], [], [], cts.Token, planoAprovado: false);
        }
        catch (OperationCanceledException) { }
        finally
        {
            andamento.Remove(cts);
            reservados.Remove(gerente.Id);
            // Se o gerente não devolveu um novo bloco [PLANO], mantém o atual aguardando revisão.
            if (repositorioPlanos.ObterPendente(plano.SalaId) is null)
                repositorioPlanos.AtualizarEstado(plano.SalaId, plano.Id, EstadoPlano.AguardandoRevisao);
            DesenharPainelAgentes();
        }
    }

    async Task RegistrarLicaoDeAjusteAsync(AgenteSala gerente, string salaId, string feedback)
    {
        if (memoriaAgentes is null) return;
        string? licao = AprendizadoEquipe.LicaoHeuristicaDeAjuste(feedback);
        if (licao is not null)
        {
            memoriaAgentes.AdicionarMemoriaSala(salaId, $"Aprendizado de revisao: {licao}");
            return;
        }
        if (feedback.Trim().Length < 25) return;
        try
        {
            string prompt = AprendizadoEquipe.PromptExtrairLicao("Ajuste de plano", feedback);
            var json = await ExecutorAgente.DecidirAsync(ExecutorAgente.ParaEtapaLeve(gerente), prompt, CancellationToken.None);
            string? extraida = AprendizadoEquipe.ExtrairLicaoValida(json);
            if (extraida is not null)
                memoriaAgentes.AdicionarMemoriaSala(salaId, $"Aprendizado de revisao: {extraida}");
        }
        catch (Exception) { }
    }

    void RejeitarPlano(PlanoPendente plano)
    {
        if (repositorioPlanos is null) return;
        repositorioPlanos.AtualizarEstado(plano.SalaId, plano.Id, EstadoPlano.Rejeitado);
        DesenharPainelAgentes();
        FalarNaConversa(plano.SalaId, eu.Nome, $"Plano recusado: {plano.Titulo}.", eu, meu: true);
    }
}
