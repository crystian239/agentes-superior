# Como o Habbo Hotel funciona

Pesquisa de 28/12/2026. Origem de cada fato:

- **[O]** ajuda oficial do Habbo
- **[W]** wiki ou guia de fã, às vezes antigo
- **[F]** captura de tela que eu vi
- **[N]** código do Nitro, um cliente **não oficial** que imita o Habbo em Flash: bom para detalhes, mas não é prova do oficial
- **[B]** só o resumo de uma busca, sem abrir a página

## 1. Catálogo

**Clássico** [F]: um bloco de notas com espiral à esquerda (a página) e uma lista azul de categorias à direita, com ícone e seta para as subcategorias: Front Page, Habbo Groups, Best Sellers, Habbo Club, Furni By Line, Furni By Item, Pixel Shop, Pet Shop, Music Shop, Game Shop, Wired, Habbo Exchange, Ecotron, Marketplace.

**Moderno** [W]: abas Offers, Furni, Clothes, Pets, Premium e Marketplace. Na aba Furni [F]: busca no topo e Credit Furni, Hot Now, Rares, Room Bundles, By Type, By Design, By Environment e HC Exclusives. O item escolhido aparece à direita com nome, categoria, para quem é (presente), quantidade, preço e botão verde "Buy".

Regras:

- A compra vai para o **inventário**, não para a sala [O].
- O botão pede confirmação e volta ao normal em 3 s [N]. Quantidade de 1 a 100 por compra [N]; comprar vários pode dar itens grátis [W].
- O botão muda se faltar saldo, se o item exigir HC ou se o raro limitado esgotar [N].
- Papel de parede e piso não voltam ao inventário depois de aplicados; só dá para trocar [O]. Piso custa 2 créditos [W].
- **Moedas**: créditos (dinheiro real), duckets (conquistas), diamantes (vêm com a compra de créditos) e moedas de época. Mobi de crédito vira crédito com duplo clique [O].
- **Marketplace**: jogadores vendem entre si, de forma anônima. Ordena por mais negociado e preço; filtra por nome, tipo e faixa de preço [W]. O preço máximo depende do nível de vendas: 10, 100, 1.000, 10.000 ou 100.000 [W]. Não vendido volta em uma semana [B].
- **Builders Club**: empresta mobis de um depósito (o limite sobe 250 por mês) e libera o editor de planta [O].

## 2. Inventário

- Abre pelo ícone de mão ou caixa na barra [O]. Abas: Mobis, Bots, Animais, Emblemas [N].
- Busca por nome, grade de 5 colunas com **itens iguais agrupados e contagem**, e à direita a prévia do mobi **dentro de uma salinha com o piso e a parede da sua sala** [N].
- Itens novos ganham marca de "não visto", com contador na aba e na barra [N].
- Colocar: botão "Colocar na sala", duplo clique, ou arrastar para fora da janela [N].
- Recolher um mobi devolve ao inventário; `:pickall` recolhe tudo, menos piso e papel de parede [W]. Apagar a sala devolve os mobis aos donos [O].
- **Troca**: exige Trading Pass [O]; 9 espaços para cada lado; os dois aceitam, há contagem regressiva e os dois confirmam de novo [N].

## 3. Escolha de salas (Navegador)

**Clássico de 2015** [F]: abas Public, All Rooms, Events e My World. À esquerda, "Saved Searches". No topo, um filtro e o campo "filter rooms by...". No meio, seções que abrem e fecham. Embaixo, dois botões grandes: **Create Room** (azul) e **Promote event** (amarelo).

- My World: My Rooms, My Groups, My Room Visit History, Rooms with my friends, My Friends' Rooms, Rooms Where I Have Rights, Frequently Visited Rooms [F].
- Moderno: Recommended, Popular, Events, My World, Search [O].
- Filtros: qualquer coisa, nome, dono, etiqueta, grupo [N].
- Cada sala mostra nome, dono, pessoas e ícone de campainha, senha ou grupo. O contador fica **verde até 49% da lotação, amarelo de 50% a 91% e vermelho a partir de 92%** [N]. Pode ser lista ou bloco com miniatura [N].
- Sala com campainha: espera alguém deixar entrar. Sala com senha: pede a senha [N].

**Criar sala** [N]: nome (até 60), descrição (até 255), categoria, máximo de visitantes, regra de troca e o modelo de planta. Cada conta pode ter 200 salas [O]. O máximo de visitantes diverge: 10 a 50, de 5 em 5, no oficial moderno [W]; 10 a 100, de 10 em 10, no Nitro [N].

Modelos de planta, em casas [N]:

| Quem usa | Modelos |
|---|---|
| Todos | a 104, b 94, c 36, d 84, e 80, f 80, i 416, j 320, k 448, l 352, m 384, n 372 |
| HC | g 80, h 74, o 416, p 352, q 304, r 336, u 748, v 438 |
| Nível acima (antigo VIP) | t 540, w 512, x 396, y 440, z 456, 0 208, 1 1009, 2 1044, 3 183, 4 254, 5 1024, 6 801, 7 354, 8 888, 9 926 |

**Configurações** [N][W]: acesso (aberta, campainha, senha, invisível), 2 etiquetas, trocas, animais, animais comerem, atravessar pessoas, esconder paredes, espessura de parede e de piso (4 níveis cada), modo, velocidade e largura dos balões, distância de audição, proteção contra repetição, quem pode silenciar, expulsar e banir.

**Editor de planta** [W]: até 32×32 (1.024 casas); pintar altura por cor, subir, descer, porta, direção da entrada, altura da parede, importar e exportar. Comando `:floor`.

## 4. Chat, menus e visual

- Falar, sussurrar e gritar; até 100 letras [N]. O balão sobe a cada 3, 6 ou 12 s, conforme a sala [N]. HC tem texto colorido, como `@red@` [O].
- **Clique em si mesmo** [N]: decorar, mudar visual, dançar (4 danças; 3 são do HC [W]), expressões (sentar, levantar, acenar, beijo, rir, dormir), placas e largar o item da mão.
- **Clique em outro** [N]: pedir amizade, trocar, sussurrar, respeitar, ignorar, denunciar, passar o item da mão, relação (coração, sorriso, bobba) e, com direitos, silenciar, expulsar, banir e dar direitos.
- **Clique em mobi** [N]: nome, descrição, dono, mover, girar, recolher, usar, comprar um igual.
- Comandos [W]: `:sit` `:stand` `:idle` `:kiss` `:jump` `:sign 0` a `17` (uma fonte diz 18) `:pickall` `:ejectall` `:furni` `:chooser` `o/` `_b`.
- Visual: guarda-roupa com até 10 conjuntos [N]; lema com 38 letras e 5 emblemas à mostra [N].
- Comida e bebida saem de geladeira, máquina ou bot com duplo clique, se você estiver perto [O], e dá para passar a outra pessoa [W].

## 5. Mobis que fazem coisas

- **Teleporte**: vem em par; a sala do outro precisa estar acessível [O].
- **Esteira**: leva pessoas e mobis para onde aponta; não anda na diagonal [W].
- **Wired** [O]: empilhar gatilho + efeito + condição (opcional), cada um configurado com duplo clique. Gatilhos: pisar, sair, dizer palavra, mobi mudou, entrou na sala, repetir a cada X s, horário, pontuação, fim de jogo, bot chegou [W]. Muitas peças aceitam só 5 mobis [W].
- **Jogos**: Battle Banzai, Freeze, futebol, Ice Tag, SnowStorm [W].
- **Animais**: comida, treino por comandos, níveis e 3 carinhos por dia [W].
- **Bots**: nome, roupa e falas; o garçom entrega bebida [W].

## 6. Barra, social e assinaturas

- Barra [N]: Hotel View, sala inicial, navegador, jogos, catálogo, inventário, câmera; à direita, amigos e mensagens. No seu rosto: conquistas, perfil, minhas salas, visual, ajustes.
- Habbo Club [O]: créditos no dia 15 e 10% das compras de volta, roupas e cores exclusivas, guarda-roupa, até 1.100 amigos, danças, balões, criar grupos, plantas extras.
- **Hoje**: em 2/12/2026 o cliente HTML5 abriu em teste em todos os hotéis, com cara de Flash; o Unity ficou só no celular (Wikipédia). O Origins, de junho de 2024, recria o Habbo de 2005 e é para maiores de 18 [W].

## 7. Desenho

| Coisa | Valor | Origem |
|---|---|---|
| Piso inicial | `#989865`, linha `#8e8e5e` de 1 px | medido na imagem |
| Tom da parede direita, esquerda e topo | 97%, 78% e 60% da cor | medido em papéis de parede |
| Altura da parede | 3,6 casas = 115 px | [N] |
| Espessura de parede e piso | 0,25 casa = 8 px | [N] |
| Laterais do piso | 87% e 73% da cor | [N] |
| Passo | 500 ms por casa | [N] |
| Animação do avatar | cerca de 12 quadros por segundo | [N] |

## 8. Habbo x nosso motor

| Parte | Nós | Falta |
|---|---|---|
| Piso, parede, porta | igual às medidas acima | esconder paredes, espessura, paisagem na janela |
| Andar, sentar, deitar | sim | sentar no chão, atravessar pessoas |
| Catálogo | caderno com índice, páginas por linha e tipo, prévia, quantidade | moedas e preços, capa, presente |
| Inventário | iguais agrupados, busca, prévia, marca de novo, colocar em sequência | abas de bots, animais e emblemas, troca, arrastar para a sala |
| Navegador | Meu Mundo e Todas as salas, busca, categorias, favoritas, visitadas, ficha | salas públicas, eventos, salas de outras pessoas, miniatura com foto |
| Criar sala | 35 modelos do Habbo e 5 nossos, descrição, categoria, 2 etiquetas | máximo de visitantes, trocas, acesso por senha ou campainha, editor de planta |
| Chat | falar, com balão | sussurrar, gritar, histórico, comandos |
| Menus | botões na barra; painel do mobi | menu sobre o avatar, placas, beijo, rir, dormir |
| Visual | peças, cores, gênero, sortear | guarda-roupa |
| Mobis | estados e portões, teleportes em par, WIRED básico | esteira, bebida, dado, demais peças WIRED |
| Outras pessoas | não: um jogador por navegador | contas, amigos, trocas, contador de pessoas |

## O que não consegui confirmar

- Taxa atual do Marketplace e preços atuais do HC e do Builders Club.
- Alcance em casas de sussurro, fala e grito; tempo até o avatar dormir.
- Velocidade da esteira e regras completas de Freeze, Ice Tag e SnowStorm.
- Se os valores marcados [N] são idênticos no cliente oficial de hoje.

## Fontes

- Ajuda oficial: [mobis](https://help.habbo.com/hc/en-us/articles/360011512940-What-is-Furni), [navegador](https://help.habbo.com/hc/en-us/articles/360011619999-The-Navigator), [salas](https://help.habbo.com/hc/en-us/articles/360011512640-Rooms), [controles](https://help.habbo.com/hc/en-us/articles/360011512560-How-do-I-control-my-Habbo), [wired](https://help.habbo.com/hc/en-us/articles/360011620099-What-is-Wired-Furni), [trocas](https://help.habbo.com/hc/en-us/articles/4408726781842-Player-to-player-trading-in-Habbo), [Habbo Club](https://help.habbo.com/hc/en-us/articles/360011620299-What-is-Habbo-Club), [Builders Club](https://help.habbo.com/hc/en-us/articles/360011621659-What-is-Builders-Club)
- Habbox Wiki: [pisos](https://habboxwiki.com/Floor_Patterns), [papéis de parede](https://habboxwiki.com/Wallpapers), [catálogo](https://habboxwiki.com/Catalogue), [navegador](https://habboxwiki.com/Navigator), [Marketplace](https://habboxwiki.com/Marketplace), [configurações](https://habboxwiki.com/Room_Settings), [editor de planta](https://habboxwiki.com/Floor_Plan_Editor), [comandos](https://habboxwiki.com/Commands), [danças](https://habboxwiki.com/Dance), [esteiras](https://habboxwiki.com/Roller), [animais](https://habboxwiki.com/Pets), [bots](https://habboxwiki.com/Bots), [Origins](https://habboxwiki.com/Habbo_Hotel:_Origins)
- Habbox: [loja](https://habbox.com/guides/habbo2020/shopping), [Marketplace](https://habbox.com/guides/habbo2020/marketplace), [inventário](https://habbox.com/guides/habbo2020/inventory-builders-club), [navegador](https://habbox.com/guides/habbo2020/navigator), [comandos](https://habbox.com/guides/basics/guide-commands)
- Habbo Wiki (Fandom): [comandos](https://habbo.fandom.com/wiki/Commands), [wired](https://habbo.fandom.com/wiki/Wired), [esteiras](https://habbo.fandom.com/wiki/Rollers), [itens de mão](https://habbo.fandom.com/wiki/Hand_Items), [bots](https://habbo.fandom.com/wiki/Bot_(Shop))
- Código: [nitro-renderer](https://github.com/billsonnn/nitro-renderer), [nitro-react](https://github.com/billsonnn/nitro-react)
- Geral: [Wikipédia](https://en.wikipedia.org/wiki/Habbo), [fotos de salas na Engadget](https://www.engadget.com/2019-05-13-habbo-hotel-wandering-the-halls.html)
