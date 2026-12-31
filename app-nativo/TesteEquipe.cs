using System.IO;
using System.Text.Json;

namespace HotelAurora;

static class TesteEquipe
{
    public static async Task<int> ExecutarAsync()
    {
        var temp = Directory.CreateTempSubdirectory("Aurora equipe ");
        try
        {
            void Exigir(bool ok, string nome)
            {
                if (!ok) throw new Exception(nome);
                Console.WriteLine("ok: " + nome);
            }
            var mem = new MemoriaAgente(temp.FullName);
            using (var falso = new System.Net.HttpListener())
            {
                int porta; using (var livre = new System.Net.Sockets.TcpListener(System.Net.IPAddress.Loopback, 0)) { livre.Start(); porta = ((System.Net.IPEndPoint)livre.LocalEndpoint).Port; }
                falso.Prefixes.Add($"http://127.0.0.1:{porta}/"); falso.Start();
                _ = Task.Run(async () =>
                {
                    while (falso.IsListening)
                    {
                        System.Net.HttpListenerContext c;
                        try { c = await falso.GetContextAsync(); } catch (Exception) { return; }
                        c.Response.ContentType = "text/html; charset=utf-8";
                        c.Response.Close("<main><p>vazio</p></main><script>document.body.dataset.pronto=localStorage.aurora_token==='sessão'&&location.search==='?sala=a%26b'?'sim':'erro'</script>"u8.ToArray(), true);
                    }
                });
                string foto = Path.Combine(temp.FullName, "quarto é.png");
                var (tirou, log) = await Navegador.EspelhoAsync($"http://127.0.0.1:{porta}", "sessão", "a&b", foto, default);
                Exigir(tirou && File.Exists(foto), "a foto da réplica chega ao agente " + log);
                File.Delete(foto);
                Exigir(!(await Navegador.EspelhoAsync($"http://127.0.0.1:{porta}", null, "a&b", foto, default)).Passou && !File.Exists(foto), "réplica com erro não vira foto");
            }
            var site = temp.CreateSubdirectory("kanban");
            string html = Path.Combine(site.FullName, "index.html");
            File.WriteAllText(Path.Combine(site.FullName, "navegador.json"), """[["clicar","button"],["texto","button","Feito"],["recarregar"],["texto","button","Feito"]]""");
            int turnos = 0;
            string retorno = await Navegador.ConferirAsync(site.FullName, "Faça o botão funcionar", entrada =>
            {
                if (++turnos == 1)
                {
                    File.WriteAllText(html, "<button>Iniciar</button>");
                    return Task.FromResult("Pronto");
                }
                if (turnos == 2)
                {
                    Exigir(entrada.Contains("FALHOU") && entrada.Contains("Captura:"), "a falha no Edge volta ao agente");
                    File.WriteAllText(html, """<button onclick="localStorage.f='Feito';this.innerText='Feito'">Iniciar</button><script>if(localStorage.f)document.querySelector('button').innerText=localStorage.f</script>""");
                    return Task.FromResult("[NAVEGADOR: index.html]");
                }
                Exigir(entrada.Contains("PASSOU") && entrada.Contains("OK recarregar"), "correção testada no Edge");
                return Task.FromResult("Conferido");
            }, () => true, null, CancellationToken.None);
            Exigir(turnos == 3 && retorno == "Conferido", "só a resposta após reteste é entregue");
            Exigir(mem.CaminhoVinculo("u", "a") != mem.CaminhoVinculo("u", "b") &&
                mem.CaminhoVinculo("u", "a") != mem.CaminhoVinculo("v", "a"), "vínculos separados por conta e quarto");
            Exigir(ProjetoEquipe.EhPedido("@todos projeto algo") && ProjetoEquipe.EhPedido("@todos construam um site") &&
                !ProjetoEquipe.EhPedido("oi @todos projeto") && !ProjetoEquipe.EhPedido("@todos oi"), "somente pedidos explícitos");
            foreach (string nome in new[] { "../x", "c:/a", "/a", "aux.txt", ".git/x", "a:b", "a\\b" })
            {
                try { ProjetoEquipe.ValidarCaminho(nome); throw new Exception("Caminho aceito: " + nome); }
                catch (InvalidDataException) { }
            }
            var ana = new AgenteSala { Apelido = "ana", Cargo = "Gerente" };
            var leo = new AgenteSala { Apelido = "leo", Cargo = "QA" };
            var p = new ProjetoEquipe(Path.Combine(temp.FullName, "teste"), "Implementar soma", [leo, ana]);
            int simultaneos = 0, pico = 0, revisoes = 0, correcoes = 0;
            async Task<JsonElement> Responder(AgenteSala a, string etapa, string prompt)
            {
                object resposta = new { fala = "soma" };
                if (etapa == "Divisão")
                    resposta = new { fala = "plano", ambiente = "node", tarefas = new[] {
                        new { agente = "ana", objetivo = "somar", arquivos = new[] { "soma.mjs", "README.md" } },
                        new { agente = "leo", objetivo = "testar", arquivos = new[] { "test.mjs" } } } };
                if (etapa == "Implementação")
                {
                    pico = Math.Max(pico, Interlocked.Increment(ref simultaneos));
                    await Task.Delay(50);
                    Interlocked.Decrement(ref simultaneos);
                    resposta = new { fala = "entrega", arquivos = a == ana
                        ? new Dictionary<string,string> { ["soma.mjs"] = "export const soma=(a,b)=>a-b", ["README.md"] = "node --test test.mjs" }
                        : new Dictionary<string,string> { ["test.mjs"] = "import test from 'node:test';import assert from 'node:assert/strict';import {soma} from './soma.mjs';test('soma',()=>assert.equal(soma(1,2),3));" } };
                }
                if (etapa == "Revisão")
                {
                    revisoes++;
                    Exigir(a == leo && prompt.Contains("Código de saída"), "revisor recebe a execução real");
                    resposta = new { fala = "revisão", aprovado = true, instrucoes = "teste" };
                }
                if (etapa == "Correção")
                {
                    correcoes++;
                    Exigir(prompt.Contains("AssertionError"), "correção recebe a falha");
                    resposta = new { fala = "corrigido", arquivos = new Dictionary<string,string> { ["soma.mjs"] = "export const soma=(a,b)=>a+b" } };
                }
                return JsonSerializer.SerializeToElement(resposta);
            }
            try { p.Aprovar(); throw new Exception("Aprovação prematura"); } catch (InvalidOperationException) { }
            await p.ExecutarAsync(Responder, (_, _) => { }, CancellationToken.None);
            Exigir(p.Gerente == ana && pico == 2 && revisoes == 2 && correcoes == 1 && p.Aguardando, "paralelismo, falha, correção, reteste e aprovação reservada ao chefe");
            p.Aprovar();
            Exigir(!p.Aguardando && File.ReadAllText(Path.Combine(p.Pasta,"versao-1","soma.mjs")).Contains("a-b"), "aprovação e versões preservadas");
            var recusado = new ProjetoEquipe(Path.Combine(temp.FullName, "recusado"), "Implementar soma", [ana, leo]);
            await recusado.ExecutarAsync(async (a, etapa, prompt) =>
            {
                if (etapa == "Revisão") return JsonSerializer.SerializeToElement(new { fala = "incompleto", aprovado = false });
                if (etapa == "Correção") return JsonSerializer.SerializeToElement(new { fala = "tentativa", arquivos = new Dictionary<string,string> { ["soma.mjs"] = "export const soma=(a,b)=>a+b //" + (++correcoes) } });
                return await Responder(a, etapa, prompt);
            }, (_, _) => { }, CancellationToken.None);
            Exigir(recusado.Estado == "Pendente" && correcoes == 3 && !recusado.Aguardando, "revisão negativa impede entrega mesmo com testes verdes e encerra o ciclo");
            // Cada um erra o formato na primeira vez, em toda etapa: o projeto pede de novo e chega ao fim.
            var tropeco = new ProjetoEquipe(Path.Combine(temp.FullName, "tropeco"), "Implementar soma", [ana, leo]);
            var ordem = new System.Collections.Concurrent.ConcurrentDictionary<string, int>();
            await tropeco.ExecutarAsync(async (a, etapa, prompt) => ordem.AddOrUpdate(a.Apelido + etapa, 1, (_, n) => n + 1) > 1 ? await Responder(a, etapa, prompt)
                : etapa == "Debate" ? throw new JsonException("texto solto")
                : JsonSerializer.SerializeToElement(etapa == "Proposta" ? new { fala = (object)new { solucao = "soma" } } : new { fala = (object)"sem o resto" }), (_, _) => { }, CancellationToken.None);
            Exigir(tropeco.Aguardando && ordem["anaProposta"] == 2 && ordem["leoDebate"] == 2 && ordem["anaDivisão"] == 2 && ordem["leoImplementação"] == 2, "resposta fora do formato ganha uma segunda chance");
            var teimoso = new ProjetoEquipe(Path.Combine(temp.FullName, "teimoso"), "x", [ana, leo]);
            int pedidos = 0;
            try { await teimoso.ExecutarAsync((_, _, _) => { pedidos++; return Task.FromResult(JsonSerializer.SerializeToElement(new { })); }, (_, _) => { }, CancellationToken.None); throw new Exception("Aceitou resposta vazia"); }
            catch (InvalidDataException) { Exigir(pedidos == 2, "só uma segunda chance, para não gastar à toa"); }
            var py = Directory.CreateDirectory(Path.Combine(temp.FullName, "python"));
            File.WriteAllText(Path.Combine(py.FullName, "test_projeto.py"), "import unittest\nclass T(unittest.TestCase):\n def test_soma(self): self.assertEqual(1+2,3)\n");
            var r = await TestesProjeto.ExecutarAsync(py.FullName, "python", CancellationToken.None);
            Exigir(r.Passou, "teste Python " + r.Saida);
            File.WriteAllText(Path.Combine(py.FullName, "test_projeto.py"), "import unittest");
            Exigir(!(await TestesProjeto.ExecutarAsync(py.FullName, "python", CancellationToken.None)).Passou, "zero testes impede entrega");
            var cancelado = new ProjetoEquipe(Path.Combine(temp.FullName, "cancelado"), "pare", [ana, leo]);
            try
            {
                await cancelado.ExecutarAsync((_, _, _) => throw new Exception("IA chamada após cancelar"), (_, _) => { }, new CancellationToken(true));
                throw new Exception("Não parou");
            }
            catch (OperationCanceledException) { Console.WriteLine("ok: cancelamento antes da IA"); }
            return 0;
        }
        catch (Exception e) { Console.WriteLine(e); return 1; }
        finally { temp.Delete(true); }
    }
}
