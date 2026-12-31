using System.IO;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Windows;
using System.Windows.Media.Imaging;

namespace HotelAurora;

/// <summary>O agente constrói à vista: anda até cada lugar, e só então o hotel coloca, muda ou guarda o móvel.</summary>
partial class Janela
{
    async Task<JsonElement> ConstruirNoQuartoAsync(AgenteSala ag, string? bloco, CancellationToken ct)
    {
        async Task<JsonElement> Pedir(object corpo)
        {
            var (codigo, r) = await rede.Pedir("/construir", corpo);
            if (codigo != 200 && bloco is not null) throw new InvalidOperationException("o hotel não respondeu ao pedido de construção.");
            return r;
        }
        // A sala é a do agente, mesmo que você já tenha ido para outra.
        var r = await Pedir(new { sala = ag.SalaId, agente = ag.Apelido, resposta = bloco, aosPoucos = true });
        while (r.Campo("obra") is JsonElement obra)
        {
            if (r.Campo("ir") is JsonElement ir) await IrAteAsync(ag, ir, ct);
            ct.ThrowIfCancellationRequested();
            r = await Pedir(new { sala = ag.SalaId, agente = ag.Apelido, obra, aosPoucos = true });
        }
        string campo = bloco is null ? "contexto" : "retorno";
        string? texto = r.Texto(campo);
        bool temFoto = texto is not null && ag.PastaSessao is null && await FotografarAsync(ag, ct);
        string paredes = ResumoParedesLocal(ag.SalaId);
        if (texto is null || paredes.Length == 0 && !temFoto) return r;
        var extra = new System.Text.StringBuilder(texto);
        if (paredes.Length > 0) extra.Append('\n').Append(paredes);
        if (temFoto) extra.Append($"\nFoto do quarto agora (opcional — se não conseguir abrir imagens, siga usando os dados em texto sem travar): {ArquivoFoto(ag)}.");
        var comExtras = JsonNode.Parse(r.GetRawText())!;
        comExtras[campo] = extra.ToString();
        return JsonSerializer.SerializeToElement(comExtras);
    }

    string ResumoParedesLocal(string salaId)
    {
        if (motor.Sala is not Sala s || s.Id != salaId) return "";
        var itens = s.Moveis.Where(m => m.Lado is not null).ToList();
        if (itens.Count == 0) return "";
        var linhas = itens.Select(m =>
        {
            var info = s.Info(m);
            string lado = m.Lado == "e" ? "esquerda (e)" : "fundo (d)";
            return $"- {info.Nome} (classe: {m.Classe}) em {lado}, linha={m.Linha}, pos={m.Pos}, alt={m.Alt}, estado={m.Estado}";
        });
        return "Itens de parede já colocados no quarto agora:\n" + string.Join('\n', linhas);
    }

    string ArquivoFoto(AgenteSala ag) => Path.Combine(memoriaAgentes!.PastaTrabalho(ag.Id), "quarto.png");

    /// <summary>Mantém a foto na pasta privada para preservar os arquivos do projeto.</summary>
    // shortcut: só fotografa o quarto que está aberto no app, e Ollama e LM Studio ficam sem foto; montar a cena fora da tela e mandar a imagem no pedido se fizer falta.
    async Task<bool> FotografarAsync(AgenteSala ag, CancellationToken ct)
    {
        string arquivo = ArquivoFoto(ag);
        try
        {
            File.Delete(arquivo);
            if (Apis.SemFerramentas(ag.Provedor)) return false;
            await Task.Delay(700, ct);   // a mudança chega pelo chat, e o móvel ainda desliza até o lugar
            if (motor.Sala?.Id != ag.SalaId) return false;
            if (await motor.Foto() is not Imagem foto) return false;
            var png = new PngBitmapEncoder { Frames = { BitmapFrame.Create(foto.ParaWpf()) } };
            using var fluxo = File.Create(arquivo);
            png.Save(fluxo);
            return true;
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { return false; }
    }

    // Sem ninguém olhando (outra sala ou janela minimizada), não há por que esperar a caminhada.
    async Task IrAteAsync(AgenteSala ag, JsonElement ir, CancellationToken ct)
    {
        Boneco? Visivel() => motor.Sala?.Id != ag.SalaId || WindowState == WindowState.Minimized ? null : motor.Bonecos.FirstOrDefault(b => b.Sessao == PrefixoAgenteLocal + ag.Id);
        if (Visivel() is not Boneco b) return;
        int x = ir.Int("x", 0), y = ir.Int("y", 0), largura = ir.Int("largura", 1), fundo = ir.Int("fundo", 1);
        motor.AndarAte(b, x, y, largura, fundo);
        while (Visivel() == b && (b.Caminho.Count > 0 || b.De is not null)) await Task.Delay(50, ct);
        if (Visivel() != b) return;
        motor.Encarar(b, x, y, largura, fundo);
        b.Aceno = .5;
        await Task.Delay(350, ct);
    }
}
