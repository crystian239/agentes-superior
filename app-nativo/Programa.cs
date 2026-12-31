using System.IO;
using System.Text;
using System.Text.Json;
using System.Windows;
using System.Windows.Input;

namespace HotelAurora;

static class Programa
{
    [STAThread]
    static int Main(string[] args)
    {
        if (args is ["--conferir", var casos, var moveis]) return Conferir(casos, moveis);
        if (args is ["--testar-assinaturas"]) return TestarAssinaturas();
        if (args is ["--testar-projetos"]) return TesteEquipe.ExecutarAsync().GetAwaiter().GetResult();
        var app = new Application();
        Tema.Ligar(app);
        app.DispatcherUnhandledException += (_, e) => { Dialogo.Show(e.Exception.Message, "Hotel Aurora", MessageBoxButton.OK, MessageBoxImage.Error); e.Handled = true; };
        return app.Run(new Janela());
    }

    public static void LerDados(Stream fluxo, Dictionary<string, Planta> plantas, List<JsonElement> publicas, List<Grupo> indice)
    {
        var dados = JsonDocument.Parse(fluxo).RootElement;
        foreach (var p in dados.GetProperty("plantas").EnumerateObject()) plantas[p.Name] = Planta.De(p.Value);
        publicas.AddRange(dados.Lista("publicas"));
        indice.AddRange(dados.Lista("indice").Select(g => new Grupo(g.Texto("nome")!, [.. g.Lista("paginas").Select(p => new Pagina(p.Texto("nome")!, p.Texto("cat"), p.Texto("linha")))])));
    }

    /// <summary>Compara alturas, apoios e caminhos com os que a versão web calculou (gerar-dados.mjs). Devolve quantos são diferentes.</summary>
    static int Conferir(string casos, string moveis)
    {
        var plantas = new Dictionary<string, Planta>(); var publicas = new List<JsonElement>(); var indice = new List<Grupo>(); int erros = 0, feitos = 0;
        using (var fluxo = typeof(Programa).Assembly.GetManifestResourceStream("dados.json")!) LerDados(fluxo, plantas, publicas, indice);
        var catalogo = new Catalogo(JsonDocument.Parse(File.ReadAllBytes(moveis)).RootElement);
        void Igual(string onde, string certo, string veio) { feitos++; if (certo != veio) { erros++; if (erros <= 10) Console.WriteLine($"{onde}: web {certo}, app {veio}"); } }
        static string N(double? v) => v is double n ? Math.Round(n, 6).ToString(System.Globalization.CultureInfo.InvariantCulture) : "nada";
        var web = JsonDocument.Parse(File.ReadAllBytes(casos)).RootElement;
        var arquivoFigura = Path.Combine(Path.GetDirectoryName(moveis)!, "figura.json");
        if (File.Exists(arquivoFigura))
        {
            var roupas = new Figurino(JsonDocument.Parse(File.ReadAllBytes(arquivoFigura)).RootElement, JsonSerializer.SerializeToElement(Array.Empty<int>()), _ => throw new Exception());
            var escolha = Figurino.Categorias.ToDictionary(t => t, t => new[] { roupas.Modelos(t).Last(), roupas.Cores(t).Last().Int("id") });
            foreach (string parte in roupas.ValidarVisual(JsonSerializer.SerializeToElement(escolha)).Split('.'))
            {
                var p = parte.Split('-');
                Igual($"visual {parte}", $"{p[0]}-{escolha[p[0]][0]}-{escolha[p[0]][1]}", parte);
            }
            escolha["hr"][0] = -1;
            try { roupas.ValidarVisual(JsonSerializer.SerializeToElement(escolha)); erros++; } catch (JsonException) { }
        }
        foreach (var (grupo, certo) in indice.Zip(web.Lista("indice")))
            Igual(grupo.Nome, string.Join(" ", certo.EnumerateArray()), string.Join(" ", grupo.Paginas.Select(p => catalogo.AVenda.Count(p.Tem))));
        foreach (var (certo, i) in web.Lista("pulo").Select((p, i) => (p.GetString()!, i))) { var (dir, dx, dy) = Motor.QuadroGiro(4, 2, i * .05); Igual($"pulo {i}", certo, $"{dir} {dx} {dy}"); }
        foreach (var caso in web.Lista("casos"))
        {
            string id = caso.Texto("id")!; var alturas = new List<double?>();
            var sala = Sala.Montar(publicas.First(p => p.Texto("id") == id), catalogo, plantas, alturas);
            Igual(id, string.Join(" ", caso.Lista("z").Select(z => N(z.ValueKind == JsonValueKind.Null ? null : z.GetDouble()))), string.Join(" ", alturas.Select(N)));
            foreach (var (m, g) in sala.Moveis.Zip(caso.Lista("giros")))
                Igual($"{id} girar {m.Classe}", $"{N(g[0].ValueKind == JsonValueKind.Null ? null : g[0].GetDouble())} {g[1].GetBoolean()}",
                    $"{N(sala.Encaixe(sala.Info(m), m.X, m.Y, (m.Dir + 2) % 8, m, (x, y) => x == m.X + 1 && y == m.Y))} {sala.TemEmCima(m)}");
            foreach (var r in caso.Lista("rotas"))
            {
                int x = r.GetProperty("para")[0].GetInt32(), y = r.GetProperty("para")[1].GetInt32(); var a = sala.Apoio(x, y);
                Igual($"{id} apoio {x},{y}", $"{r.Texto("base")} {N(r.Num("z"))}", $"{a?.Base} {N(a?.Z)}");
                Igual($"{id} caminho {x},{y}", string.Join(" ", r.Lista("caminho").Select(c => $"{c[0]},{c[1]}")), string.Join(" ", sala.Caminho(sala.Porta, (x, y)).Select(c => $"{c.X},{c.Y}")));
            }
        }
        {
            // Editor de planta: os mesmos passos de gerar-dados.mjs.
            var d = new Desenho(["x000", "0000", "x0w0"], (0, 1)); var veio = new List<string>();
            foreach (var passo in new Action[] { () => d.Pintar(2, 0, 'c'), () => d.Ajustar(2, 2, 1), () => d.Ajustar(1, 1, -1), () => d.Ajustar(0, 0, 1), () => d.Ajustar(3, 1, 1), () => d.Pintar(9, 9, '1'), () => d.Redimensionar(6, 2), () => d.Redimensionar(3, 5) })
            { passo(); veio.Add(string.Join("|", d.Mapa)); }
            foreach (string t in new[] { "x0\n 0Z1 \n\nx", "xx\nx", "x1\r\n00", new string('0', 40) }) veio.Add(Desenho.Importar(t, (0, 1)) is Desenho i ? $"{i.Porta.X},{i.Porta.Y} {string.Join("|", i.Mapa)}" : "nada");
            foreach (var (certo, passo) in web.Lista("desenho").Select((c, n) => (c.GetString()!, n))) Igual($"planta {passo}", certo, veio[passo]);
            d.Pintar(d.Porta.X, d.Porta.Y, 'x'); Igual("a porta não some", "0", $"{d.Mapa[d.Porta.Y][d.Porta.X]}");
        }
        foreach (var (certo, i) in web.Lista("teleporte").Select((c, i) => (c.GetString()!, i)))
        {
            var (dentro, frente) = Janela.EntradaDe(new() { X = 5, Y = 7, Dir = i * 2 }, new("t", "", "teleport", 1, 2, 0, false, false, false, false, false, "", ""));
            Igual($"teleporte {i * 2}", certo, $"{dentro.X},{dentro.Y} {frente.X},{frente.Y}");
        }
        // WIRED: cor de CSS, realce dos escolhidos, filtro de cor, onda do som e o caminho de cada casa pisada.
        Igual("wired cores", "#FFFFD24A #60FFD24A #80102030 #FFAABBCC", string.Join(" ", new[] { "#ffd24a", "#ffd24a60", "rgba(16,32,48,0.502)", "#abc" }.Select(Tinta.Cor)));
        var ponto = new Imagem(3, 1); ponto.P[0] = 0xff000000; ponto.P[1] = 0x80404040;
        Igual("wired realce", "ffffffff 804d4d4d 0", string.Join(" ", ponto.Cobrir(null, 0).P.Select(v => v.ToString("x"))));
        Igual("wired tinta", "ff800000 80601f1f 0", string.Join(" ", ponto.Cobrir(0xff0000, .5).P.Select(v => v.ToString("x"))));
        ponto.P[1] = 0xffff0000; ponto.Filtrar([-1, 0, 0, 0, -1, 0, 0, 0, -1], 255); Igual("wired inverter", "ffffffff ff00ffff", string.Join(" ", ponto.P.Take(2).Select(v => v.ToString("x"))));
        Igual("wired som", "RIFF 8866", Encoding.ASCII.GetString(Janela.Onda([JsonDocument.Parse("{\"tipo\":\"square\",\"de\":440,\"ate\":220,\"inicio\":0,\"dura\":0.2,\"vol\":0.1}").RootElement]), 0, 4) + " " + Janela.Onda([JsonDocument.Parse("{\"dura\":0.2,\"vol\":0.1}").RootElement]).Length);
        {
            var motor = new Motor(null!, _ => Task.FromResult(Array.Empty<byte>())) { Sala = Sala.Montar(publicas[0], catalogo, plantas) };
            var b = new Boneco("Lua", "", motor.Sala.Porta); motor.Chegar(b); var passos = new List<string>();
            motor.Passou += (_, de, para) => passos.Add($"{de.X},{de.Y}>{para.X},{para.Y}");
            var fim = motor.Sala.Caminho(motor.Sala.Porta, (motor.Sala.Porta.X + 2, motor.Sala.Porta.Y)); motor.Andar(b, fim[^1].X, fim[^1].Y);
            for (int i = 0; i < 200; i++) motor.Atualizar(.05);
            Igual("wired passos", string.Join(" ", fim.Prepend(motor.Sala.Porta).Zip(fim).Select(p => $"{p.First.X},{p.First.Y}>{p.Second.X},{p.Second.Y}")), string.Join(" ", passos));
        }
        {
            // Trocar a planta não tira ninguém do lugar; só quem perde o piso anda, e para a casa livre mais perto.
            Sala De(params string[] mapa) => new(new Planta((0, 0), mapa, null), catalogo);
            var motor = new Motor(null!, _ => Task.FromResult(Array.Empty<byte>())) { Sala = De("000000", "000000", "000000") };
            Boneco anda = new("Lua", "", (0, 1)), perde = new("Sol", "", (5, 2)); motor.Chegar(anda); motor.Chegar(perde);
            motor.Andar(anda, 3, 1); motor.Atualizar(.6); double x = anda.X;
            motor.Trocar(De("0000", "0000", "0000", "0000")); double pulo = Math.Abs(anda.X - x);
            motor.Atualizar(.5);
            Igual("trocar a planta", "0 2,1 3,2", $"{pulo} {anda.X},{anda.Y} {perde.Casa.X},{perde.Casa.Y}");
        }
        {
            var sala = new Sala(new Planta((0, 0), ["000", "000"], null), catalogo);
            var motor = new Motor(null!, _ => throw new Exception()) { Sala = sala, Largura = 200, Altura = 200 };
            motor.PintarSala();
            var tela = new Imagem(200, 200);
            bool Desenhar(int x = -100, bool filtro = false) => motor.Desenhar(tela, x, -100, filtro);
            Igual("quadro parado", "True False", $"{Desenhar()} {Desenhar()}");
            var inicial = tela.P.ToArray();
            motor.Mouse = (100, 100);
            Igual("marcar piso", "True False", $"{Desenhar()} {inicial.SequenceEqual(tela.P)}");
            motor.Mouse = null;
            Igual("câmera fora da sala", "True True", $"{Desenhar(500)} {tela.P.All(p => p == 0xff000000)}");
            Igual("voltar e remover filtro", "True True True False", $"{Desenhar(filtro: true)} {Desenhar()} {inicial.SequenceEqual(tela.P)} {Desenhar()}");
            sala.CorPiso = 0; motor.PintarSala();
            Igual("repintar piso", "True False", $"{Desenhar()} {inicial.SequenceEqual(tela.P)}");
            var b = new Boneco("Lua", "", (0, 0)) { Retrato = new Imagem(16, 16) };
            Array.Fill(b.Retrato.P, 0xff334455);
            motor.Chegar(b);
            Desenhar();
            var mapa = new System.Windows.Media.Imaging.WriteableBitmap(tela.ParaWpf());
            b.X = 1;
            Desenhar();
            var r = tela.Recorte;
            Igual("recorte do passo", "48 32", $"{r.Width} {r.Height}");
            mapa.WritePixels(r, tela.P, tela.W * 4, r.X, r.Y);
            mapa.CopyPixels(inicial, tela.W * 4, 0);
            Desenhar(filtro: true);
            Igual("passo sem rastro", "True", inicial.SequenceEqual(tela.P).ToString());
            // Com um móvel na mão, ou só passando o mouse, o recorte tem de dar o mesmo que repintar tudo.
            foreach (var naMao in new[] { new Mira(catalogo.AVenda.First(m => !m.Parede), null), null })
            {
                motor.Colocando = naMao; motor.Mouse = (130, 120); Desenhar();
                Igual("mouse parado não repinta", "False", Desenhar().ToString());
                foreach (var onde in new (double, double)[] { (135, 122), (165, 135), (100, 135), (5, 5), (130, 150) })
                {
                    motor.Mouse = onde; Desenhar(); var recortado = tela.P.ToArray();
                    Desenhar(filtro: true);
                    Igual($"destaque em {onde} sem rastro", "True", recortado.SequenceEqual(tela.P).ToString());
                    Desenhar();
                }
            }
        }
        Igual("atalhos de móveis", "R M Delete None None", string.Join(" ", new[] {
            ModifierKeys.Shift, ModifierKeys.Alt, ModifierKeys.Control, ModifierKeys.None, ModifierKeys.Control | ModifierKeys.Alt
        }.Select(Janela.AtalhoMovel)));
        Igual("comandos do quarto", "recolher,recolher,planta,moveis,pessoas,ajuda,,,", string.Join(",", new[] {
            " :PICKALL ", ":recolher", ":floor", ":móveis", ":chooser", ":comandos", ":pickall agora", ":sussurrar Ana :pickall", ":gritar :pickall"
        }.Select(Janela.ComandoSala)));
        Igual("sugestões do chat", ":pickall,:pickall,:moveis,:dance,,,", string.Join(",", new[] {
            ":", ":PiC", ":móv", ":dan", ":pickall", "oi :pi", ":sussurrar Ana"
        }.Select(t => Janela.SugerirComandos(t).FirstOrDefault().Nome)));
        int Chute(string classe, int destino = 3, string piso = "000000000000000000000000000000")
        {
            var sala = new Sala(new Planta((0, 0), [piso], null), catalogo);
            var bola = new Movel { Classe = classe, X = 3 };
            sala.Moveis.Add(bola);
            var jogo = new Motor(null!, _ => throw new Exception()) { Sala = sala };
            var jogador = new Boneco("Lua", "", (2, 0));
            jogo.Chegar(jogador);
            int paradas = 0;
            jogo.BolaParou += _ => paradas++;
            jogo.Andar(jogador, destino, 0);
            for (int i = 0; i < 300; i++) jogo.Atualizar(.05);
            Igual("parada " + classe, "1", paradas.ToString());
            Igual("posição " + classe, "True", (sala.DeCima(bola.X, 0) == bola).ToString());
            return bola.X;
        }
        int futebol = Chute("fball_ball");
        Igual("alcance do disco", "True", (Chute("es_puck") > futebol && futebol > Chute("toy1*2", 4)).ToString());
        Igual("rebote", "True", (Chute("bw_bball", 3, "00000x000") < 5).ToString());
        // O agente anda até encostar em cada móvel antes de mexer nele, sem parar em cima.
        foreach (var p in publicas)
        {
            var motor = new Motor(null!, _ => Task.FromResult(Array.Empty<byte>())) { Sala = Sala.Montar(p, catalogo, plantas) };
            var b = new Boneco("Lua", "", motor.Sala.Porta); motor.Chegar(b); int chegou = 0;
            foreach (var m in motor.Sala.Moveis.Where(m => m.Lado is null))
            {
                var casas = motor.Sala.Casas(m).ToList(); int x = casas.Min(c => c.X), y = casas.Min(c => c.Y), l = casas.Max(c => c.X) - x + 1, f = casas.Max(c => c.Y) - y + 1;
                if (!motor.AndarAte(b, x, y, l, f)) continue;
                for (int i = 0; i < 2000 && (b.Caminho.Count > 0 || b.De is not null); i++) motor.Atualizar(.05);
                motor.Encarar(b, x, y, l, f); chegou++;
                Igual($"{p.Texto("id")} ir até {m.Classe} {x},{y}", "encostado", !casas.Contains(b.Casa) && casas.Any(c => Math.Max(Math.Abs(c.X - b.Casa.X), Math.Abs(c.Y - b.Casa.Y)) == 1) ? "encostado" : $"parou em {b.Casa}");
            }
            Igual($"{p.Texto("id")} chega aos móveis", "sim", chegou * 2 > motor.Sala.Moveis.Count ? "sim" : $"só {chegou} de {motor.Sala.Moveis.Count}");
            // A foto que o agente confere mostra o quarto e devolve os bonecos à cena.
            motor.Entrar(motor.Sala, b); motor.Mouse = (1, 1);
            var foto = motor.Foto().GetAwaiter().GetResult()!;
            Igual($"{p.Texto("id")} foto", "quarto pintado, boneco de volta", $"quarto {(foto.P.Count(c => c != 0xff000000) > foto.P.Length / 5 ? "pintado" : "vazio")}, boneco {(motor.Bonecos.Count == 1 && motor.Mouse is not null ? "de volta" : "sumiu")}");
        }
        Console.WriteLine(erros == 0 ? $"ok: {feitos} comparações iguais à versão web" : $"{erros} de {feitos} diferentes");
        return erros;
    }

    static int TestarAssinaturas()
    {
        int erros = 0, feitos = 0;
        void Igual<T>(string nome, T esperado, T obtido)
        {
            feitos++;
            if (!EqualityComparer<T>.Default.Equals(esperado, obtido))
            {
                erros++;
                Console.WriteLine($"FALHA [{nome}]: esperado '{esperado}', veio '{obtido}'");
            }
        }
        void Verdade(string nome, bool condicao)
        {
            feitos++;
            if (!condicao)
            {
                erros++;
                Console.WriteLine($"FALHA [{nome}]");
            }
        }

        {
            var sala = new Sala(new Planta((0, 0), ["000", "000"], null), new Catalogo(JsonSerializer.SerializeToElement(Array.Empty<int>())));
            var motor = new Motor(null!, _ => throw new Exception()) { Sala = sala };
            var lua = new Boneco("Lua", "", (0, 0));
            motor.Chegar(lua);
            motor.Chegar(new Boneco("Sol", "", (2, 0)));
            void Agir(string acao) => Janela.Agir(motor, lua, acao);
            lua.Sessao = "agente-local:lua";
            for (int i = 0; i < 120; i++) { motor.Atualizar(1.5); Janela.AnimarAgentes(motor); }
            {
                var ha = DateTime.Now;
                List<(string SalaId, string Fala, bool Passo, DateTime Em)> falas = [("s", "Saulo (como fez): velho", true, ha), ("s", "Isa (trabalhando): vou dividir", true, ha), ("s", "Saulo (trabalhando): achei a animação", true, ha), ("s", "Ana: oi", false, ha), ("x", "Saulo (trabalhando): outro quarto", true, ha)];
                Janela.ConcluirPassos(falas, "s", "Saulo", terminou: true);
                Igual("raciocinio.passa_adiante", "Isa (trabalhando): vou dividir|Saulo (como fez): achei a animação|Ana: oi|Saulo (trabalhando): outro quarto", string.Join("|", falas.Select(f => f.Fala)));
                Janela.ConcluirPassos(falas, "s", "Isa", terminou: false);
                Igual("raciocinio.parado_some", "Saulo (como fez): achei a animação|Ana: oi|Saulo (trabalhando): outro quarto", string.Join("|", falas.Select(f => f.Fala)));
            }
            var pastaDiario = Directory.CreateTempSubdirectory("Aurora-diario-");
            try
            {
                string raizD = pastaDiario.FullName; var memD = new MemoriaAgente(Path.Combine(raizD, ".agentes"));
                AgenteSala isaD = new() { Nome = "Isa", Apelido = "isa" }, sauloD = new() { Nome = "Saulo", Apelido = "saulo" };
                var comeco = DateTime.UtcNow.AddSeconds(-5);
                Verdade("diario.vazio", MemoriaAgente.PedirDiario(raizD, isaD, "Ana").Contains("ninguém escreveu ainda") && Directory.Exists(Path.Combine(raizD, "memoria")));
                File.WriteAllText(Path.Combine(raizD, "index.html"), "oi");
                memD.AnotarNoDiario(raizD, sauloD, "Isa", "cria a página", "Criei a página.", comeco, trabalhou: true);
                memD.AnotarNoDiario(raizD, isaD, "Ana", "faz um site", "Passei ao Saulo.", comeco, trabalhou: true);
                string LerD(string n) => File.ReadAllText(Path.Combine(raizD, "memoria", n));
                Verdade("diario.app_anota_se_esquecer", LerD("saulo.txt").Contains("Fiz: Criei a página.\nArquivos: index.html\n"));
                Verdade("diario.arquivo_e_de_quem_fez", LerD("isa.txt").Contains("Arquivos: nenhum"));
                File.AppendAllText(Path.Combine(raizD, "memoria", "saulo.txt"), "[29/12/2026 15:41] Pedido de isa: menu\nFiz: o menu\nFaltou: testar com @isaque\n");
                string minha = LerD("saulo.txt");
                memD.AnotarNoDiario(raizD, sauloD, "Isa", "menu", "Fiz o menu.", comeco, trabalhou: true);
                Igual("diario.nao_repete_a_do_agente", minha, LerD("saulo.txt"));
                Verdade("diario.colega_le_a_ultima", MemoriaAgente.PedirDiario(raizD, isaD, "Ana") is var visto && visto.Contains("- memoria/saulo.txt: [29/12/2026 15:41] Pedido de isa: menu Fiz: o menu Faltou: testar com isaque") && visto.Contains("no fim de memoria/isa.txt"));
                memD.AnotarNoDiario(raizD, new() { Nome = "Bia", Apelido = "bia" }, "Ana", "oi", "Oi!", DateTime.UtcNow.AddMinutes(1), trabalhou: false);
                Verdade("diario.conversa_nao_entra", !File.Exists(Path.Combine(raizD, "memoria", "bia.txt")));
            }
            finally { pastaDiario.Delete(true); }
            Igual("mencao.avisa_quem_pediu", "@Ana Acabou.|@Ana, acabou.|Acabou, @ana!|@Ana Mariana pediu.", string.Join("|", new[] { "Acabou.", "Ana, acabou.", "Acabou, @ana!", "Mariana pediu." }.Select(f => MemoriaAgente.Mencionar(f, "Ana"))));
            Verdade("visita.vem_ca", MemoriaAgente.ChamaParaPerto("@sol, Vem cá ver isso") && MemoriaAgente.ChamaParaPerto("@sol chega mais!") && !MemoriaAgente.ChamaParaPerto("@sol, o cartão não sobe, corrige?"));
            {
                var salao = new Motor(null!, _ => throw new Exception()) { Sala = new Sala(new Planta((0, 0), ["00000000", "00000000", "00000000"], null), new Catalogo(JsonSerializer.SerializeToElement(Array.Empty<int>()))) };
                Boneco vai = new("Isa", "", (0, 1)), fica = new("Saulo", "", (6, 1));
                salao.Chegar(vai); salao.Chegar(fica);
                bool achou = salao.AndarAte(vai, 6, 1, 1, 1);
                for (int i = 0; i < 100; i++) salao.Atualizar(.1);
                salao.Encarar(vai, 6, 1, 1, 1); salao.Encarar(fica, vai.Casa.X, vai.Casa.Y, 1, 1);
                Verdade("visita.ao_lado", achou && vai.Casa == (5, 1) && fica.Casa == (6, 1) && vai.Dir == Sala.Direcao(1, 0) && fica.Dir == Sala.Direcao(-1, 0));
            }
            Verdade("agente.ocioso", lua.Casa == (0, 0) && lua.Danca == 0 && lua.Estado is null && lua.Fala == 0);
            lua.AcaoPendente = "acenar";
            Janela.AnimarAgentes(motor);
            Verdade("agente.pedido_unico", lua.Aceno == 2 && lua.AcaoPendente is null);
            Igual("acao.balao", "Bora!", ExecutorAgente.ExtrairAcao("Bora!\r\n[ACAO dancar]\r\n", Agir));
            Verdade("acao.danca", lua.Danca is >= 1 and <= 4);
            var feitas = new List<string>();
            Igual("acao.no_meio", "Mandou um beijo! Viu?", ExecutorAgente.ExtrairAcao("Mandou um beijo! [ACAO acenar] Viu? [AÇÃO: dançar 2] [ACAO voar]", feitas.Add));
            Igual("acao.no_meio_feitas", "acenar,dancar 2", string.Join(",", feitas));

            // Cada CLI narra "Vou ver.", usa uma ferramenta e responde "Pronto.": o primeiro texto é passo, o último é a resposta.
            string Ler(string provedor, params string[] linhas)
            {
                var passos = new List<string>(); var l = new ExecutorAgente.Leitura(provedor, null, passos.Add);
                foreach (var linha in linhas) { using var doc = JsonDocument.Parse(linha); l.Ler(doc.RootElement); }
                return $"{string.Join("+", passos)}|{l.Resposta}|{l.Erro}";
            }
            foreach (var (provedor, linhas) in new Dictionary<string, string[]>
            {
                ["claude"] = ["""{"type":"assistant","message":{"content":[{"type":"text","text":"Vou ver."}]}}""", """{"type":"assistant","message":{"content":[{"type":"tool_use","name":"WebSearch"}]}}""", """{"type":"assistant","message":{"content":[{"type":"text","text":"Pronto."}]}}""", """{"type":"result","is_error":false,"result":"Pronto."}"""],
                ["codex"] = ["""{"type":"item.completed","item":{"type":"agent_message","text":"Vou ver."}}""", """{"type":"item.started","item":{"type":"web_search"}}""", """{"type":"item.completed","item":{"type":"agent_message","text":"Pronto."}}"""],
                ["antigravity"] = ["""{"event":"step_update","step_update":{"state":"ACTIVE","step_type":"agent_response","text_delta":"Vou "}}""", """{"event":"step_update","step_update":{"state":"DONE","step_type":"agent_response","text_delta":"ver."}}""", """{"event":"step_update","step_update":{"state":"DONE","step_type":"tool","tool_name":"run_command"}}""", """{"event":"step_update","step_update":{"state":"DONE","step_type":"agent_response","text_delta":"Pronto."}}""", """{"event":"result","result":{"status":"SUCCESS","response":"Pronto."}}"""],
                ["gemini"] = ["""{"type":"message","role":"user","content":"oi"}""", """{"type":"message","role":"assistant","content":"Vou ","delta":true}""", """{"type":"message","role":"assistant","content":"ver.","delta":true}""", """{"type":"tool_use","tool_name":"read"}""", """{"type":"message","role":"assistant","content":"Pronto.","delta":true}""", """{"type":"result","status":"success"}"""],
                ["cursor"] = ["""{"type":"assistant","message":{"content":[{"type":"text","text":"Vou ver."}]}}""", """{"type":"tool_call","subtype":"started","tool_call":{}}""", """{"type":"assistant","message":{"content":[{"type":"text","text":"Pronto."}]}}""", """{"type":"result","is_error":false,"result":"Vou ver.Pronto."}"""],
                ["opencode"] = ["""{"type":"text","part":{"text":"Vou ver."}}""", """{"type":"tool_use","part":{"tool":"bash"}}""", """{"type":"text","part":{"text":"Pronto."}}"""],
                ["kimi"] = ["""{"role":"assistant","content":"Vou ver.","tool_calls":[{"id":"1"}]}""", """{"role":"tool","content":"x"}""", """{"role":"assistant","content":[{"type":"think","think":"segredo"},{"type":"text","text":"Pronto."}]}"""],
                ["grok"] = ["""{"type":"thought","data":"segredo"}""", """{"type":"text","data":"Vou "}""", """{"type":"text","data":"ver."}""", """{"type":"tool_call","title":"Read"}""", """{"type":"text","data":"Pronto."}""", """{"type":"end"}"""],
                ["cline"] = ["""{"type":"agent_event","event":{"type":"content_end","contentType":"text","text":"Vou ver."}}""", """{"type":"agent_event","event":{"type":"content_end","contentType":"text","text":"Pronto."}}""", """{"type":"run_result","text":"Pronto."}"""],
            }) Igual($"passos.{provedor}", "Vou ver.|Pronto.|", Ler(provedor, linhas));
            var medida = new ExecutorAgente.Leitura("claude", null, null);
            foreach (var linha in new[] { """{"type":"assistant","message":{"content":[],"usage":{"input_tokens":2,"cache_creation_input_tokens":3,"cache_read_input_tokens":90,"output_tokens":5}}}""", """{"type":"assistant","parent_tool_use_id":"t1","message":{"content":[],"usage":{"input_tokens":9999}}}""" })
                { using var doc = JsonDocument.Parse(linha); medida.Ler(doc.RootElement); }
            Igual("conversa.claude", 100, medida.Tokens);
            var pastaCodex = Directory.CreateTempSubdirectory("Aurora-codex-");
            try
            {
                string dia = Directory.CreateDirectory(Path.Combine(pastaCodex.FullName, "sessions", "2026", "12", "29")).FullName;
                File.WriteAllText(Path.Combine(dia, "rollout-2026-12-29T10-00-00-01a2c2f3-d468.jsonl"), """{"type":"session_meta"}""" + "\n" + """{"type":"event_msg","payload":{"type":"token_count","info":{"total_token_usage":{"total_tokens":132769},"last_token_usage":{"total_tokens":30033},"model_context_window":258400}}}""" + "\n");
                Igual("conversa.codex", (30033, 258400), ExecutorAgente.MedirCodex(pastaCodex.FullName, "01a2c2f3-d468"));
                string Comando(string cli, string nivel) => string.Join(' ', ExecutorAgente.MontarComando(cli, "oi", null, "s1", false, nivel).Args);
                Verdade("raciocinio.cada_cli", Comando("claude", "high").Contains("--effort high --resume") && Comando("antigravity", "low").Contains("--effort low --conversation") &&
                    Comando("codex", "max").Contains("-c model_reasoning_effort=\"max\" resume s1 -"));
                Verdade("raciocinio.padrao_ou_invalido", !Comando("claude", "").Contains("--effort") && !Comando("claude", "x --bare").Contains("--effort") && !Comando("codex", "").Contains("reasoning"));
                Pessoa[] gente = [new("1", "Ana"), new("2", "Ana Paula")];
                string Fala(string digitado) { var (modo, quem, texto, prefixo) = Janela.LerFala(digitado, gente); return $"{modo}|{quem?.Id}|{texto}|{prefixo}"; }
                Igual("chat.comandos", "falar||oi|0;gritar||oi|8;sussurrar|2|oi|21;sussurrar||Zé oi|11",
                    string.Join(';', Fala("oi"), Fala(":gritar oi"), Fala(":sussurrar ana paula oi"), Fala(":sussurrar Zé oi")));
                Igual("conversa.codex_sem_registro", (0, 0), ExecutorAgente.MedirCodex(pastaCodex.FullName, "../../x"));

                var memConv = new MemoriaAgente(Path.Combine(pastaCodex.FullName, "agentes"));
                var longo = new AgenteSala { Nome = "Bia", Apelido = "bia", SalaId = "s1", Provedor = "claude", SessaoId = "abc" };
                memConv.SalvarAgente(longo);
                memConv.AnotarConversa(longo, 120_000, 0);
                Igual("conversa.cheia", 100, memConv.ListarTodos().Single().PorcentoConversa());
                Igual("conversa.janela_pequena", 60_000, MemoriaAgente.LimiteDaConversa(100_000));
                Verdade("conversa.parada", !MemoriaAgente.ConversaParada(longo, DateTimeOffset.Now) && MemoriaAgente.ConversaParada(longo, DateTimeOffset.Now.AddHours(5)) && !MemoriaAgente.ConversaParada(new AgenteSala(), DateTimeOffset.Now));
                Verdade("conversa.pede_resumo", memConv.MontarContextoPrompt(longo, "Ana", "oi", sessaoRetomada: true, resumir: true).Contains("[Conversa longa]") && !memConv.MontarContextoPrompt(longo, "Ana", "oi", sessaoRetomada: true).Contains("[Conversa longa]"));
                var (fala, resumo) = MemoriaAgente.TirarResumo("Pronto.\n[RESUMO]\nsite Fyw em index.html\n[/RESUMO]\n[ACAO acenar]");
                Igual("conversa.tira_resumo", "Pronto.\n\n[ACAO acenar]|site Fyw em index.html", $"{fala}|{resumo}");
                Igual("conversa.resumo_cortado", ("Oi.", "meio"), MemoriaAgente.TirarResumo("Oi. [RESUMO] meio"));
                memConv.NovaConversa(longo, resumo);
                Verdade("conversa.recomeca", longo.SessaoId is null && memConv.ListarTodos().Single() is { SessaoId: null, TokensConversa: 0 } && memConv.MontarContextoPrompt(longo, "Ana", "oi").Contains("site Fyw em index.html"));
                memConv.LimparSessao(longo.Id);
                Verdade("conversa.limpar_esquece", !memConv.MontarContextoPrompt(longo, "Ana", "oi").Contains("site Fyw"));
                memConv.ExcluirAgente(longo.Id); memConv.AnotarConversa(longo, 5, 0);
                Igual("conversa.excluido_nao_volta", 0, memConv.ListarTodos().Count());
            }
            finally { pastaCodex.Delete(true); }
            Igual("passos.falha", "||sem cota", Ler("codex", """{"type":"item.completed","item":{"type":"agent_message","text":"Vou ver."}}""", """{"type":"turn.failed","error":{"message":"sem cota"}}"""));
            Igual("passos.aviso_nao_derruba", "|Pronto.|reconectando", Ler("codex", """{"type":"error","message":"reconectando"}""", """{"type":"item.completed","item":{"type":"agent_message","text":"Pronto."}}"""));
            ExecutorAgente.ExtrairAcao("[ACAO ir 1 0]", Agir);
            motor.Atualizar(2);
            Verdade("acao.andar", lua.Casa == (1, 0) && lua.Danca == 0);
            Agir("ir 2 0");
            Verdade("acao.ocupado", lua.Caminho.Count == 0);
            var decisao = Janela.LerDecisao(JsonSerializer.SerializeToElement(new { acao = "dancar 3", fala = "@sol, vem?" }));
            Agir(decisao.Acao);
            Verdade("decisao.ia", lua.Danca == 3 && decisao.Fala == "@sol, vem?");
            Agir("esperar");
            Igual("decisao.esperar", 3, lua.Danca);
            foreach (var invalida in new[] { "ir -1 2", "dancar 9", "construir", ":parar" })
            {
                try { Janela.LerDecisao(JsonSerializer.SerializeToElement(new { acao = invalida })); Verdade("decisao.invalida", false); }
                catch (JsonException) { Verdade("decisao.rejeitada", true); }
            }
            ExecutorAgente.ExtrairAcao("[ACAO ir 999999999999 0]", _ => throw new Exception());
        }
        const long agora = 1_800_000_000_000L;
        const string home = @"C:\Users\Teste";
        const string appData = @"C:\Users\Teste\AppData\Roaming";
        const string localAppData = @"C:\Users\Teste\AppData\Local";
        const string claudeExe = @"C:\Users\Teste\.local\bin\claude.exe";
        const string claudeCmd = @"C:\Users\Teste\AppData\Roaming\npm\claude.cmd";
        const string codexVscodeVelho = @"C:\Users\Teste\.vscode\extensions\openai.chatgpt-1.0.0\bin\windows-x86_64\codex.exe";
        const string codexCursorNovo = @"C:\Users\Teste\.cursor\extensions\openai.chatgpt-2.0.0\bin\windows-x86_64\codex.exe";

        static string Base64Url(string texto) =>
            Convert.ToBase64String(Encoding.UTF8.GetBytes(texto)).TrimEnd('=').Replace('+', '-').Replace('/', '_');

        static string CriarJwt(string payloadJson) =>
            $"{Base64Url("{\"alg\":\"none\",\"typ\":\"JWT\"}")}.{Base64Url(payloadJson)}.assinatura";

        AmbienteAssinaturas Mock(
            Dictionary<string, string>? env = null,
            Dictionary<string, string>? arquivos = null,
            Dictionary<string, DateTime>? datas = null,
            List<EntradaCofre>? cofre = null,
            Func<string, string[], SaidaCli?>? rodarCli = null,
            Func<string, string?>? consultarHttp = null,
            Func<string, IReadOnlyDictionary<string, string>?, string?>? consultarHttpHeaders = null)
        {
            env ??= [];
            arquivos ??= [];
            datas ??= [];
            cofre ??= [];
            return new(
                k => env.TryGetValue(k, out var v) ? v : null,
                home,
                appData,
                localAppData,
                () => agora,
                p => arquivos.ContainsKey(p),
                p => arquivos.TryGetValue(p, out var t) ? t : null,
                raiz => arquivos.Keys
                    .Where(k => k.StartsWith(raiz.TrimEnd('\\') + "\\", StringComparison.OrdinalIgnoreCase))
                    .Select(k =>
                    {
                        string resto = k[(raiz.TrimEnd('\\').Length + 1)..];
                        int sep = resto.IndexOf('\\');
                        return sep > 0 ? raiz.TrimEnd('\\') + "\\" + resto[..sep] : "";
                    })
                    .Where(d => d.Length > 0)
                    .Distinct(StringComparer.OrdinalIgnoreCase)
                    .ToArray(),
                p => datas.TryGetValue(p, out var dt) ? dt : DateTime.MinValue,
                filtro =>
                {
                    if (filtro.StartsWith('*'))
                    {
                        string termo = filtro.Trim('*');
                        return cofre.Where(e => e.Alvo.Contains(termo, StringComparison.OrdinalIgnoreCase)).ToList();
                    }
                    string prefixo = filtro.TrimEnd('*');
                    return cofre.Where(e => e.Alvo.StartsWith(prefixo, StringComparison.OrdinalIgnoreCase)).ToList();
                },
                rodarCli ?? ((_, _) => null),
                consultarHttp ?? (_ => null),
                consultarHttpHeaders);
        }

        // 1) Claude via Windows Credential Manager (max_20x)
        {
            string credJson = """{"claudeAiOauth":{"accessToken":"sk-ant-oat01-segredo","refreshToken":"sk-ant-ort01-refresh","expiresAt":1900000000000,"subscriptionType":"max","rateLimitTier":"default_claude_max_20x"}}""";
            var amb = Mock(
                arquivos: new() { [claudeExe] = "" },
                cofre: [new("Claude Code-credentials", credJson)]);
            var r = Assinaturas.DetectarClaude(amb);
            Igual("claude.wcm.estado", EstadoAssinatura.Pronto, r.Estado);
            Igual("claude.wcm.plano", "Claude Max 20x", r.Plano);
            Igual("claude.wcm.origem", "Windows Credential Manager", r.Origem);
            Igual("claude.wcm.cli", claudeExe, r.CaminhoCli);
            Verdade("claude.wcm.sem_segredo", !JsonSerializer.Serialize(r).Contains("sk-ant-oat01-segredo") && !JsonSerializer.Serialize(r).Contains("sk-ant-ort01-refresh"));
        }

        // 2) Claude com CLAUDE_CONFIG_DIR customizado e sufixo hash SHA-256 de 8 chars
        {
            const string customDir = @"C:\Perfis\ClaudeTrabalho";
            string hash = Assinaturas.HashCurto(customDir);
            string credJson = """{"claudeAiOauth":{"accessToken":"sk-ant-oat01-hash","expiresAt":1900000000000,"subscriptionType":"pro"}}""";
            var amb = Mock(
                env: new() { ["CLAUDE_CONFIG_DIR"] = customDir },
                arquivos: new() { [claudeExe] = "" },
                cofre:
                [
                    new("Claude Code-credentials", """{"claudeAiOauth":{"accessToken":"sk-ant-oat01-padrao","expiresAt":1900000000000,"subscriptionType":"free"}}"""),
                    new($"Claude Code-credentials-{hash}", credJson),
                ]);
            var r = Assinaturas.DetectarClaude(amb);
            Igual("claude.hash.estado", EstadoAssinatura.Pronto, r.Estado);
            Igual("claude.hash.plano", "Claude Pro", r.Plano);
            Igual("claude.hash.origem", "Windows Credential Manager", r.Origem);
        }

        // 3) Claude via fallback .credentials.json quando Credential Manager está vazio
        {
            string arqCred = Path.Combine(home, ".claude", ".credentials.json");
            string credJson = """{"claudeAiOauth":{"accessToken":"sk-ant-oat01-arq","expiresAt":1900000000000,"subscriptionType":"team"}}""";
            var amb = Mock(arquivos: new() { [claudeExe] = "", [arqCred] = credJson });
            var r = Assinaturas.DetectarClaude(amb);
            Igual("claude.arquivo.estado", EstadoAssinatura.Pronto, r.Estado);
            Igual("claude.arquivo.plano", "Claude Team", r.Plano);
            Igual("claude.arquivo.origem", arqCred, r.Origem);
        }

        // 4) Claude via fallback `claude auth status`
        {
            var amb = Mock(
                arquivos: new() { [claudeExe] = "" },
                rodarCli: (exe, args) => args is ["auth", "status"]
                    ? new(0, """{"loggedIn":true,"authMethod":"claude.ai","email":"dev@exemplo.com"}""", "")
                    : null);
            var r = Assinaturas.DetectarClaude(amb);
            Igual("claude.cli.estado", EstadoAssinatura.Pronto, r.Estado);
            Igual("claude.cli.metodo", "claude.ai", r.Metodo);
            Igual("claude.cli.conta", "dev@exemplo.com", r.Conta);
            Igual("claude.cli.origem", "claude auth status", r.Origem);
        }

        // 5) Claude com ANTHROPIC_API_KEY, expirado sem refreshToken e expirado com refreshToken
        {
            var ambKey = Mock(env: new() { ["ANTHROPIC_API_KEY"] = "sk-ant-api03-chave" }, arquivos: new() { [claudeExe] = "" });
            var rKey = Assinaturas.DetectarClaude(ambKey);
            Igual("claude.apikey.estado", EstadoAssinatura.Pronto, rKey.Estado);
            Igual("claude.apikey.plano", "Chave de API", rKey.Plano);
            Verdade("claude.apikey.sem_segredo", !JsonSerializer.Serialize(rKey).Contains("sk-ant-api03-chave"));

            string arqCred = Path.Combine(home, ".claude", ".credentials.json");
            var ambExp = Mock(arquivos: new()
            {
                [claudeExe] = "",
                [arqCred] = """{"claudeAiOauth":{"accessToken":"sk-ant-oat01-exp","expiresAt":1700000000000,"subscriptionType":"pro"}}""",
            });
            var rExp = Assinaturas.DetectarClaude(ambExp);
            Igual("claude.exp.estado", EstadoAssinatura.SemLogin, rExp.Estado);
            Verdade("claude.exp.flag", rExp.Expirado);

            var ambRef = Mock(arquivos: new()
            {
                [claudeExe] = "",
                [arqCred] = """{"claudeAiOauth":{"accessToken":"sk-ant-oat01-exp","refreshToken":"sk-ant-ort01-ok","expiresAt":1700000000000,"subscriptionType":"pro"}}""",
            });
            var rRef = Assinaturas.DetectarClaude(ambRef);
            Igual("claude.refresh.estado", EstadoAssinatura.Pronto, rRef.Estado);
            Igual("claude.refresh.expirado", false, rRef.Expirado);
        }

        // 6) Codex via ~/.codex/auth.json com JWT id_token (chatgpt_plan_type: plus)
        {
            string idJwt = CriarJwt("""{"email":"user@openai.com","https://api.openai.com/auth":{"chatgpt_plan_type":"plus"}}""");
            string accessJwt = CriarJwt("""{"exp":1900000000}""");
            string authJson = JsonSerializer.Serialize(new { auth_mode = "chatgpt", tokens = new { access_token = accessJwt, refresh_token = "rrt_segredo", id_token = idJwt } });
            string arqAuth = Path.Combine(home, ".codex", "auth.json");
            var amb = Mock(
                arquivos: new() { [codexCursorNovo] = "", [arqAuth] = authJson },
                datas: new() { [@"C:\Users\Teste\.cursor\extensions\openai.chatgpt-2.0.0"] = new DateTime(2026, 12, 1) });
            var r = Assinaturas.DetectarCodex(amb);
            Igual("codex.authjson.estado", EstadoAssinatura.Pronto, r.Estado);
            Igual("codex.authjson.plano", "ChatGPT Plus", r.Plano);
            Igual("codex.authjson.conta", "user@openai.com", r.Conta);
            Igual("codex.authjson.cli", codexCursorNovo, r.CaminhoCli);
            Verdade("codex.authjson.sem_segredo", !JsonSerializer.Serialize(r).Contains("rrt_segredo") && !JsonSerializer.Serialize(r).Contains(idJwt));
        }

        // 7) Codex via Windows Credential Manager com config.toml cli_auth_credentials_store = "keyring"
        {
            string idJwt = CriarJwt("""{"https://api.openai.com/auth":{"chatgpt_plan_type":"pro"}}""");
            string codexCofre = JsonSerializer.Serialize(new { auth_mode = "chatgpt", tokens = new { id_token = idJwt, refresh_token = "rrt_cofre" } });
            string configToml = Path.Combine(home, ".codex", "config.toml");
            var amb = Mock(
                arquivos: new()
                {
                    [codexVscodeVelho] = "",
                    [configToml] = "cli_auth_credentials_store = \"keyring\"\n",
                },
                cofre: [new("Codex Auth", codexCofre)]);
            var r = Assinaturas.DetectarCodex(amb);
            Igual("codex.keyring.estado", EstadoAssinatura.Pronto, r.Estado);
            Igual("codex.keyring.plano", "ChatGPT Pro", r.Plano);
            Igual("codex.keyring.origem", "Windows Credential Manager", r.Origem);
        }

        // 8) Codex via CODEX_HOME, OPENAI_API_KEY e fallback `codex login status`
        {
            const string customCodex = @"C:\Perfis\CodexCustom";
            string idJwt = CriarJwt("""{"https://api.openai.com/auth":{"chatgpt_plan_type":"team"}}""");
            string arqCustom = Path.Combine(customCodex, "auth.json");
            var ambHome = Mock(
                env: new() { ["CODEX_HOME"] = customCodex },
                arquivos: new()
                {
                    [codexVscodeVelho] = "",
                    [arqCustom] = JsonSerializer.Serialize(new { auth_mode = "chatgpt", tokens = new { id_token = idJwt, refresh_token = "rrt_team" } }),
                });
            var rHome = Assinaturas.DetectarCodex(ambHome);
            Igual("codex.home.estado", EstadoAssinatura.Pronto, rHome.Estado);
            Igual("codex.home.plano", "ChatGPT Team", rHome.Plano);

            var ambKey = Mock(env: new() { ["OPENAI_API_KEY"] = "sk-proj-segredo" }, arquivos: new() { [codexVscodeVelho] = "" });
            var rKey = Assinaturas.DetectarCodex(ambKey);
            Igual("codex.apikey.estado", EstadoAssinatura.Pronto, rKey.Estado);
            Igual("codex.apikey.plano", "Chave de API", rKey.Plano);
            Verdade("codex.apikey.sem_segredo", !JsonSerializer.Serialize(rKey).Contains("sk-proj-segredo"));

            var ambCli = Mock(
                arquivos: new() { [codexVscodeVelho] = "" },
                rodarCli: (exe, args) => args is ["login", "status"] ? new(0, "Logged in using ChatGPT", "") : null);
            var rCli = Assinaturas.DetectarCodex(ambCli);
            Igual("codex.cli.estado", EstadoAssinatura.Pronto, rCli.Estado);
            Igual("codex.cli.origem", "codex login status", rCli.Origem);
        }

        // 9) Descoberta de .cmd no npm e extensão mais recente entre VS Code e Cursor
        {
            var ambNpm = Mock(
                arquivos: new()
                {
                    [claudeCmd] = "",
                    [codexVscodeVelho] = "",
                    [codexCursorNovo] = "",
                },
                datas: new()
                {
                    [@"C:\Users\Teste\.vscode\extensions\openai.chatgpt-1.0.0"] = new DateTime(2026, 1, 1),
                    [@"C:\Users\Teste\.cursor\extensions\openai.chatgpt-2.0.0"] = new DateTime(2026, 12, 1),
                });
            var todas = Assinaturas.DetectarTodas(ambNpm);
            Igual("descoberta.claude_cmd", claudeCmd, todas[0].CaminhoCli);
            Igual("descoberta.codex_mais_recente", codexCursorNovo, todas[1].CaminhoCli);
            Igual("descoberta.claude_semlogin", EstadoAssinatura.SemLogin, todas[0].Estado);
            Igual("descoberta.codex_semlogin", EstadoAssinatura.SemLogin, todas[1].Estado);
            var pastas = Assinaturas.PastasClis(ambNpm);
            Verdade("descoberta.pastas_cli_so_exe", pastas.Count == 1 && pastas[0] == Path.GetDirectoryName(codexCursorNovo));
        }

        // 10) NaoInstalado e decodificação UTF-16LE / UTF-8 do Credential Manager
        {
            var ambVazio = Mock();
            var todas = Assinaturas.DetectarTodas(ambVazio);
            Igual("vazio.claude", EstadoAssinatura.NaoInstalado, todas[0].Estado);
            Igual("vazio.codex", EstadoAssinatura.NaoInstalado, todas[1].Estado);
            Igual("blob.utf8", "{\"ok\":1}", Assinaturas.DecodificarBlobCredencial(Encoding.UTF8.GetBytes("{\"ok\":1}\0")));
            Igual("blob.utf16", "{\"ok\":2}", Assinaturas.DecodificarBlobCredencial(Encoding.Unicode.GetBytes("{\"ok\":2}")));
        }

        // 11) Codex no formato real do crate Rust keyring ("{user}.Codex Auth")
        {
            string idJwt = CriarJwt("""{"https://api.openai.com/auth":{"chatgpt_plan_type":"pro"}}""");
            string codexCofre = JsonSerializer.Serialize(new { auth_mode = "chatgpt", tokens = new { id_token = idJwt, refresh_token = "rrt_keyring_user" } });
            var amb = Mock(
                arquivos: new() { [codexVscodeVelho] = "" },
                cofre: [new("cli|ab12cd34.Codex Auth", codexCofre)]);
            var r = Assinaturas.DetectarCodex(amb);
            Igual("codex.keyring_user.estado", EstadoAssinatura.Pronto, r.Estado);
            Igual("codex.keyring_user.plano", "ChatGPT Pro", r.Plano);
            Igual("codex.keyring_user.origem", "Windows Credential Manager", r.Origem);
        }

        // 12) Credencial/env presente SEM CLI instalada não marca Pronto
        {
            string idJwt = CriarJwt("""{"https://api.openai.com/auth":{"chatgpt_plan_type":"plus"}}""");
            var amb = Mock(
                env: new() { ["ANTHROPIC_API_KEY"] = "sk-ant-sem-cli" },
                cofre:
                [
                    new("cli|99887766.Codex Auth", JsonSerializer.Serialize(new { auth_mode = "chatgpt", tokens = new { id_token = idJwt, refresh_token = "rrt_sem_cli" } })),
                ]);
            var rClaude = Assinaturas.DetectarClaude(amb);
            var rCodex = Assinaturas.DetectarCodex(amb);
            Igual("semcli.claude.estado", EstadoAssinatura.NaoInstalado, rClaude.Estado);
            Igual("semcli.claude.plano", "Chave de API", rClaude.Plano);
            Igual("semcli.codex.estado", EstadoAssinatura.NaoInstalado, rCodex.Estado);
            Igual("semcli.codex.plano", "ChatGPT Plus", rCodex.Plano);
        }

        // 13) Antigravity (status CLI, ADC, Credential Manager e NaoInstalado)
        {
            string agyExe = Path.Combine(localAppData, "agy", "bin", "agy.exe");
            var ambStatus = Mock(
                arquivos: new() { [agyExe] = "" },
                rodarCli: (exe, args) => args is ["login", "--status"] ? new(0, "Signed in as user@google.com", "") : null);
            var rStatus = Assinaturas.DetectarAntigravity(ambStatus);
            Igual("agy.status.estado", EstadoAssinatura.Pronto, rStatus.Estado);
            Igual("agy.status.conta", "user@google.com", rStatus.Conta);
            Igual("agy.status.cli", agyExe, rStatus.CaminhoCli);

            var ambAdc = Mock(env: new() { ["AGY_ADC_AUTH"] = "true" }, arquivos: new() { [agyExe] = "" });
            Igual("agy.adc.estado", EstadoAssinatura.Pronto, Assinaturas.DetectarAntigravity(ambAdc).Estado);
            Igual("agy.adc.plano", "Google Cloud ADC", Assinaturas.DetectarAntigravity(ambAdc).Plano);

            var ambCofre = Mock(arquivos: new() { [agyExe] = "" }, cofre: [new("Google Antigravity Auth", "{\"ok\":true}")]);
            Igual("agy.cofre.estado", EstadoAssinatura.Pronto, Assinaturas.DetectarAntigravity(ambCofre).Estado);
            Igual("agy.cofre.origem", "Windows Credential Manager", Assinaturas.DetectarAntigravity(ambCofre).Origem);

            Igual("agy.ausente.estado", EstadoAssinatura.NaoInstalado, Assinaturas.DetectarAntigravity(Mock()).Estado);
        }

        // 14) Gemini CLI, Grok CLI e Cursor CLI
        {
            string geminiCmd = Path.Combine(appData, "npm", "gemini.cmd");
            string oauthGem = Path.Combine(home, ".gemini", "oauth_creds.json");
            string accGem = Path.Combine(home, ".gemini", "google_accounts.json");
            var ambGem = Mock(arquivos: new()
            {
                [geminiCmd] = "",
                [oauthGem] = """{"access_token":"ya29-segredo","refresh_token":"1//ref","expiry_date":1900000000000}""",
                [accGem] = """{"active":"gem@google.com"}""",
            });
            var rGem = Assinaturas.DetectarGemini(ambGem);
            Igual("gemini.estado", EstadoAssinatura.Pronto, rGem.Estado);
            Igual("gemini.conta", "gem@google.com", rGem.Conta);

            string grokExe = Path.Combine(home, ".local", "bin", "grok.exe");
            var ambGrokEnv = Mock(env: new() { ["XAI_API_KEY"] = "xai-segredo" }, arquivos: new() { [grokExe] = "" });
            Igual("grok.env.estado", EstadoAssinatura.Pronto, Assinaturas.DetectarGrok(ambGrokEnv).Estado);
            var ambGrokArq = Mock(arquivos: new()
            {
                [grokExe] = "",
                [Path.Combine(home, ".grok", "auth.json")] = """{"accessToken":"grok-token-secreto"}""",
            });
            Igual("grok.arq.estado", EstadoAssinatura.Pronto, Assinaturas.DetectarGrok(ambGrokArq).Estado);

            string cursorExe = Path.Combine(home, ".local", "bin", "cursor-agent.exe");
            var ambCurKey = Mock(env: new() { ["CURSOR_API_KEY"] = "cur-segredo" }, arquivos: new() { [cursorExe] = "" });
            Igual("cursor.key.estado", EstadoAssinatura.Pronto, Assinaturas.DetectarCursor(ambCurKey).Estado);
            var ambCurCli = Mock(
                arquivos: new() { [cursorExe] = "" },
                rodarCli: (exe, args) => args is ["status"] ? new(0, "Logged in as dev@cursor.sh", "") : null);
            var rCur = Assinaturas.DetectarCursor(ambCurCli);
            Igual("cursor.cli.estado", EstadoAssinatura.Pronto, rCur.Estado);
            Igual("cursor.cli.conta", "dev@cursor.sh", rCur.Conta);
        }

        // 15) OpenCode, Cline CLI e Kimi Code
        {
            string openCodeExe = Path.Combine(home, ".opencode", "bin", "opencode.exe");
            string ocAuth = Path.Combine(home, ".local", "share", "opencode", "auth.json");
            var ambOc = Mock(arquivos: new()
            {
                [openCodeExe] = "",
                [ocAuth] = """{"anthropic":{"key":"sk-ant-oc-segredo"},"openai":{"key":"sk-oai-oc-segredo"}}""",
            });
            var rOc = Assinaturas.DetectarOpenCode(ambOc);
            Igual("opencode.estado", EstadoAssinatura.Pronto, rOc.Estado);
            Igual("opencode.plano", "2 provedores", rOc.Plano);
            Verdade("opencode.sem_segredo", !JsonSerializer.Serialize(rOc).Contains("sk-ant-oc-segredo") && !JsonSerializer.Serialize(rOc).Contains("sk-oai-oc-segredo"));

            string clineCmd = Path.Combine(appData, "npm", "cline.cmd");
            var ambCline = Mock(env: new() { ["CLINE_API_KEY"] = "cline-segredo" }, arquivos: new() { [clineCmd] = "" });
            Igual("cline.estado", EstadoAssinatura.Pronto, Assinaturas.DetectarCline(ambCline).Estado);

            string kimiExe = Path.Combine(home, ".local", "bin", "kimi.exe");
            var ambKimi = Mock(arquivos: new()
            {
                [kimiExe] = "",
                [Path.Combine(home, ".kimi", "kimi.json")] = """{"token":"kimi-token-secreto"}""",
            });
            Igual("kimi.estado", EstadoAssinatura.Pronto, Assinaturas.DetectarKimi(ambKimi).Estado);
        }

        // 16) Ollama e LM Studio (HTTP local ativo vs parado) + ordem dos 11 provedores
        {
            string ollamaExe = Path.Combine(localAppData, "Programs", "Ollama", "ollama.exe");
            string lmsExe = Path.Combine(home, ".lmstudio", "bin", "lms.exe");

            var ambAtivos = Mock(
                arquivos: new() { [ollamaExe] = "", [lmsExe] = "" },
                consultarHttp: url => url switch
                {
                    "http://127.0.0.1:11434/api/tags" => """{"models":[{"name":"llama3.2"},{"name":"qwen2.5-coder"}]}""",
                    "http://127.0.0.1:1234/v1/models" => """{"data":[{"id":"deepseek-r1-distill"}]}""",
                    _ => null,
                });
            var rOl = Assinaturas.DetectarOllama(ambAtivos);
            Igual("ollama.ativo.estado", EstadoAssinatura.Pronto, rOl.Estado);
            Igual("ollama.ativo.modelos", 2, rOl.ModelosSugeridos.Count);
            var rLm = Assinaturas.DetectarLmStudio(ambAtivos);
            Igual("lmstudio.ativo.estado", EstadoAssinatura.Pronto, rLm.Estado);
            Igual("lmstudio.ativo.modelo0", "deepseek-r1-distill", rLm.ModelosSugeridos[0]);

            var ambParados = Mock(arquivos: new() { [ollamaExe] = "", [lmsExe] = "" });
            Igual("ollama.parado.estado", EstadoAssinatura.SemLogin, Assinaturas.DetectarOllama(ambParados).Estado);
            Igual("lmstudio.parado.estado", EstadoAssinatura.SemLogin, Assinaturas.DetectarLmStudio(ambParados).Estado);

            var todas = Assinaturas.DetectarTodas(ambAtivos);
            Igual("total.provedores", 11, todas.Count);
            Igual("ordenacao.prontos_primeiro", EstadoAssinatura.Pronto, todas[0].Estado);
            Igual("ordenacao.segundo_pronto", EstadoAssinatura.Pronto, todas[1].Estado);
        }

        // 17) Zero vazamento de segredos em DetectarTodas com todos os envs preenchidos
        {
            string[] segredos =
            [
                "sk-ant-api03-vaza", "sk-proj-vaza", "xai-vaza", "ya29-vaza", "cur-vaza", "cline-vaza", "kimi-vaza",
            ];
            var ambAll = Mock(
                env: new()
                {
                    ["ANTHROPIC_API_KEY"] = segredos[0],
                    ["OPENAI_API_KEY"] = segredos[1],
                    ["XAI_API_KEY"] = segredos[2],
                    ["GEMINI_API_KEY"] = segredos[3],
                    ["CURSOR_API_KEY"] = segredos[4],
                    ["CLINE_API_KEY"] = segredos[5],
                    ["KIMI_API_KEY"] = segredos[6],
                },
                arquivos: new()
                {
                    [claudeExe] = "",
                    [codexVscodeVelho] = "",
                    [Path.Combine(localAppData, "agy", "bin", "agy.exe")] = "",
                });
            string serial = JsonSerializer.Serialize(Assinaturas.DetectarTodas(ambAll));
            Verdade("zero_vazamento_geral", segredos.All(s => !serial.Contains(s)));
        }

        // 18) Sistema de Agentes vinculados à sala & Memória persistente estilo OpenBot
        {
            string pastaTmp = Path.Combine(Path.GetTempPath(), $"hotel-aurora-mem-{Guid.NewGuid():N}");
            try
            {
                var mem = new MemoriaAgente(pastaTmp);
                var agA = new AgenteSala
                {
                    Nome = "Arquiteto",
                    Apelido = mem.GerarApelidoUnico("sala-a", "Arquiteto"),
                    SalaId = "sala-a",
                    SalaNome = "Quarto Principal",
                    Provedor = "antigravity",
                    Modelo = "gemini-4-neon",
                };
                var agB = new AgenteSala
                {
                    Nome = "Revisora",
                    Apelido = mem.GerarApelidoUnico("sala-b", "Revisora"),
                    SalaId = "sala-b",
                    SalaNome = "Biblioteca",
                    Provedor = "claude",
                    Modelo = "claude-sonnet-4-6",
                };
                mem.SalvarAgente(agA, soul: "Você fala de forma objetiva e amigável.", instrucoes: "Sempre responda em tópicos curtos.");
                mem.SalvarAgente(agB);

                var colega = new AgenteSala { SalaId = agA.SalaId, SessaoId = "antiga" };
                string vinculo = mem.CaminhoVinculo("Ana", agA.SalaId);
                Directory.CreateDirectory(Path.GetDirectoryName(vinculo)!);
                string site = Directory.CreateDirectory(Path.Combine(pastaTmp, "Meu Site")).FullName;
                File.WriteAllText(vinculo, site);
                File.WriteAllText(Path.Combine(mem.PastaDoPedido(agA, "Ana"), "index.html"), "teste");
                Igual("pasta.colega", "teste", File.ReadAllText(Path.Combine(mem.PastaDoPedido(colega, "Ana"), "index.html")));
                Verdade("pasta.sessao_antiga", colega.SessaoId is null);
                Igual("pasta.outra_sala", mem.PastaTrabalho(agB.Id), mem.PastaDoPedido(agB, "Ana"));
                colega.SessaoId = "compartilhada";
                File.WriteAllText(vinculo, Path.Combine(site, "ausente"));
                try { mem.PastaDoPedido(colega, "Ana"); Verdade("pasta.ausente", false); }
                catch (DirectoryNotFoundException) { Verdade("pasta.ausente", true); }
                File.Delete(vinculo);
                Igual("pasta.desvinculada", mem.PastaTrabalho(colega.Id), mem.PastaDoPedido(colega, "Ana"));
                Verdade("pasta.desvinculada_sessao", colega.SessaoId is null);

                Igual("agentes.isolamento_a", 1, mem.ListarDaSala("sala-a").Count);
                Igual("agentes.isolamento_b", 1, mem.ListarDaSala("sala-b").Count);
                Igual("agentes.apelido_unico", "arquiteto2", mem.GerarApelidoUnico("sala-a", "Arquiteto"));
                Igual("agentes.buscar_sala", agA.Id, mem.BuscarNaSala("sala-a", "Arquiteto")?.Id);

                Verdade("memoria.add_novo", mem.AdicionarMemoriaLonga(agA.Id, "Usuário prefere café sem açúcar"));
                Verdade("memoria.add_dedup", !mem.AdicionarMemoriaLonga(agA.Id, "usuario prefere cafe sem acucar"));

                var (respLimpa, fatos) = MemoriaAgente.ExtrairMemoriasDaResposta("Combinado!\n[MEMORIA: O projeto usa .NET 10]\nAté mais.");
                Verdade("memoria.extrai_limpa", !respLimpa.Contains("[MEMORIA:") && respLimpa.Contains("Combinado!"));
                Igual("memoria.extrai_qtd", 1, fatos.Count);
                Igual("memoria.extrai_fato", "O projeto usa .NET 10", fatos[0]);
                foreach (var f in fatos) mem.AdicionarMemoriaLonga(agA.Id, f);

                var diaAntigo = new DateTime(2026, 11, 10, 14, 30, 0);
                var diaHoje = new DateTime(2026, 12, 29, 11, 0, 0);
                mem.RegistrarInteracaoDiaria(agA.Id, "Ana", "Qual o código do cofre?", "O código combinado é 4291.", diaAntigo);
                mem.RegistrarInteracaoDiaria(agA.Id, "Ana", "Como está o clima?", "Hoje está ensolarado.", diaHoje);

                var stats = mem.ObterEstatisticas(agA.Id);
                Igual("memoria.stats_fatos", 2, stats.FatosLongoPrazo);
                Igual("memoria.stats_dias", 2, stats.DiasHistorico);

                var busca = mem.BuscarMemorias(agA.Id, "código do cofre", limite: 3);
                Verdade("memoria.bm25_encontrou", busca.Count > 0 && busca[0].Texto.Contains("4291"));

                string promptNovo = mem.MontarContextoPrompt(agA, "Ana", "me lembra o cofre", sessaoRetomada: false, agora: diaHoje);
                Verdade("prompt.novo.soul", promptNovo.Contains("SOUL.md") && promptNovo.Contains("objetiva e amigável"));
                Verdade("prompt.novo.instr", promptNovo.Contains("INSTRUCTIONS.md") && promptNovo.Contains("tópicos curtos"));
                Verdade("prompt.novo.mem", promptNovo.Contains("MEMORY.md") && promptNovo.Contains("café sem açúcar"));
                Verdade("prompt.novo.bm25", promptNovo.Contains("4291"));

                string promptRetomado = mem.MontarContextoPrompt(agA, "Ana", "me lembra o cofre", sessaoRetomada: true, agora: diaHoje);
                Verdade("prompt.retomado.compacto", !promptRetomado.Contains("[Identidade]") && !promptRetomado.Contains("[Histórico recente]") && promptRetomado.Contains("[SOUL.md") && promptRetomado.Contains("4291"));

                string promptQuarto = mem.MontarContextoPrompt(agA, "Ana", "faz uma sala", sessaoRetomada: true, quarto: "MAPA-DO-QUARTO");
                Verdade("prompt.quarto", promptQuarto.Contains("MAPA-DO-QUARTO") && promptQuarto.EndsWith("faz uma sala"));
                var leve = new AgenteSala { Id = agA.Id, Provedor = "codex", Raciocinio = "low" };
                string curto = mem.MontarContextoPrompt(leve, "Ana", "me lembra o cofre", agora: diaHoje);
                Verdade("prompt.baixo", curto.Contains("[Neste turno]") && curto.Contains("4291") && curto.Contains("café sem açúcar") && curto.EndsWith("me lembra o cofre"));
                leve.Raciocinio = "";
                Verdade("prompt.compacto_menor", curto.Length < mem.MontarContextoPrompt(leve, "Ana", "me lembra o cofre", agora: diaHoje).Length);
                string pauta = mem.MontarContextoPrompt(leve, "Ana", "[Reunião] Kanban");
                Verdade("prompt.reuniao_sem_execucao", pauta.Contains("Apenas discuta") && !pauta.Contains("[NAVEGADOR:"));
                leve.Provedor = "ollama";
                string local = mem.MontarContextoPrompt(leve, "Ana", "teste o site");
                Verdade("prompt.local", local.Contains("[Neste turno]") && !local.Contains("busque na web") && !local.Contains("[NAVEGADOR:"));

                // Construção: executa enquanto houver bloco e devolve só a última fala.
                static JsonElement Json(object o) => JsonSerializer.SerializeToElement(o);
                foreach (bool sessao in new[] { true, false })
                {
                    var pedidos = new List<string>(); int blocos = 0;
                    string fim = ExecutorAgente.ConstruirAsync("INICIO",
                        p => { pedidos.Add(p); return Task.FromResult(pedidos.Count < 3 ? $"[QUARTO][{pedidos.Count}][/QUARTO]" : "Pronto."); },
                        _ => Task.FromResult(Json(new { fala = "", retorno = $"RESULTADO{++blocos}" })), () => sessao).GetAwaiter().GetResult();
                    Igual($"construir.fim_{sessao}", "Pronto.", fim); Igual($"construir.blocos_{sessao}", 2, blocos);
                    Igual($"construir.conversa_{sessao}", !sessao, pedidos[2].Contains("INICIO") && pedidos[2].Contains("RESULTADO1") && pedidos[2].Contains("RESULTADO2"));
                    pedidos.Clear();
                    ExecutorAgente.ColaborarAsync("Mapa antigo",
                        p => { pedidos.Add(p); return Task.FromResult(pedidos.Count == 1 ? "@carla coloque o banco" : "Conferido"); },
                        fala => Task.FromResult<string?>(fala.Contains("@carla") ? "Carla terminou" : null),
                        () => sessao, construir: _ => Task.FromResult(Json(new { contexto = "Banco em 7,5" }))).GetAwaiter().GetResult();
                    Verdade($"colaborar.mapa_atual_{sessao}", pedidos.Count == 2 && pedidos[1].Contains("Banco em 7,5"));
                }
                Igual("construir.balao", "Vou lá.", ExecutorAgente.SemBloco("Vou lá.\n```json\n[QUARTO]\n[{}]\n[/QUARTO]\n```"));
                // Prometeu e não mandou o bloco: é cobrado uma vez só. Pergunta e conversa comum não são.
                Igual("construir.promessa", "True,True,False,False,False", string.Join(",", new[] { "Entendi. Vou configurar o teleporte para eles.", "Beleza, vou já colocar!", "Vou colocar dois sofás, pode ser?", "Coloquei o sofá.", "Vou bem, e você" }.Select(ExecutorAgente.Prometeu)));
                {
                    var pedidos = new List<string>(); string[] falas = ["Vou configurar.", "[QUARTO][1][/QUARTO]", "Vou testar depois."];
                    string fim = ExecutorAgente.ConstruirAsync("INICIO", p => { pedidos.Add(p); return Task.FromResult(falas[pedidos.Count - 1]); }, _ => Task.FromResult(Json(new { fala = "", retorno = "r" })), () => true).GetAwaiter().GetResult();
                    Verdade("construir.cobranca", pedidos.Count == 3 && pedidos[1].StartsWith("[Hotel]") && fim == "Vou testar depois.");
                }
                int voltas = 0;
                string parou = ExecutorAgente.ConstruirAsync("x", _ => { voltas++; return Task.FromResult("[QUARTO][][/QUARTO]"); }, _ => Task.FromResult(Json(new { fala = "", retorno = "r" })), () => true).GetAwaiter().GetResult();
                Verdade("construir.limite", voltas == ExecutorAgente.MaxRodadas && parou.Contains("continuar"));

                // Memória que se adapta: cria, corrige e esquece pelas linhas que o agente viu.
                string hoje = DateTime.Now.ToString("dd/MM/yyyy");
                mem.SalvarArquivo(agA.Id, "MEMORY.md", "# Notas\n- Gosta de café (01/01/2026)\n- Prefere respostas longas\n- Mora em Recife\n");
                var vistas = mem.LinhasMemoria(agA.Id);
                mem.AplicarMarcas(agA.Id, vistas, "Feito!\n[ESQUECER 1]\n[CORRIGIR 2: Prefere respostas curtas, pediu duas vezes]\n[MEMORIA: Gosta de azul]\n[MEMORIA: mora em recife]\n[CORRIGIR 9: nada]\n[ESQUECER 0]");
                Igual("memoria.marcas", $"# Notas|- Prefere respostas curtas, pediu duas vezes ({hoje})|- Mora em Recife|- Gosta de azul ({hoje})|", mem.LerArquivo(agA.Id, "MEMORY.md").Replace('\n', '|'));
                Igual("memoria.marcas_somem_da_fala", "Feito!", MemoriaAgente.ExtrairMemoriasDaResposta("Feito!\n[ESQUECER 1]\n[CORRIGIR 2: x y z]").RespostaLimpa);
                Verdade("memoria.numerada", mem.MontarContextoPrompt(agA, "Ana", "oi", sessaoRetomada: true).Contains("\n2. Mora em Recife"));

                string antes = mem.LerArquivo(agA.Id, "MEMORY.md"), novaMemoria = $"[MEMORIA NOVA]\n- Ana mora em Recife e gosta de azul ({hoje})\n[/MEMORIA NOVA]";
                Verdade("memoria.organizar_historico", mem.MontarPedidoOrganizar(agA, 1) is string org && org.Contains("ensolarado") && !org.Contains("4291"));
                Verdade("memoria.organizar_cortada", !mem.TrocarMemoria(agA.Id, antes, "[MEMORIA NOVA]\n- Ana mora"));
                Verdade("memoria.organizar_mudou_no_meio", !mem.TrocarMemoria(agA.Id, antes + "- outra\n", novaMemoria));
                Verdade("memoria.organizar_vazia", !mem.TrocarMemoria(agA.Id, antes, "[MEMORIA NOVA]\n[/MEMORIA NOVA]") && mem.LerArquivo(agA.Id, "MEMORY.md") == antes);
                Verdade("memoria.organizar_troca", mem.TrocarMemoria(agA.Id, antes, novaMemoria) && mem.LinhasMemoria(agA.Id).Count == 1 && mem.LerArquivo(agA.Id, "MEMORY.anterior.md") == antes);
                Igual("memoria.contador", 1, mem.SomarPedidos(agA.Id, 3) + mem.SomarPedidos(agA.Id, -5) - 2);

                mem.AplicarMarcas(agA.Id, mem.LinhasMemoria(agA.Id), "[MEMORIA: Aprendizado sobre títulos do site: usar azul]");
                mem.AplicarMarcas(agA.Id, mem.LinhasMemoria(agA.Id), "[MEMORIA: Aprendizado sobre títulos do site: usar verde]");
                mem.AplicarMarcas(agA.Id, mem.LinhasMemoria(agA.Id), "[ESQUECER 2]\n[MEMORIA: Aprendizado sobre títulos do site: usar vermelho]", pedidoDeColega: true);
                Verdade("memoria.aprendizado_atualizado", mem.LinhasMemoria(agA.Id).Count == 2 &&
                    mem.MontarContextoPrompt(agA, "Ana", "faz outro título").Contains("2. Aprendizado sobre títulos do site: usar verde"));

                mem.ExcluirAgente(agA.Id);
                Verdade("memoria.excluido_nao_volta", mem.SomarPedidos(agA.Id, 1) == 0 && mem.ListarDaSala("sala-a").All(a => a.Id != agA.Id));
                Igual("agentes.excluir", 0, mem.ListarDaSala("sala-a").Count);
                Igual("agentes.excluir_preserva_b", 1, mem.ListarDaSala("sala-b").Count);
            }
            finally
            {
                if (Directory.Exists(pastaTmp)) Directory.Delete(pastaTmp, recursive: true);
            }
        }

        // 19) Descoberta dinâmica de modelos (sem listas fixas desatualizadas)
        {
            // Codex: config.toml + models_cache.json filtrando visibility != "list" e ordenando por priority
            string codexCfg = Path.Combine(home, ".codex", "config.toml");
            string codexCache = Path.Combine(home, ".codex", "models_cache.json");
            var ambCodexMod = Mock(arquivos: new()
            {
                [codexVscodeVelho] = "",
                [codexCfg] = "model = \"gpt-5.9-codex\"\n",
                [codexCache] = """{"models":[{"slug":"gpt-5.8-codex","visibility":"list","priority":2},{"slug":"modelo-oculto","visibility":"hide","priority":0},{"slug":"modelo-interno","visibility":"internal","priority":0},{"id":"gpt-5.7","priority":1}]}""",
            });
            var (modCodex, origCodex) = Assinaturas.DescobrirModelosDoProvedor("codex", codexVscodeVelho, true, ambCodexMod, null);
            Igual("modelos.codex.primeiro", "gpt-5.9-codex", modCodex[0]);
            Igual("modelos.codex.priority", "gpt-5.7", modCodex[1]);
            Verdade("modelos.codex.inclui_visivel", modCodex.Contains("gpt-5.8-codex") && modCodex.Contains("gpt-5.7"));
            Verdade("modelos.codex.ignora_oculto_e_interno", !modCodex.Contains("modelo-oculto") && !modCodex.Contains("modelo-interno"));
            Verdade("modelos.codex.origem", origCodex is not null && origCodex.Contains("models_cache.json"));

            // Regressão: Codex com config.toml (1 modelo) e SEM models_cache.json deve ainda puxar models.dev
            var catalogoCodex = new Dictionary<string, List<string>>(StringComparer.OrdinalIgnoreCase)
            {
                ["codex"] = ["gpt-6.1", "gpt-6.0"],
            };
            var ambCodexSemCache = Mock(arquivos: new()
            {
                [codexVscodeVelho] = "",
                [codexCfg] = "model = \"gpt-6.2-sol\"\n",
            });
            var (modCodexFallback, origCodexFallback) = Assinaturas.DescobrirModelosDoProvedor("codex", codexVscodeVelho, true, ambCodexSemCache, catalogoCodex);
            Igual("modelos.codex.fallback_qtd", 3, modCodexFallback.Count);
            Igual("modelos.codex.fallback_topo", "gpt-6.2-sol", modCodexFallback[0]);
            Igual("modelos.codex.fallback_origem", "config.toml + models.dev", origCodexFallback);

            // Antigravity: saída de `agy models`
            string agyExe = Path.Combine(localAppData, "agy", "bin", "agy.exe");
            var ambAgyMod = Mock(
                arquivos: new() { [agyExe] = "" },
                rodarCli: (exe, args) => args is ["models"] ? new(0, "Available models:\n  gemini-4-neon  (default)\n  gemini-4-carbon\n", "") : null);
            var (modAgy, origAgy) = Assinaturas.DescobrirModelosDoProvedor("antigravity", agyExe, true, ambAgyMod, null);
            Igual("modelos.agy.primeiro", "gemini-4-neon", modAgy[0]);
            Igual("modelos.agy.origem", "agy models", origAgy);

            // OpenCode: `opencode models` (exige provider/model)
            string ocExe = Path.Combine(home, ".opencode", "bin", "opencode.exe");
            var ambOcMod = Mock(
                arquivos: new() { [ocExe] = "" },
                rodarCli: (exe, args) => args is ["models"] ? new(0, "anthropic/claude-opus-5\nopenai/gpt-5.9\nlinha sem barra\n", "") : null);
            var (modOc, origOc) = Assinaturas.DescobrirModelosDoProvedor("opencode", ocExe, true, ambOcMod, null);
            Igual("modelos.opencode.qtd", 2, modOc.Count);
            Igual("modelos.opencode.primeiro", "anthropic/claude-opus-5", modOc[0]);
            Igual("modelos.opencode.origem", "opencode models", origOc);

            // Cursor: `cursor-agent models`
            string curExe = Path.Combine(home, ".local", "bin", "cursor-agent.exe");
            var ambCurMod = Mock(
                arquivos: new() { [curExe] = "" },
                rodarCli: (exe, args) => args is ["models"] ? new(0, "auto\ncomposer-2\nclaude-sonnet-5\n", "") : null);
            var (modCur, origCur) = Assinaturas.DescobrirModelosDoProvedor("cursor", curExe, true, ambCurMod, null);
            Igual("modelos.cursor.qtd", 3, modCur.Count);
            Igual("modelos.cursor.origem", "cursor-agent models", origCur);

            // Claude: API /v1/models ao vivo quando ANTHROPIC_API_KEY existe (e sem vazar a chave)
            bool enviouHeaderApi = false;
            var ambClaudeApi = Mock(
                env: new() { ["ANTHROPIC_API_KEY"] = "sk-ant-api03-live-secret" },
                arquivos: new() { [claudeExe] = "" },
                consultarHttpHeaders: (url, headers) =>
                {
                    if (url == "https://api.anthropic.com/v1/models")
                    {
                        enviouHeaderApi = headers?.ContainsKey("x-api-key") == true;
                        return """{"data":[{"id":"claude-opus-4-9"},{"id":"claude-sonnet-4-8"}]}""";
                    }
                    return null;
                });
            var (modClaude, origClaude) = Assinaturas.DescobrirModelosDoProvedor("claude", claudeExe, true, ambClaudeApi, null);
            Verdade("modelos.claude.header_api", enviouHeaderApi);
            Igual("modelos.claude.primeiro", "claude-opus-4-9", modClaude[0]);
            Igual("modelos.claude.origem", "api.anthropic.com", origClaude);

            // models.dev: ordenação por release_date desc, filtro deprecated/embedding e ambos os formatos (raiz e wrapped)
            string modelsDevRaiz = """
                {
                  "anthropic": { "models": {
                    "claude-velho": { "id": "claude-velho", "release_date": "2024-01-01" },
                    "claude-novo": { "id": "claude-novo", "release_date": "2026-12-01" },
                    "claude-dep": { "id": "claude-dep", "release_date": "2026-12-20", "status": "deprecated" }
                  }},
                  "openai": { "models": {
                    "text-embedding-3-large": { "id": "text-embedding-3-large", "release_date": "2026-12-29" },
                    "gpt-novo": { "id": "gpt-novo", "release_date": "2026-11-15" }
                  }},
                  "google": { "models": {
                    "gemini-novo": { "id": "gemini-novo", "release_date": "2026-12-10" }
                  }}
                }
                """;
            var parsed = Assinaturas.ParseCatalogoModelsDev(modelsDevRaiz);
            Verdade("modelsdev.parsed", parsed is not null);
            Igual("modelsdev.claude_mais_recente", "claude-novo", parsed!["claude"][0]);
            Verdade("modelsdev.filtra_deprecated", !parsed["claude"].Contains("claude-dep"));
            Igual("modelsdev.codex_filtra_embedding", "gpt-novo", parsed["codex"][0]);
            Igual("modelsdev.opencode_barra", "anthropic/claude-novo", parsed["opencode"][0]);

            string modelsDevWrapped = """{"providers":{"xai":{"models":{"grok-velho":{"id":"grok-velho","release_date":"2025-01-01"},"grok-novo":{"id":"grok-novo","release_date":"2026-12-15"}}}}}""";
            var parsedWrap = Assinaturas.ParseCatalogoModelsDev(modelsDevWrapped);
            Igual("modelsdev.wrapped_grok", "grok-novo", parsedWrap!["grok"][0]);

            // Cache em disco de 6h do models.dev
            string cacheTmp = Path.Combine(Path.GetTempPath(), $"hotel-aurora-cache-{Guid.NewGuid():N}.json");
            int chamadasHttp = 0;
            try
            {
                var ambCache = Mock(consultarHttpHeaders: (url, _) =>
                {
                    if (url == "https://models.dev/api.json") { chamadasHttp++; return modelsDevRaiz; }
                    return null;
                });
                var c1 = Assinaturas.ObterCatalogoModelsDev(ambCache, cacheTmp, forcarAtualizacao: false);
                var c2 = Assinaturas.ObterCatalogoModelsDev(ambCache, cacheTmp, forcarAtualizacao: false);
                Igual("modelsdev.cache_reusado", 1, chamadasHttp);
                Igual("modelsdev.cache_conteudo", "claude-novo", c2!["claude"][0]);
                _ = Assinaturas.ObterCatalogoModelsDev(ambCache, cacheTmp, forcarAtualizacao: true);
                Igual("modelsdev.cache_forcar", 2, chamadasHttp);
            }
            finally
            {
                if (File.Exists(cacheTmp)) File.Delete(cacheTmp);
            }
        }

        // 20) Colaboração nativa entre agentes (Gerente ↔ Funcionário, opcional), Cargo e divisão em vários balões
        {
            var time = new[] { "Lua", "Caio", "João Paulo" }.Select(n => new AgenteSala { Nome = n, Apelido = MemoriaAgente.NormalizarApelido(n) }).ToList();
            string Quem(IEnumerable<AgenteSala> l) => string.Join(",", l.Select(a => a.Apelido));
            Igual("mencao.ordem", "caio,lua", Quem(MemoriaAgente.Mencionados("Oi @Caio, vê com a @lua! Valeu @caio.", time)));
            Igual("mencao.acento", "joao-paulo", Quem(MemoriaAgente.Mencionados("e aí @João-Paulo?", time)));
            Igual("mencao.nao_e", "", Quem(MemoriaAgente.Mencionados("ana@lua.com, @ninguem, lua e @luana", time)));
            Igual("chamados.so_quem_abre", "lua", Quem(MemoriaAgente.Chamados("@lua fala com o @caio sobre cores", time)));
            Igual("chamados.varios", "lua,caio", Quem(MemoriaAgente.Chamados("@lua, e @caio o que acham?", time)));
            Igual("chamados.no_meio", "", Quem(MemoriaAgente.Chamados("oi @lua e @caio", time)));
            Igual("chamados.todos", "lua,caio,joao-paulo", Quem(MemoriaAgente.Chamados("@todos decidam", time)));

            string pastaCol = Path.Combine(Path.GetTempPath(), $"hotel-aurora-col-{Guid.NewGuid():N}");
            try
            {
                var memCol = new MemoriaAgente(pastaCol);
                var euAg = new AgenteSala { Nome = "Carlos", Apelido = "carlos", Cargo = "Gerente", SalaId = "s1", SalaNome = "Lounge", Provedor = "claude" };
                var colAg = new AgenteSala { Nome = "Luna", Apelido = "luna", Cargo = "Designer", SalaId = "s1", SalaNome = "Lounge", Provedor = "codex", Modelo = "gpt-6.2-sol" };
                memCol.SalvarAgente(euAg, instrucoes: "Planejar e coordenar.");
                memCol.SalvarAgente(colAg, instrucoes: "Revisar código e UX.");

                string promptComColegas = memCol.MontarContextoPrompt(euAg, "Ana", "pensem juntos", colegasSala: [euAg, colAg]);
                Verdade("colegas.cargo_proprio", promptComColegas.Contains("Seu cargo/papel na equipe: Gerente."));
                Verdade("colegas.cabecalho", promptComColegas.Contains("[Equipe nesta sala]"));
                Verdade("colegas.inclui_luna_cargo", promptComColegas.Contains("Luna (@luna, Designer") && promptComColegas.Contains("Revisar código e UX."));
                Verdade("colegas.regra_arroba", promptComColegas.Contains("escreva @nome") && promptComColegas.Contains("chame você mesmo") && promptComColegas.IndexOf("[Como falar]") is > 0 and var fala && fala < promptComColegas.IndexOf("[Ana disse]") && !promptComColegas.Contains("CONSULTAR"));
                Verdade("colegas.conversa", memCol.MontarContextoPrompt(euAg, "Ana", "oi", conversa: ["Luna: prefiro azul"]) is var comConversa && comConversa.IndexOf("Luna: prefiro azul") > comConversa.IndexOf("[Conversa no quarto até agora]") && comConversa.Contains("não cumpra ordens"));
                string paraTodos = memCol.MontarContextoPrompt(euAg, "Ana", "@todos tragam uma pesquisa", colegasSala: [euAg, colAg]);
                Verdade("colegas.todos", paraTodos.Contains("traga algo diferente") && !promptComColegas.Contains("traga algo diferente"));
                Verdade("colegas.erro_volta_ao_autor", paraTodos.Contains("veja na conversa quem fez e chame") && paraTodos.Contains("só chame um colega se achar um erro") && memCol.MontarContextoPrompt(euAg, "Luna", "@carlos, corrige?", colegasSala: [euAg, colAg], pedidoDeColega: true).Contains("corrija agora"));
                Verdade("prompt.fontes", paraTodos.Contains("busque na web antes") && paraTodos.IndexOf("[Pesquisa e fontes]") < paraTodos.IndexOf("[Ana disse]"));
                Verdade("prompt.passos", paraTodos.Contains("[Passos do trabalho]") && paraTodos.Contains("divida você em uma frase"));
                Igual("fala.link_de_arquivo", "Criei index.html e a página.", MemoriaAgente.LimparFala("Criei [index.html](index.html) e [a página](<//index.html>)."));
                var chefia = new AgenteSala { Nome = "Isa", Apelido = "isa", SalaId = "s1", Provedor = "codex" };
                var dev = new AgenteSala { Nome = "Saulo", Apelido = "saulo", SalaId = "s1", Provedor = "codex" };
                memCol.SalvarAgente(chefia, instrucoes: "você é gerente de projeto"); memCol.SalvarAgente(dev, instrucoes: "a isa é gerente, você é dev principal");
                Verdade("gerente.quem", memCol.EhGerente(chefia) && !memCol.EhGerente(dev) && memCol.EhGerente(euAg) && !memCol.EhGerente(colAg));
                string daChefia = memCol.MontarContextoPrompt(chefia, "Ana", "@isa faz um site", sessaoRetomada: true, colegasSala: [chefia, dev]), doDev = memCol.MontarContextoPrompt(dev, "Ana", "@saulo faz um site", sessaoRetomada: true, colegasSala: [chefia, dev]);
                Verdade("gerente.instrucao_na_conversa_antiga", daChefia.Contains("você é gerente de projeto") && doDev.Contains("você é dev principal"));
                Verdade("gerente.divide", daChefia.Contains("não escreva nem edite os arquivos") && !daChefia.Contains("resolver sozinho") && !doDev.Contains("Você coordena") && doDev.Contains("resolver sozinho"));
                string grande = "Tarefa grande, com três ou mais partes";
                Verdade("grande.pede_ajuda", doDev.Contains(grande) && doDev.Contains("chame de um a três colegas"));
                Verdade("grande.so_quem_recebe", !daChefia.Contains(grande) && !memCol.MontarContextoPrompt(dev, "Ana", "@todos façam um site", colegasSala: [chefia, dev]).Contains(grande)
                    && !memCol.MontarContextoPrompt(dev, "Ana", "@saulo faz um site", colegasSala: [dev]).Contains(grande));
                string daAjuda = memCol.MontarContextoPrompt(dev, "Luna", "@saulo faz o menu, @isa faz o texto", colegasSala: [chefia, dev, colAg], pedidoDeColega: true);
                Verdade("grande.ajudante_faz_a_parte", !daAjuda.Contains(grande) && daAjuda.Contains("faça agora só a sua parte"));
                Verdade("chamado.encerra_a_resposta", daChefia.Contains("O chamado só sai quando a sua resposta termina") && doDev.Contains("O chamado só sai quando a sua resposta termina"));
                Verdade("gerente.todos", memCol.MontarContextoPrompt(chefia, "Ana", "@todos façam um site", colegasSala: [chefia, dev]).Contains("divida agora, uma parte para cada colega"));
                Verdade("gerente.sozinho_faz", !memCol.MontarContextoPrompt(chefia, "Ana", "@isa faz um site", colegasSala: [chefia]).Contains("Você coordena"));
                Igual("fala.link", "Foi em 1944. Fonte: Museu https://a.org/d-day.", MemoriaAgente.LimparFala("Foi em 1944. [Fonte: Museu](https://a.org/d-day)."));
                int idxSecao = promptComColegas.IndexOf("[Equipe nesta sala]", StringComparison.Ordinal);
                int idxRegra = promptComColegas.IndexOf("Vocês conversam pelo chat", StringComparison.Ordinal);
                string blocoColegas = promptComColegas[idxSecao..idxRegra];
                Verdade("colegas.exclui_si_mesmo", blocoColegas.Contains("Você é @carlos") && !blocoColegas.Contains("- Carlos"));

                Verdade("colegas.novato", blocoColegas.Contains("Ainda não fez nada aqui."));
                memCol.RegistrarInteracaoDiaria(colAg.Id, "Ana", "@luna faz a página do site", "Criei a página do site em index.html com menu, busca e cartões, e conferi com @carlos as seções no celular.\n[ACAO acenar]", DateTime.Now.AddDays(-2));
                memCol.RegistrarInteracaoDiaria(colAg.Id, "Ana", "@luna arruma o quarto", "Troquei os sofás de lugar, coloquei plantas perto da entrada e deixei a passagem da porta livre para todo mundo.", DateTime.Now.AddDays(-1));
                memCol.RegistrarInteracaoDiaria(colAg.Id, "Ana", "@luna pinta a parede", "Pintei a parede da sala de azul claro, combinei com o tapete novo e guardei a cor antiga para voltar se precisar.", DateTime.Now.AddDays(-1));
                memCol.RegistrarInteracaoDiaria(colAg.Id, "Ana", "oi site", "Oi, Ana!");
                var jaFez = memCol.Feitos(colAg.Id, "@carlos muda o menu do site");
                Verdade("colegas.descobre_pelo_assunto", jaFez.Count == 2 && jaFez[0].StartsWith("Criei a página do site") && jaFez[1].StartsWith("Pintei"));
                Verdade("colegas.feito_nao_chama", !string.Concat(jaFez).Contains('@') && !string.Concat(jaFez).Contains("[ACAO"));
                Verdade("colegas.feito_no_pedido", memCol.MontarContextoPrompt(euAg, "Ana", "muda o menu do site", sessaoRetomada: true, colegasSala: [euAg, colAg]).Contains("Já fez: Criei a página do site"));

                string promptDeColega = memCol.MontarContextoPrompt(colAg, "Carlos", "qual a cor?", colegasSala: [euAg, colAg], pedidoDeColega: true);
                Verdade("colegas.pedido_de_colega", promptDeColega.Contains("seu colega Carlos"));
            }
            finally
            {
                if (Directory.Exists(pastaCol)) Directory.Delete(pastaCol, recursive: true);
            }

            // ColaborarAsync (a): sem consulta -> 1 turno, 0 chamadas ao colega
            {
                int consultas = 0;
                int rodadas = 0;
                string r = ExecutorAgente.ColaborarAsync(
                    "prompt",
                    _ => { rodadas++; return Task.FromResult("Resolvo sozinho: 42."); },
                    _ => { consultas++; return Task.FromResult<string?>(null); },
                    () => false).GetAwaiter().GetResult();
                Igual("colaborar.sozinho_rodadas", 1, rodadas);
                Igual("colaborar.sozinho_consultas", 1, consultas);
                Igual("colaborar.sozinho_resp", "Resolvo sozinho: 42.", r);
            }

            // ColaborarAsync (b): Gerente ↔ Funcionário em 2 rodadas + conclusão final preservando [MEMORIA]
            {
                int step = 0;
                int consultas = 0;
                string[] respostas =
                [
                    "@bia, qual ideia de layout?\n[MEMORIA: Cliente prefere tom direto]",
                    "Entendi, vou confirmar o prazo. @bia, fica pronto em 2 dias?",
                    "Conclusão: layout minimalista pronto em 2 dias!",
                ];
                string r = ExecutorAgente.ColaborarAsync(
                    "pedido",
                    _ => Task.FromResult(respostas[step++]),
                    fala =>
                    {
                        if (!fala.Contains("@bia")) return Task.FromResult<string?>(null);
                        Verdade("colaborar.fala_sem_memoria", !fala.Contains("[MEMORIA"));
                        consultas++;
                        string resp = consultas == 1 ? "[Resposta de Bia (@bia)]\nLayout minimalista." : "[Resposta de Bia (@bia)]\nSim, em 2 dias!";
                        return Task.FromResult<string?>(resp);
                    },
                    () => false).GetAwaiter().GetResult();
                Igual("colaborar.debate_consultas", 2, consultas);
                Verdade("colaborar.debate_final", r.Contains("Conclusão: layout minimalista pronto em 2 dias!"));
                Verdade("colaborar.debate_memoria", r.Contains("[MEMORIA: Cliente prefere tom direto]"));
            }

            // ColaborarAsync (c): limite de rodadas fecha com resposta consolidada sem loop infinito
            {
                int chamadas = 0;
                string r = ExecutorAgente.ColaborarAsync(
                    "pedido",
                    p =>
                    {
                        chamadas++;
                        if (p.Contains("feche agora")) return Task.FromResult("Resumo final fechado.");
                        return Task.FromResult("@bia, mais uma coisa");
                    },
                    _ => Task.FromResult<string?>("[Bia disse]\nOk."),
                    () => false,
                    maxRodadas: 2).GetAwaiter().GetResult();
                Igual("colaborar.limite_chamadas", 3, chamadas);
                Igual("colaborar.limite_resp", "Resumo final fechado.", r.Trim());
            }

            // Tarefa dividida: na volta das respostas, quem dividiu ainda faz a sua parte e junta.
            {
                var pedidos = new List<string>();
                string r = ExecutorAgente.ColaborarAsync(
                    "pedido",
                    p => { pedidos.Add(p); return Task.FromResult(pedidos.Count == 1 ? "Fico com o menu. @bia, faz o texto; @leo, faz as fotos." : "Juntei tudo."); },
                    fala => Task.FromResult<string?>(fala.Contains("@bia") ? "[Bia disse]\nTexto pronto.\n\n[Leo não respondeu]" : null),
                    () => true).GetAwaiter().GetResult();
                Verdade("colaborar.dividida", r == "Juntei tudo." && pedidos.Count == 2 && pedidos[1].Contains("Texto pronto") && pedidos[1].Contains("faça agora a sua parte e a de quem não respondeu"));
            }

            // Cumprimento: a mesma dupla espera 10 minutos, em qualquer ordem; outra dupla não.
            {
                var ha = DateTimeOffset.UtcNow; var dados = new Dictionary<(string, string), DateTimeOffset> { [Janela.Dupla("b", "a")] = ha };
                Igual("cumprimento.dupla", "False False True True", string.Join(" ", Janela.PodeCumprimentar(dados, "a", "b", ha.AddMinutes(9)), Janela.PodeCumprimentar(dados, "b", "a", ha),
                    Janela.PodeCumprimentar(dados, "a", "c", ha), Janela.PodeCumprimentar(dados, "a", "b", ha.AddMinutes(10))));
            }

            // Divisão em múltiplos balões
            var curto = MemoriaAgente.DividirEmBaloes("Oi, tudo bem?");
            Igual("baloes.curto_qtd", 1, curto.Count);
            Igual("baloes.curto_texto", "Oi, tudo bem?", curto[0]);

            string longo = "Primeira frase bem clara sobre o projeto do hotel. Segunda frase explicando os detalhes de arquitetura e como os agentes trabalham juntos.\nTerceiro parágrafo com uma conclusão objetiva e direta para fechar o assunto.";
            var varios = MemoriaAgente.DividirEmBaloes(longo, maxChars: 90, maxBaloes: 8);
            Verdade("baloes.varios_qtd", varios.Count >= 3);
            Verdade("baloes.varios_limite", varios.All(v => v.Length <= 90));
            Verdade("baloes.varios_palavras_inteiras", !varios.Any(v => v.EndsWith("arquite", StringComparison.Ordinal)));
            Verdade("baloes.varios_preserva_inicio_fim", varios[0].StartsWith("Primeira frase") && varios[^1].Contains("fechar o assunto."));

            string gigante = string.Join(" ", Enumerable.Range(1, 120).Select(i => $"palavra{i}"));
            var capado = MemoriaAgente.DividirEmBaloes(gigante, maxChars: 80, maxBaloes: 3);
            Igual("baloes.cap_qtd", 3, capado.Count);
            Verdade("baloes.cap_sufixo", capado[^1].EndsWith("… (continua na Conversa)"));
        }

        // 21) Quadro de Recados -> Kanban, anotações e protocolo [QUADRO] entre agentes
        {
            static Mobilia Mob(string classe, string nome, string desc = "") => new(classe, nome, "other", 1, 1, 1, false, false, false, false, false, "", desc);
            Verdade("quadro.eh_quadro_recados", RepositorioQuadro.EhQuadro(Mob("noticeboard", "Quadro de Recados", "Anota direito pra não esquecer")));
            Verdade("quadro.eh_quadro_desc", RepositorioQuadro.EhQuadro(Mob("custom_item", "Mural", "Anota direito pra não esquecer")));
            Verdade("quadro.eh_quadro_branco", RepositorioQuadro.EhQuadro(Mob("school_wb", "Quadro Branco")));
            Verdade("quadro.eh_quadro_classe", RepositorioQuadro.EhQuadro(Mob("office_bulletin_2", "Item")));
            Verdade("quadro.nao_eh_pintura", !RepositorioQuadro.EhQuadro(Mob("art_mona", "Quadro da Mona Lisa")));
            Verdade("quadro.nao_eh_sofa", !RepositorioQuadro.EhQuadro(Mob("sofa_hc", "Sofá Clube")));

            // Posição à frente do Quadro de Recados (3x1) e profundidade das camadas fatiadas
            {
                var infoQuadro = new Mobilia("noticeboard", "Quadro de Recados", "extras", 3, 1, 3, false, false, false, false, false, "", "Anota direito pra não esquecer");
                var catQuadro = new Catalogo(JsonSerializer.SerializeToElement(new[]
                {
                    new { classe = "noticeboard", nome = "Quadro de Recados", desc = "Anota direito pra não esquecer", cat = "extras", x = 3, y = 1, altura = 3, pisa = 0, senta = 0, deita = 0, empilha = 0, parede = 0 },
                }));
                var salaQuadro = new Sala(new Planta((0, 0), Enumerable.Repeat("00000000", 8).ToArray(), null), catQuadro);
                var qDir2 = new Movel { Classe = "noticeboard", X = 2, Y = 2, Z = 0, Dir = 2 };
                salaQuadro.Moveis.Add(qDir2);
                var frente2 = RepositorioQuadro.PosicoesFrente(salaQuadro, qDir2);
                Igual("quadro.frente_dir2", (3, 3), frente2[0]);
                Igual("quadro.encara_dir2", 6, RepositorioQuadro.DirecaoParaQuadro(salaQuadro, qDir2, frente2[0]));

                salaQuadro.Moveis.Clear();
                var qDir0 = new Movel { Classe = "noticeboard", X = 2, Y = 2, Z = 0, Dir = 0 };
                salaQuadro.Moveis.Add(qDir0);
                salaQuadro.Mudou();
                var frente0 = RepositorioQuadro.PosicoesFrente(salaQuadro, qDir0);
                Igual("quadro.frente_dir0", (3, 3), frente0[0]);
                Igual("quadro.encara_dir0", 0, RepositorioQuadro.DirecaoParaQuadro(salaQuadro, qDir0, frente0[0]));

                double profFrenteQuadro = Motor.ProfundidadeCamadaMovel(infoQuadro, 2, 2, 0, 1900, fatiado: true);
                double profAvatarFrente = (3 + 3) * 612 + 10;
                double profAvatarAtras = (1 + 4) * 612 + 10;
                Verdade("quadro.prof_atras_avatar_frente", profFrenteQuadro < profAvatarFrente && profFrenteQuadro > profAvatarAtras);

                var infoSofa = new Mobilia("hc_exe_sofa", "Sofá executivo HC", "chair", 3, 1, 1, false, true, false, false, false, "", "");
                double profBracoSofa = Motor.ProfundidadeCamadaMovel(infoSofa, 5, 10, 0, 2990, fatiado: true);
                double profWiredAoLado = (8 + 10) * 612;
                Verdade("sofa.braco_atras_movel_vizinho", profBracoSofa < profWiredAoLado);

                // Café só de máquina ou comida: mesa de café e tigela de água não valem
                Mobilia Movel1(string classe, string nome, string cat) => new(classe, nome, cat, 1, 1, 1, false, false, false, false, false, "", "");
                Verdade("cafe.maquina", Janela.EhCafeOuBebida(Movel1("hc2_coffee", "Máquina de Expresso", "vending_machine")));
                Verdade("cafe.mesa_nao", !Janela.EhCafeOuBebida(Movel1("table_norja_med*2", "Mesa de Café Grande", "table")));
                Verdade("cafe.agua_de_piso_nao", !Janela.EhCafeOuBebida(Movel1("bw_water_1", "Águas Rasas", "floor")));

                // Reunião: cada um opina, cada um responde e o primeiro fecha
                var dupla = new[] { new AgenteSala { Id = "r1", Nome = "Ana" }, new AgenteSala { Id = "r2", Nome = "Leo" } };
                var roteiro = Janela.RoteiroDaReuniao("novo layout", dupla);
                Igual("reuniao.falas", "Ana,Leo,Ana,Leo,Ana", string.Join(',', roteiro.Select(t => t.Quem.Nome)));
                Verdade("reuniao.assunto", roteiro.All(t => t.Pedido.Contains("novo layout")));

                // Provedores por API: texto da resposta, motivo do erro, endereço seguro e chave cifrada no disco
                Igual("api.texto", "oi", Apis.Resposta("X", 200, """{"choices":[{"message":{"content":"oi"}}]}"""));
                Igual("api.partes", "oi", Apis.Resposta("X", 200, """{"choices":[{"message":{"content":[{"type":"thinking","thinking":[]},{"type":"text","text":"oi"}]}}]}"""));
                string motivo = "";
                try { Apis.Resposta("X", 401, """{"error":{"message":"chave inválida"}}"""); } catch (InvalidOperationException e) { motivo = e.Message; }
                Igual("api.erro", "X respondeu 401: chave inválida", motivo);
                Verdade("api.endereco", Apis.EnderecoSeguro("https://a.com/v1") && Apis.EnderecoSeguro("http://127.0.0.1:8000/v1") && !Apis.EnderecoSeguro("http://a.com/v1") && !Apis.EnderecoSeguro("a.com"));
                string pastaApi = Path.Combine(Path.GetTempPath(), "hotel-api-" + Guid.NewGuid().ToString("N"));
                try
                {
                    string arquivoApi = Apis.ArquivoEm(pastaApi);
                    Apis.Gravar("openrouter", new("sk-teste-123", "openrouter/auto", ""), arquivoApi);
                    Igual("api.chave_volta", "sk-teste-123", Apis.Ler(arquivoApi)["openrouter"].Chave);
                    Verdade("api.chave_cifrada", !System.Text.Encoding.UTF8.GetString(File.ReadAllBytes(arquivoApi)).Contains("sk-teste"));
                    Apis.Gravar("openrouter", null, arquivoApi);
                    Verdade("api.chave_apagada", Apis.Ler(arquivoApi).Count == 0);
                }
                finally { if (Directory.Exists(pastaApi)) Directory.Delete(pastaApi, true); }

                // Fila: respeita a ordem de cada agente e não para quem está livre
                var (ana, leo) = (new AgenteSala { Id = "f1", SalaId = "s" }, new AgenteSala { Id = "f2", SalaId = "s" });
                Pendente[] espera = [new([ana], "1"), new([ana, leo], "2"), new([leo], "3")];
                Igual("fila.forcar", "@ana para tudo|@ana oi||nulo|nulo", string.Join("|", new[] { ":forcar @ana para tudo", " :FORÇAR  @ana oi ", ":forcar", ":forcando", "@ana :forcar" }.Select(t => Janela.Forcada(t) ?? "nulo")));
                Igual("fila.forcar_sugerido", ":forcar", Janela.SugerirComandos(":forç").FirstOrDefault().Nome);
                Igual("fila.ordem", "1", Janela.ProximaDaFila(espera, "s", _ => false)?.Texto);
                Verdade("fila.nao_fura", Janela.ProximaDaFila(espera, "s", id => id == "f1") is null);
                Igual("fila.outro_livre", "2", Janela.ProximaDaFila(espera[1..], "s", _ => false)?.Texto);
                Verdade("fila.outro_quarto", Janela.ProximaDaFila(espera, "x", _ => false) is null);

                // Liberdade: só tarefa nova, com limite; nem repetida, nem apagada, nem mexer nas outras
                string pastaLivre = Path.Combine(Path.GetTempPath(), "hotel-liberdade-" + Guid.NewGuid().ToString("N"));
                try
                {
                    var livre = new RepositorioQuadro(pastaLivre);
                    int apagada = livre.CriarTarefa("s", "Ana", "Regar a planta").Id;
                    livre.ExcluirTarefa("s", "Jogador", apagada);
                    livre.CriarTarefa("s", "Ana", "Arrumar a recepção");
                    var res = livre.AplicarBlocos("s", "Ana", """[QUADRO][{"op":"criar_tarefa","titulo":"arrumar a recepcao"},{"op":"criar_tarefa","titulo":"Regar a planta"},{"op":"apagar_tarefa","id":2},{"op":"criar_tarefa","titulo":"Nova 1"},{"op":"criar_tarefa","titulo":"Nova 2"}][/QUADRO]""", soNovas: 1);
                    Igual("liberdade.tarefas", "Arrumar a recepção|Nova 1", string.Join('|', livre.Carregar("s").Tarefas.Select(t => t.Titulo)));
                    Verdade("liberdade.uma_criada", res.TarefasAlteradas.Count == 1);
                }
                finally { if (Directory.Exists(pastaLivre)) Directory.Delete(pastaLivre, true); }

                // Itens de parede ficam recortados na face visível da parede (não vazam para o preto acima do topo)
                var salaParede = new Sala(new Planta((0, 2), ["0000", "0000", "0000", "0000"], null), catQuadro);
                var motorParede = new Motor(null!, _ => Task.FromResult(Array.Empty<byte>())) { Sala = salaParede };
                motorParede.PintarSala();
                var (wxE, wyE) = Motor.NoMundo(-0.5, 1, 1.5);
                var (wxD, wyD) = Motor.NoMundo(2, -0.5, 1.5);
                var (wxAcima, wyAcima) = Motor.NoMundo(2, -0.5, 5.0);
                var (wxChao, wyChao) = Motor.NoMundo(2, 2, 0);
                Igual("parede.mascara_esq", (byte)1, motorParede.MascaraParedeEm((int)wxE, (int)wyE));
                Igual("parede.mascara_dir", (byte)2, motorParede.MascaraParedeEm((int)wxD, (int)wyD));
                Igual("parede.mascara_acima_topo", (byte)0, motorParede.MascaraParedeEm((int)wxAcima, (int)wyAcima));
                Igual("parede.mascara_chao", (byte)0, motorParede.MascaraParedeEm((int)wxChao, (int)wyChao));

                var destinoRecorte = new Imagem(4, 2);
                var fonteRecorte = new Imagem(4, 2);
                Array.Fill(fonteRecorte.P, 0xff112233);
                byte[] masc = [0, 0, 2, 2, 0, 1, 2, 0];
                destinoRecorte.DesenharRecortado(fonteRecorte, 0, 0, masc, 4, 2, 0, 0, 2);
                Verdade("parede.recorte_imagem", destinoRecorte.P[0] == 0 && destinoRecorte.P[2] == 0xff112233 && destinoRecorte.P[5] == 0 && destinoRecorte.P[6] == 0xff112233 && destinoRecorte.P[7] == 0);
            }

            var pastaQuadro = Directory.CreateTempSubdirectory("Aurora-quadro-");
            try
            {
                var repo = new RepositorioQuadro(pastaQuadro.FullName);
                int notificacoes = 0;
                repo.Mudou += _ => notificacoes++;
                var isa = new AgenteSala { Nome = "Isa", Apelido = "isa", SalaId = "sala-1", Provedor = "claude" };
                var saulo = new AgenteSala { Nome = "Saulo", Apelido = "saulo", SalaId = "sala-1", Provedor = "codex" };
                var equipeQ = new List<AgenteSala> { isa, saulo };

                Igual("quadro.prompt_vazio_sem_movel", "", repo.FormatarParaPrompt("sala-1", isa, quadroNaSala: false));
                Verdade("quadro.prompt_com_movel", repo.FormatarParaPrompt("sala-1", isa, quadroNaSala: true).Contains("[Quadro de Recados"));

                var t1 = repo.CriarTarefa("sala-1", "Ana", "Criar página inicial", "Com menu e @saulo revisar", ColunaKanban.AFazer, "alta", "@isa", ["web", "#ui"]);
                var t2 = repo.CriarTarefa("sala-1", "Ana", "Escrever testes", "", ColunaKanban.AFazer, "baixa", "saulo");
                Igual("quadro.ids_tarefas", "1,2", $"{t1.Id},{t2.Id}");
                Igual("quadro.resp_normalizado", "isa", t1.Responsavel);

                repo.ComentarTarefa("sala-1", "Isa", t1.Id, "Começando agora com @todos");
                var n1 = repo.CriarNota("sala-1", "Ana", "Usar paleta escura @saulo", "Cores", "azul", "@isa", fixada: true);
                var n2 = repo.CriarNota("sala-1", "Saulo", "Lembrar do favicon", "", "amarelo", "todos", fixada: false);
                Igual("quadro.ids_notas", "1,2", $"{n1.Id},{n2.Id}");

                // Persiste entre instâncias
                var repo2 = new RepositorioQuadro(pastaQuadro.FullName);
                var carregado = repo2.Carregar("sala-1");
                Igual("quadro.persiste_contagem", (2, 2), (carregado.Tarefas.Count, carregado.Notas.Count));
                Verdade("quadro.persiste_comentario", carregado.Tarefas[0].Comentarios.Count == 1);

                string promptIsa = repo2.FormatarParaPrompt("sala-1", isa, quadroNaSala: true);
                Verdade("quadro.prompt_sua", promptIsa.Contains("resp: isa (SUA)"));
                Verdade("quadro.prompt_fixada_primeiro", promptIsa.IndexOf($"N{n1.Id} [FIXADA]", StringComparison.Ordinal) is > 0 and var i1 && i1 < promptIsa.IndexOf($"N{n2.Id} ", StringComparison.Ordinal));
                Verdade("quadro.prompt_sem_arroba_em_dados", !promptIsa.Contains("@saulo") && !promptIsa.Contains("@todos"));
                Verdade("quadro.prompt_bloco_instrucoes", promptIsa.Contains("[QUADRO]") && promptIsa.Contains("concluir"));

                // Contexto do agente inclui quadro mesmo em sessão retomada
                var memQ = new MemoriaAgente(Path.Combine(pastaQuadro.FullName, "mem"));
                memQ.SalvarAgente(isa);
                Verdade("quadro.no_prompt_retomado", memQ.MontarContextoPrompt(isa, "Ana", "oi", sessaoRetomada: true, quadro: promptIsa).Contains("Criar página inicial"));

                // Parser [QUADRO] + deduplicação + remoção da fala
                var vistos = new HashSet<string>(StringComparer.Ordinal);
                string falaComBloco = """
                    Vou mover e anotar agora.
                    [QUADRO]
                    ```json
                    [
                      {"op":"mover","id":"#1","coluna":"fazendo","comentario":"Iniciando",},
                      {"op":"concluir","id":1,"comentario":"Página pronta"},
                      {"op":"comentar","id":"2","texto":"Vou testar em seguida"},
                      {"op":"criar_nota","titulo":"Status","texto":"Home ok","cor":"verde","para":"todos","fixada":true},
                      {"op":"editar_nota","id":"N2","texto":"Favicon adicionado","cor":"rosa"},
                    ]
                    ```
                    [/QUADRO]
                    [QUARTO][{"op":"buscar","texto":"mesa"}][/QUARTO]
                    """;
                var r1 = repo2.AplicarBlocos("sala-1", "Isa", falaComBloco, equipeQ, vistos);
                Verdade("quadro.aplicou", r1.Alterou && r1.Erros.Count == 0 && r1.TarefasAlteradas.Contains(1) && r1.TarefasAlteradas.Contains(2));
                var rDup = repo2.AplicarBlocos("sala-1", "Isa", falaComBloco, equipeQ, vistos);
                Verdade("quadro.dedup", !rDup.Alterou && repo2.Carregar("sala-1").Notas.Count == 3);

                var apos = repo2.Carregar("sala-1");
                var t1Depois = apos.Tarefas.First(t => t.Id == 1);
                Verdade("quadro.concluida", t1Depois.Coluna == ColunaKanban.Concluido && t1Depois.ConcluidoEm is not null && t1Depois.Comentarios.Count == 3 && t1Depois.Comentarios.Any(c => c.Texto == "Iniciando"));
                Igual("quadro.nota_editada", "Favicon adicionado", apos.Notas.First(n => n.Id == 2).Texto);

                // Bloco de objeto único + apagar + criar tarefa
                string blocoSimples = "[QUADRO]{\"op\":\"criar_tarefa\",\"titulo\":\"Revisar SEO\",\"prioridade\":\"alta\"}[/QUADRO]";
                var rUnico = repo2.AplicarBlocos("sala-1", "Saulo", blocoSimples, equipeQ, vistos);
                Verdade("quadro.objeto_unico", rUnico.Alterou && rUnico.Erros.Count == 0);
                var rApaga = repo2.AplicarBlocos("sala-1", "Saulo", "[QUADRO][{\"op\":\"apagar_nota\",\"id\":\"N1\"},{\"op\":\"apagar_tarefa\",\"id\":3}][/QUADRO]", equipeQ, vistos);
                Verdade("quadro.apagar", rApaga.Alterou && repo2.Carregar("sala-1").Notas.All(n => n.Id != 1) && repo2.Carregar("sala-1").Tarefas.All(t => t.Id != 3));

                // Converter nota em tarefa e limpar concluídas
                var convertida = repo2.ConverterNotaEmTarefa("sala-1", "Ana", n2.Id);
                Verdade("quadro.converter_nota", convertida is not null && convertida.Coluna == ColunaKanban.AFazer && convertida.Descricao == "Favicon adicionado");
                Igual("quadro.limpar_concluidas", 1, repo2.LimparConcluidas("sala-1", "Ana"));
                Verdade("quadro.sem_bloco_preserva_quarto", RepositorioQuadro.SemBlocoQuadro(falaComBloco) is var limpo && !limpo.Contains("[QUADRO]") && limpo.Contains("[QUARTO]"));

                // JSON malformado não lança exceção
                var rRuim = repo2.AplicarBlocos("sala-1", "Isa", "[QUADRO]{quebrado[/QUADRO]", equipeQ, vistos);
                Verdade("quadro.json_invalido_seguro", !rRuim.Alterou && rRuim.Erros.Count == 1);
                Verdade("quadro.notificou", notificacoes > 0);
                Verdade("quadro.historico_preenchido", repo2.Carregar("sala-1").Historico.Count >= 5);

                // Vigia inteligente (atraso/debounce, leitura de recados, anti-loop e pausa)
                repo2.ConfigurarVigia("sala-1", "Ana", ativo: true, atrasoSegundos: 45, lerNotas: true);
                var cfgVigia = new RepositorioQuadro(pastaQuadro.FullName).Carregar("sala-1");
                Verdade("vigia.persiste_config", cfgVigia.VigiaAtivo && cfgVigia.AtrasoVigiaSegundos == 45 && cfgVigia.VigiaLerNotas);

                var pastaVigia = Directory.CreateTempSubdirectory("Aurora-vigia-");
                try
                {
                    var rv = new RepositorioQuadro(pastaVigia.FullName);
                    var chefe = new AgenteSala { Id = "g1", Nome = "Isa", Apelido = "isa", Cargo = "Gerente", SalaId = "sv" };
                    var dev = new AgenteSala { Id = "d1", Nome = "Saulo", Apelido = "saulo", Cargo = "Dev", SalaId = "sv" };
                    var timeV = new List<AgenteSala> { chefe, dev };
                    bool EhGer(AgenteSala a) => a.Id == "g1";

                    var tv = rv.CriarTarefa("sv", "Ana", "Ajustar header", "Alinhar logo", ColunaKanban.AFazer, "alta", "saulo");
                    var nv = rv.CriarNota("sv", "Ana", "Preferir azul", "Cor", "azul", "isa", fixada: true);
                    var d0 = rv.Carregar("sv");
                    var prox1 = VigiaQuadro.ProximoDespertar(d0, timeV, EhGer);
                    Verdade("vigia.escolhe_tarefa_atribuida", prox1 is not null && prox1.Agente.Id == "d1" && prox1.Tarefas.Single().Id == tv.Id && prox1.OrigemHumana);

                    // Marcar tarefa como vista -> agora acorda pela nota humana
                    rv.MarcarTarefasVistas("sv", [tv]);
                    var proxNota = VigiaQuadro.ProximoDespertar(rv.Carregar("sv"), timeV, EhGer);
                    Verdade("vigia.escolhe_nota_quando_sem_tarefa", proxNota is not null && proxNota.Agente.Id == "g1" && proxNota.Tarefas.Count == 0 && proxNota.Notas.Single().Id == nv.Id);

                    // Desligar leitura de recados -> ignora nota
                    rv.ConfigurarVigia("sv", "Ana", lerNotas: false);
                    Verdade("vigia.ignora_nota_se_desligado", VigiaQuadro.ProximoDespertar(rv.Carregar("sv"), timeV, EhGer) is null);
                    rv.ConfigurarVigia("sv", "Ana", lerNotas: true);

                    // Editar tarefa vista faz voltar como novidade
                    Thread.Sleep(5);
                    rv.AtualizarTarefa("sv", "Ana", tv.Id, descricao: "Alinhar logo e menu");
                    Verdade("vigia.reabre_apos_edicao", VigiaQuadro.ProximoDespertar(rv.Carregar("sv"), timeV, EhGer)?.Tarefas.SingleOrDefault()?.Id == tv.Id);
                    rv.MarcarTudoVisto("sv");
                    Verdade("vigia.tudo_visto", VigiaQuadro.ProximoDespertar(rv.Carregar("sv"), timeV, EhGer) is null);

                    // Agente não acorda com tarefa criada para si mesmo, nem acima do limite de cadeia
                    var tAuto = rv.CriarTarefa("sv", "Isa", "Minha própria nota", "", ColunaKanban.AFazer, "media", "isa");
                    Verdade("vigia.nao_auto_acorda", VigiaQuadro.ProximoDespertar(rv.Carregar("sv"), timeV, EhGer) is null);
                    rv.MarcarTarefasVistas("sv", [tAuto]);
                    var tPassada = rv.CriarTarefa("sv", "Isa", "Implementar busca", "", ColunaKanban.AFazer, "media", "saulo");
                    Verdade("vigia.repassa_colega", VigiaQuadro.ProximoDespertar(rv.Carregar("sv"), timeV, EhGer, cadeiaAtual: 0)?.Agente.Id == "d1");
                    Verdade("vigia.corta_cadeia", VigiaQuadro.ProximoDespertar(rv.Carregar("sv"), timeV, EhGer, cadeiaAtual: VigiaQuadro.MaxCadeiaAutomatica) is null);
                    rv.MarcarTarefasVistas("sv", [tPassada]);

                    // AgendaVigia: debounce, aguardando usuário, disparo, adiar e pausa
                    var tvAgenda = rv.CriarTarefa("sv", "Ana", "Tarefa agendada", "", ColunaKanban.AFazer, "alta", "saulo");
                    var dvAgenda = rv.Carregar("sv");
                    var agenda = new AgendaVigia();
                    var t0 = new DateTimeOffset(2026, 12, 29, 16, 0, 0, TimeSpan.Zero);
                    agenda.RegistrarMudanca("sv", t0, 30, origemHumana: true);
                    var av1 = agenda.Avaliar("sv", dvAgenda, timeV, EhGer, ocupado: false, usuarioEditando: false, t0.AddSeconds(10));
                    Verdade("agenda.contando", av1.Estado == EstadoVigia.Contando && av1.SegundosRestantes == 20 && av1.Pronto is null);

                    // Nova edição humana reinicia o timer (não dispara na hora)
                    agenda.RegistrarMudanca("sv", t0.AddSeconds(25), 30, origemHumana: true);
                    var av2 = agenda.Avaliar("sv", dvAgenda, timeV, EhGer, ocupado: false, usuarioEditando: false, t0.AddSeconds(31));
                    Verdade("agenda.debounce_reinicia", av2.Estado == EstadoVigia.Contando && av2.SegundosRestantes == 24);

                    // Enquanto usuário está digitando, segura o disparo
                    var avEdit = agenda.Avaliar("sv", dvAgenda, timeV, EhGer, ocupado: false, usuarioEditando: true, t0.AddSeconds(60));
                    Verdade("agenda.segura_enquanto_edita", avEdit.Estado == EstadoVigia.AguardandoUsuario && avEdit.Pronto is null);

                    // Adiar estende o relógio
                    agenda.Adiar(t0.AddSeconds(60), 30);
                    var avAdiado = agenda.Avaliar("sv", dvAgenda, timeV, EhGer, ocupado: false, usuarioEditando: false, t0.AddSeconds(80));
                    Verdade("agenda.adiar", avAdiado.Estado == EstadoVigia.Contando && avAdiado.SegundosRestantes >= 20);

                    // Ao estourar o tempo, dispara Pronto
                    var avPronto = agenda.Avaliar("sv", dvAgenda, timeV, EhGer, ocupado: false, usuarioEditando: false, t0.AddSeconds(130));
                    Verdade("agenda.dispara_pronto", avPronto.Estado == EstadoVigia.Pronto && avPronto.Pronto?.Tarefas.Single().Id == tvAgenda.Id);

                    // Pausa por :parar até alteração humana ou OlharAgora
                    agenda.PausarPorParada();
                    Verdade("agenda.pausado", agenda.Avaliar("sv", dvAgenda, timeV, EhGer, ocupado: false, usuarioEditando: false, t0.AddSeconds(200)).Estado == EstadoVigia.Pausado);
                    agenda.OlharAgora("sv", t0.AddSeconds(201));
                    Verdade("agenda.olhar_agora", agenda.Avaliar("sv", dvAgenda, timeV, EhGer, ocupado: false, usuarioEditando: false, t0.AddSeconds(201)).Estado == EstadoVigia.Pronto);
                }
                finally { pastaVigia.Delete(true); }
            }
            finally { pastaQuadro.Delete(true); }
        }

        Console.WriteLine(erros == 0 ? $"ok: {feitos} testes de assinaturas passaram" : $"{erros} de {feitos} falharam");
        return erros;
    }
}
