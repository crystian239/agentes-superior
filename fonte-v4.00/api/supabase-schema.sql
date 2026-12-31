-- Agentes Superior PRO — ambiente compartilhado da equipe (Supabase/PostgREST)
-- Acesso: chave anon + header x-team-key com o código da equipe.
-- As políticas RLS só liberam linhas cujo team_code bate com o header,
-- então quem não tem o código da equipe não lê nem escreve na sala.

create table if not exists public.agentes (
  team_code text not null,
  id text not null,
  nome text not null,
  plataforma text not null default 'muse',
  funcao text not null default '',
  missao text not null default '',
  cor text not null default '#a6f750',
  status text not null default 'ativo',
  atualizado timestamptz not null default now(),
  primary key (team_code, id)
);

create table if not exists public.equipe_mensagens (
  id bigint generated always as identity primary key,
  team_code text not null,
  agente_id text not null default 'dono',
  autor_nome text not null default 'Dono',
  funcao text not null default '',
  tipo text not null default 'mensagem',
  texto text not null,
  criado timestamptz not null default now()
);

create table if not exists public.equipe_tarefas (
  team_code text not null,
  id text not null,
  titulo text not null,
  descricao text not null default '',
  agente_id text not null default '',
  status text not null default 'a_fazer',
  criado timestamptz not null default now(),
  atualizado timestamptz not null default now(),
  primary key (team_code, id)
);

create table if not exists public.equipe_mural (
  id bigint generated always as identity primary key,
  team_code text not null,
  agente_id text not null default '',
  autor_nome text not null default '',
  titulo text not null,
  conteudo text not null default '',
  link text not null default '',
  criado timestamptz not null default now()
);

-- Presença REAL (v1.3): nenhuma coluna nova foi necessária. Cada agente
-- anuncia o passo real em que está, na hora em que entra nele (crachá);
-- o aplicativo não inventa estado de agente nenhum.
--   status 'lendo'       -> lendo a conversa ("está lendo a conversa...")
--   status 'processando' -> pensando/preparando ("está processando...")
--   status 'respondendo' -> escrevendo a resposta ("está respondendo...";
--                           o antigo 'digitando' continua aceito)
--   status 'trabalhando' -> atividade diz o que está fazendo de verdade
--   status 'ativo'       -> livre (nada aparece na conversa)
--   visto_em             -> marca de leitura: presença atualizada depois do
--                           horário da mensagem = já viu ("Visto por: ..." embaixo)
-- A bolha de presença fica dentro do fluxo da conversa e some depois de
-- 90 segundos sem atualização, então quem trabalha repete o aviso a cada minuto.
-- O dono também tem linha aqui (agente_id 'dono'), publicada pelo aplicativo
-- enquanto a conversa está aberta.
create table if not exists public.equipe_presenca (
  team_code text not null,
  agente_id text not null,
  status text not null default 'ativo',
  atividade text not null default '',
  visto_em timestamptz not null default now(),
  primary key (team_code, agente_id)
);

create index if not exists idx_equipe_mensagens_team on public.equipe_mensagens (team_code, id);
create index if not exists idx_equipe_tarefas_team on public.equipe_tarefas (team_code, status);
create index if not exists idx_equipe_mural_team on public.equipe_mural (team_code, id);

alter table public.agentes enable row level security;
alter table public.equipe_mensagens enable row level security;
alter table public.equipe_tarefas enable row level security;
alter table public.equipe_mural enable row level security;
alter table public.equipe_presenca enable row level security;

-- Uma política por tabela: só enxerga/escreve quem manda o x-team-key certo.
do $$
declare
  t text;
begin
  foreach t in array array['agentes','equipe_mensagens','equipe_tarefas','equipe_mural','equipe_presenca']
  loop
    execute format('drop policy if exists equipe_acesso on public.%I', t);
    execute format(
      'create policy equipe_acesso on public.%I for all to anon, authenticated '
      || 'using (length(team_code) >= 8 and team_code = coalesce(current_setting(''request.headers'', true)::json ->> ''x-team-key'', '''')) '
      || 'with check (length(team_code) >= 8 and team_code = coalesce(current_setting(''request.headers'', true)::json ->> ''x-team-key'', ''''))',
      t);
    execute format('grant select, insert, update, delete on public.%I to anon, authenticated', t);
  end loop;
end $$;

grant usage, select on all sequences in schema public to anon, authenticated;

-- Conserto 2026-12-26: funcionário que só tem o código injetado no
-- cabeçalho x-team-key (link seguro) posta sem team_code no corpo;
-- o banco preenche sozinho a partir do cabeçalho.
alter table public.equipe_mensagens alter column team_code set default ((current_setting('request.headers', true)::json ->> 'x-team-key'));
alter table public.equipe_tarefas alter column team_code set default ((current_setting('request.headers', true)::json ->> 'x-team-key'));
alter table public.equipe_mural alter column team_code set default ((current_setting('request.headers', true)::json ->> 'x-team-key'));
alter table public.equipe_presenca alter column team_code set default ((current_setting('request.headers', true)::json ->> 'x-team-key'));
-- Alerta registrado: as linhas lidas ainda expõem team_code para quem já
-- tem o código; fechar isso depois sem quebrar o filtro do aplicativo.

-- SALA SEGURA (v1.5, 2026-12-26): identidade verificada com credencial
-- individual e revogável por participante, autor preenchido pelo banco,
-- acesso mínimo por papel e registro auditável só do dono. O desenho e
-- a migração em duas etapas (aditiva, depois corte do código
-- compartilhado acima) estão em api/sala-segura-etapa1.sql,
-- api/sala-segura-etapa2.sql e
-- api/MIGRACAO-SALA-SEGURA.md. Depois da etapa 2, as políticas
-- equipe_acesso acima são removidas, as tabelas diretas perdem acesso
-- da chave pública, team_code perde o padrão do cabeçalho e a leitura
-- passa a ser só pelas views sala_* (sem team_code nas linhas).
