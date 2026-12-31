namespace HotelAurora;

sealed partial class Motor
{
    sealed record Tipo(double Chute, double Toque, double Atrito, double Tabela, double Impulso, double Gravidade, double Quique);
    static readonly Tipo Futebol = new(7, 3.3, 1.1, .65, 4.2, 26, .45);
    static readonly Tipo Praia = new(5.5, 3, 1.7, .8, 5, 11, .7);
    static readonly Tipo Disco = new(8, 3.6, .3, .9, 0, 0, 0);

    static Tipo? TipoDe(Movel m) => m.Classe switch
    {
        "bb_puck" or "es_puck" => Disco,
        "bw_bball" => Praia,
        "fball_ball" or "fball_ball2" or "fball_ball3" or "fball_ball4" or "fball_ball5" or "fball_ball6"
            or "toy1" or "toy1*1" or "toy1*2" or "toy1*3" or "toy1*4" or "pet_toy_ball" or "xmas_c18_snowfootball" => Futebol,
        _ => null
    };
    public static bool EhBola(Movel m) => TipoDe(m) != null;

    sealed class Rolagem(Movel m, Tipo tipo, int dx, int dy, double velocidade, double impulso, bool local)
    {
        public Tipo Tipo = tipo;
        public int Dx = dx, Dy = dy;
        public double V = velocidade, Vz = impulso, Altura, Chegada;
        public bool Local = local;
        public (int, int, double) Casa = (m.X, m.Y, m.Z);
    }
    readonly Dictionary<Movel, Rolagem> rolando = [];
    public event Action<Movel>? BolaParou;
    public event Action<Movel, string>? Gol;

    void Chutar(Boneco a, int dx, int dy)
    {
        if ((dx, dy) == (0, 0) || Sala!.DeCima(a.Casa.X, a.Casa.Y) is not Movel m ||
            TipoDe(m) is not Tipo t || m == Colocando?.Movel || Math.Abs(a.Z - m.Z) > .6 ||
            rolando.GetValueOrDefault(m)?.Altura > .6) return;
        bool forte = a.Caminho.Count == 0;
        rolando[m] = new(m, t, dx, dy, forte ? t.Chute : t.Toque, forte ? t.Impulso : t.Impulso / 4, a.Sessao is null);
    }

    void AtualizarBolas(double dt)
    {
        if (rolando.Count == 0) return;
        foreach (var (m, r) in rolando.ToArray())
        {
            if (r.Casa != (m.X, m.Y, m.Z) || m == Colocando?.Movel || Sala?.Moveis.Contains(m) != true)
            {
                rolando.Remove(m);
                continue;
            }
            var t = r.Tipo;
            if (r.Altura > 0 || r.Vz > 0)
            {
                r.Altura = Math.Max(0, r.Altura + dt * (r.Vz - t.Gravidade * dt / 2));
                r.Vz -= t.Gravidade * dt;
                if (r.Altura == 0)
                {
                    r.Vz *= -t.Quique;
                    if (r.Vz < 1.2) r.Vz = 0;
                }
            }
            if (Tempo < r.Chegada) continue;
            if (r.V >= 1 && Avancar(m, r)) continue;
            r.V = 0;
            if (r.Altura > 0 || r.Vz > 0) continue;
            rolando.Remove(m);
            if (r.Local) BolaParou?.Invoke(m);
        }
    }

    /// <summary>Ninguém entra na trave: depois do gol, a bola volta ao meio da sala, se ainda estiver lá.</summary>
    public void VoltarAoMeio(Movel m, (int, int) trave)
    {
        if (Sala is not Sala s || !s.Moveis.Contains(m) || (m.X, m.Y) != trave || s.Apoio(s.Largura / 2, s.Fundo / 2) is not { } chao) return;
        rolando.Remove(m);
        Deslizar(m, (m.X, m.Y, m.Z), 700, 3);
        (m.X, m.Y, m.Z) = (s.Largura / 2, s.Fundo / 2, chao.Z);
        s.Mudou();
        BolaParou?.Invoke(m);
    }

    bool Avancar(Movel m, Rolagem r)
    {
        var s = Sala!;
        double? Piso(int x, int y)
        {
            if ((x, y) == s.Porta || Ocupada(x, y)) return null;
            var o = s.DeCima(x, y);
            if (o != null && o.Classe.StartsWith("fball_goal_")) return o.Z;
            return s.Apoio(x, y) is { Base: "std" } a && a.Z <= m.Z + r.Altura + .3 ? a.Z : null;
        }
        bool bx = r.Dx != 0 && Piso(m.X + r.Dx, m.Y) == null;
        bool by = r.Dy != 0 && Piso(m.X, m.Y + r.Dy) == null;
        if (bx || by || Piso(m.X + r.Dx, m.Y + r.Dy) == null)
        {
            if (bx || !by) r.Dx = -r.Dx;
            if (by || !bx) r.Dy = -r.Dy;
            r.V *= r.Tipo.Tabela;
            if (r.V < 1 || r.Dx != 0 && Piso(m.X + r.Dx, m.Y) == null ||
                r.Dy != 0 && Piso(m.X, m.Y + r.Dy) == null) return false;
        }
        int x = m.X + r.Dx, y = m.Y + r.Dy;
        if (Piso(x, y) is not double z) return false;
        var alvo = s.DeCima(x, y);
        if (alvo != null && TipoDe(alvo) is Tipo outro)
        {
            if (!rolando.ContainsKey(alvo) && alvo != Colocando?.Movel)
                rolando[alvo] = new(alvo, outro, r.Dx, r.Dy, r.V * .85, 0, r.Local);
            return false;
        }
        double distancia = r.Dx * r.Dy == 0 ? 1 : Math.Sqrt(2);
        double duracao = distancia / r.V;
        Deslizar(m, (m.X, m.Y, m.Z), duracao * 1000);
        r.Chegada = Tempo + duracao;
        r.V -= distancia * (r.Altura > 0 ? .15 : r.Tipo.Atrito) + duracao * .4;
        bool naTrave = alvo?.Classe.StartsWith("fball_goal_") == true;
        if (naTrave) r.V = 0;
        r.Casa = (m.X, m.Y, m.Z) = (x, y, z);
        s.Mudou();
        if (naTrave && r.Local) Gol?.Invoke(m, alvo!.Classe[11..12]);
        return true;
    }
}
