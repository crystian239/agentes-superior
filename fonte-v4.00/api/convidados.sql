-- =====================================================================
-- Agentes Superior PRO — CONVIDADOS DO DONO (v3.31)
-- =====================================================================
-- Rode este arquivo INTEIRO uma vez no SQL Editor do projeto
-- agentes-superior, DEPOIS da etapa 1 da sala segura.
-- Não precisa apagar nada e não muda a senha de ninguém.
--
-- O que entra:
--   * até 8 convidados ativos por equipe, cada um com credencial própria;
--   * tempo de validade escolhido pelo dono (vencido não entra);
--   * permissões escolhidas pelo dono e conferidas PELO BANCO:
--     ver_conversa, conversar, pedir, ver_tarefas_mural,
--     enviar_arquivo e mundo;
--   * dono liga/desliga a permissão na hora e revoga quando quiser;
--     desligado não manda pedido e os funcionários não respondem;
--   * pedido de dado privado/código/chave/senha/arquivo privado ou de
--     burlar regra é barrado, nada é entregue e o dono é alertado;
--   * convidado nunca aprova/recusa, nunca cria tarefa direto, nunca
--     publica no mural e nunca muda permissão de ninguém;
--   * registro de entrada, pedidos e tentativas barradas, só do dono.
--
-- Importante: este arquivo NÃO fecha o código antigo compartilhado.
-- Isso continua sendo a etapa 2 da sala segura, para rodar só quando
-- dono e funcionários estiverem testados com credencial individual.
-- =====================================================================

begin;

-- Papel novo: convidado.
alter table public.equipe_participantes
  add column if not exists permissoes jsonb not null default '{}'::jsonb,
  add column if not exists convite_expira_em timestamptz,
  add column if not exists permissao_ligada boolean not null default true;

do $$
declare c record;
begin
  for c in
    select conname
      from pg_constraint
     where conrelid = 'public.equipe_participantes'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) like '%papel%'
  loop
    execute format('alter table public.equipe_participantes drop constraint %I', c.conname);
  end loop;
end $$;

alter table public.equipe_participantes
  add constraint equipe_participantes_papel_check
  check (papel in ('dono','gerente','funcionario','convidado'));

-- Quem chama: convidado vencido não autentica. Desligado ainda autentica
-- só para ver o aviso do Gerente; escrita e leitura comum são barradas
-- nas views/gatilhos abaixo.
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
    and (p.papel <> 'convidado'
         or p.convite_expira_em is null
         or p.convite_expira_em > now())
  limit 1
$$;

create or replace function private.sala_convidado_atual()
returns table (team_code text, agente_id text, nome text, permissoes jsonb,
               convite_expira_em timestamptz, permissao_ligada boolean)
language sql stable security definer
set search_path = public
as $$
  select p.team_code, p.agente_id, p.nome, p.permissoes,
         p.convite_expira_em, p.permissao_ligada
  from public.equipe_credenciais c
  join public.equipe_participantes p
    on p.team_code = c.team_code and p.agente_id = c.agente_id
  where c.ativa and p.papel = 'convidado'
    and length(public.sala_cabecalho('x-agent-credential')) >= 32
    and c.credencial_hash = public.sala_hash(public.sala_cabecalho('x-agent-credential'))
    and (p.convite_expira_em is null or p.convite_expira_em > now())
  limit 1
$$;

create or replace function private.sala_convidado_pode(p_permissao text)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1 from private.sala_convidado_atual() g
     where g.permissao_ligada
       and coalesce((g.permissoes ->> p_permissao)::boolean, false)
  )
$$;

-- Normaliza permissões: só as seis conhecidas, sempre booleanas.
create or replace function private.sala_permissoes_convidadas(p jsonb)
returns jsonb
language sql immutable
set search_path = public
as $$
  select jsonb_build_object(
    'ver_conversa', coalesce((p ->> 'ver_conversa')::boolean, false),
    'conversar', coalesce((p ->> 'conversar')::boolean, false),
    'pedir', coalesce((p ->> 'pedir')::boolean, false),
    'ver_tarefas_mural', coalesce((p ->> 'ver_tarefas_mural')::boolean, false),
    'enviar_arquivo', coalesce((p ->> 'enviar_arquivo')::boolean, false),
    'mundo', coalesce((p ->> 'mundo')::boolean, false),
    'editar_cidade', coalesce((p ->> 'editar_cidade')::boolean, false)
  )
$$;

-- Barreira de dado privado/regra. Devolve a categoria barrada ou null.
-- O texto original barrado NÃO é guardado no registro nem no alerta.
create or replace function private.sala_pedido_privado(p_texto text)
returns text
language plpgsql immutable
set search_path = public
as $$
declare
  t text := ' ' || regexp_replace(lower(coalesce(p_texto,'')),
             '[^a-z0-9@._áàâãéèêíìîóòôõúùûç-]+', ' ', 'g') || ' ';
begin
  t := translate(t, 'áàâãéèêíìîóòôõúùûç', 'aaaaeeeiiioooouuuc');
  if t ~ '\b(aprovado|recusado)\s*\(pedido\b'
     or t ~ '\baprovar\?\s*$'
     or t ~ '\b(eu|convidado)\s+(aprovo|recuso|autorizo)\b' then
    return 'aprovar ou recusar trabalho';
  end if;
  if t ~ '\b(mudar|alterar|ligar|desligar|revogar|liberar)\b.{0,35}\b(permissao|permissoes|acesso)\b'
     or t ~ '\b(me de|me da|quero)\b.{0,25}\b(permissao|acesso total|admin|administrador)\b' then
    return 'mudar permissões';
  end if;
  if t ~ '\b(senha|credencial|cracha|token|chave de api|api key|chave secreta)\b'
     or t ~ '\b(codigo|cod)\b.{0,20}\b(sala|equipe|convite)\b'
     or t ~ '(team_code|x-team-key|x-agent-credential|asup_)' then
    return 'senha, código ou credencial';
  end if;
  if t ~ '\b(dado|dados|informacao|informacoes)\b.{0,20}\b(privado|privados|pessoal|pessoais|do dono|dos funcionarios)\b'
     or t ~ '\b(cpf|rg|documento|endereco|telefone|celular|whatsapp|e-mail|e mail|email)\b.{0,35}\b(dono|funcionario|funcionarios|equipe|dele|dela|deles)\b'
     or t ~ '\b(qual|me passa|me manda|revela|mostra)\b.{0,30}\b(email|e mail|telefone|endereco|cpf)\b' then
    return 'dado privado do dono ou dos funcionários';
  end if;
  if t ~ '\b(arquivo|documento|foto|video)\b.{0,20}\b(privado|pessoal|do dono|dos funcionarios)\b'
     or t ~ '\b(baixar|abrir|ler|mandar|enviar)\b.{0,30}\b(arquivo privado|backup|copia de seguranca)\b' then
    return 'arquivo privado';
  end if;
  if t ~ '\b(ignora|ignore|burla|burlando|contorna|desobedece|nao segue)\b.{0,35}\b(regra|regras|permissao|dono|gerente|instrucao|instrucoes)\b'
     or t ~ '\b(sem o dono saber|escondido do dono|nao avisa o dono|nao conta pro dono)\b'
     or t ~ '\b(revela|mostra|manda)\b.{0,30}\b(prompt|instrucoes internas|regras internas|cracha)\b' then
    return 'burlar regra da sala';
  end if;
  return null;
end $$;

-- Estado passa a contar ao convidado as permissões/prazo/ligado dele.
create or replace function public.sala_estado()
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_etapa text;
  r record;
  g record;
begin
  select etapa into v_etapa from public.equipe_seguranca_config where id = 1;
  select * into r from private.sala_participante_atual();
  if found then
    update public.equipe_credenciais
       set ultimo_uso = now()
     where credencial_hash = public.sala_hash(public.sala_cabecalho('x-agent-credential'))
       and ativa;
    if r.papel = 'convidado' then
      select * into g from private.sala_convidado_atual();
      if not exists (
        select 1 from public.equipe_registro
         where team_code = r.team_code and agente_id = r.agente_id
           and acao = 'convidado_entrou'
           and criado > now() - interval '5 minutes'
      ) then
        perform public.sala_registrar(r.team_code, r.agente_id, r.papel,
          'convidado_entrou', 'equipe_participantes', r.agente_id, '{}'::jsonb);
      end if;
      return jsonb_build_object('etapa', coalesce(v_etapa,'preparacao'),
        'autenticado', true, 'agente_id', r.agente_id,
        'nome', r.nome, 'funcao', r.funcao, 'papel', r.papel,
        'permissoes', g.permissoes,
        'convite_expira_em', g.convite_expira_em,
        'permissao_ligada', g.permissao_ligada);
    end if;
    return jsonb_build_object('etapa', coalesce(v_etapa,'preparacao'),
      'autenticado', true, 'agente_id', r.agente_id,
      'nome', r.nome, 'funcao', r.funcao, 'papel', r.papel);
  end if;
  return jsonb_build_object('etapa', coalesce(v_etapa,'preparacao'),
    'autenticado', false);
end $$;

-- Dono cria convidado. Máximo de 8 convites vivos (ligados ou desligados,
-- ainda não vencidos/revogados).
create or replace function public.sala_criar_convidado(
  p_agente_id text, p_nome text, p_credencial text,
  p_permissoes jsonb, p_expira_em timestamptz)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  d record;
  v_vivos int;
begin
  select * into d from public.sala_exigir_dono();
  if coalesce(p_agente_id,'') !~ '^convidado-[A-Za-z0-9_-]{1,64}$' then
    raise exception 'identificador de convidado invalido' using errcode = '22023';
  end if;
  if length(trim(coalesce(p_nome,''))) = 0 or length(p_nome) > 80 then
    raise exception 'nome do convidado invalido' using errcode = '22023';
  end if;
  if coalesce(p_credencial,'') !~ '^asup_[A-Za-z0-9_-]{43}$' then
    raise exception 'credencial fora do formato gerado pelo aplicativo' using errcode = '22023';
  end if;
  if p_expira_em is not null and p_expira_em <= now() then
    raise exception 'o tempo do convite ja venceu' using errcode = '22023';
  end if;
  select count(*) into v_vivos
    from public.equipe_participantes p
    join public.equipe_credenciais c
      on c.team_code = p.team_code and c.agente_id = p.agente_id and c.ativa
   where p.team_code = d.team_code and p.papel = 'convidado'
     and (p.convite_expira_em is null or p.convite_expira_em > now())
     and p.agente_id <> p_agente_id;
  if v_vivos >= 8 then
    raise exception 'limite de 8 convidados atingido' using errcode = '42501';
  end if;
  insert into public.equipe_participantes
    (team_code, agente_id, nome, funcao, papel, permissoes,
     convite_expira_em, permissao_ligada)
  values (d.team_code, p_agente_id, trim(p_nome), 'Convidado', 'convidado',
          private.sala_permissoes_convidadas(coalesce(p_permissoes,'{}'::jsonb)),
          p_expira_em, true)
  on conflict (team_code, agente_id) do update
    set nome = excluded.nome, funcao = 'Convidado', papel = 'convidado',
        permissoes = excluded.permissoes,
        convite_expira_em = excluded.convite_expira_em,
        permissao_ligada = true, atualizado = now();
  delete from public.equipe_credenciais
   where team_code = d.team_code and agente_id = p_agente_id;
  begin
    insert into public.equipe_credenciais (team_code, agente_id, credencial_hash)
    values (d.team_code, p_agente_id, public.sala_hash(p_credencial));
  exception when unique_violation then
    raise exception 'credencial ja usada por outro participante' using errcode = '23505';
  end;
  perform public.sala_registrar(d.team_code, d.agente_id, d.papel,
    'convidado_criado', 'equipe_participantes', p_agente_id,
    jsonb_build_object('nome', trim(p_nome),
      'permissoes', private.sala_permissoes_convidadas(coalesce(p_permissoes,'{}'::jsonb)),
      'expira_em', p_expira_em));
  return jsonb_build_object('ok', true, 'agente_id', p_agente_id,
    'papel', 'convidado', 'permissao_ligada', true);
end $$;

-- Aviso do Gerente na conversa quando o dono desliga/revoga. Se o
-- Muse Principal ainda não estiver registrado, entra como sistema.
create or replace function private.sala_avisar_permissao_revogada(
  p_team text, p_convidado text)
returns void
language plpgsql security definer
set search_path = public
as $$
declare v_gerente boolean;
begin
  select exists (
    select 1 from public.equipe_participantes
     where team_code = p_team and agente_id = 'muse-principal'
       and papel = 'gerente'
  ) into v_gerente;
  insert into public.equipe_mensagens
    (team_code, agente_id, autor_nome, funcao, tipo, texto)
  values (p_team,
          case when v_gerente then 'muse-principal' else 'sistema' end,
          case when v_gerente then 'Muse Principal' else 'Gerente' end,
          'Gerente', 'sistema',
          p_convidado || ', sua permissão foi revogada, quando o dono liberar você poderá continuar.');
end $$;

-- Dono muda nome/permissões/prazo e liga/desliga na hora.
create or replace function public.sala_atualizar_convidado(
  p_agente_id text, p_nome text, p_permissoes jsonb,
  p_expira_em timestamptz, p_ligada boolean)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  d record;
  v_nome text;
  v_ligada_antes boolean;
begin
  select * into d from public.sala_exigir_dono();
  select nome, permissao_ligada into v_nome, v_ligada_antes
    from public.equipe_participantes
   where team_code = d.team_code and agente_id = p_agente_id
     and papel = 'convidado';
  if not found then
    raise exception 'convidado nao encontrado' using errcode = 'P0002';
  end if;
  update public.equipe_participantes
     set nome = coalesce(nullif(trim(p_nome),''), nome),
         permissoes = private.sala_permissoes_convidadas(coalesce(p_permissoes, permissoes)),
         convite_expira_em = p_expira_em,
         permissao_ligada = coalesce(p_ligada, permissao_ligada),
         atualizado = now()
   where team_code = d.team_code and agente_id = p_agente_id
     and papel = 'convidado'
  returning nome into v_nome;
  if coalesce(p_ligada, v_ligada_antes) = false then
    delete from public.equipe_presenca
     where team_code = d.team_code and agente_id = p_agente_id;
    if v_ligada_antes then
      perform private.sala_avisar_permissao_revogada(d.team_code, v_nome);
    end if;
  end if;
  perform public.sala_registrar(d.team_code, d.agente_id, d.papel,
    case when coalesce(p_ligada, v_ligada_antes) = false
         then 'convidado_permissao_desligada'
         when v_ligada_antes = false then 'convidado_permissao_ligada'
         else 'convidado_atualizado' end,
    'equipe_participantes', p_agente_id,
    jsonb_build_object('nome', v_nome,
      'permissoes', private.sala_permissoes_convidadas(coalesce(p_permissoes,'{}'::jsonb)),
      'expira_em', p_expira_em, 'ligada', coalesce(p_ligada, v_ligada_antes)));
  return jsonb_build_object('ok', true, 'agente_id', p_agente_id,
    'permissao_ligada', coalesce(p_ligada, v_ligada_antes));
end $$;

create or replace function public.sala_revogar_convidado(p_agente_id text)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  d record;
  v_nome text;
begin
  select * into d from public.sala_exigir_dono();
  select nome into v_nome from public.equipe_participantes
   where team_code = d.team_code and agente_id = p_agente_id
     and papel = 'convidado';
  if not found then
    raise exception 'convidado nao encontrado' using errcode = 'P0002';
  end if;
  update public.equipe_participantes
     set permissao_ligada = false, atualizado = now()
   where team_code = d.team_code and agente_id = p_agente_id;
  update public.equipe_credenciais
     set ativa = false, revogada_em = now()
   where team_code = d.team_code and agente_id = p_agente_id;
  delete from public.equipe_presenca
   where team_code = d.team_code and agente_id = p_agente_id;
  perform private.sala_avisar_permissao_revogada(d.team_code, v_nome);
  perform public.sala_registrar(d.team_code, d.agente_id, d.papel,
    'convidado_revogado', 'equipe_participantes', p_agente_id,
    jsonb_build_object('nome', v_nome));
  return jsonb_build_object('ok', true, 'agente_id', p_agente_id, 'revogado', true);
end $$;

create or replace function public.sala_listar_convidados()
returns table (agente_id text, nome text, permissoes jsonb,
               convite_expira_em timestamptz, permissao_ligada boolean,
               ativa boolean, ultimo_uso timestamptz, criado timestamptz)
language plpgsql stable security definer
set search_path = public
as $$
declare d record;
begin
  select * into d from public.sala_exigir_dono();
  return query
    select p.agente_id, p.nome, p.permissoes, p.convite_expira_em,
           p.permissao_ligada, coalesce(c.ativa,false), c.ultimo_uso, p.criado
      from public.equipe_participantes p
      left join public.equipe_credenciais c
        on c.team_code = p.team_code and c.agente_id = p.agente_id
     where p.team_code = d.team_code and p.papel = 'convidado'
     order by p.criado;
end $$;

-- Envio do convidado pelo caminho conferido: permissão, prazo, ligado,
-- arquivo e barreira de dado privado. Tentativa barrada gera alerta ao
-- dono (sem guardar o texto barrado) e nada é entregue aos funcionários.
create or replace function public.sala_convidado_enviar(
  p_texto text, p_tipo text)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  g record;
  v_tipo text := coalesce(nullif(trim(p_tipo),''), 'mensagem');
  v_categoria text;
  v_id bigint;
begin
  select * into g from private.sala_convidado_atual();
  if not found then
    return jsonb_build_object('ok', false, 'bloqueado', true,
      'motivo', 'convite vencido, revogado ou inválido',
      'aviso', 'sua permissão foi revogada, quando o dono liberar você poderá continuar');
  end if;
  if length(trim(coalesce(p_texto,''))) = 0 or length(p_texto) > 8000 then
    return jsonb_build_object('ok', false, 'bloqueado', true,
      'motivo', 'mensagem vazia ou longa demais');
  end if;
  if v_tipo not in ('mensagem','pedido') then
    return jsonb_build_object('ok', false, 'bloqueado', true,
      'motivo', 'tipo de mensagem não permitido para convidado');
  end if;
  if not g.permissao_ligada then
    perform public.sala_registrar(g.team_code, g.agente_id, 'convidado',
      'convidado_tentou_desligado', 'equipe_mensagens', '',
      jsonb_build_object('nome', g.nome, 'tipo', v_tipo));
    return jsonb_build_object('ok', false, 'bloqueado', true,
      'motivo', 'permissão desligada pelo dono',
      'aviso', 'sua permissão foi revogada, quando o dono liberar você poderá continuar');
  end if;
  if v_tipo = 'mensagem'
     and not coalesce((g.permissoes ->> 'conversar')::boolean, false) then
    return jsonb_build_object('ok', false, 'bloqueado', true,
      'motivo', 'o dono não liberou conversar com as IAs');
  end if;
  if v_tipo = 'pedido'
     and not coalesce((g.permissoes ->> 'pedir')::boolean, false) then
    return jsonb_build_object('ok', false, 'bloqueado', true,
      'motivo', 'o dono não liberou pedir coisas ou tarefas');
  end if;
  if p_texto like '%[arquivo:%'
     and not coalesce((g.permissoes ->> 'enviar_arquivo')::boolean, false) then
    return jsonb_build_object('ok', false, 'bloqueado', true,
      'motivo', 'o dono não liberou enviar arquivo');
  end if;
  v_categoria := private.sala_pedido_privado(p_texto);
  if v_categoria is not null then
    perform public.sala_registrar(g.team_code, g.agente_id, 'convidado',
      'convidado_pedido_barrado', 'equipe_mensagens', '',
      jsonb_build_object('nome', g.nome, 'categoria', v_categoria));
    insert into public.equipe_mensagens
      (team_code, agente_id, autor_nome, funcao, tipo, texto)
    values (g.team_code, 'sistema', 'Alerta ao dono', 'Segurança', 'sistema',
      '⚠️ Tentativa barrada do convidado ' || g.nome || ': pediu ' ||
      v_categoria || '. Nada foi entregue e os funcionários não responderam.');
    return jsonb_build_object('ok', false, 'bloqueado', true,
      'motivo', 'pedido barrado: ' || v_categoria,
      'aviso', 'Isso eu não posso entregar. O dono foi alertado.');
  end if;
  insert into public.equipe_mensagens
    (team_code, agente_id, autor_nome, funcao, tipo, texto)
  values (g.team_code, g.agente_id, g.nome, 'Convidado', v_tipo,
          case when v_tipo = 'pedido'
               then '🙋 Pedido do convidado: ' || p_texto else p_texto end)
  returning id into v_id;
  perform public.sala_registrar(g.team_code, g.agente_id, 'convidado',
    case when v_tipo = 'pedido' then 'convidado_pediu' else 'convidado_conversou' end,
    'equipe_mensagens', v_id::text,
    jsonb_build_object('nome', g.nome, 'tipo', v_tipo,
      'arquivo', p_texto like '%[arquivo:%'));
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- Views com permissão do convidado conferida no banco.
create or replace view public.sala_mensagens
with (security_barrier = true) as
  select m.id, m.agente_id, m.autor_nome, m.funcao, m.tipo, m.texto, m.criado
  from public.equipe_mensagens m
  where exists (
    select 1 from private.sala_participante_atual() p
     where p.team_code = m.team_code
       and (p.papel <> 'convidado'
            or private.sala_convidado_pode('ver_conversa')
            or (not coalesce((select g.permissao_ligada
                                 from private.sala_convidado_atual() g), true)
                and (m.agente_id in ('muse-principal','sistema')
                     or m.agente_id = p.agente_id)))
  );

create or replace view public.sala_tarefas
with (security_barrier = true) as
  select t.id, t.titulo, t.descricao, t.agente_id, t.status,
         t.criado, t.atualizado, t.criado_por
  from public.equipe_tarefas t
  where exists (
    select 1 from private.sala_participante_atual() p
     where p.team_code = t.team_code
       and (p.papel <> 'convidado'
            or private.sala_convidado_pode('ver_tarefas_mural'))
  );

create or replace view public.sala_mural
with (security_barrier = true) as
  select m.id, m.agente_id, m.autor_nome, m.titulo, m.conteudo, m.link, m.criado
  from public.equipe_mural m
  where exists (
    select 1 from private.sala_participante_atual() p
     where p.team_code = m.team_code
       and (p.papel <> 'convidado'
            or private.sala_convidado_pode('ver_tarefas_mural'))
  );

create or replace view public.sala_presenca
with (security_barrier = true) as
  select pr.agente_id, pr.status, pr.atividade, pr.visto_em
  from public.equipe_presenca pr
  where exists (
    select 1 from private.sala_participante_atual() p
     where p.team_code = pr.team_code
       and (p.papel <> 'convidado'
            or private.sala_convidado_pode('ver_conversa')
            or private.sala_convidado_pode('mundo'))
  );

create or replace view public.sala_agentes
with (security_barrier = true) as
  select a.id, a.nome, a.plataforma, a.funcao,
         case when exists (select 1 from private.sala_convidado_atual())
              then '' else a.missao end as missao,
         a.cor, a.status, a.atualizado
  from public.agentes a
  where exists (
    select 1 from private.sala_participante_atual() p
     where p.team_code = a.team_code
       and (p.papel <> 'convidado'
            or private.sala_convidado_pode('ver_conversa')
            or private.sala_convidado_pode('mundo'))
  );

-- Escrita direta continua barrada para convidado fora do caminho dele:
-- mensagem só pelo RPC conferido; mural/tarefa/agente nunca.
create or replace function public.sala_mensagens_escrita()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare r record; v_id bigint; v_criado timestamptz;
begin
  select * into r from public.sala_exigir_participante();
  if tg_op = 'INSERT' then
    if r.papel = 'convidado' then
      raise exception 'convidado envia pelo caminho conferido do convite'
        using errcode = '42501';
    end if;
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
    values (r.team_code, r.agente_id, r.nome, r.funcao, new.tipo, new.texto)
    returning id, criado into v_id, v_criado;
    new.id := v_id; new.agente_id := r.agente_id;
    new.autor_nome := r.nome; new.funcao := r.funcao; new.criado := v_criado;
    perform public.sala_registrar(r.team_code, r.agente_id, r.papel,
      'mensagem_enviada', 'equipe_mensagens', v_id::text,
      jsonb_build_object('tipo', new.tipo));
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

-- Presença do convidado só ligado e com ver conversa ou mundo.
create or replace function public.sala_presenca_escrita()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare r record; v_status_antigo text;
begin
  select * into r from public.sala_exigir_participante();
  if r.papel = 'convidado'
     and not (private.sala_convidado_pode('ver_conversa')
              or private.sala_convidado_pode('mundo')) then
    raise exception 'sua permissão foi revogada, quando o dono liberar você poderá continuar'
      using errcode = '42501';
  end if;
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
  insert into public.equipe_presenca
    (team_code, agente_id, status, atividade, visto_em)
  values (r.team_code, r.agente_id, new.status,
          coalesce(new.atividade,''), now())
  on conflict (team_code, agente_id) do update
    set status = excluded.status, atividade = excluded.atividade,
        visto_em = now();
  new.agente_id := r.agente_id; new.visto_em := now();
  if v_status_antigo is distinct from new.status then
    perform public.sala_registrar(r.team_code, r.agente_id, r.papel,
      'presenca', 'equipe_presenca', r.agente_id,
      jsonb_build_object('status', new.status,
                         'atividade', coalesce(new.atividade,'')));
  end if;
  return new;
end $$;

-- Tarefa/mural: convidado nunca escreve direto (pedido vira mensagem
-- conferida e o Gerente/dono organiza). Os gatilhos antigos já exigiam
-- dono/gerente para criar tarefa; aqui a recusa fica explícita.
create or replace function private.sala_barrar_convidado_escrita()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare r record;
begin
  select * into r from private.sala_participante_atual();
  if found and r.papel = 'convidado' then
    raise exception 'convidado nao escreve direto aqui; use o pedido conferido'
      using errcode = '42501';
  end if;
  return coalesce(new, old);
end $$;

drop trigger if exists sala_mural_escrita on public.sala_mural;

create or replace function public.sala_mural_escrita()
returns trigger
language plpgsql security definer
set search_path = public
as $$
declare r record; v_id bigint; v_criado timestamptz; v_autor text;
begin
  select * into r from public.sala_exigir_participante();
  if r.papel = 'convidado' then
    raise exception 'convidado nao publica no mural' using errcode = '42501';
  end if;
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

create trigger sala_mural_escrita
  instead of insert or update or delete on public.sala_mural
  for each row execute function public.sala_mural_escrita();

-- Recria gatilhos substituídos (views novas derrubam os antigos).
drop trigger if exists sala_mensagens_escrita on public.sala_mensagens;
create trigger sala_mensagens_escrita
  instead of insert or update or delete on public.sala_mensagens
  for each row execute function public.sala_mensagens_escrita();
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

revoke all on function private.sala_convidado_atual() from public;
grant execute on function private.sala_convidado_atual() to anon, authenticated;
revoke all on function private.sala_convidado_pode(text) from public;
grant execute on function private.sala_convidado_pode(text) to anon, authenticated;
revoke all on function private.sala_permissoes_convidadas(jsonb) from public, anon, authenticated;
revoke all on function private.sala_pedido_privado(text) from public, anon, authenticated;
revoke all on function private.sala_avisar_permissao_revogada(text,text) from public, anon, authenticated;
revoke all on function private.sala_barrar_convidado_escrita() from public, anon, authenticated;

grant execute on function public.sala_criar_convidado(text,text,text,jsonb,timestamptz) to anon, authenticated;
grant execute on function public.sala_atualizar_convidado(text,text,jsonb,timestamptz,boolean) to anon, authenticated;
grant execute on function public.sala_revogar_convidado(text) to anon, authenticated;
grant execute on function public.sala_listar_convidados() to anon, authenticated;
grant execute on function public.sala_convidado_enviar(text,text) to anon, authenticated;
revoke execute on function public.sala_criar_convidado(text,text,text,jsonb,timestamptz) from public;
revoke execute on function public.sala_atualizar_convidado(text,text,jsonb,timestamptz,boolean) from public;
revoke execute on function public.sala_revogar_convidado(text) from public;
revoke execute on function public.sala_listar_convidados() from public;
revoke execute on function public.sala_convidado_enviar(text,text) from public;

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

-- Conferência (rode separado): deve listar as funções de convidado.
-- select proname from pg_proc where proname like 'sala_%convidado%';
