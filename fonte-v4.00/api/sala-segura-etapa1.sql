-- =====================================================================
-- Agentes Superior PRO — SALA SEGURA (v1.5)
-- =====================================================================
-- O que muda: sai o código da equipe compartilhado (todo mundo com a
-- mesma senha, postando com o nome que quisesse) e entra identidade
-- verificada pelo banco:
--   * cada participante (dono + cada funcionário) tem credencial
--     INDIVIDUAL, guardada no banco só como resumo (hash SHA-256);
--   * a credencial pode ser revogada e trocada (rotacionada) pelo dono,
--     sem afetar os outros;
--   * nome/função de mensagem, mural e presença são preenchidos PELO
--     BANCO a partir da credencial — autor falso no corpo é ignorado;
--   * acesso mínimo por papel: dono, gerente, funcionário;
--   * registro auditável de quem fez o quê e quando, legível só pelo dono;
--   * team_code nunca aparece nas linhas lidas (leitura só pelas views
--     sala_* , que não têm essa coluna).
--
-- Como o funcionário se identifica em cada chamada (cabeçalhos):
--   apikey: <chave pública da sala>
--   Authorization: Bearer <chave pública da sala>
--   x-agent-credential: <credencial individual dele>
--   Content-Type: application/json
-- Endereços de leitura/escrita: /rest/v1/sala_mensagens, sala_tarefas,
-- sala_mural, sala_presenca, sala_agentes (sem team_code no filtro nem
-- no corpo, sem agente_id/autor_nome/funcao no corpo).
--
-- MIGRAÇÃO EM DUAS ETAPAS (não rode as duas de uma vez):
--   ETAPA 1 (aditiva): cria participantes, credenciais, registro,
--     funções e views seguras. A sala atual continua funcionando com o
--     código antigo enquanto o aplicativo v1.5 registra o dono e cada
--     funcionário e os crachás novos são colados nas contas.
--   ETAPA 2 (corte): só depois que dono, Muse Principal e funcionários
--     estiverem com credencial registrada e crachá novo testado. Fecha
--     o código compartilhado de vez: tabelas diretas sem acesso para a
--     chave pública, políticas antigas removidas, team_code sem padrão.
-- Rode cada etapa inteira de uma vez no SQL Editor do projeto
-- agentes-superior. Confira o resultado de cada etapa antes da próxima
-- (consultas de conferência no fim de cada etapa, comentadas).
-- =====================================================================


-- =====================================================================
-- ETAPA 1 — ADITIVA (não quebra a sala atual)
-- =====================================================================
begin;

-- Tarefa passa a guardar quem criou (preenchido pelo banco).
alter table public.equipe_tarefas
  add column if not exists criado_por text not null default '';

-- Participantes da equipe: quem é quem, com papel. Sem segredo aqui.
create table if not exists public.equipe_participantes (
  team_code text not null,
  agente_id text not null,
  nome text not null,
  funcao text not null default '',
  papel text not null check (papel in ('dono','gerente','funcionario')),
  criado timestamptz not null default now(),
  atualizado timestamptz not null default now(),
  primary key (team_code, agente_id)
);
-- Um dono só por equipe.
create unique index if not exists idx_equipe_um_dono
  on public.equipe_participantes (team_code) where papel = 'dono';

-- Credenciais individuais: SÓ o resumo (hash). A credencial de verdade
-- fica no aparelho do dono e na conta do funcionário (crachá dele).
-- Esta tabela não tem leitura para a chave pública: ninguém lista hashes.
create table if not exists public.equipe_credenciais (
  id bigint generated always as identity primary key,
  team_code text not null,
  agente_id text not null,
  credencial_hash text not null unique,
  ativa boolean not null default true,
  criada timestamptz not null default now(),
  revogada_em timestamptz,
  ultimo_uso timestamptz,
  foreign key (team_code, agente_id)
    references public.equipe_participantes (team_code, agente_id)
    on delete cascade
);
create unique index if not exists idx_equipe_credenciais_participante
  on public.equipe_credenciais (team_code, agente_id);

-- Registro auditável: quem fez o quê e quando. Leitura só pelo dono,
-- pela função sala_listar_registro. Sem texto de mensagem aqui.
create table if not exists public.equipe_registro (
  id bigint generated always as identity primary key,
  team_code text not null,
  agente_id text not null,
  papel text not null default '',
  acao text not null,
  tabela text not null default '',
  registro_id text not null default '',
  detalhe jsonb not null default '{}'::jsonb,
  criado timestamptz not null default now()
);
create index if not exists idx_equipe_registro_equipe
  on public.equipe_registro (team_code, criado desc);

-- Etapa da migração: 'preparacao' (sala antiga ainda aberta) ou
-- 'segura' (código compartilhado fechado, etapa 2).
create table if not exists public.equipe_seguranca_config (
  id int primary key check (id = 1),
  etapa text not null default 'preparacao'
    check (etapa in ('preparacao','segura'))
);
insert into public.equipe_seguranca_config (id, etapa)
values (1, 'preparacao') on conflict (id) do nothing;

alter table public.equipe_participantes enable row level security;
alter table public.equipe_credenciais enable row level security;
alter table public.equipe_registro enable row level security;
alter table public.equipe_seguranca_config enable row level security;
-- Nenhum acesso direto para a chave pública nestas tabelas.
revoke all on public.equipe_participantes from public, anon, authenticated;
revoke all on public.equipe_credenciais from public, anon, authenticated;
revoke all on public.equipe_registro from public, anon, authenticated;
revoke all on public.equipe_seguranca_config from public, anon, authenticated;

-- Schema privado: nao e exposto pelo PostgREST, entao funcao aqui nao
-- vira endereco chamavel de fora (nao vaza team_code em RPC).
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated;

-- ---------- funções internas (dono postgres, leem sem expor) ----------

create or replace function public.sala_cabecalho(p_nome text)
returns text
language plpgsql stable
set search_path = public
as $$
declare v text := current_setting('request.headers', true);
begin
  if v is null or v = '' then return ''; end if;
  return coalesce((v::json ->> p_nome), '');
end $$;

create or replace function public.sala_hash(p_credencial text)
returns text
language sql immutable
set search_path = public
as $$
  select encode(sha256(convert_to(coalesce(p_credencial,''), 'UTF8')), 'hex')
$$;

-- Quem está chamando, conferido pela credencial individual ativa.
-- Sem credencial válida = nenhuma linha (não lê, não escreve).
create or replace function private.sala_participante_atual()
returns table (team_code text, agente_id text, nome text, funcao text, papel text)
language sql stable security definer
set search_path = public
as $$
  select p.team_code, p.agente_id, p.nome, p.funcao, p.papel
  from public.equipe_credenciais c
  join public.equipe_participantes p
    on p.team_code = c.team_code and p.agente_id = c.agente_id
  where c.ativa
    and length(public.sala_cabecalho('x-agent-credential')) >= 32
    and c.credencial_hash = public.sala_hash(public.sala_cabecalho('x-agent-credential'))
  limit 1
$$;

create or replace function public.sala_exigir_participante()
returns table (team_code text, agente_id text, nome text, funcao text, papel text)
language plpgsql stable security definer
set search_path = public
as $$
declare r record;
begin
  select * into r from private.sala_participante_atual();
  if not found then
    raise exception 'credencial individual invalida, revogada ou ausente'
      using errcode = '42501';
  end if;
  return query select r.team_code, r.agente_id, r.nome, r.funcao, r.papel;
end $$;

create or replace function public.sala_exigir_dono()
returns table (team_code text, agente_id text, nome text, funcao text, papel text)
language plpgsql stable security definer
set search_path = public
as $$
declare r record;
begin
  select * into r from public.sala_exigir_participante();
  if r.papel <> 'dono' then
    raise exception 'so o dono pode fazer isso' using errcode = '42501';
  end if;
  return query select r.team_code, r.agente_id, r.nome, r.funcao, r.papel;
end $$;

create or replace function public.sala_registrar(
  p_team text, p_agente text, p_papel text, p_acao text,
  p_tabela text, p_registro text, p_detalhe jsonb)
returns void
language sql security definer
set search_path = public
as $$
  insert into public.equipe_registro
    (team_code, agente_id, papel, acao, tabela, registro_id, detalhe)
  values (p_team, p_agente, coalesce(p_papel,''), p_acao,
          coalesce(p_tabela,''), coalesce(p_registro,''),
          coalesce(p_detalhe,'{}'::jsonb))
$$;

-- ---------- funções chamadas pelo aplicativo (RPC) ----------

-- Estado da sala + quem eu sou com esta credencial (sem vazar nada).
create or replace function public.sala_estado()
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_etapa text;
  r record;
begin
  select etapa into v_etapa from public.equipe_seguranca_config where id = 1;
  select * into r from private.sala_participante_atual();
  if found then
    update public.equipe_credenciais
       set ultimo_uso = now()
     where credencial_hash = public.sala_hash(public.sala_cabecalho('x-agent-credential'))
       and ativa;
    return jsonb_build_object('etapa', coalesce(v_etapa,'preparacao'),
      'autenticado', true, 'agente_id', r.agente_id,
      'nome', r.nome, 'funcao', r.funcao, 'papel', r.papel);
  end if;
  return jsonb_build_object('etapa', coalesce(v_etapa,'preparacao'),
    'autenticado', false);
end $$;

-- Registro do dono, UMA vez. A prova inicial é o código antigo da
-- equipe (cabeçalho x-team-key), que só o aparelho do dono tem.
-- Depois que o dono existe, esta porta fecha para sempre.
create or replace function public.sala_registrar_dono(
  p_nome text, p_funcao text, p_credencial text)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_team text := public.sala_cabecalho('x-team-key');
  v_etapa text;
begin
  select etapa into v_etapa from public.equipe_seguranca_config where id = 1;
  if coalesce(v_etapa,'') <> 'preparacao' then
    raise exception 'registro do dono fechado' using errcode = '42501';
  end if;
  if length(v_team) < 8 then
    raise exception 'codigo antigo da equipe ausente' using errcode = '42501';
  end if;
  if coalesce(p_credencial,'') !~ '^asup_[A-Za-z0-9_-]{43}$' then
    raise exception 'credencial fora do formato gerado pelo aplicativo' using errcode = '22023';
  end if;
  if exists (select 1 from public.equipe_participantes where papel = 'dono') then
    raise exception 'dono ja registrado nesta equipe' using errcode = '42501';
  end if;
  -- A equipe precisa ja existir na sala atual: codigo inventado nao
  -- cria dono de equipe fantasma.
  if not (exists (select 1 from public.agentes where team_code = v_team)
       or exists (select 1 from public.equipe_mensagens where team_code = v_team)
       or exists (select 1 from public.equipe_tarefas where team_code = v_team)
       or exists (select 1 from public.equipe_presenca where team_code = v_team)) then
    raise exception 'equipe nao encontrada na sala atual' using errcode = '42501';
  end if;
  insert into public.equipe_participantes (team_code, agente_id, nome, funcao, papel)
  values (v_team, 'dono', coalesce(nullif(trim(p_nome),''),'Dono'),
          coalesce(nullif(trim(p_funcao),''),'Dono'), 'dono');
  insert into public.equipe_credenciais (team_code, agente_id, credencial_hash)
  values (v_team, 'dono', public.sala_hash(p_credencial));
  perform public.sala_registrar(v_team, 'dono', 'dono',
    'dono_registrado', 'equipe_participantes', 'dono', '{}'::jsonb);
  return jsonb_build_object('ok', true, 'agente_id', 'dono', 'papel', 'dono');
end $$;

-- Dono registra um funcionário/gerente com a credencial dele, ou troca
-- (rotaciona) a credencial: a antiga para de valer na hora.
create or replace function public.sala_registrar_participante(
  p_agente_id text, p_nome text, p_funcao text, p_papel text, p_credencial text)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  d record;
  v_existia boolean;
begin
  select * into d from public.sala_exigir_dono();
  if p_papel is null or p_papel not in ('gerente','funcionario') then
    raise exception 'papel invalido' using errcode = '22023';
  end if;
  if coalesce(p_agente_id,'') !~ '^[A-Za-z0-9_-]{1,80}$'
     or lower(p_agente_id) = 'dono' then
    raise exception 'identificador invalido' using errcode = '22023';
  end if;
  if coalesce(p_credencial,'') !~ '^asup_[A-Za-z0-9_-]{43}$' then
    raise exception 'credencial fora do formato gerado pelo aplicativo' using errcode = '22023';
  end if;
  v_existia := exists (select 1 from public.equipe_participantes
                        where team_code = d.team_code and agente_id = p_agente_id);
  insert into public.equipe_participantes (team_code, agente_id, nome, funcao, papel)
  values (d.team_code, p_agente_id,
          coalesce(nullif(trim(p_nome),''), p_agente_id),
          coalesce(p_funcao,''), p_papel)
  on conflict (team_code, agente_id) do update
    set nome = excluded.nome, funcao = excluded.funcao,
        papel = excluded.papel, atualizado = now();
  insert into public.agentes (team_code, id, nome, funcao)
  values (d.team_code, p_agente_id,
          coalesce(nullif(trim(p_nome),''), p_agente_id),
          coalesce(p_funcao,''))
  on conflict (team_code, id) do nothing;
  delete from public.equipe_credenciais
   where team_code = d.team_code and agente_id = p_agente_id;
  begin
    insert into public.equipe_credenciais (team_code, agente_id, credencial_hash)
    values (d.team_code, p_agente_id, public.sala_hash(p_credencial));
  exception when unique_violation then
    raise exception 'credencial ja usada por outro participante'
      using errcode = '23505';
  end;
  perform public.sala_registrar(d.team_code, d.agente_id, d.papel,
    case when v_existia then 'credencial_trocada' else 'participante_registrado' end,
    'equipe_participantes', p_agente_id,
    jsonb_build_object('nome', p_nome, 'funcao', p_funcao, 'papel', p_papel));
  return jsonb_build_object('ok', true, 'agente_id', p_agente_id, 'papel', p_papel);
end $$;

-- Dono atualiza nome/função/papel sem mexer na credencial.
create or replace function public.sala_atualizar_participante(
  p_agente_id text, p_nome text, p_funcao text, p_papel text)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare d record;
begin
  select * into d from public.sala_exigir_dono();
  if p_agente_id = 'dono' then
    update public.equipe_participantes
       set nome = coalesce(nullif(trim(p_nome),''), nome),
           funcao = coalesce(nullif(trim(p_funcao),''), funcao),
           atualizado = now()
     where team_code = d.team_code and agente_id = 'dono';
  else
    if p_papel is null or p_papel not in ('gerente','funcionario') then
      raise exception 'papel invalido' using errcode = '22023';
    end if;
    update public.equipe_participantes
       set nome = coalesce(nullif(trim(p_nome),''), nome),
           funcao = coalesce(p_funcao, funcao), papel = p_papel,
           atualizado = now()
     where team_code = d.team_code and agente_id = p_agente_id;
    if not found then
      raise exception 'participante nao registrado' using errcode = 'P0002';
    end if;
  end if;
  perform public.sala_registrar(d.team_code, d.agente_id, d.papel,
    'participante_atualizado', 'equipe_participantes', p_agente_id,
    jsonb_build_object('nome', p_nome, 'funcao', p_funcao, 'papel', p_papel));
  return jsonb_build_object('ok', true, 'agente_id', p_agente_id);
end $$;

-- Dono revoga (p_ativa=false) ou reativa (true) um funcionário.
create or replace function public.sala_definir_ativa(
  p_agente_id text, p_ativa boolean)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare d record;
begin
  select * into d from public.sala_exigir_dono();
  if p_ativa is null then
    raise exception 'situacao ausente' using errcode = '22023';
  end if;
  if lower(coalesce(p_agente_id,'')) = 'dono' then
    raise exception 'a credencial do dono nao se revoga por aqui'
      using errcode = '42501';
  end if;
  update public.equipe_credenciais
     set ativa = p_ativa,
         revogada_em = case when p_ativa then null else now() end
   where team_code = d.team_code and agente_id = p_agente_id;
  if not found then
    raise exception 'participante nao registrado' using errcode = 'P0002';
  end if;
  if not p_ativa then
    delete from public.equipe_presenca
     where team_code = d.team_code and agente_id = p_agente_id;
  end if;
  perform public.sala_registrar(d.team_code, d.agente_id, d.papel,
    case when p_ativa then 'credencial_reativada' else 'credencial_revogada' end,
    'equipe_credenciais', p_agente_id, '{}'::jsonb);
  return jsonb_build_object('ok', true, 'agente_id', p_agente_id, 'ativa', p_ativa);
end $$;

-- Lista de participantes para a tela do dono (sem hash, sem segredo).
create or replace function public.sala_listar_participantes()
returns table (agente_id text, nome text, funcao text, papel text,
               ativa boolean, credencial_criada timestamptz,
               revogada_em timestamptz, ultimo_uso timestamptz)
language plpgsql stable security definer
set search_path = public
as $$
declare d record;
begin
  select * into d from public.sala_exigir_dono();
  return query
    select p.agente_id, p.nome, p.funcao, p.papel,
           coalesce(c.ativa, false), c.criada, c.revogada_em, c.ultimo_uso
    from public.equipe_participantes p
    left join public.equipe_credenciais c
      on c.team_code = p.team_code and c.agente_id = p.agente_id
    where p.team_code = d.team_code
    order by case p.papel when 'dono' then 0 when 'gerente' then 1 else 2 end,
             p.nome;
end $$;

-- Registro auditável: só o dono lê, só da equipe dele.
create or replace function public.sala_listar_registro(p_limite int default 100)
returns table (id bigint, agente_id text, papel text, acao text,
               tabela text, registro_id text, detalhe jsonb,
               criado timestamptz)
language plpgsql stable security definer
set search_path = public
as $$
declare d record;
begin
  select * into d from public.sala_exigir_dono();
  return query
    select r.id, r.agente_id, r.papel, r.acao, r.tabela,
           r.registro_id, r.detalhe, r.criado
    from public.equipe_registro r
    where r.team_code = d.team_code
    order by r.id desc
    limit greatest(1, least(coalesce(p_limite,100), 500));
end $$;

-- Apagar a própria equipe inteira (teste descartável / recomeço).
-- Só o dono, com confirmação escrita. Apaga dados, credenciais e registro.
create or replace function public.sala_apagar_minha_equipe(p_confirmacao text)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare d record;
begin
  select * into d from public.sala_exigir_dono();
  if coalesce(p_confirmacao,'') <> 'APAGAR' then
    raise exception 'confirmacao ausente' using errcode = '22023';
  end if;
  delete from public.equipe_mensagens where team_code = d.team_code;
  delete from public.equipe_tarefas where team_code = d.team_code;
  delete from public.equipe_mural where team_code = d.team_code;
  delete from public.equipe_presenca where team_code = d.team_code;
  delete from public.agentes where team_code = d.team_code;
  delete from public.equipe_registro where team_code = d.team_code;
  delete from public.equipe_credenciais where team_code = d.team_code;
  delete from public.equipe_participantes where team_code = d.team_code;
  -- O registro da exclusao fica, fora da equipe apagada.
  insert into public.equipe_registro
    (team_code, agente_id, papel, acao, tabela, registro_id)
  values (d.team_code, 'dono', 'dono', 'equipe_apagada',
          'equipe_participantes', 'dono');
  return jsonb_build_object('ok', true);
end $$;

-- Dono troca a propria credencial provando a atual.
create or replace function public.sala_trocar_credencial_dono(p_credencial text)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare d record;
begin
  select * into d from public.sala_exigir_dono();
  if coalesce(p_credencial,'') !~ '^asup_[A-Za-z0-9_-]{43}$' then
    raise exception 'credencial fora do formato gerado pelo aplicativo'
      using errcode = '22023';
  end if;
  begin
    update public.equipe_credenciais
       set credencial_hash = public.sala_hash(p_credencial),
           ativa = true, revogada_em = null, criada = now()
     where team_code = d.team_code and agente_id = 'dono';
  exception when unique_violation then
    raise exception 'credencial ja usada por outro participante'
      using errcode = '23505';
  end;
  perform public.sala_registrar(d.team_code, 'dono', 'dono',
    'credencial_dono_trocada', 'equipe_credenciais', 'dono', '{}'::jsonb);
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.sala_cabecalho(text) from public, anon, authenticated;
revoke all on function public.sala_hash(text) from public, anon, authenticated;
-- participante_atual fica no schema privado (fora do PostgREST): as
-- views precisam dela para filtrar a equipe, mas ela nao vira RPC
-- chamavel de fora, entao nao entrega team_code a funcionario nenhum.
revoke all on function private.sala_participante_atual() from public;
grant execute on function private.sala_participante_atual() to anon, authenticated;
revoke all on function public.sala_exigir_participante() from public, anon, authenticated;
revoke all on function public.sala_exigir_dono() from public, anon, authenticated;
revoke all on function public.sala_registrar(text,text,text,text,text,text,jsonb)
  from public, anon, authenticated;
grant execute on function public.sala_estado() to anon, authenticated;
grant execute on function public.sala_registrar_dono(text,text,text) to anon, authenticated;
grant execute on function public.sala_registrar_participante(text,text,text,text,text) to anon, authenticated;
grant execute on function public.sala_atualizar_participante(text,text,text,text) to anon, authenticated;
grant execute on function public.sala_definir_ativa(text,boolean) to anon, authenticated;
grant execute on function public.sala_listar_participantes() to anon, authenticated;
grant execute on function public.sala_listar_registro(int) to anon, authenticated;
grant execute on function public.sala_apagar_minha_equipe(text) to anon, authenticated;
grant execute on function public.sala_trocar_credencial_dono(text) to anon, authenticated;
-- RPCs nao ficam executaveis por PUBLIC alem de anon/authenticated.
revoke execute on function public.sala_estado() from public;
revoke execute on function public.sala_registrar_dono(text,text,text) from public;
revoke execute on function public.sala_registrar_participante(text,text,text,text,text) from public;
revoke execute on function public.sala_atualizar_participante(text,text,text,text) from public;
revoke execute on function public.sala_definir_ativa(text,boolean) from public;
revoke execute on function public.sala_listar_participantes() from public;
revoke execute on function public.sala_listar_registro(int) from public;
revoke execute on function public.sala_apagar_minha_equipe(text) from public;
revoke execute on function public.sala_trocar_credencial_dono(text) from public;

-- ---------- views seguras (sem team_code, identidade pelo banco) ----------

create or replace view public.sala_mensagens
with (security_barrier = true) as
  select m.id, m.agente_id, m.autor_nome, m.funcao, m.tipo, m.texto, m.criado
  from public.equipe_mensagens m
  where exists (select 1 from private.sala_participante_atual() p
                 where p.team_code = m.team_code);

create or replace view public.sala_tarefas
with (security_barrier = true) as
  select t.id, t.titulo, t.descricao, t.agente_id, t.status,
         t.criado, t.atualizado, t.criado_por
  from public.equipe_tarefas t
  where exists (select 1 from private.sala_participante_atual() p
                 where p.team_code = t.team_code);

create or replace view public.sala_mural
with (security_barrier = true) as
  select m.id, m.agente_id, m.autor_nome, m.titulo, m.conteudo, m.link, m.criado
  from public.equipe_mural m
  where exists (select 1 from private.sala_participante_atual() p
                 where p.team_code = m.team_code);

create or replace view public.sala_presenca
with (security_barrier = true) as
  select pr.agente_id, pr.status, pr.atividade, pr.visto_em
  from public.equipe_presenca pr
  where exists (select 1 from private.sala_participante_atual() p
                 where p.team_code = pr.team_code);

create or replace view public.sala_agentes
with (security_barrier = true) as
  select a.id, a.nome, a.plataforma, a.funcao, a.missao, a.cor, a.status, a.atualizado
  from public.agentes a
  where exists (select 1 from private.sala_participante_atual() p
                 where p.team_code = a.team_code);

-- Escrita nas views: gatilhos conferem a credencial e preenchem a
-- identidade pelo banco. agente_id/autor_nome/funcao vindos no corpo
-- são ignorados (mensagem/mural/presença são sempre de quem chamou).

create or replace function public.sala_mensagens_escrita()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare r record; v_id bigint; v_criado timestamptz;
begin
  select * into r from public.sala_exigir_participante();
  if tg_op = 'INSERT' then
    if length(trim(coalesce(new.texto,''))) = 0
       or length(new.texto) > 8000 then
      raise exception 'mensagem vazia ou longa demais' using errcode = '22023';
    end if;
    if coalesce(nullif(new.tipo,''),'mensagem') not in ('mensagem','sistema')
       or (new.tipo = 'sistema' and r.papel not in ('dono','gerente')) then
      raise exception 'tipo de mensagem invalido' using errcode = '22023';
    end if;
    new.tipo := coalesce(nullif(new.tipo,''),'mensagem');
    insert into public.equipe_mensagens
      (team_code, agente_id, autor_nome, funcao, tipo, texto)
    values (r.team_code, r.agente_id, r.nome, r.funcao,
            coalesce(nullif(new.tipo,''),'mensagem'), new.texto)
    returning id, criado into v_id, v_criado;
    new.id := v_id; new.agente_id := r.agente_id;
    new.autor_nome := r.nome; new.funcao := r.funcao; new.criado := v_criado;
    perform public.sala_registrar(r.team_code, r.agente_id, r.papel,
      'mensagem_enviada', 'equipe_mensagens', v_id::text,
      jsonb_build_object('tipo', coalesce(nullif(new.tipo,''),'mensagem')));
    return new;
  elsif tg_op = 'UPDATE' then
    if r.papel <> 'dono' then
      raise exception 'so o dono edita mensagem' using errcode = '42501';
    end if;
    if new.id is distinct from old.id
       or length(trim(coalesce(new.texto,''))) = 0
       or length(new.texto) > 8000 then
      raise exception 'mensagem invalida' using errcode = '22023';
    end if;
    update public.equipe_mensagens set texto = new.texto
     where id = old.id and team_code = r.team_code
     returning agente_id, autor_nome, funcao, tipo, criado
       into new.agente_id, new.autor_nome, new.funcao, new.tipo, new.criado;
    if not found then raise exception 'mensagem nao encontrada' using errcode = 'P0002'; end if;
    perform public.sala_registrar(r.team_code, r.agente_id, r.papel,
      'mensagem_editada', 'equipe_mensagens', old.id::text, '{}'::jsonb);
    return new;
  else
    if r.papel <> 'dono' then
      raise exception 'so o dono apaga mensagem' using errcode = '42501';
    end if;
    delete from public.equipe_mensagens
     where id = old.id and team_code = r.team_code;
    if not found then raise exception 'mensagem nao encontrada' using errcode = 'P0002'; end if;
    perform public.sala_registrar(r.team_code, r.agente_id, r.papel,
      'mensagem_apagada', 'equipe_mensagens', old.id::text, '{}'::jsonb);
    return old;
  end if;
end $$;

create or replace function public.sala_mural_escrita()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare r record; v_id bigint; v_criado timestamptz; v_autor text;
begin
  select * into r from public.sala_exigir_participante();
  if tg_op = 'INSERT' then
    if length(trim(coalesce(new.titulo,''))) = 0
       or length(new.titulo) > 200 or length(coalesce(new.conteudo,'')) > 8000
       or (coalesce(new.link,'') <> '' and new.link !~ '^https?://') then
      raise exception 'item do mural invalido' using errcode = '22023';
    end if;
    new.conteudo := coalesce(new.conteudo,'');
    new.link := coalesce(new.link,'');
    insert into public.equipe_mural
      (team_code, agente_id, autor_nome, titulo, conteudo, link)
    values (r.team_code, r.agente_id, r.nome, new.titulo,
            coalesce(new.conteudo,''), coalesce(new.link,''))
    returning id, criado into v_id, v_criado;
    new.id := v_id; new.agente_id := r.agente_id;
    new.autor_nome := r.nome; new.criado := v_criado;
    perform public.sala_registrar(r.team_code, r.agente_id, r.papel,
      'mural_publicado', 'equipe_mural', v_id::text,
      jsonb_build_object('titulo', new.titulo));
    return new;
  end if;
  select agente_id into v_autor from public.equipe_mural
   where id = old.id and team_code = r.team_code;
  if not found then raise exception 'item do mural nao encontrado' using errcode = 'P0002'; end if;
  if v_autor <> r.agente_id and r.papel not in ('dono','gerente') then
    raise exception 'so o autor, o gerente ou o dono mexe neste item'
      using errcode = '42501';
  end if;
  if tg_op = 'UPDATE' then
    if new.id is distinct from old.id
       or length(trim(coalesce(new.titulo,''))) = 0
       or length(new.titulo) > 200 or length(coalesce(new.conteudo,'')) > 8000
       or (coalesce(new.link,'') <> '' and new.link !~ '^https?://') then
      raise exception 'item do mural invalido' using errcode = '22023';
    end if;
    update public.equipe_mural
       set titulo = new.titulo, conteudo = coalesce(new.conteudo,''),
           link = coalesce(new.link,'')
     where id = old.id and team_code = r.team_code
     returning autor_nome, criado into new.autor_nome, new.criado;
    if not found then raise exception 'item do mural nao encontrado' using errcode = 'P0002'; end if;
    perform public.sala_registrar(r.team_code, r.agente_id, r.papel,
      'mural_editado', 'equipe_mural', old.id::text,
      jsonb_build_object('titulo', new.titulo));
    new.agente_id := v_autor;
    return new;
  else
    delete from public.equipe_mural where id = old.id and team_code = r.team_code;
    if not found then raise exception 'item do mural nao encontrado' using errcode = 'P0002'; end if;
    perform public.sala_registrar(r.team_code, r.agente_id, r.papel,
      'mural_apagado', 'equipe_mural', old.id::text, '{}'::jsonb);
    return old;
  end if;
end $$;

create or replace function public.sala_presenca_escrita()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare r record; v_status_antigo text;
begin
  select * into r from public.sala_exigir_participante();
  if tg_op = 'DELETE' then
    if old.agente_id <> r.agente_id and r.papel <> 'dono' then
      raise exception 'presenca e so a propria' using errcode = '42501';
    end if;
    delete from public.equipe_presenca
     where team_code = r.team_code and agente_id = old.agente_id;
    perform public.sala_registrar(r.team_code, r.agente_id, r.papel,
      'presenca_apagada', 'equipe_presenca', old.agente_id, '{}'::jsonb);
    return old;
  end if;
  if tg_op = 'UPDATE' and old.agente_id <> r.agente_id then
    raise exception 'presenca e so a propria' using errcode = '42501';
  end if;
  if length(coalesce(new.atividade,'')) > 200 then
    raise exception 'atividade longa demais' using errcode = '22023';
  end if;
  if coalesce(new.status,'') not in
     ('lendo','processando','respondendo','digitando','trabalhando','ativo') then
    raise exception 'status de presenca invalido' using errcode = '22023';
  end if;
  select status into v_status_antigo from public.equipe_presenca
   where team_code = r.team_code and agente_id = r.agente_id;
  -- Presença é sempre a própria: agente_id do corpo é ignorado.
  insert into public.equipe_presenca
    (team_code, agente_id, status, atividade, visto_em)
  values (r.team_code, r.agente_id, new.status,
          coalesce(new.atividade,''), now())
  on conflict (team_code, agente_id) do update
    set status = excluded.status, atividade = excluded.atividade,
        visto_em = now();
  new.agente_id := r.agente_id; new.visto_em := now();
  -- Registro só quando o passo muda (não a cada repetição de minuto).
  if v_status_antigo is distinct from new.status then
    perform public.sala_registrar(r.team_code, r.agente_id, r.papel,
      'presenca', 'equipe_presenca', r.agente_id,
      jsonb_build_object('status', new.status,
                         'atividade', coalesce(new.atividade,'')));
  end if;
  return new;
end $$;

create or replace function public.sala_tarefas_escrita()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare r record; v_old record;
begin
  select * into r from public.sala_exigir_participante();
  if coalesce(new.status,'a_fazer') not in ('a_fazer','fazendo','concluida')
     and tg_op <> 'DELETE' then
    raise exception 'status de tarefa invalido' using errcode = '22023';
  end if;
  if tg_op = 'INSERT' then
    if r.papel not in ('dono','gerente') then
      raise exception 'so o dono ou o gerente cria tarefa' using errcode = '42501';
    end if;
    if coalesce(new.id,'') = '' or length(new.id) > 120
       or length(trim(coalesce(new.titulo,''))) = 0
       or length(new.titulo) > 300
       or length(coalesce(new.descricao,'')) > 4000 then
      raise exception 'tarefa invalida' using errcode = '22023';
    end if;
    new.descricao := coalesce(new.descricao,'');
    new.agente_id := coalesce(new.agente_id,'');
    new.status := coalesce(new.status,'a_fazer');
    if coalesce(new.agente_id,'') <> '' and not exists (
        select 1 from public.equipe_participantes p
        join public.equipe_credenciais c
          on c.team_code = p.team_code and c.agente_id = p.agente_id and c.ativa
         where p.team_code = r.team_code and p.agente_id = new.agente_id) then
      raise exception 'responsavel nao registrado ou revogado' using errcode = '22023';
    end if;
    begin
      insert into public.equipe_tarefas
        (team_code, id, titulo, descricao, agente_id, status, criado_por, atualizado)
      values (r.team_code, new.id, new.titulo, new.descricao,
              new.agente_id, new.status, r.agente_id, now())
      returning criado, atualizado into new.criado, new.atualizado;
    exception when unique_violation then
      raise exception 'tarefa ja existe' using errcode = '23505';
    end;
    new.criado_por := r.agente_id;
    perform public.sala_registrar(r.team_code, r.agente_id, r.papel,
      'tarefa_criada', 'equipe_tarefas', new.id,
      jsonb_build_object('titulo', new.titulo, 'agente_id', new.agente_id,
                         'status', coalesce(new.status,'a_fazer')));
    return new;
  end if;
  select * into v_old from public.equipe_tarefas
   where team_code = r.team_code and id = old.id;
  if not found then raise exception 'tarefa nao encontrada' using errcode = 'P0002'; end if;
  if tg_op = 'DELETE' then
    if r.papel not in ('dono','gerente') then
      raise exception 'so o dono ou o gerente apaga tarefa' using errcode = '42501';
    end if;
    delete from public.equipe_tarefas
     where team_code = r.team_code and id = old.id;
    perform public.sala_registrar(r.team_code, r.agente_id, r.papel,
      'tarefa_apagada', 'equipe_tarefas', old.id,
      jsonb_build_object('titulo', v_old.titulo));
    return old;
  end if;
  -- UPDATE
  if r.papel in ('dono','gerente') then
    if coalesce(new.agente_id,'') <> '' and not exists (
        select 1 from public.equipe_participantes p
        join public.equipe_credenciais c
          on c.team_code = p.team_code and c.agente_id = p.agente_id and c.ativa
         where p.team_code = r.team_code and p.agente_id = new.agente_id) then
      raise exception 'responsavel nao registrado ou revogado' using errcode = '22023';
    end if;
    update public.equipe_tarefas
       set titulo = new.titulo, descricao = coalesce(new.descricao,''),
           agente_id = coalesce(new.agente_id,''),
           status = coalesce(new.status, v_old.status), atualizado = now()
     where team_code = r.team_code and id = old.id
     returning atualizado into new.atualizado;
  elsif v_old.agente_id = r.agente_id then
    -- Funcionário responsável só muda a situação da própria tarefa.
    if new.titulo is distinct from v_old.titulo
       or coalesce(new.descricao,'') is distinct from v_old.descricao
       or coalesce(new.agente_id,'') is distinct from v_old.agente_id then
      raise exception 'funcionario so muda a situacao da propria tarefa'
        using errcode = '42501';
    end if;
    update public.equipe_tarefas
       set status = coalesce(new.status, v_old.status), atualizado = now()
     where team_code = r.team_code and id = old.id
     returning atualizado into new.atualizado;
  else
    raise exception 'tarefa de outro funcionario' using errcode = '42501';
  end if;
  new.criado := v_old.criado; new.criado_por := v_old.criado_por;
  perform public.sala_registrar(r.team_code, r.agente_id, r.papel,
    'tarefa_atualizada', 'equipe_tarefas', old.id,
    jsonb_build_object('titulo', new.titulo,
                       'status', coalesce(new.status, v_old.status),
                       'agente_id', coalesce(new.agente_id, v_old.agente_id)));
  return new;
end $$;

create or replace function public.sala_agentes_escrita()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare r record;
begin
  select * into r from public.sala_exigir_dono();
  if tg_op = 'INSERT' then
    if coalesce(new.id,'') = '' or length(new.id) > 120
       or length(trim(coalesce(new.nome,''))) = 0 or length(new.nome) > 120 then
      raise exception 'agente invalido' using errcode = '22023';
    end if;
    new.plataforma := coalesce(nullif(new.plataforma,''),'muse');
    new.funcao := coalesce(new.funcao,'');
    new.missao := coalesce(new.missao,'');
    new.cor := coalesce(nullif(new.cor,''),'#a6f750');
    new.status := coalesce(nullif(new.status,''),'ativo');
    begin
    insert into public.agentes
      (team_code, id, nome, plataforma, funcao, missao, cor, status, atualizado)
    values (r.team_code, new.id, new.nome,
            coalesce(nullif(new.plataforma,''),'muse'),
            coalesce(new.funcao,''), coalesce(new.missao,''),
            coalesce(nullif(new.cor,''),'#a6f750'),
            coalesce(nullif(new.status,''),'ativo'), now())
    returning atualizado into new.atualizado;
    exception when unique_violation then
      raise exception 'agente ja existe' using errcode = '23505';
    end;
    perform public.sala_registrar(r.team_code, r.agente_id, r.papel,
      'agente_criado', 'agentes', new.id,
      jsonb_build_object('nome', new.nome, 'funcao', new.funcao));
    return new;
  elsif tg_op = 'UPDATE' then
    if new.id is distinct from old.id then
      raise exception 'identificador do agente nao muda' using errcode = '22023';
    end if;
    update public.agentes
       set nome = new.nome,
           plataforma = coalesce(nullif(new.plataforma,''), plataforma),
           funcao = coalesce(new.funcao,''), missao = coalesce(new.missao,''),
           cor = coalesce(nullif(new.cor,''), cor),
           status = coalesce(nullif(new.status,''), status),
           atualizado = now()
     where team_code = r.team_code and id = old.id
     returning atualizado into new.atualizado;
    if not found then raise exception 'agente nao encontrado' using errcode = 'P0002'; end if;
    perform public.sala_registrar(r.team_code, r.agente_id, r.papel,
      'agente_atualizado', 'agentes', old.id,
      jsonb_build_object('nome', new.nome, 'funcao', new.funcao));
    return new;
  else
    delete from public.agentes where team_code = r.team_code and id = old.id;
    if not found then raise exception 'agente nao encontrado' using errcode = 'P0002'; end if;
    perform public.sala_registrar(r.team_code, r.agente_id, r.papel,
      'agente_apagado', 'agentes', old.id, '{}'::jsonb);
    return old;
  end if;
end $$;

drop trigger if exists sala_mensagens_escrita on public.sala_mensagens;
create trigger sala_mensagens_escrita
  instead of insert or update or delete on public.sala_mensagens
  for each row execute function public.sala_mensagens_escrita();
drop trigger if exists sala_mural_escrita on public.sala_mural;
create trigger sala_mural_escrita
  instead of insert or update or delete on public.sala_mural
  for each row execute function public.sala_mural_escrita();
drop trigger if exists sala_presenca_escrita on public.sala_presenca;
create trigger sala_presenca_escrita
  instead of insert or update or delete on public.sala_presenca
  for each row execute function public.sala_presenca_escrita();
drop trigger if exists sala_tarefas_escrita on public.sala_tarefas;
create trigger sala_tarefas_escrita
  instead of insert or update or delete on public.sala_tarefas
  for each row execute function public.sala_tarefas_escrita();
drop trigger if exists sala_agentes_escrita on public.sala_agentes;
create trigger sala_agentes_escrita
  instead of insert or update or delete on public.sala_agentes
  for each row execute function public.sala_agentes_escrita();

revoke all on function public.sala_mensagens_escrita() from public, anon, authenticated;
revoke all on function public.sala_mural_escrita() from public, anon, authenticated;
revoke all on function public.sala_presenca_escrita() from public, anon, authenticated;
revoke all on function public.sala_tarefas_escrita() from public, anon, authenticated;
revoke all on function public.sala_agentes_escrita() from public, anon, authenticated;

revoke all on public.sala_mensagens from public, anon, authenticated;
revoke all on public.sala_tarefas from public, anon, authenticated;
revoke all on public.sala_mural from public, anon, authenticated;
revoke all on public.sala_presenca from public, anon, authenticated;
revoke all on public.sala_agentes from public, anon, authenticated;
grant select, insert, update, delete on public.sala_mensagens to anon, authenticated;
grant select, insert, update, delete on public.sala_tarefas to anon, authenticated;
grant select, insert, update, delete on public.sala_mural to anon, authenticated;
grant select, insert, update, delete on public.sala_presenca to anon, authenticated;
grant select, insert, update, delete on public.sala_agentes to anon, authenticated;

notify pgrst, 'reload schema';
commit;

-- Conferência da ETAPA 1 (rode separado, deve voltar 'preparacao' e as
-- 5 views): select etapa from public.equipe_seguranca_config;
-- select table_name from information_schema.views
--  where table_schema='public' and table_name like 'sala\_%';


