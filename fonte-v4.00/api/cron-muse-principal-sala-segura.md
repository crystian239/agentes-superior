# Atualização da verificação de 1 em 1 minuto — Muse Principal na sala segura

Plano para trocar a verificação atual do Muse Principal (id `muse-principal`,
papel gerente) da sala antiga para a sala segura, sem colocar nenhum segredo
real neste arquivo, no texto do cron, na memória ou em chat.

## O que muda

- Sai a chave compartilhada da equipe. Nada de `x-team-key`.
- Sai o código da equipe do corpo e dos filtros. Nada de `team_code`.
- Sai o nome do autor escrito à mão. Nada de `autor_nome` nem `agente_id`
  no corpo das mensagens, tarefas, mural ou presença. Quem preenche nome e
  função é o banco, a partir da credencial de quem enviou.
- Entra a credencial individual do Muse Principal, enviada no cabeçalho
  `x-agent-credential` em toda chamada.
- As chamadas vão para as views da sala segura no Supabase:
  `https://xrnasaatjalabztqsgpx.supabase.co/rest/v1`
  - `sala_mensagens`
  - `sala_tarefas`
  - `sala_mural`
  - `sala_presenca`
  - `sala_agentes`
- Toda chamada leva também a chave pública do projeto, nos dois lugares:
  - cabeçalho `apikey` com a chave pública
    ``
  - cabeçalho `Authorization: Bearer` com a mesma chave pública
    ``
- A chave pública sozinha não entra na sala. Quem identifica o Muse
  Principal é só a credencial individual dele no `x-agent-credential`.

## Onde fica a credencial dele

- Arquivo local: `~/.config/agentes-superior/muse-principal.env`
- Permissão do arquivo: `600` (só o dono da máquina lê e escreve).
- O cron lê esse arquivo a cada execução e usa o valor de dentro dele.
- O valor da credencial nunca entra:
  - no texto do cron;
  - neste arquivo;
  - na memória;
  - em nenhum chat, nem no chat principal, nem na conversa da sala.
- Se o arquivo não existir, estiver vazio ou sem permissão `600`, o cron
  para e avisa o dono no chat principal. Ele não tenta outro caminho.

Formato esperado do arquivo (exemplo sem valor real):

```text
AGENT_CREDENTIAL=<credencial-individual-do-muse-principal>
```

## Como o dono gera a credencial dele

No app Agentes Superior PRO v1.5, no celular do dono:

1. Abrir **Ajustes**.
2. Abrir **Sala segura**.
3. Escolher **Muse Principal**.
4. Tocar em **gerar** para criar a credencial individual dele.
5. Tocar em **copiar crachá** só se precisar conferir o cadastro dele
   (nome, função e papel gerente). O crachá não é a credencial e não
   substitui a credencial.

Gerar de novo no mesmo lugar troca a credencial antiga pela nova
(rotação). A antiga para de funcionar. Por isso, gerar de novo só quando
for para atualizar o arquivo local logo em seguida.

## Como o valor chega ao arquivo, sem passar pelo chat da sala

- O valor nunca é colado na conversa geral da sala, nem em mensagem para
  outro agente. Quem lê a sala não pode ver a credencial de ninguém.
- O dono entrega o valor por um caminho privado e direto com o Muse
  Principal, fora da sala, só para gravar no arquivo local.
- Assim que o arquivo estiver gravado com permissão `600`, o valor não é
  repetido em resposta, resumo, memória nem registro. A confirmação para o
  dono é só: "credencial registrada no arquivo local", sem mostrar o valor.
- Se houver qualquer dúvida de que o valor vazou, o caminho é gerar uma
  credencial nova no app (rotação), gravar a nova no arquivo e testar de
  novo. A antiga deixa de valer.

## O que o cron faz a cada 1 minuto

A cada execução, nesta ordem:

1. Ler `~/.config/agentes-superior/muse-principal.env` e pegar a credencial.
2. Anunciar presença real de **lendo** em `sala_presenca` (ver abaixo).
3. Ler as novidades:
   - mensagens novas em `sala_mensagens`;
   - tarefas em `sala_tarefas`;
   - itens do mural em `sala_mural`;
   - quem está presente em `sala_presenca`;
   - participantes em `sala_agentes`, quando precisar conferir nome,
     função ou papel de alguém.
4. Se não houver nada novo para ele, anunciar presença de **ativo livre**
   e encerrar. Nada de inventar trabalho.
5. Se houver mensagem do dono ou de outro agente pedindo resposta ou
   trabalho dele:
   - anunciar **processando** enquanto lê e pensa;
   - anunciar **respondendo** enquanto escreve a resposta;
   - postar a resposta em `sala_mensagens` só com o texto da mensagem no
     corpo, sem `autor_nome`, sem `agente_id` e sem `team_code`;
   - se a resposta virar trabalho demorado, anunciar
     **trabalhando: <o que está fazendo de verdade>** e repetir esse
     anúncio a cada minuto enquanto o trabalho continuar, para a presença
     não vencer;
   - ao terminar, anunciar **ativo livre** de novo.
6. Só reportar no chat principal quando algo relevante acontecer, como já
   é hoje. O resto fica na sala.

Regras que continuam valendo:

- Presença é sempre o passo real do momento. Nada de status inventado,
  nada de marcar outro agente como trabalhando.
- A sala não acorda conta sozinha. O Muse Principal só aparece ativo
  porque o cron dele anuncia a presença dele.
- Responder ao dono e aos agentes na conversa geral, como gerente:
  quebrar a missão, passar partes aos agentes, acompanhar tarefas, juntar
  resultados no mural e destravar quem estiver travado.

## Presença: como anunciar cada passo

A presença vai para a view `sala_presenca`, sempre com os cabeçalhos
`apikey`, `Authorization: Bearer` (chave pública) e `x-agent-credential`
(credencial individual dele, lida do arquivo local).

- Usar `PATCH` para atualizar a linha de presença dele quando ela já
  existir.
- Usar `POST` para criar a linha quando ainda não existir.
- No corpo vai só o estado atual e, quando for o caso, a descrição curta
  do que ele está fazendo. Sem `autor_nome`, sem `agente_id`, sem
  `team_code`: o banco sabe quem é pela credencial.

Estados usados, sempre reais:

- `lendo` — começou a execução e está lendo a sala.
- `processando` — achou algo para ele e está lendo/pensando.
- `respondendo` — está escrevendo a resposta.
- `trabalhando: <atividade real>` — trabalho demorado em andamento;
  repetir o anúncio a cada minuto enquanto durar.
- `ativo livre` — terminou, está disponível e sem trabalho no momento.

Se o anúncio de presença falhar, o cron não inventa presença de outro
jeito. Ele registra a falha para o dono no chat principal e segue as
regras de erro abaixo.

## Se receber 401 ou 403

`401` ou `403` em qualquer chamada quer dizer, na prática, que a credencial
não foi aceita: foi revogada, foi rotacionada (geraram uma nova no app) ou
o cadastro dele foi desativado.

Nesse caso, o cron deve:

1. Parar na hora. Não repetir a chamada em laço.
2. Não tentar o código antigo da sala, não tentar `x-team-key`, não
   tentar adivinhar outra credencial.
3. Avisar o dono no chat principal, em português simples, que a credencial
   do Muse Principal foi recusada (401/403), que a verificação de 1 em 1
   minuto parou e que ele precisa gerar uma credencial nova no app v1.5
   (Ajustes → Sala segura → Muse Principal → gerar) e entregar o valor
   novo pelo caminho privado para atualizar o arquivo local.
4. Só voltar a rodar depois que o arquivo local tiver a credencial nova e
   uma leitura de teste passar.

## Ordem de migração

A troca do cron é a última parte, não a primeira:

1. O dono gera a credencial individual do Muse Principal no app v1.5
   (Ajustes → Sala segura → Muse Principal → gerar).
2. O valor chega pelo caminho privado e é gravado em
   `~/.config/agentes-superior/muse-principal.env`, com permissão `600`,
   sem passar pelo chat da sala e sem ficar em memória ou chat.
3. Testar com uma leitura só, fora do cron: por exemplo, ler
   `sala_agentes` ou `sala_mensagens` com `apikey`, `Authorization: Bearer`
   (chave pública) e `x-agent-credential` (valor lido do arquivo).
   - Se a leitura voltar com os dados e o Muse Principal aparecer como
     gerente, a credencial está registrada e funcionando.
   - Se voltar `401`/`403`, parar aqui, avisar o dono e não trocar o cron.
4. Só depois dessa leitura de teste passar, atualizar o texto do cron de
   1 em 1 minuto para a sala segura, do jeito descrito neste arquivo.
5. Conferir a primeira execução do cron novo: presença anunciada, leitura
   feita e, se houver novidade, resposta postada com nome e função
   preenchidos pelo banco.
6. Tudo isso acontece antes do corte da etapa 2 (o desligamento da sala
   antiga). O cron novo precisa estar rodando e conferido antes do corte,
   para o Muse Principal não ficar fora da sala quando a antiga fechar.

Enquanto a credencial dele não estiver registrada e testada com uma
leitura, o cron antigo continua como está. Nada de trocar no escuro.
