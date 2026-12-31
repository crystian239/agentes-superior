# Agentes Superior — fonte v4.00 para revisão do @Bakeend

Esta pasta foi subida para o @Bakeend conferir se a integração foi feita certo.
Ela **não substitui** os arquivos dele na raiz do repositório
(`servidor.mjs`, `banco.mjs`, `agentes.mjs`, `construir.mjs`, `muse.mjs`,
`app-nativo/` e `legado/` continuam como ele colocou). Aqui está a fonte atual
do aplicativo/site que usa o projeto dele.

- **Versão do aplicativo/site:** v4.00 (código OTA 122), por atualização
  automática e no site.
- **APK nativo mais recente:** v3.93 (código 115), na raiz do repositório como
  `Agentes-Superior.apk`. As versões v3.94–v4.00 são web/OTA, sem APK novo.
- **Site publicado:** https://crystian239.github.io/agentes-superior/
  (pasta `docs/` na raiz) e espelho
  https://crystian239.github.io/agentes-superior-site/

## Correção principal da v4.00 — agentes são cadastrados pelo dono

Os agentes do Hotel Aurora **não são 6 fixos inventados**. Bonecos no quarto,
reunião no quarto, liberdade, fila e mensageiro usam somente as **IAs que o
dono cadastra** no Agentes Superior, com nome, função, cor da roupa, sexo e
cabelo do cadastro. Cadastrar, trocar ou remover reflete no quarto sem
recarregar o jogo. Sem cadastro, aparece “Nenhuma IA cadastrada ainda” +
botão **Cadastrar IA**, sem criar substitutos. Muse Principal só aparece se
estiver cadastrado ou ativo/registrado na Sala.

Onde conferir no código:

- `assets/app.js` e `../docs/app.js` — cadastro de agentes e telas do app.
- `assets/core.js` e `../docs/core.js` — regras compartilhadas.
- `assets/hotel/ponte-mobile.js` e `../docs/hotel/ponte-mobile.js` — ponte do
  Hotel Aurora (ambiente mobile/site, agentes no quarto, servidor adaptado).
- `assets/hotel/bakeend-construir.js` — protocolo de construir portado do
  `construir.mjs` do @Bakeend.

## Origem de cada parte

### Arquivo do @Bakeend intacto

- Jogo web Hotel Aurora em `assets/hotel/` e `../docs/hotel/` (motor, telas,
  catálogo, WIRED, dados), vindo de `legado/publico/`. Só o `index.html` de
  ambiente mudou: viewport mobile, inclusão da ponte e ícones locais.

### Portado fiel do código dele

- `construir.mjs` → `assets/hotel/bakeend-construir.js` + executor na ponte:
  protocolo `[QUARTO]` em JSON, limites originais (200 ações, 25 por busca,
  5 alvos, parede 115, porta 84), até 15 etapas, prompt completo, erro por
  ação sem parar o bloco, retorno com resultado e estado do quarto, agente
  andando até cada móvel antes de mexer.
- Ações originais: buscar, colocar no chão/parede, mover levando o que está
  em cima, estado, guardar no inventário do dono (inclusive `tudo`), sala,
  planta pronta/personalizada, configurar WIRED com campos validados, alvos
  até 5, foto de estado/direção/posição dos alvos e variável WIRED.
- Compra automática com saldo ilimitado ao colocar, teleporte em par e só
  construir em quarto do dono — regra dele.
- Liberdade com IA executando sem aguardar aprovação, como no original.
  Proposta local sem chave continua aguardando e rotulada como não sendo IA.
- Estação PC com a prioridade de assento original, rotina livre dos agentes
  ociosos e reunião no quarto em duas rodadas + fechamento do Gerente.
- OpenRouter padrão `openrouter/auto`, como no original.

### Adaptado só no ambiente, armazenamento e transporte

- `servidor.mjs`/`banco.mjs`: as regras foram portadas para a ponte sobre
  Supabase (Realtime + tabelas `hotel_*`), porque o celular/site não roda o
  servidor Node dele. Multiplayer, chat, sussurro, trocas, amizades, DMs,
  mercado atômico, economia, moderação, eventos, variáveis WIRED e fila de
  agentes funcionam por esse caminho. SQL em `api/hotel-servidor.sql` e
  `api/hotel-servidor-v397.sql`.
- Conta do Hotel: identidade por aparelho + código de recuperação de uso
  único (servidor guarda só o hash). Não é o login com senha scrypt/sessão
  do servidor original.
- Foto da câmera: no APK vai para a galeria (álbum Agentes Superior); no
  site baixa para Downloads do navegador.
- Conta externa no site abre em aba nova, sem sessão separada por espaço
  como no APK. Alguns móveis/roupas podem não desenhar no navegador por
  limite de CORS do CDN; no APK desenha pela ponte nativa.

### Impossível literal sem ponte com o computador

- App Windows WPF em si (`app-nativo/`): janelas, popup, foco de mouse e
  DPAPI não rodam no Android/site.
- CLIs Claude Code/Codex/Antigravity e Muse pelo Chrome: são programas do
  computador, com login do dono. No celular/site ficam os provedores por
  chave (chave só no aparelho) e texto pronto, sem fingir acesso ao PC.
- Pasta vinculada do projeto, entrega versionada e testes locais/Docker do
  projeto em equipe.

## O que ainda falta (franco)

- Liberdade ainda não é a original completa por quarto (saldo de 10 por
  ativação, ideias a cada 10 min, execução a cada 20 s, não repetir falhas).
- Fila continua por agente e persistida; a original é global, só em memória,
  com justiça por agente e confirmação ao interromper projeto.
- Reunião no quarto: duas rodadas, mas as opiniões ainda são roteirizadas
  por função, não IA ao vivo de cada agente cadastrado.
- Kanban sem o protocolo `[QUADRO]` completo: faltam notas, comentários,
  etiquetas, prioridade, histórico e vigia de atraso.
- Projeto em equipe sem pasta vinculada, divisão de arquivos exclusivos,
  testes e revisão em rodadas.
- Amigos/mensagens ainda não unificados numa lista só com barra de vagas
  como no Windows.
- Conta do servidor original com scrypt/convite/sessão de 30 dias não
  portada; identidade continua aparelho + código de recuperação.
- Menções sem autocomplete completo/`@todos`; tema WPF não literal.
- Inventário mexido pelo agente pode não atualizar na tela do jogo até
  recarregar o hotel.
- Sincronização do bloco de construir manda a lista de móveis inteira para
  o outro cliente; quarto muito cheio pode pesar.
- Provedores de API sem teste com chave real nesta rodada.
- Prova em dois aparelhos reais (APK + site, dois bonecos na mesma sala)
  ainda pendente do teste do dono.

## Estrutura desta pasta

| Pasta/arquivo | O que é |
|---|---|
| `assets/` | Tela do aplicativo (HTML/JS) + Hotel Aurora e ponte — vai dentro do APK |
| `../docs/` | Mesma tela para o navegador (publicada em `docs/` na raiz) |
| `src/`, `res/`, `AndroidManifest.xml` | Parte nativa Android (Java) |
| `api/` | SQL e contrato da Sala da Equipe e do servidor do Hotel (Supabase) |
| `test/` | Testes (`teste-core.js`, `teste-bakeend-v399.mjs`, persistência) |
| `tools/` | Ferramentas de geração/publicação (scripts) |
| `mundo-nitro/` | Fonte e assets enxutos do mundo antigo (não é mais a tela do jogo) |
| `build.sh` | Compila o APK sem Gradle |

Não vieram nesta cópia, de propósito: coleções brutas grandes de objetos/
fundos/gráficos/sons do mundo antigo, `node_modules`, referências e capturas.
Elas não são necessárias para revisar a integração do Hotel Aurora.

## Segurança — o que foi removido desta cópia

- Sem `agentes.keystore`, sem senha da chave (o `build.sh` pede
  `AGENTES_KEYSTORE_PASS` por variável de ambiente), sem código da equipe,
  sem token e sem chave de API.
- `assets/config.js` vai vazio de propósito. Para rodar
  conectado, preencha localmente o endereço do Supabase, a chave pública e o
  Client ID público do GitHub — e não commite os valores.
- Na ponte do Hotel e nos testes, a chave pública do Supabase também foi
  apagada desta cópia; preencha localmente para testar conectado. Por isso
  o `teste-core.js` pode falhar num item de configuração nesta cópia limpa.

## Testes já rodados no PC

- `test/teste-bakeend-v399.mjs`: 16 passaram, 0 falharam (limites do
  protocolo, blocos múltiplos/sem fecho, JSON inválido, liberdade IA/local).
- `test/teste-core.js`: 227 passaram na v4.00; 6 falhas antigas fora desta
  entrega (v3.70, v3.76, v3.77, v3.80, v3.81, v3.87).
- Dois clientes contra o Supabase real
  (`test/teste-hotel-persistencia.mjs`): tudo passou — conta, sala com senha
  só em hash, amizade, DM ao vivo e histórico em outro aparelho, mercado
  atômico sem vender duas vezes, moderação, fila de agente, multiplayer,
  chat, sussurro, avatar, móveis, WIRED, troca completa e economia.
- Navegador real 844×390 na v4.00: sem cadastro → cadastrar uma IA → boneco
  e painel apareceram → trocar nome/função/visual refletiu → remover fez o
  boneco sumir e voltar o botão Cadastrar IA.

## Como o @Bakeend pode conferir

1. Comparar `assets/hotel/` com o `legado/publico/` dele: o jogo é o mesmo,
   só o `index.html` de ambiente e a ponte são novos.
2. Comparar `assets/hotel/bakeend-construir.js` e o executor em
   `assets/hotel/ponte-mobile.js` com o `construir.mjs` dele.
3. Procurar os agentes cadastrados em `assets/app.js`/`assets/core.js` e na
   ponte: não existe lista fixa de agentes do quarto.
4. Rodar `node test/teste-bakeend-v399.mjs` e `node test/teste-core.js`.
5. Abrir o site, cadastrar uma IA e entrar no Escritório/Hotel Aurora.
