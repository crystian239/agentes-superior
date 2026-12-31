-- Remover de vez o perfil duplicado "Oi" (Gemini/Divulgacao).
-- Ja aplicado pela API em 28/12/2026; este SQL e a reserva, se um dia
-- ele reaparecer no banco. Nao apaga historico de mensagens/mural.
-- Cole no SQL Editor do Supabase do projeto agentes-superior e rode.
update public.equipe_tarefas
   set agente_id = 'gemini-pesquisador'
 where agente_id = 'my7p8hit4pdrhe';
delete from public.equipe_presenca where agente_id = 'my7p8hit4pdrhe';
delete from public.agentes where id = 'my7p8hit4pdrhe';
delete from public.agentes
 where lower(nome) like 'oi%'
   and (plataforma = 'gemini' or lower(funcao) in ('marketing','divulgacao','divulgação'));
