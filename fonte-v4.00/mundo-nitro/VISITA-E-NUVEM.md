# Visita de outras pessoas + mundo na nuvem — desenho e SQL para o dono aprovar

Módulos prontos (JS puro, sem dependência nova):

- `src/mundo-arquivo.mjs` — exportar/importar o mundo em arquivo JSON
  versionado e validado (móveis colocados/guardados/movidos, cômodos
  criados, inventário, visual). Sem servidor, sem conta, sem custo.
  O arquivo **não** leva código da equipe, credencial nem chave de API.
- `src/visita.mjs` — código de convite curto (`VISITA-XXXXXXXX`, ~40 bits,
  com validade), convite em texto/link, sessão ao vivo (publicar
  posição/ambiente/fala, ler quem está presente) e mundo na nuvem.

## O que funciona sem passo nenhum do dono

1. **Arquivo**: exportar o mundo, mandar o `.json`, a outra pessoa importa
   e passeia numa **cópia**. Não é ao vivo (dono e visitante não se veem).
2. **Visita ao vivo pelo caminho legado** (transporte `legado`): usa só
   `equipe_presenca`/`equipe_mensagens`, que já existem. A RLS dessas
   tabelas isola por `team_code = x-team-key`; o código de visita cria uma
   partição separada, então o visitante **não** enxerga a Sala da Equipe.
   Limites honestos, para o dono decidir sabendo:
   - sem identidade verificada: visitante pode fingir o nome, apagar
     linhas da visita e encher de fala (só dentro da visita);
   - **quebra na etapa 2 da sala segura** (quando o código compartilhado
     fechar, as tabelas legadas perdem acesso da chave pública);
   - presença/fala por consulta a cada ~2 s (REST), não instantâneo.
   O módulo recusa usar o código da equipe como código de visita.

## O que depende de um passo do dono (recomendado para visita ao vivo)

Aplicar **uma vez** o SQL abaixo no SQL Editor do Supabase, projeto
`agentes-superior` (o mesmo da sala; pré-requisito: etapa 1 da sala segura
já aplicada, pois usa `sala_exigir_dono()` e `sala_hash()` dela).
**Nada disto foi aplicado** — é proposta para aprovação. Sem custo novo e
sem conta nova: usa o projeto que já existe. Não precisa de servidor 24h:
o Supabase já fica no ar; o aplicativo consulta a cada poucos segundos.

O que o SQL cria, e por que é seguro:

- Tabelas `visitas`, `visita_participantes`, `mundo_nuvem` com RLS ligada
  e **nenhum acesso direto** para a chave pública (nem ler, nem escrever).
- Só funções `security definer` chamáveis, cada uma conferindo quem chama:
  - abrir/encerrar visita, publicar posição do dono e salvar/carregar o
    mundo na nuvem: **só o dono**, pela credencial individual da sala
    segura (`x-agent-credential`) — funcionário e visitante não conseguem;
  - entrar na visita: código de convite válido e dentro da validade;
    o banco guarda só o **resumo (hash)** do código e do token de cada
    visitante, nunca o valor de verdade;
  - publicar posição/fala e ler quem está presente: só com o **token
    individual** que o visitante recebeu ao entrar, e só dentro daquela
    visita, enquanto ela estiver aberta.
- Tetos no banco (não só no aplicativo): validade máxima 24 h, no máximo
  20 visitantes ativos, nome 2–24, fala até 140, coordenadas 0–63,
  ambiente em formato de código, visual só da lista pronta, mundo na
  nuvem até 512 KB e no formato esperado.
- Visitante não lê conversa/tarefas/mural/presença da equipe, não edita
  móvel, não salva mundo: ele só anda, aparece e fala em balão.
- O bucket público `equipe` **não** é usado para mundo nem visita: bucket
  público é legível por quem tiver o endereço e o envio hoje só pede a
  chave pública — guardar mundo privado ali seria expor o mundo.

Depois de aplicar, o caminho `rpc` de `src/visita.mjs` funciona sem mudar
código. Para desfazer: `drop table public.visitas, public.visita_participantes, public.mundo_nuvem cascade;`
e apagar as funções `visita_*`/`mundo_*` (não toca na Sala da Equipe).

## SQL exato (colar inteiro no SQL Editor, uma vez)

```sql
-- Agentes Superior — visita ao mundo + mundo na nuvem (proposta, 2026-12-27)
-- Pre-requisito: etapa 1 da sala segura aplicada (sala_exigir_dono/sala_hash).
-- Nenhuma tabela nova tem acesso direto da chave publica: so funcoes.

create table if not exists public.visitas (
  id bigint generated always as identity primary key,
  team_code text not null,
  codigo_hash text not null unique,
  expira_em timestamptz not null,
  encerrada boolean not null default false,
  criada timestamptz not null default now()
);
create index if not exists idx_visitas_team on public.visitas (team_code, encerrada, expira_em);

create table if not exists public.visita_participantes (
  id bigint generated always as identity primary key,
  visita_id bigint not null references public.visitas(id) on delete cascade,
  token_hash text unique,
  nome text not null,
  visual text not null default 'azul',
  eh_dono boolean not null default false,
  ambiente text not null default 'saguao',
  x int not null default 0 check (x between 0 and 63),
  y int not null default 0 check (y between 0 and 63),
  dir int not null default 2 check (dir between 0 and 7),
  fala text not null default '' check (char_length(fala) <= 140),
  fala_em timestamptz,
  visto_em timestamptz not null default now()
);
create unique index if not exists idx_visita_um_dono
  on public.visita_participantes (visita_id) where eh_dono;
create index if not exists idx_visita_participantes_visita
  on public.visita_participantes (visita_id, visto_em);

create table if not exists public.mundo_nuvem (
  team_code text primary key,
  mundo jsonb not null,
  atualizado_em timestamptz not null default now()
);

alter table public.visitas enable row level security;
alter table public.visita_participantes enable row level security;
alter table public.mundo_nuvem enable row level security;
revoke all on public.visitas from public, anon, authenticated;
revoke all on public.visita_participantes from public, anon, authenticated;
revoke all on public.mundo_nuvem from public, anon, authenticated;

-- Dono abre a visita (codigo gerado no aparelho; banco guarda so o hash).
create or replace function public.visita_criar(p_codigo text, p_validade_min int)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_dono record; v_expira timestamptz;
begin
  select * into v_dono from public.sala_exigir_dono();
  if p_codigo !~ '^VISITA-[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{8}$' then
    raise exception 'codigo de visita invalido' using errcode = '22023';
  end if;
  v_expira := now() + make_interval(mins => least(greatest(coalesce(p_validade_min,120),5),1440));
  update public.visitas set encerrada = true
   where team_code = v_dono.team_code and not encerrada;
  insert into public.visitas (team_code, codigo_hash, expira_em)
  values (v_dono.team_code, public.sala_hash(p_codigo), v_expira)
  on conflict (codigo_hash) do update
    set team_code = excluded.team_code, expira_em = excluded.expira_em, encerrada = false;
  return jsonb_build_object('expira_em', v_expira);
end $$;

create or replace function public.visita_encerrar()
returns void language plpgsql security definer set search_path = public as $$
declare v_dono record;
begin
  select * into v_dono from public.sala_exigir_dono();
  update public.visitas set encerrada = true
   where team_code = v_dono.team_code and not encerrada;
end $$;

-- Visitante entra: recebe token individual (banco guarda so o hash).
create or replace function public.visita_entrar(p_codigo text, p_nome text, p_visual text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_visita record; v_token text; v_id bigint; v_ativos int;
begin
  if char_length(trim(coalesce(p_nome,''))) not between 2 and 24 then
    raise exception 'nome deve ter de 2 a 24 letras' using errcode = '22023';
  end if;
  if coalesce(p_visual,'') not in ('azul','rosa','amarelo','roxo','verde','vermelho') then
    raise exception 'visual invalido' using errcode = '22023';
  end if;
  select * into v_visita from public.visitas
   where codigo_hash = public.sala_hash(coalesce(p_codigo,''))
     and not encerrada and expira_em > now();
  if not found then
    raise exception 'convite invalido, vencido ou encerrado' using errcode = '42501';
  end if;
  select count(*) into v_ativos from public.visita_participantes
   where visita_id = v_visita.id and not eh_dono
     and visto_em > now() - interval '30 seconds';
  if v_ativos >= 20 then
    raise exception 'visita cheia (maximo 20 pessoas)' using errcode = '42501';
  end if;
  v_token := 'vis_' || replace(gen_random_uuid()::text,'-','')
                    || replace(gen_random_uuid()::text,'-','');
  insert into public.visita_participantes (visita_id, token_hash, nome, visual)
  values (v_visita.id, public.sala_hash(v_token), trim(p_nome), p_visual)
  returning id into v_id;
  return jsonb_build_object('visitante_id', v_id, 'token', v_token,
                            'expira_em', v_visita.expira_em);
end $$;

create or replace function public.visita_publicar(
  p_token text, p_ambiente text, p_x int, p_y int, p_dir int, p_fala text)
returns void language plpgsql security definer set search_path = public as $$
declare v_n int;
begin
  if coalesce(p_ambiente,'') !~ '^[a-z0-9][a-z0-9_-]{0,39}$'
     or p_x not between 0 and 63 or p_y not between 0 and 63
     or p_dir not between 0 and 7 or char_length(coalesce(p_fala,'')) > 140 then
    raise exception 'posicao ou fala invalida' using errcode = '22023';
  end if;
  update public.visita_participantes p
     set ambiente = p_ambiente, x = p_x, y = p_y, dir = p_dir,
         fala = case when coalesce(p_fala,'') <> '' then p_fala else p.fala end,
         fala_em = case when coalesce(p_fala,'') <> '' then now() else p.fala_em end,
         visto_em = now()
    from public.visitas v
   where p.visita_id = v.id and not v.encerrada and v.expira_em > now()
     and p.token_hash = public.sala_hash(coalesce(p_token,''));
  get diagnostics v_n = row_count;
  if v_n = 0 then
    raise exception 'passe de visitante invalido ou visita encerrada' using errcode = '42501';
  end if;
end $$;

create or replace function public.visita_publicar_dono(
  p_ambiente text, p_x int, p_y int, p_dir int, p_fala text)
returns void language plpgsql security definer set search_path = public as $$
declare v_dono record; v_visita record;
begin
  select * into v_dono from public.sala_exigir_dono();
  if coalesce(p_ambiente,'') !~ '^[a-z0-9][a-z0-9_-]{0,39}$'
     or p_x not between 0 and 63 or p_y not between 0 and 63
     or p_dir not between 0 and 7 or char_length(coalesce(p_fala,'')) > 140 then
    raise exception 'posicao ou fala invalida' using errcode = '22023';
  end if;
  select * into v_visita from public.visitas
   where team_code = v_dono.team_code and not encerrada and expira_em > now()
   order by criada desc limit 1;
  if not found then
    raise exception 'nenhuma visita aberta' using errcode = '42501';
  end if;
  insert into public.visita_participantes
    (visita_id, nome, visual, eh_dono, ambiente, x, y, dir, fala, fala_em, visto_em)
  values (v_visita.id, v_dono.nome, 'verde', true, p_ambiente, p_x, p_y, p_dir,
          coalesce(p_fala,''), case when coalesce(p_fala,'') <> '' then now() end, now())
  on conflict (visita_id) where eh_dono do update
    set nome = excluded.nome, ambiente = excluded.ambiente, x = excluded.x,
        y = excluded.y, dir = excluded.dir,
        fala = case when excluded.fala <> '' then excluded.fala
                    else public.visita_participantes.fala end,
        fala_em = case when excluded.fala <> '' then now()
                       else public.visita_participantes.fala_em end,
        visto_em = now();
end $$;

create or replace function public.visita_ler(p_token text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_visita_id bigint; v_out jsonb;
begin
  select p.visita_id into v_visita_id
    from public.visita_participantes p
    join public.visitas v on v.id = p.visita_id
   where p.token_hash = public.sala_hash(coalesce(p_token,''))
     and not v.encerrada and v.expira_em > now();
  if v_visita_id is null then
    raise exception 'passe de visitante invalido ou visita encerrada' using errcode = '42501';
  end if;
  select coalesce(jsonb_agg(jsonb_build_object(
           'visitante_id', p.id, 'nome', p.nome, 'visual', p.visual,
           'eh_dono', p.eh_dono, 'ambiente', p.ambiente, 'x', p.x, 'y', p.y,
           'dir', p.dir, 'fala', p.fala, 'fala_em', p.fala_em,
           'visto_em', p.visto_em) order by p.id), '[]'::jsonb)
    into v_out
    from public.visita_participantes p
   where p.visita_id = v_visita_id
     and p.visto_em > now() - interval '30 seconds';
  return v_out;
end $$;

create or replace function public.visita_listar()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_dono record; v_out jsonb;
begin
  select * into v_dono from public.sala_exigir_dono();
  select coalesce(jsonb_agg(jsonb_build_object(
           'visitante_id', p.id, 'nome', p.nome, 'visual', p.visual,
           'eh_dono', p.eh_dono, 'ambiente', p.ambiente, 'x', p.x, 'y', p.y,
           'dir', p.dir, 'fala', p.fala, 'fala_em', p.fala_em,
           'visto_em', p.visto_em) order by p.id), '[]'::jsonb)
    into v_out
    from public.visita_participantes p
    join public.visitas v on v.id = p.visita_id
   where v.team_code = v_dono.team_code and not v.encerrada
     and v.expira_em > now()
     and p.visto_em > now() - interval '30 seconds';
  return v_out;
end $$;

create or replace function public.visita_sair(p_token text)
returns void language sql security definer set search_path = public as $$
  delete from public.visita_participantes
   where token_hash = public.sala_hash(coalesce(p_token,''))
$$;

-- Limpeza opcional (dono): apaga visitas vencidas/encerradas antigas.
create or replace function public.visita_limpar()
returns void language plpgsql security definer set search_path = public as $$
declare v_dono record;
begin
  select * into v_dono from public.sala_exigir_dono();
  delete from public.visitas
   where team_code = v_dono.team_code
     and (encerrada or expira_em < now() - interval '1 day');
end $$;

-- Mundo na nuvem: so o dono salva e carrega (sincroniza entre aparelhos dele).
create or replace function public.mundo_salvar(p_mundo jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_dono record; v_quando timestamptz;
begin
  select * into v_dono from public.sala_exigir_dono();
  if coalesce(p_mundo ->> 'formato','') <> 'agentes-superior-mundo'
     or pg_column_size(p_mundo) > 524288 then
    raise exception 'mundo invalido ou grande demais' using errcode = '22023';
  end if;
  insert into public.mundo_nuvem (team_code, mundo, atualizado_em)
  values (v_dono.team_code, p_mundo, now())
  on conflict (team_code) do update
    set mundo = excluded.mundo, atualizado_em = now()
  returning atualizado_em into v_quando;
  return jsonb_build_object('atualizado_em', v_quando);
end $$;

create or replace function public.mundo_carregar()
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_dono record; v_out jsonb;
begin
  select * into v_dono from public.sala_exigir_dono();
  select jsonb_build_object('mundo', mundo, 'atualizado_em', atualizado_em)
    into v_out from public.mundo_nuvem where team_code = v_dono.team_code;
  return v_out; -- null = ainda nao salvou na nuvem
end $$;

revoke all on function public.visita_criar(text,int) from public;
revoke all on function public.visita_encerrar() from public;
revoke all on function public.visita_entrar(text,text,text) from public;
revoke all on function public.visita_publicar(text,text,int,int,int,text) from public;
revoke all on function public.visita_publicar_dono(text,int,int,int,text) from public;
revoke all on function public.visita_ler(text) from public;
revoke all on function public.visita_listar() from public;
revoke all on function public.visita_sair(text) from public;
revoke all on function public.visita_limpar() from public;
revoke all on function public.mundo_salvar(jsonb) from public;
revoke all on function public.mundo_carregar() from public;
grant execute on function public.visita_criar(text,int) to anon, authenticated;
grant execute on function public.visita_encerrar() to anon, authenticated;
grant execute on function public.visita_entrar(text,text,text) to anon, authenticated;
grant execute on function public.visita_publicar(text,text,int,int,int,text) to anon, authenticated;
grant execute on function public.visita_publicar_dono(text,int,int,int,text) to anon, authenticated;
grant execute on function public.visita_ler(text) to anon, authenticated;
grant execute on function public.visita_listar() to anon, authenticated;
grant execute on function public.visita_sair(text) to anon, authenticated;
grant execute on function public.visita_limpar() to anon, authenticated;
grant execute on function public.mundo_salvar(jsonb) to anon, authenticated;
grant execute on function public.mundo_carregar() to anon, authenticated;
```

Conferência depois de aplicar (no SQL Editor):
`select proname from pg_proc where proname like 'visita_%' or proname like 'mundo_%';`
deve listar as 11 funções. Teste real: abrir visita no aplicativo,
entrar de outro aparelho com o convite, andar e falar dos dois lados.

## Como integrar na UI (outra frente)

Dono, botão "Convidar para visitar meu mundo":
1. `codigo = gerarCodigoVisita()`
2. RPC: `transporte.criarVisita(codigo, 120)`; legado: nada (a partição
   nasce na primeira publicação).
3. `convite = criarConvite({codigo, modo, supabaseUrl, chavePublica, nomeMundo})`
   → compartilhar `convite.texto` (WhatsApp etc.).
4. `sessao = criarSessaoVisita({transporte, eu:{id:'dono', nome:'Dono',
   visualId:'verde', ehDono:true}, aoAtualizar})`; `sessao.iniciar()`;
   a cada andar/trocar de ambiente do dono: `sessao.mover({ambiente,x,y,dir})`;
   balão do dono: `sessao.falar(texto)`.
5. `aoAtualizar({presentes, falasNovas})`: desenhar avatar de cada
   presente no ambiente dele (figura de `visualVisitante(p.visualId)`),
   andar até `x,y` com o pathfinding que já existe, balão para fala nova.
   Quem sumiu de `presentes` saiu/expirou: tirar o avatar.
6. Encerrar: `sessao.parar()` + `transporte.encerrarVisita()` (RPC) ou
   `transporte.encerrar()` (legado).

Visitante, botão "Visitar um mundo":
1. Colar convite → `lerConvite(texto)`; se `!completo`, pedir o convite
   inteiro. Se `conviteExpirado(convite)`, avisar e parar.
2. Escolher nome + visual (`VISUAIS_VISITANTE`).
3. RPC: `const eu = await transporte.entrar(codigo, nome, visualId)`.
   Legado: `eu = {id: gerarTokenVisitante(), nome, visualId}`.
4. Mesma `criarSessaoVisita` com `ehDono:false`; toque no chão anda e
   chama `sessao.mover(...)`; campo de fala chama `sessao.falar(...)`.
   Visitante não edita móvel nem entra na Sala da Equipe.

Mundo na nuvem / arquivo (botões em Ajustes ou no modo de edição):
- Exportar: baixar/compartilhar `serializarMundo(estadoEdicao, {visual, moedas})`
  com nome `nomeArquivoMundo()`.
- Importar: ler arquivo → `validarArquivoMundo(texto, {catalogoNomes, salasBase})`
  → mostrar `resumoMundo(r.estado)` + `r.avisos` e pedir confirmação
  (troca o mundo atual) → aplicar `r.estado`/`r.visual` e reaplicar na tela.
- Nuvem (depois do SQL): `transporte.salvarMundoNuvem(estado, extras)` /
  `transporte.carregarMundoNuvem(...)` — confirmar antes de trocar o
  mundo local pelo da nuvem, mostrando `atualizadoEm`.

## Riscos evitados

- Código da equipe e credenciais nunca vão no convite nem no arquivo
  (funções recusam esses campos); visitante nunca fala com a Sala da Equipe.
- Bucket público não guarda mundo privado nem visita.
- Nome/fala/posição do visitante são saneados e limitados nos dois lados
  (aplicativo e, no RPC, banco); a UI deve continuar escapando HTML ao
  desenhar nome/balão, como já faz na conversa.
- Presença só real e fresca (15 s no legado, 30 s no RPC): sem publicação,
  sem avatar — nada de visitante fantasma.
- Sem servidor 24h próprio, sem conta nova, sem custo novo no caminho
  arquivo e no legado; o RPC usa o Supabase que o dono já tem.
