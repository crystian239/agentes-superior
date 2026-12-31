-- Schema opcional (Postgres/Supabase) se um dia quiser trocar o Worker/Node
-- por banco relacional. O app fala o contrato REST do README; este schema
-- guarda os mesmos itens como JSONB, um por linha.
create table if not exists team_items (
  team_code  text        not null,
  collection text        not null check (collection in ('agents','messages','tasks','board','presence')),
  id         text        not null,
  item       jsonb       not null,
  time_ms    bigint      not null default 0,
  updated_at timestamptz not null default now(),
  primary key (team_code, collection, id)
);
create index if not exists team_items_lookup
  on team_items (team_code, collection, time_ms);
-- Ative RLS e crie policies conforme sua chave da equipe antes de expor.
alter table team_items enable row level security;
