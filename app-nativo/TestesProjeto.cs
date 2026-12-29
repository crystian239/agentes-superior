using System.Diagnostics;
using System.IO;
using System.Text.RegularExpressions;

namespace HotelAurora;

static class TestesProjeto
{
    public static async Task<(bool Passou, string Saida)> ExecutarAsync(string pasta, string ambiente, CancellationToken ct)
    {
        string nome = "aurora-" + Guid.NewGuid().ToString("N");
        var inicio = new ProcessStartInfo("docker")
        {
            CreateNoWindow = true, UseShellExecute = false, RedirectStandardOutput = true, RedirectStandardError = true
        };
        string[] teste = ambiente switch
        {
            "node" => ["node:24-alpine", "node", "--test", "--test-reporter=tap", "test.mjs"],
            "python" => ["python:3.13-alpine", "python", "-B", "-m", "unittest", "-v", "test_projeto"],
            _ => throw new InvalidDataException("Ambiente de testes inválido.")
        };
        foreach (string arg in new string[] { "run", "--rm", "--name", nome, "--network=none", "--read-only",
            "--user=65534:65534", "--cap-drop=ALL", "--security-opt=no-new-privileges", "--pids-limit=64",
            "--cpus=1", "--memory=384m", "--tmpfs=/tmp:rw,noexec,nosuid,size=32m", "--mount",
            $"type=bind,src={Path.GetFullPath(pasta)},dst=/projeto,readonly", "-w", "/projeto" }.Concat(teste))
            inicio.ArgumentList.Add(arg);

        ct.ThrowIfCancellationRequested();
        using var p = Process.Start(inicio) ?? throw new IOException("Docker indisponível.");
        using var limite = CancellationTokenSource.CreateLinkedTokenSource(ct);
        limite.CancelAfter(TimeSpan.FromMinutes(2));
        async Task<string> Ler(StreamReader leitor)
        {
            var buf = new char[32768];
            int n = await leitor.ReadBlockAsync(buf, limite.Token);
            if (n == buf.Length) { limite.Cancel(); throw new InvalidDataException("Saída de teste excessiva."); }
            return new string(buf, 0, n);
        }
        try
        {
            var saidas = await Task.WhenAll(Ler(p.StandardOutput), Ler(p.StandardError));
            await p.WaitForExitAsync(limite.Token);
            string log = string.Join("\n", saidas).Trim();
            if (p.ExitCode is 125 or 126 or 127) throw new IOException("Falha ao iniciar os testes no Docker. " + log);
            bool passou = p.ExitCode == 0 && (ambiente == "node"
                ? Regex.IsMatch(log, @"(?m)^# pass [1-9]\d*\s*$") && Regex.IsMatch(log, @"(?m)^# (skipped|todo) 0\s*$") && !Regex.IsMatch(log, @"(?m)^# (skipped|todo) [1-9]")
                : Regex.IsMatch(log, @"Ran [1-9]\d* tests? in .*\s+OK$"));
            return (passou, $"Código de saída {p.ExitCode}\n{log}");
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        {
            return (false, "Tempo limite de dois minutos excedido.");
        }
        finally
        {
            if (!p.HasExited)
            {
                p.Kill(true);
                using var limpar = Process.Start(new ProcessStartInfo("docker", $"rm -f {nome}") { CreateNoWindow = true, UseShellExecute = false });
                if (limpar is not null) await limpar.WaitForExitAsync();
            }
        }
    }
}
