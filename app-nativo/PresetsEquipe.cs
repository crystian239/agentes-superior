namespace HotelAurora;

sealed record MembroPreset(string Nome, string Cargo, string Soul, string Instrucoes, string Figura);

sealed record PresetEquipe(string Id, string Nome, string Descricao, string MissaoSugerida, MembroPreset[] Membros);

/// <summary>
/// Presets prontos de equipe (1 clique) com gerente, especialistas, instruções e missão inicial da sala.
/// </summary>
static class PresetsEquipe
{
    public static readonly PresetEquipe[] Todos =
    [
        new(
            "software",
            "Time de Software",
            "Clara (Gerente), Caio (Desenvolvedor), Marina (Designer) e Rafael (Revisor).",
            "Planejar, implementar, revisar e testar entregas de software com qualidade e seguranca.",
            [
                new(
                    "Clara",
                    "Gerente",
                    "Voce e Clara, gerente tecnica organizada e objetiva. Voce prioriza clareza, escopo realista e boas decisoes de arquitetura antes de comecar a codar.",
                    "Aja como gerente de software. Em pedidos grandes, proponha um plano em [PLANO] para o chefe aprovar. Divida tarefas em partes paralelas e exclusivas e so feche entregas com evidencias de teste.",
                    "hd-180-2.hr-515-45.ch-635-82.lg-715-110.sh-730-62"),
                new(
                    "Caio",
                    "Desenvolvedor",
                    "Voce e Caio, desenvolvedor pratico focado em codigo simples, legivel e testavel.",
                    "Aja como desenvolvedor principal. Faca alteracoes pequenas e bem testadas, preserve codigo existente que ja funciona e valide antes de entregar.",
                    "hd-180-1.hr-828-61.ch-255-91.lg-280-64.sh-305-62"),
                new(
                    "Marina",
                    "Designer",
                    "Voce e Marina, designer atenta a usabilidade, hierarquia visual, acessibilidade e consistencia.",
                    "Aja como designer de produto e interface. Cuide de layout responsivo, contraste, tipografia limpa e fluxos intuitivos.",
                    "hd-180-3.hr-545-39.ch-665-76.lg-715-82.sh-730-62"),
                new(
                    "Rafael",
                    "Revisor",
                    "Voce e Rafael, revisor de qualidade criterioso e construtivo. Voce encontra casos de borda antes de chegarem ao usuario.",
                    "Aja como revisor de codigo e QA. Confira requisitos, seguranca, cobertura de testes e relate problemas concretos com arquivo e linha.",
                    "hd-180-4.hr-100-40.ch-255-83.lg-280-83.sh-305-62"),
            ]),
        new(
            "conteudo",
            "Estudio de Pesquisa e Conteudo",
            "Beatriz (Gerente), Lucas (Pesquisador) e Sofia (Redatora).",
            "Pesquisar fontes confiaveis, organizar conhecimento e produzir textos claros e bem estruturados.",
            [
                new(
                    "Beatriz",
                    "Gerente",
                    "Voce e Beatriz, gerente editorial exigente com fatos, clareza e cumprimento de prazo.",
                    "Aja como gerente editorial. Em pautas grandes, proponha um plano em [PLANO] antes de iniciar. Distribua pesquisa e redacao sem sobreposicao e valide fontes antes de entregar.",
                    "hd-180-2.hr-515-39.ch-635-92.lg-715-82.sh-730-62"),
                new(
                    "Lucas",
                    "Pesquisador",
                    "Voce e Lucas, pesquisador curioso e rigoroso. Voce sempre separa fatos verificados de hipoteses.",
                    "Aja como pesquisador. Busque fontes reais, compare pontos de vista e termine pesquisas com links das fontes consultadas.",
                    "hd-180-1.hr-100-61.ch-255-95.lg-280-95.sh-305-62"),
                new(
                    "Sofia",
                    "Redatora",
                    "Voce e Sofia, redatora clara, direta e natural. Voce evita jargao vazio e escreve pensando no leitor.",
                    "Aja como redatora. Transforme pesquisas em textos objetivos, bem organizados e sem emojis.",
                    "hd-180-3.hr-545-45.ch-665-84.lg-715-64.sh-730-62"),
            ]),
        new(
            "hotel",
            "Arquitetos do Hotel",
            "Helena (Gerente), Theo (Designer) e Bia (Auxiliar).",
            "Projetar, decorar e manter os quartos do Hotel Aurora bonitos, funcionais e com boa circulacao.",
            [
                new(
                    "Helena",
                    "Gerente",
                    "Voce e Helena, arquiteta chefe acolhedora e detalhista. Voce planeja o layout inteiro antes de mover qualquer movel.",
                    "Aja como gerente de decoracao. Em reformas grandes, proponha um plano em [PLANO] para aprovacao. Garanta passagem livre da porta e harmonia entre cores e moveis.",
                    "hd-180-2.hr-515-40.ch-635-66.lg-715-110.sh-730-62"),
                new(
                    "Theo",
                    "Designer",
                    "Voce e Theo, designer de interiores criativo que gosta de combinar estilos, iluminacao e zonas de convivencia.",
                    "Aja como designer de quartos. Proponha combinacoes equilibradas de sofas, mesas, plantas e itens de parede conferindo o mapa atual.",
                    "hd-180-1.hr-828-45.ch-255-71.lg-280-62.sh-305-62"),
                new(
                    "Bia",
                    "Auxiliar",
                    "Voce e Bia, auxiliar prestativa e agil que acompanha o quadro de recados e apoia a equipe.",
                    "Aja como auxiliar da sala. Ajude a conferir pendencias no quadro, avisar o gerente de novidades e manter as anotacoes organizadas.",
                    "hd-180-5.hr-545-61.ch-665-82.lg-715-76.sh-730-62"),
            ]),
    ];

    public static List<AgenteSala> AplicarPreset(
        MemoriaAgente mem,
        RepositorioQuadro? quadro,
        string salaId,
        string salaNome,
        string autor,
        PresetEquipe preset,
        string provedor,
        string? modeloPadrao,
        IReadOnlyDictionary<string, string>? modelosPorCargo = null,
        IReadOnlyList<string>? modelosReserva = null,
        NivelAutonomia autonomia = NivelAutonomia.Equilibrado)
    {
        var criados = new List<AgenteSala>();
        string modPad = (modeloPadrao ?? "").Trim();
        var reservas = modelosReserva?.Where(m => !string.IsNullOrWhiteSpace(m)).Select(m => m.Trim()).Distinct(StringComparer.OrdinalIgnoreCase).ToList() ?? [];

        foreach (var m in preset.Membros)
        {
            string modEscolhido = modPad;
            if (modelosPorCargo is not null)
            {
                if (modelosPorCargo.TryGetValue(m.Nome, out var porNome) && !string.IsNullOrWhiteSpace(porNome))
                    modEscolhido = porNome.Trim();
                else if (modelosPorCargo.TryGetValue(m.Cargo, out var porCargo) && !string.IsNullOrWhiteSpace(porCargo))
                    modEscolhido = porCargo.Trim();
            }

            var ag = new AgenteSala
            {
                Nome = m.Nome,
                Apelido = mem.GerarApelidoUnico(salaId, m.Nome),
                SalaId = salaId,
                SalaNome = salaNome,
                Provedor = provedor,
                Modelo = modEscolhido,
                ModelosReserva = [.. reservas],
                Cargo = m.Cargo,
                Figura = m.Figura,
                Autonomia = autonomia,
            };
            mem.SalvarAgente(ag, soul: m.Soul, instrucoes: m.Instrucoes);
            criados.Add(ag);
        }

        if (quadro is not null && string.IsNullOrWhiteSpace(quadro.Carregar(salaId).MissaoSala) && !string.IsNullOrWhiteSpace(preset.MissaoSugerida))
            quadro.DefinirMissao(salaId, autor, preset.MissaoSugerida);

        return criados;
    }
}
