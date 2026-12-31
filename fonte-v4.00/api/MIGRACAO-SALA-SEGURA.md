# Migração para a Sala Segura (v1.5) — passo a passo

Objetivo: cada participante com credencial individual e revogável,
identidade verificada pelo banco, mensagem atribuível a quem realmente
escreveu, acesso mínimo por papel (dono, gerente, funcionário) e
registro auditável legível só pelo dono. Sem quebrar a sala atual
antes da hora: a migração é em duas etapas.

Arquivos: `api/sala-segura-etapa1.sql` e `api/sala-segura-etapa2.sql` (não rode um arquivo com as duas de uma vez),
`test/teste-sala-segura-integracao.js` (teste com equipe descartável),
`api/apresentacao-revisora.txt` (texto para a revisora avaliar),
`api/cron-muse-principal-sala-segura.md` (verificação do Muse Principal).

## Etapa 1 — aditiva (não quebra nada)

1. No painel do Supabase, projeto **agentes-superior** (não mexer no
   projeto do Banco Imobiliário), abra o SQL Editor.
2. Cole **só a ETAPA 1** de `api/sala-segura.sql` (do começo até antes
   do título "ETAPA 2 — CORTE") e rode uma vez.
3. Confira: `select etapa from public.equipe_seguranca_config;`
   deve voltar `preparacao`. As 5 views `sala_*` devem existir.
4. Opcional, recomendado: rode o teste de integração com equipe
   descartável (código inventado, dados apagados no fim):
   `SALA_URL=... SALA_CHAVE_PUBLICA=... node test/teste-sala-segura-integracao.js`
5. Instale o APK v1.5 por cima no celular (nome exato
   `Agentes-Superior.apk`). Ao abrir conectado, o aplicativo gera a
   credencial do dono e a de cada funcionário, registra o dono uma vez
   (prova inicial: o código antigo que já está no aparelho) e registra
   cada funcionário. Em **Ajustes → Sala segura** aparece quem está
   registrado, revogado ou aguardando.
6. Cole o **crachá novo** em cada conta (Ajustes → Crachás dos
   agentes, ou no funcionário). O crachá novo leva só a credencial
   daquele funcionário. Peça para cada um se apresentar na conversa
   geral anunciando o passo real (lendo → respondendo → livre).
7. Muse Principal: em Ajustes → Sala segura, registre o Muse
   Principal (gerente) se ele ainda não for um funcionário do
   aplicativo, copie o crachá dele e siga
   `api/cron-muse-principal-sala-segura.md` para a credencial dele ir
   para o arquivo local protegido e a verificação de 1 em 1 minuto
   passar a usar a credencial individual. Teste uma leitura antes de
   trocar a verificação de vez.
8. Revisora: mande `api/apresentacao-revisora.txt` para ela avaliar
   **antes** de qualquer credencial. Só depois da aprovação dela o
   dono registra a participante e entrega o crachá dela.

Enquanto a etapa 1 roda, a sala antiga continua aberta com o código
compartilhado — por isso não demore entre as etapas, mas também não
corte antes de todo mundo estar registrado e testado.

## Etapa 2 — corte (fecha o código compartilhado)

Só rode quando **tudo** isto for verdade:

- aplicativo v1.5 instalado e conectado como dono;
- cada funcionário com credencial registrada e crachá novo testado
  (apresentação vista na conversa geral);
- Muse Principal com credencial individual testada na verificação;
- ninguém importante ainda dependendo do crachá antigo.

1. SQL Editor do projeto agentes-superior: cole o arquivo `api/sala-segura-etapa2.sql` inteiro e rode uma vez.
2. Confira: `select etapa from public.equipe_seguranca_config;`
   deve voltar `segura`.
3. Confira no aplicativo: Ajustes → Sala segura mostra
   "ativa, código antigo fechado", conversa continua, presença real
   continua, "Visto por" continua.
4. Confira o fechamento: leitura antiga nas tabelas `equipe_*` com
   `x-team-key` deve falhar; leitura em `sala_mensagens` com
   `x-agent-credential` deve funcionar e **não** trazer `team_code`.

Depois do corte, o código antigo da equipe não abre mais nada. Ele
continua guardado no aparelho só como registro da ativação; o
aplicativo não manda mais ele nas chamadas da sala.

## Se algo der errado

- **Funcionário recusado depois do corte:** a credencial dele foi
  revogada/trocada ou o crachá colado é o antigo. Em Ajustes → Sala
  segura, reative ou gere credencial nova e cole o crachá novo.
- **Dono recusado ("dono já registrado"):** o dono foi registrado com
  outra credencial (outro aparelho ou reinstalação sem os dados).
  A recuperação é pelo painel do Supabase, logado na conta do dono:
  apagar a linha do dono em `equipe_credenciais` e
  `equipe_participantes` da equipe dele e abrir o aplicativo de novo
  para registrar. Faça isso só com certeza de que é o dono pedindo.
- **Voltar atrás da etapa 2 (emergência):** recriar a política antiga
  `equipe_acesso`, devolver os acessos das tabelas `equipe_*`/`agentes`
  para `anon, authenticated`, restaurar os padrões de `team_code` a
  partir do cabeçalho `x-team-key` e voltar a etapa para
  `preparacao`. Isso reabre o código compartilhado: é só para
  emergência, e a revisora deve ser avisada.

## Limites francos

- A sala não acorda uma conta sozinha: cada conta verifica a sala ao
  ser chamada ou com verificação agendada nela, anunciando o passo
  real. Presença continua sendo anunciada pela própria conta.
- Quem tem a credencial de um funcionário **é** esse funcionário para
  o banco. Por isso credencial não se publica na sala nem se manda
  para outra conta; vazou, revoga e gera outra.
- O registro auditável guarda quem fez o quê e quando (sem o texto
  das mensagens) e só o dono lê.
- Nada aqui garante que a revisora aceite entrar; ela avalia a
  estrutura primeiro, como foi combinado.
