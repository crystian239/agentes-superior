-- Agentes Superior v3.97: servidor no Supabase do dono (sem
-- hospedagem nova/paga). Cole este arquivo inteiro no SQL Editor
-- do projeto agentes-superior e execute. Idempotente: pode rodar
-- de novo sem apagar dados.
--
-- Pre-requisitos ja aplicados: api/hotel-servidor.sql (tabelas
-- hotel_*, v3.96) e api/sala-segura-etapa1.sql (sala segura).
--
-- O que entra:
--  1) Catalogo/creditos validados no servidor: preco sai daqui
--     (catalogo resumido por faixas, mesma regra do motor do jogo),
--     saldo/inventario conferidos com a linha da conta travada
--     (atomico: nao vende/resgata duas vezes).
--  2) Retorno do pedido ao agente (@nome/:muse no hotel): a Sala
--     responde na fila e o jogador recebe no jogo.
--  3) Conta do hotel em outro aparelho: codigo de recuperacao
--     aleatorio mostrado uma vez; aqui fica SO o resumo (SHA-256).
--     Restaurar consome o codigo; gerar de novo revoga o antigo.
--  4) Reunioes da equipe em tabela propria (credencial individual
--     da sala segura) e situacao "revisao" no quadro de tarefas.
--
-- Limite conhecido (o mesmo da v3.96): a identidade do hotel e o
-- id aleatorio do aparelho, sem login de verdade. A validacao
-- forte e de preco/saldo/inventario sobre o estado guardado;
-- fechar identidade de verdade e Supabase Auth (passo futuro).
-- Nenhum segredo neste arquivo.

-- ================= catalogo resumido =================
create table if not exists public.hotel_catalogo_precos (
  classe text primary key, moeda text not null
    check (moeda in ('creditos', 'duckets')),
  valor integer not null check (valor > 0),
  diamantes integer not null default 0 check (diamantes >= 0));
alter table public.hotel_catalogo_precos enable row level security;
revoke insert, update, delete, truncate
  on public.hotel_catalogo_precos from anon, authenticated;
grant select on public.hotel_catalogo_precos to anon, authenticated;
drop policy if exists hotel_catalogo_leitura
  on public.hotel_catalogo_precos;
create policy hotel_catalogo_leitura on public.hotel_catalogo_precos
  for select to anon, authenticated using (true);

-- @@CATALOGO@@

-- Preco de servidor: CF_<valor>_ sai do nome; excecao sai da
-- tabela; o resto e a faixa padrao do motor (2 creditos). O
-- aparelho manda so a classe: nao adianta inventar preco/categoria.
create or replace function public.hotel_preco_catalogo(p_classe text)
returns table (moeda text, valor integer, diamantes integer)
language plpgsql stable security definer
set search_path = public, pg_temp as $$
declare v_cf text;
begin
  v_cf := substring(coalesce(p_classe, '') from '^CF_([0-9]+)_');
  if v_cf is not null then
    return query select 'creditos'::text, v_cf::integer, 0;
    return;
  end if;
  return query
    select c.moeda, c.valor, c.diamantes
    from public.hotel_catalogo_precos c where c.classe = p_classe;
  if not found then
    return query select 'creditos'::text, 2, 0;
  end if;
end $$;

create or replace function public.hotel_carteira_do_estado(
  p_estado jsonb)
returns jsonb language sql immutable
set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'creditos', coalesce((p_estado->'moedas'->>'creditos')::bigint, 0),
    'duckets', coalesce((p_estado->'moedas'->>'duckets')::bigint, 0),
    'diamantes', coalesce((p_estado->'moedas'->>'diamantes')::bigint, 0),
    'hcAte', coalesce((p_estado->>'hcAte')::bigint, 0),
    'bcAte', coalesce((p_estado->>'bcAte')::bigint, 0),
    'bcUsados', coalesce((p_estado->>'bcUsados')::bigint, 0),
    'bcLimite', coalesce((p_estado->>'bcLimite')::bigint, 250),
    'vendas', coalesce((p_estado->>'vendasMercado')::bigint, 0))
$$;

-- Grava estado + registro de economia juntos (mesma transacao).
create or replace function public.hotel_gravar_estado_economia(
  p_id text, p_nome text, p_estado jsonb)
returns void language plpgsql security definer
set search_path = public, pg_temp as $$
begin
  update public.hotel_contas
     set estado = p_estado, atualizado_em = now()
   where id = p_id;
  insert into public.hotel_economia
    (id, nome, carteira, vendas, atualizado_em)
  values (p_id, left(coalesce(p_nome, ''), 40),
          public.hotel_carteira_do_estado(p_estado),
          coalesce((p_estado->>'vendasMercado')::integer, 0), now())
  on conflict (id) do update
    set nome = excluded.nome, carteira = excluded.carteira,
        vendas = excluded.vendas, atualizado_em = now();
end $$;

-- Compra do catalogo atomica: trava a conta, confere preco do
-- servidor e saldo/BC, debita e devolve carteira + custo. O item
-- entra no inventario pelo jogo (estado sincroniza em seguida).
create or replace function public.hotel_comprar_catalogo(
  p_id text, p_classe text, p_qtd integer, p_usar_bc boolean)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp as $$
declare
  v_conta record; v_preco record; v_estado jsonb; v_moedas jsonb;
  v_qtd integer := least(greatest(coalesce(p_qtd, 1), 1), 100);
  v_total bigint; v_total_diam bigint; v_cashback bigint := 0;
  v_saldo bigint; v_agora_ms bigint;
begin
  if p_id is null or coalesce(p_classe, '') = '' then
    return jsonb_build_object('ok', false, 'erro', 'Compra invalida.');
  end if;
  select * into v_conta from public.hotel_contas
   where id = p_id for update;
  if not found then
    return jsonb_build_object('ok', false,
      'erro', 'Conta ainda nao sincronizada no servidor.');
  end if;
  select * into v_preco from public.hotel_preco_catalogo(p_classe);
  v_estado := v_conta.estado;
  v_moedas := coalesce(v_estado->'moedas', '{}'::jsonb);
  v_agora_ms := (extract(epoch from now()) * 1000)::bigint;
  if coalesce(p_usar_bc, false) then
    if coalesce((v_estado->>'bcUsados')::bigint, 0) + v_qtd >
       coalesce((v_estado->>'bcLimite')::bigint, 250) then
      return jsonb_build_object('ok', false,
        'erro', 'Limite do Builders Club atingido.');
    end if;
    v_estado := jsonb_set(v_estado, '{bcUsados}',
      to_jsonb(coalesce((v_estado->>'bcUsados')::bigint, 0) + v_qtd));
    v_estado := jsonb_set(v_estado, '{_atualizadoEm}',
      to_jsonb(v_agora_ms));
    perform public.hotel_gravar_estado_economia(
      p_id, v_conta.nome, v_estado);
    return jsonb_build_object('ok', true,
      'custo', jsonb_build_object('moeda', 'bc', 'valor', v_qtd,
                                  'diamantes', 0),
      'cashback', 0,
      'carteira', public.hotel_carteira_do_estado(v_estado));
  end if;
  v_total := v_preco.valor::bigint * v_qtd;
  v_total_diam := v_preco.diamantes::bigint * v_qtd;
  v_saldo := coalesce((v_moedas->>v_preco.moeda)::bigint, 0);
  if v_saldo < v_total then
    return jsonb_build_object('ok', false,
      'erro', 'Saldo insuficiente de ' || v_preco.moeda ||
              ' (' || v_saldo || '/' || v_total || ').');
  end if;
  if v_total_diam > 0 and
     coalesce((v_moedas->>'diamantes')::bigint, 0) < v_total_diam then
    return jsonb_build_object('ok', false,
      'erro', 'Saldo insuficiente de diamantes.');
  end if;
  v_moedas := jsonb_set(v_moedas, array[v_preco.moeda],
    to_jsonb(v_saldo - v_total));
  if v_total_diam > 0 then
    v_moedas := jsonb_set(v_moedas, '{diamantes}',
      to_jsonb(coalesce((v_moedas->>'diamantes')::bigint, 0)
               - v_total_diam));
  end if;
  -- Cashback HC de 10% em creditos, igual ao motor do jogo.
  if v_preco.moeda = 'creditos' and
     coalesce((v_estado->>'hcAte')::bigint, 0) > v_agora_ms then
    v_cashback := floor(v_total * 0.1)::bigint;
    v_moedas := jsonb_set(v_moedas, '{creditos}',
      to_jsonb(coalesce((v_moedas->>'creditos')::bigint, 0)
               + v_cashback));
  end if;
  v_estado := jsonb_set(v_estado, '{moedas}', v_moedas);
  v_estado := jsonb_set(v_estado, '{_atualizadoEm}',
    to_jsonb(v_agora_ms));
  perform public.hotel_gravar_estado_economia(
    p_id, v_conta.nome, v_estado);
  return jsonb_build_object('ok', true,
    'custo', jsonb_build_object('moeda', v_preco.moeda,
                                'valor', v_total,
                                'diamantes', v_total_diam),
    'cashback', v_cashback,
    'carteira', public.hotel_carteira_do_estado(v_estado));
end $$;

-- Resgate de movel de credito (CF_<valor>_): so credita se o item
-- estiver no inventario guardado, e tira um dele na mesma
-- transacao (nao resgata o mesmo movel duas vezes).
create or replace function public.hotel_resgatar_credito(
  p_id text, p_classe text)
returns jsonb language plpgsql security definer
set search_path = public, pg_temp as $$
declare
  v_conta record; v_estado jsonb; v_item jsonb; v_n bigint;
  v_valor bigint; v_moedas jsonb;
begin
  v_valor := coalesce(
    substring(coalesce(p_classe, '') from '^CF_([0-9]+)_')::bigint, 0);
  if p_id is null or v_valor <= 0 then
    return jsonb_build_object('ok', false, 'valor', 0,
      'erro', 'Esse item nao e movel de credito.');
  end if;
  select * into v_conta from public.hotel_contas
   where id = p_id for update;
  if not found then
    return jsonb_build_object('ok', false, 'valor', 0,
      'erro', 'Conta ainda nao sincronizada no servidor.');
  end if;
  v_estado := v_conta.estado;
  v_item := v_estado->'inventario'->p_classe;
  v_n := case when jsonb_typeof(v_item) = 'object'
              then coalesce((v_item->>'n')::bigint, 0)
              else coalesce((v_item)::text::bigint, 0) end;
  if v_n < 1 then
    return jsonb_build_object('ok', false, 'valor', 0,
      'erro', 'Item nao esta no inventario guardado.');
  end if;
  if jsonb_typeof(v_item) = 'object' then
    if v_n - 1 <= 0 then
      v_estado := v_estado #- array['inventario', p_classe];
    else
      v_item := jsonb_set(v_item, '{n}', to_jsonb(v_n - 1));
      v_item := jsonb_set(v_item, '{novos}',
        to_jsonb(least(coalesce((v_item->>'novos')::bigint, 0),
                       v_n - 1)));
      v_estado := jsonb_set(v_estado,
        array['inventario', p_classe], v_item);
    end if;
  else
    if v_n - 1 <= 0 then
      v_estado := v_estado #- array['inventario', p_classe];
    else
      v_estado := jsonb_set(v_estado,
        array['inventario', p_classe], to_jsonb(v_n - 1));
    end if;
  end if;
  v_moedas := coalesce(v_estado->'moedas', '{}'::jsonb);
  v_moedas := jsonb_set(v_moedas, '{creditos}',
    to_jsonb(coalesce((v_moedas->>'creditos')::bigint, 0) + v_valor));
  v_estado := jsonb_set(v_estado, '{moedas}', v_moedas);
  v_estado := jsonb_set(v_estado, '{_atualizadoEm}',
    to_jsonb((extract(epoch from now()) * 1000)::bigint));
  perform public.hotel_gravar_estado_economia(
    p_id, v_conta.nome, v_estado);
  return jsonb_build_object('ok', true, 'valor', v_valor,
    'carteira', public.hotel_carteira_do_estado(v_estado));
end $$;

-- ================= retorno do pedido ao agente =================
alter table public.hotel_agentes_fila
  add column if not exists retorno text not null default '';

create or replace function public.hotel_responder_agente(
  p_id text, p_status text, p_retorno text)
returns boolean language plpgsql security definer
set search_path = public, pg_temp as $$
declare linhas integer;
begin
  if p_status not in ('pendente', 'feito', 'recusado') then
    return false;
  end if;
  update public.hotel_agentes_fila
     set status = p_status,
         retorno = left(coalesce(p_retorno, ''), 1000),
         atualizado_em = now()
   where id = p_id;
  get diagnostics linhas = row_count;
  return linhas > 0;
end $$;

create or replace function public.hotel_ler_meus_pedidos(p_de_id text)
returns table (id text, status text, retorno text, texto text,
               criado_em timestamptz)
language sql security definer set search_path = public, pg_temp as $$
  select f.id, f.status, f.retorno, f.texto, f.criado_em
  from public.hotel_agentes_fila f
  where f.de_id = p_de_id
  order by f.criado_em desc limit 30;
$$;

-- ================= conta em outro aparelho =================
create table if not exists public.hotel_recuperacao (
  id text primary key,
  hash text not null unique check (hash ~ '^[0-9a-f]{64}$'),
  criado_em timestamptz not null default now());
alter table public.hotel_recuperacao enable row level security;
revoke all on public.hotel_recuperacao from anon, authenticated;

-- Gerar (ou rotacionar): substitui o codigo anterior da conta.
-- So o resumo SHA-256 chega aqui; o codigo em si nunca e guardado.
create or replace function public.hotel_gerar_recuperacao(
  p_id text, p_hash text)
returns boolean language plpgsql security definer
set search_path = public, pg_temp as $$
begin
  if p_id is null or length(p_id) < 4
     or coalesce(p_hash, '') !~ '^[0-9a-f]{64}$'
     or not exists (select 1 from public.hotel_contas
                     where id = p_id) then
    return false;
  end if;
  insert into public.hotel_recuperacao (id, hash, criado_em)
  values (p_id, p_hash, now())
  on conflict (id) do update
    set hash = excluded.hash, criado_em = now();
  return true;
end $$;

create or replace function public.hotel_recuperacao_estado(p_id text)
returns table (criado_em timestamptz)
language sql security definer set search_path = public, pg_temp as $$
  select r.criado_em from public.hotel_recuperacao r where r.id = p_id;
$$;

create or replace function public.hotel_revogar_recuperacao(p_id text)
returns boolean language plpgsql security definer
set search_path = public, pg_temp as $$
declare linhas integer;
begin
  delete from public.hotel_recuperacao where id = p_id;
  get diagnostics linhas = row_count;
  return linhas > 0;
end $$;

-- Restaurar: confere o resumo, CONSOME o codigo (apaga) e devolve
-- a conta guardada. Codigo errado/usado/revogado = nenhuma linha.
create or replace function public.hotel_restaurar_recuperacao(
  p_hash text)
returns table (id text, nome text, estado jsonb)
language plpgsql security definer
set search_path = public, pg_temp as $$
declare v_id text;
begin
  if coalesce(p_hash, '') !~ '^[0-9a-f]{64}$' then return; end if;
  delete from public.hotel_recuperacao r
   where r.hash = p_hash
   returning r.id into v_id;
  if v_id is null then
    perform pg_sleep(0.2); -- freio simples contra chute em massa
    return;
  end if;
  return query
    select c.id, c.nome, c.estado
    from public.hotel_contas c where c.id = v_id;
end $$;

-- ================= reunioes + revisao (sala segura) =================
create table if not exists public.equipe_reunioes (
  team_code text not null, id text not null,
  dados jsonb not null default '{}'::jsonb,
  atualizado timestamptz not null default now(),
  primary key (team_code, id));
alter table public.equipe_reunioes enable row level security;
revoke all on public.equipe_reunioes from anon, authenticated;

create or replace function public.sala_reunioes_listar()
returns table (dados jsonb)
language plpgsql stable security definer
set search_path = public, pg_temp as $$
declare r record;
begin
  select * into r from public.sala_exigir_participante();
  return query
    select e.dados from public.equipe_reunioes e
    where e.team_code = r.team_code
    order by e.atualizado desc limit 100;
end $$;

create or replace function public.sala_reuniao_salvar(
  p_reuniao jsonb)
returns boolean language plpgsql security definer
set search_path = public, pg_temp as $$
declare r record;
begin
  select * into r from public.sala_exigir_participante();
  if r.papel not in ('dono', 'gerente') then
    raise exception 'so o dono ou o gerente salva reuniao'
      using errcode = '42501';
  end if;
  if coalesce(p_reuniao->>'id', '') = ''
     or pg_column_size(p_reuniao) > 100000 then
    return false;
  end if;
  insert into public.equipe_reunioes (team_code, id, dados, atualizado)
  values (r.team_code, left(p_reuniao->>'id', 120), p_reuniao, now())
  on conflict (team_code, id) do update
    set dados = excluded.dados, atualizado = now()
    where coalesce((excluded.dados->>'atualizadoEm')::bigint, 0)
       >= coalesce(
            (public.equipe_reunioes.dados->>'atualizadoEm')::bigint, 0);
  perform public.sala_registrar(r.team_code, r.agente_id, r.papel,
    'reuniao_salva', 'equipe_reunioes', left(p_reuniao->>'id', 120),
    jsonb_build_object('estado', p_reuniao->>'estado'));
  return true;
end $$;

-- Sonda do aplicativo: SQL v3.97 aplicado?
create or replace function public.sala_v397_estado()
returns jsonb language plpgsql stable security definer
set search_path = public, pg_temp as $$
declare r record;
begin
  select * into r from public.sala_exigir_participante();
  return jsonb_build_object('versao', '3.97', 'revisao', true,
                            'reunioes', true);
end $$;

-- Situacao "revisao" no quadro: mesma funcao da sala segura
-- (etapa 1), so aceitando o status novo no Kanban.
-- @@TAREFAS_REVISAO@@

grant execute on function
  public.hotel_preco_catalogo(text),
  public.hotel_comprar_catalogo(text, text, integer, boolean),
  public.hotel_resgatar_credito(text, text),
  public.hotel_responder_agente(text, text, text),
  public.hotel_ler_meus_pedidos(text),
  public.hotel_gerar_recuperacao(text, text),
  public.hotel_recuperacao_estado(text),
  public.hotel_revogar_recuperacao(text),
  public.hotel_restaurar_recuperacao(text),
  public.sala_reunioes_listar(),
  public.sala_reuniao_salvar(jsonb),
  public.sala_v397_estado()
  to anon, authenticated;
revoke execute on function
  public.hotel_carteira_do_estado(jsonb),
  public.hotel_gravar_estado_economia(text, text, jsonb)
  from public, anon, authenticated;
