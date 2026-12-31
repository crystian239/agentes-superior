-- Entrar com GitHub igual Lovable (v3.59)
-- O fluxo oficial de autorizacao pelo aparelho nao usa chave secreta:
-- nada secreto vai para o celular, para a conversa ou para este banco.
-- O identificador do aplicativo (Client ID, publico) fica guardado no
-- Storage do projeto (equipe/github-aplicativo.json), que o aplicativo
-- le para mostrar o botao Entrar com GitHub em qualquer aparelho.
-- Esta tabela e so o registro de quem conectou e dos envios aprovados,
-- sem guardar autorizacao/token de ninguem.
create table if not exists public.github_conexoes (
  id bigint generated always as identity primary key,
  login text not null,
  quem text not null default 'dono',
  conectado_em timestamptz not null default now()
);
create table if not exists public.github_envios (
  id bigint generated always as identity primary key,
  login text not null,
  repositorio text not null,
  privado boolean not null default true,
  link text,
  enviado_em timestamptz not null default now()
);
alter table public.github_conexoes enable row level security;
alter table public.github_envios enable row level security;
-- Sem politicas publicas: registro so pelo dono no painel do Supabase.
