# Mundo dos Agentes — praticamente um novo Habbo (prova Nitro, 26/12/2026)

## O que foi provado rodando
- Motor `@nitrots/nitro-renderer` 1.6.6 (o renderizador do billsonnn/nitro-react, PixiJS/WebGL)
  rodando **sem servidor nenhum**: socket apontado para porta morta, quarto/mobi/avatar criados
  chamando o `RoomEngine` local (`createRoomInstance`, `addFurnitureFloorByTypeName`,
  `addRoomObjectUser`, `updateRoomObjectUserLocation/Action/Posture`).
- Escritório isométrico 14×12 com piso/parede do `room.nitro`, 5 estações mesa+monitor+cadeira,
  sofás, estante, plantas, luminária, tapete e mesa redonda — só mobis originais `.nitro`.
- Os 5 funcionários como avatares Habbo de verdade (sexo/cabelo/cor preservados; Muse verde,
  Programador azul, Testador rosa, Visual roxo): entram pela porta, andam reto tile a tile
  virando o corpo, sentam na cadeira de frente para o monitor, Muse levanta, acena, dança,
  equipe fala, ele volta e senta. Tudo animação do cliente original, nada desenhado na mão.
- Prova visual: `~/workspace/your_files/agentes-superior-prova-nitro.gif` (+ `.png`),
  capturada de navegador headless rodando a página da prova (não é simulação desenhada;
  também não é o celular do Crystian).
- Código da prova nesta pasta (`src/main.ts`, `index.html`, `renderer-config.json`).
  Assets baixados em `/tmp/nitro-prova/assets` (genéricos do krewsarchive/default-assets,
  mobis/roupas/gamedata do sphynxkitten/nitro-assets — só os usados, nada de catálogo inteiro).

## Avaliação das opções que o Crystian trouxe
- **nitro-react inteiro**: cliente completo, mas exige emulador Arcturus + MariaDB + WebSocket
  + CMS/SSO + servidor de assets. VPS ligada 24h para 5 bonecos e a presença real teria que
  ser sincronizada para dentro do banco do emulador, brigando com a Sala da Equipe que já existe.
- **angelobdev/north**: repo existe, mas está **arquivado desde 15/05/2023**, sem licença,
  só scripts Docker. Não é base viva.
- **Quackster/Havana v31**: servidor Java + MariaDB, cliente Shockwave/Flash de 2009 —
  **não roda em WebView Android** (NPAPI removido). Inviável no app.
- **Holo5/nitro-docker e Gurkengewuerz/nitro-docker**: sobem hotel completo em Docker
  (Arcturus + MySQL/MariaDB + CMS + assets de vários GB). Úteis como fonte de assets/conversor,
  não para embutir no APK.
- **Escolha: só o renderizador Nitro dentro do app, sem servidor.** O "mundo" é nosso:
  nós definimos quartos, mobis, rotas e comportamento; o motor desenha e anima como o Habbo.

## Tamanhos medidos
- Bundle JS do motor: 1,6 MB (392 KB gzip).
- Assets usados na prova: mobis 388 KB, figura/roupas 1,6 MB (inclui `hh_human_item` 672 KB,
  provavelmente dispensável), genéricos 384 KB (inclui `room.nitro` 298 KB), efeitos 16 KB.
- Gamedata inteira baixada: 18 MB — **não vai assim**. Recortada: FurnitureData só dos mobis
  usados ≈ 51 KB, FigureMap só das libs usadas ≈ 10 KB, FigureData inteiro 910 KB
  (40 KB gzip; dá para recortar também), textos podem ir vazios/mínimos.
- Estimativa no APK: +3 a 4 MB sobre os 3,9 MB atuais → APK final na casa de 7–8 MB.

## O que a lógica pronta resolve / o que continua nosso
Resolve: piso/parede isométricos, altura e profundidade, avatar andar/virar/sentar/deitar/
acenar/dançar/falar quadro a quadro nas 8 direções, mobi com direções/estados/animação,
sombra e ordenação corretas.
Continua nosso: pathfinding na grade (andar tile a tile contornando mobi), comportamento por
presença real da Sala da Equipe, balões de conversa, chamado interrompendo lazer, acordar quem
dorme, tarefas/reunião/entrega/mural/moedas, lojinha, mini jogos, dia/noite, dono andando ao
toque (clique no tile via evento do motor), sons e Bolt (pet tem suporte no motor; Bolt como
pet `dog` ou sprite nosso), troca de cômodo (um quarto Nitro por ambiente, câmera/zoom por toque).

## Plano por etapas para virar o mundo no APK
1. Empacotar motor + assets enxutos nos assets do app, servidos localmente na WebView
   (atenção: `.nitro` precisa de Content-Type `application/octet-stream` — foi o que travou
   a prova no Vite; no Android, servir via `WebViewAssetLoader`/interceptação com esse tipo).
2. Um quarto por ambiente (escritório, copa, descanso, lazer, reunião, banheiro, varanda,
   quintal, quartos, cinema+saguão) com heightmap, mobis originais e nós de sentar/deitar/
   interagir; navegação entre quartos por porta/toque, dono andando junto.
3. Ligar presença real: trabalhando→mesa, livre→circula e conversa com balão, sem anúncio→
   dorme no quarto dele, chamado interrompe e acorda; tarefas no quadro, reunião, entrega/
   mural/moedas, lojinha, mini jogos, dia/noite, sons Habbo e Bolt.
4. Testes automatizados do comportamento + prévia GIF por cômodo para aprovação do Crystian
   antes de substituir o joguinho atual; entrega como nova versão do APK, mesma chave.

## Franquezas
- Código do Nitro é GPL-3.0: distribuir o APK com ele implica oferecer o código-fonte
  correspondente. A arte (mobis/avatares/sons) é da Sulake; uso de fã, sem licença —
  igual ao material Habbo que já usamos hoje.
- A prova rodou em navegador headless aqui; desempenho e toque na WebView do celular do
  Crystian só o aparelho dele prova. Nada foi integrado no APK nesta rodada e nada foi
  postado na Sala da Equipe.

## Integrado no app — v3.15 (26/12/2026, aprovado pelo Crystian)
- Motor Nitro empacotado no APK (assets/mundo.js 1,6 MB + assets/mundo/ 4,0 MB;
  APK final 5,4 MB), servido de dentro do APK pela MainActivity em
  https://nitro.local/mundo/... com Content-Type application/octet-stream
  para .nitro. Sem servidor, sem internet para o mundo abrir.
- 16 ambientes (um quarto Nitro por ambiente): escritório, copa, descanso,
  lazer, reunião, banheiro, varanda, quintal, quarto de cada funcionário,
  salinha comum, saguão e cinema. Código: src/rooms.mjs (ambientes/mobis),
  src/sim.mjs (comportamento por presença real), src/main.ts (motor/tela).
- Assets só dos itens usados (118 .nitro): mobis/roupas/pet dog do
  sphynxkitten/nitro-assets arquivo a arquivo; gamedata recortada
  (FurnitureData 41 KB, FigureData 47 KB, FigureMap 9 KB).
- Prévias GIF por ambiente em ~/workspace/your_files/agentes-superior-previa-nitro-*.gif
  (captura do motor rodando em navegador, não do celular).
- Testes: test/teste-escritorio.js (simulação + mobis) e test/teste-core.js.
- Pendências honestas: deitado na cama fica com o corpo atravessado na borda
  (sprite lay do motor não gira com a direção); cartazes cine_pstr são item
  de parede e ficaram fora do chão; desempenho/toque/som só o celular prova.

## Mundo completo hotel+cidade — 27/12/2026 (frente ambientes)
- 40 cômodos grandes e detalhados (1094 mobis de chão, 122 de parede, 305
  distintos), canvas 1280x900 escala 64: equipe (escritório 20x14, copa,
  descanso, lazer, reunião, banheiro, varanda, quintal 20x15, quartos dos 5,
  salinha, saguão, cinema 20x15), hotel (recepção, corredor, restaurante,
  cafeteria, piscina, academia, loja, jogos, biblioteca, parque, praia,
  festa), públicos oficiais publico:true (Recepção, Cafeteria, Teatro,
  Parque, Clube HC + clássicos Salão de Baile e Arena de Jogo), temáticos da
  comunidade (delegacia, shopping, hospital, escola) e cidade interligada
  (Rua da Cidade ligando cafeteria/loja/shopping/delegacia/hospital/banco/
  escola/parque, Banco, Bar, Salão de Beleza). Portas recíprocas, spots e
  LAZER em todos; officeSalas expõe publico/credito para a aba Público.
- Mobi de parede implementado (addFurnitureWall + wallFurni com id do
  gamedata): cartazes cine_pstr_*, quadros, janelas, relógios, espelhos,
  quadro-negro, luzes de cinema/festa. Cinema: telão na parede do fundo,
  cortina vermelha ao lado, 4 fileiras de poltronas de frente, projetor
  atrás, luminárias simétricas, cartazes na parede. Deitado: corpo
  deslocado x-0,5 na pose lay, alinhado na cama com cabeça no travesseiro
  (provado em prévia offline com zoom).
- Pets além do Bolt: gato (biblioteca/salinha/recepção), tartaruga
  (piscina/parque/quintal), sapo (parque/quintal/varanda), galinha
  (praia/quintal/parque), tipos 1-4 no pet.types dos configs.
- Mapas da comunidade: nenhum .sql/.json importado (fontes RaGEZONE atrás de
  login/pack gigante; kits HabboShare locais são imagens sem planta/XYZ).
  Tudo remontado com mobis originais seguindo as referências, com crédito
  por ambiente no campo credito de rooms.mjs (HabboShare: xShake,
  AbdielPixel, midnight, CastielHP, Jonas, Oosoopolaroficial; públicos
  oficiais e clássicos 2005-2009 no espírito dos originais; cidade no
  espírito dos pacotes Roleplay).
- Assets ~9,3 MB (338 mobis .nitro + 5 pets), só itens usados, arquivo a
  arquivo do sphynxkitten/nitro-assets; FurnitureData recortado com 329
  entradas; LISTA.txt atualizada. Sons: mapeados jogos/loja/piscina/natureza
  dos MP3 originais já no app (sem inventar som novo).
- Prova: captura de todos os cômodos no motor (navegador) inspecionada e
  GIFs em ~/workspace/your_files/agentes-superior-previa-nitro-<ambiente>.gif
  (36 ambientes; quartos num GIF só). teste-escritorio.js verde.
  Desempenho/toque/som/aparência final só o celular do Crystian prova.
