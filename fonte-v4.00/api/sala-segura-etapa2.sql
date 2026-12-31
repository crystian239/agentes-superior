-- Agentes Superior PRO — SALA SEGURA, ETAPA 2 (corte).
-- Rode SO depois da etapa 1, com dono e funcionarios registrados e
-- crachas novos testados. Fecha o codigo compartilhado de vez.
-- Detalhes em api/MIGRACAO-SALA-SEGURA.md.

-- =====================================================================
-- ETAPA 2 — CORTE (só depois de todo mundo registrado e testado)
-- =====================================================================
-- Antes de rodar: aplicativo v1.5 instalado e conectado como dono;
-- Muse Principal e cada funcionário com credencial registrada e
-- crachá novo colado e testado (apresentação na conversa geral);
-- cron do Muse Principal já usando a credencial individual dele.
-- Depois desta etapa, o código antigo da equipe não abre mais nada.

begin;
do $$
begin
  if not exists (select 1 from public.equipe_participantes where papel = 'dono') then
    raise exception 'ETAPA 2 bloqueada: dono ainda nao registrado na sala segura';
  end if;
  if (select etapa from public.equipe_seguranca_config where id = 1) <> 'preparacao' then
    raise exception 'ETAPA 2 bloqueada: etapa atual nao e preparacao';
  end if;
end $$;

-- Políticas antigas do código compartilhado: fora.
drop policy if exists equipe_acesso on public.agentes;
drop policy if exists equipe_acesso on public.equipe_mensagens;
drop policy if exists equipe_acesso on public.equipe_tarefas;
drop policy if exists equipe_acesso on public.equipe_mural;
drop policy if exists equipe_acesso on public.equipe_presenca;

-- Tabelas diretas sem acesso para a chave pública: só pelas views
-- seguras e pelas funções, que conferem a credencial individual.
revoke all on public.agentes from public, anon, authenticated;
revoke all on public.equipe_mensagens from public, anon, authenticated;
revoke all on public.equipe_tarefas from public, anon, authenticated;
revoke all on public.equipe_mural from public, anon, authenticated;
revoke all on public.equipe_presenca from public, anon, authenticated;
do $$
declare seq text;
begin
  foreach seq in array array[
    pg_get_serial_sequence('public.equipe_mensagens','id'),
    pg_get_serial_sequence('public.equipe_mural','id'),
    pg_get_serial_sequence('public.equipe_credenciais','id'),
    pg_get_serial_sequence('public.equipe_registro','id')]
  loop
    if seq is not null then
      execute format('revoke all on sequence %s from public, anon, authenticated', seq);
    end if;
  end loop;
end $$;
-- Porta de registro do dono fecha de vez no corte.
revoke execute on function public.sala_registrar_dono(text,text,text)
  from public, anon, authenticated;

-- team_code deixa de ser preenchido pelo cabeçalho antigo.
alter table public.equipe_mensagens alter column team_code drop default;
alter table public.equipe_tarefas alter column team_code drop default;
alter table public.equipe_mural alter column team_code drop default;
alter table public.equipe_presenca alter column team_code drop default;

-- Etapa so muda no fim: se algo acima falhar, nada fica pela metade.
update public.equipe_seguranca_config set etapa = 'segura' where id = 1;
notify pgrst, 'reload schema';
commit;

-- Conferência da ETAPA 2 (rode separado):
-- select etapa from public.equipe_seguranca_config;  -- 'segura'
-- select count(*) from public.equipe_participantes;  -- dono + equipe
-- Leitura antiga com x-team-key nas tabelas equipe_* deve falhar;
-- leitura em sala_mensagens com x-agent-credential deve funcionar e
-- não trazer team_code.
