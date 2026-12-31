-- =====================================================================
-- Agentes Superior PRO — BANCO DA CIDADE (v3.49)
-- =====================================================================
-- Rode este arquivo INTEIRO uma vez no SQL Editor do projeto
-- agentes-superior, DEPOIS da sala segura (etapa 1) e dos convidados.
-- Não apaga nada e não muda a senha de ninguém.
--
-- O que entra: a cidade do joguinho guardada em tabelas do banco
-- (não só no arquivo do Storage), com a trava conferida PELO BANCO:
--   * cidade_comodos: cômodos criados na cidade (público/privado,
--     senha só como resumo, convidados do quarto, móveis/posições);
--   * cidade_base: melhorias do dono/IAs nos cômodos que já existiam;
--   * cidade_permissoes: quem o dono liberou para editar a cidade.
-- Regra do dono (28/12/2026): só dono e IAs funcionários alteram a
-- cidade e os cômodos do dono. Outra pessoa só cria e mexe nos
-- cômodos dela, a não ser que o dono ligue "editar a cidade" para ela.
-- =====================================================================

begin;

create table if not exists public.cidade_comodos (
  team_code text not null,
  id text not null,
  criador_id text not null,
  dados jsonb not null,
  atualizado bigint not null default 0,
  criado timestamptz not null default now(),
  primary key (team_code, id)
);
create table if not exists public.cidade_base (
  team_code text primary key,
  dados jsonb not null default '{}'::jsonb,
  atualizado bigint not null default 0,
  editor_id text not null default ''
);
create table if not exists public.cidade_permissoes (
  team_code text not null,
  agente_id text not null,
  editar_cidade boolean not null default false,
  atualizado timestamptz not null default now(),
  primary key (team_code, agente_id)
);
alter table public.cidade_comodos enable row level security;
alter table public.cidade_base enable row level security;
alter table public.cidade_permissoes enable row level security;

-- Pode editar a cidade? Dono, funcionário (IA) ou convidado liberado
-- pelo dono (permissão editar_cidade ou linha em cidade_permissoes).
create or replace function private.cidade_pode_editar(p_team text, p_agente text, p_papel text)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select p_papel in ('dono','funcionario','gerente')
      or coalesce((select cp.editar_cidade from public.cidade_permissoes cp
                    where cp.team_code = p_team and cp.agente_id = p_agente), false)
      or coalesce((select (ep.permissoes ->> 'editar_cidade')::boolean
                     from public.equipe_participantes ep
                    where ep.team_code = p_team and ep.agente_id = p_agente), false)
$$;

create or replace function public.cidade_ler()
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
declare r record;
begin
  select * into r from public.sala_exigir_participante();
  return jsonb_build_object(
    'comodos', coalesce((select jsonb_agg(dados order by id)
                           from public.cidade_comodos where team_code = r.team_code), '[]'::jsonb),
    'base', coalesce((select dados from public.cidade_base where team_code = r.team_code), '{}'::jsonb),
    'permissoes', coalesce((select jsonb_object_agg(agente_id, editar_cidade)
                              from public.cidade_permissoes where team_code = r.team_code), '{}'::jsonb));
end $$;

create or replace function public.cidade_salvar_comodo(p_dados jsonb)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  r record;
  v_id text := p_dados ->> 'id';
  v_criador text;
begin
  select * into r from public.sala_exigir_participante();
  if coalesce(v_id,'') !~ '^[A-Za-z0-9][A-Za-z0-9_-]{2,63}$' then
    raise exception 'cômodo inválido' using errcode = '22023';
  end if;
  select criador_id into v_criador from public.cidade_comodos
   where team_code = r.team_code and id = v_id;
  if found then
    if v_criador <> r.agente_id
       and not private.cidade_pode_editar(r.team_code, r.agente_id, r.papel) then
      raise exception 'só o criador, o dono e as IAs mexem neste cômodo'
        using errcode = '42501';
    end if;
  else
    v_criador := r.agente_id;
  end if;
  insert into public.cidade_comodos (team_code, id, criador_id, dados, atualizado)
  values (r.team_code, v_id, v_criador,
          jsonb_set(p_dados, '{criadorId}', to_jsonb(v_criador)),
          coalesce((p_dados ->> 'atualizado')::bigint, 0))
  on conflict (team_code, id) do update
    set dados = excluded.dados, atualizado = excluded.atualizado
    where public.cidade_comodos.atualizado <= excluded.atualizado;
  return jsonb_build_object('ok', true, 'id', v_id, 'criador_id', v_criador);
end $$;

create or replace function public.cidade_salvar_base(p_dados jsonb)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare r record;
begin
  select * into r from public.sala_exigir_participante();
  if not private.cidade_pode_editar(r.team_code, r.agente_id, r.papel) then
    raise exception 'só o dono, as IAs ou quem o dono liberou edita a cidade'
      using errcode = '42501';
  end if;
  insert into public.cidade_base (team_code, dados, atualizado, editor_id)
  values (r.team_code, p_dados,
          coalesce((p_dados ->> 'atualizado')::bigint, 0), r.agente_id)
  on conflict (team_code) do update
    set dados = excluded.dados, atualizado = excluded.atualizado,
        editor_id = excluded.editor_id
    where public.cidade_base.atualizado <= excluded.atualizado;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.cidade_definir_permissao(p_agente_id text, p_ligado boolean)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare d record;
begin
  select * into d from public.sala_exigir_dono();
  insert into public.cidade_permissoes (team_code, agente_id, editar_cidade)
  values (d.team_code, p_agente_id, coalesce(p_ligado, false))
  on conflict (team_code, agente_id) do update
    set editar_cidade = excluded.editar_cidade, atualizado = now();
  perform public.sala_registrar(d.team_code, d.agente_id, d.papel,
    case when p_ligado then 'cidade_permissao_ligada' else 'cidade_permissao_desligada' end,
    'cidade_permissoes', p_agente_id, '{}'::jsonb);
  return jsonb_build_object('ok', true, 'agente_id', p_agente_id,
    'editar_cidade', coalesce(p_ligado, false));
end $$;

revoke all on public.cidade_comodos, public.cidade_base, public.cidade_permissoes
  from public, anon, authenticated;
revoke all on function private.cidade_pode_editar(text,text,text) from public, anon, authenticated;
grant execute on function public.cidade_ler() to anon, authenticated;
grant execute on function public.cidade_salvar_comodo(jsonb) to anon, authenticated;
grant execute on function public.cidade_salvar_base(jsonb) to anon, authenticated;
grant execute on function public.cidade_definir_permissao(text,boolean) to anon, authenticated;
revoke execute on function public.cidade_ler() from public;
revoke execute on function public.cidade_salvar_comodo(jsonb) from public;
revoke execute on function public.cidade_salvar_base(jsonb) from public;
revoke execute on function public.cidade_definir_permissao(text,boolean) from public;

notify pgrst, 'reload schema';
commit;

-- Conferência (rode separado): deve listar as funções da cidade.
-- select proname from pg_proc where proname like 'cidade_%';
