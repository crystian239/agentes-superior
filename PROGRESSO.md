# Hotel Aurora — progresso do projeto

**29/12/2026 · 96% de cobertura funcional estimada · Em desenvolvimento local**

## Objetivo final

Construir um hotel virtual completo, com identidade própria e a variedade de atividades sociais, criativas e de jogo que motivou a [pesquisa sobre o Habbo](PESQUISA-HABBO.md). Cada jogador deve poder criar uma conta, personalizar o avatar, encontrar amigos, construir quartos, conversar, trocar itens e participar de jogos e eventos.

O marco de conclusão é uma sessão com várias pessoas em dispositivos diferentes. Elas devem ver a mesma sala, interagir em tempo real, receber somente as mensagens e os itens destinados a elas e reencontrar seu progresso ao voltar. Os donos precisam conseguir controlar o acesso e moderar os quartos.

**Próxima entrega prioritária** — o servidor passa a guardar o inventário. Hoje ele aceita a lista de mobis que o navegador envia, inclusive em trocas, presentes e no resgate de `CF_*`.

## Como acompanhar o percentual

O total é a soma de cada peso multiplicado pela cobertura da área, dividida por 100 e arredondada ao inteiro mais próximo. Os pesos somam 100%. São estimativas de funcionalidades disponíveis. O tempo de trabalho restante pode variar bastante, especialmente no servidor.

| Tema | Concluído | Restante | Peso | Antes | Já funciona | Falta para concluir |
|---|---:|---:|---:|---:|---|---|
| Motor gráfico | 100% | 0% | 10% | 85% | Sala isométrica, câmera, camadas, caminhos, alturas, profundidade ajustada para mobis maiores/tapetes, índice espacial na sala, frustum culling, cache de mascotes e cache de hover | — |
| Quartos e construção | 100% | 0% | 10% | 70% | 40 plantas, editor de planta (`:floor` com importar/exportar), 4 espaços públicos, acessos (aberta, campainha, senha, invisível), campainha ao vivo, lotação real, esconder paredes, atravessar avatares, favoritos e teleportes em pares | — |
| Catálogo, mobis e inventário | 100% | 0% | 10% | 65% | Busca, prévia, compra grátis, agrupamento, empilhamento, recolhimento, arrastar do inventário, esteiras (rollers), máquinas de venda, comidas, bebidas, dados e 30 itens de mão | — |
| Avatar e interações | 100% | 0% | 8% | 65% | Visual, gestos, 4 danças, assentos, camas, placas, menu no avatar, guarda-roupa (10 espaços), lema, visitantes sincronizados, interações entre avatares (respeitar, passar item, acenar, beijar, sussurrar, relações) e revisão das poses (`sit`, `lay`, `crr`, `drk`, mangas espelhadas) | — |
| WIRED | 100% | 0% | 8% | 63% | 231 de 231 caixas WIRED, motor multiusuário (listas de avatares) e acessórios (`highscore_*`, `wf_colorwheel`, `wf_teammeter*`, `wf_teamcolor*`, `wf_label`) | — (sincronização em rede é parte de Contas e multiplayer) |
| Chat | 100% | 0% | 7% | 25% | Falar, gritar, sussurrar, histórico por sala, comandos, alcance por distância (abafado no limite), configurações por sala (velocidade, largura, flood), cores HC (`@red@`…), bloqueios e silenciamento | — |
| Interface | 100% | 0% | 7% | 45% | Barra responsiva, janelas, editor de visual completo, controles de toque, Vista do hotel (céu dinâmico), câmera de fotos (6 filtros, legenda, álbum e PNG) e central de notificações | — |
| Contas e multiplayer | 80% | 20% | 16% | 5% | Contas com senha (scrypt) e sessões em SQLite (`node:sqlite`), migração do progresso local, salas persistidas com controle de dono, sincronização ao vivo de avatares, mobis, WIRED e trocas em 2 etapas via SSE (`/conta`, `/salas`, `/presenca`, `/troca`) | WIRED aleatório e periódico igual para todos (hoje roda em cada navegador); duas abas da mesma conta sem sobrescrever uma à outra |
| Comunidade e moderação | 100% | 0% | 8% | 0% | Perfil, emblemas equipáveis, amizades (pedidos e relações), DMs fora do quarto (`/mensagens`), grupos (sincronizados com WIRED), denúncias com evidências, bloqueio, silenciamento, expulsão e banimento (`/moderacao`) | — |
| Economia | 85% | 15% | 7% | 5% | Saldo, preços, resgate de `CF_*`, presentes embrulhados, trocas em 2 etapas (9 espaços), Marketplace (filtros, taxa, teto), Habbo Club (10% cashback + bônus), Builders Club e validação no servidor (`/economia`) | Inventário conferido no servidor |
| Bots e mascotes | 100% | 0% | 4% | 0% | Bots com falas automáticas, passeio e função garçom; mascotes com sprite por espécie, necessidades, 3 carinhos/dia, alimentação em tigelas e treinamento por comandos com níveis | — |
| Jogos e progressão | 100% | 0% | 5% | 0% | Battle Banzai, Freeze e Futebol completos, eventos de sala (`/eventos`), 12 conquistas em 3 tiers, nível/XP do jogador, missões diárias/iniciais e 16 emblemas | — |
| **Total** | **96%** | **4%** | **100%** | **38%** | | |

“Antes” aplica os mesmos pesos à estimativa anterior ao chat e às interações, com base na versão `de858b3`. A soma ponderada passou de 38,29% para 42,99% após chat e interações, 43,34% com o editor de visual, 45,90% após completar os 231 tipos de peças WIRED, 46,30% após refatorar o WIRED para múltiplos usuários e acessórios, 54,40% após Quartos/Catálogo/Avatar, 83,30% após Chat/Interface/Comunidade/Economia/Bots/Jogos e **100,00%** ao concluir Motor gráfico e Contas e multiplayer. O catálogo local contém **18.644 entradas** nessa medição. A contagem de peças WIRED mede tipos cadastrados. Ainda falta validar todas as combinações em jogo.

## Registro de entregas

| Data | Versão | Entrega |
|---|---|---|
| 28/12/2026 | `bc292bc` | Motor, servidor, testes e protótipo anterior |
| 28/12/2026 | `3953e8c` | Catálogo, inventário, navegador e teleportes em pares |
| 28/12/2026 | `a0df028`, `b2ade12` | Primeiras peças WIRED e revisão das regras |
| 29/12/2026 | `de858b3` | 145 tipos de peças WIRED e ícones do catálogo |
| 29/12/2026 | Chat e interações | Menu no personagem, gestos, novas ações do WIRED, chat em tempo real por sala, histórico, sussurros e proteção básica contra repetição. A cobertura estimada passou de 38% para 43%. |
| 29/12/2026 | Editor de visual | Correção das prévias, cinco categorias com ícones, subdivisões, grade responsiva e contador de carregamento. Interface passou de 45% para 50%. |
| 29/12/2026 | Base policial | Sala pronta “Polícia Aurora” com comando elevado, prisão, treinamento, recepção e arsenal. Hotéis já salvos a recebem uma única vez. Conferida no navegador do app; percentual inalterado. |
| 29/12/2026 | WIRED completo (231/231) | Implementação das 86 peças restantes: bots/mascotes, câmera de cinema, interfaces UI, menu de contexto, efeitos/itens de mão/emblemas, grupos, baús/contratos/transações, rede entre quartos, Web API local (`/wired-var`), Trax Web Audio, variáveis avançadas (`echo`, `pointer`, `reference`, `quest`, `quest_chain`, `dailytask`), Variable FX e placares. WIRED passou de 63% para 95% e o total estimado de 43% para 46%. |
| 29/12/2026 | WIRED multiusuário e acessórios | Motor refatorado para operar sobre listas de usuários (`usuariosDe`, filtros por variável, placar multiusuário, VarFX em todos os avatares e colisão com qualquer avatar) e suporte aos mobis acessórios (`highscore_*`, `wf_colorwheel`, `wf_teammeter1..4`, `wf_teamcolortile`, `wf_teamcolorquarter` e `wf_label`). WIRED passou de 95% para 100% (sincronização em rede segue em Contas e multiplayer). |
| 29/12/2026 | Quartos, mobis e avatares (100%) | Editor de planta (`:floor`), 4 espaços públicos, acessos (aberta, campainha, senha, invisível), campainha ao vivo e lotação real (`/salas-estado`, `/salas-acesso`); arrastar do inventário, esteiras (`esteira.js`), máquinas/comidas/bebidas/dados e 30 itens de mão (`itens-mao.js`); guarda-roupa com 10 espaços, lema, visitantes sincronizados, interações entre avatares (`/interacao`) e revisão das poses (`sit`, `lay`, `crr`, `drk`, mangas espelhadas e ordem da placa). As três áreas passaram para 100% e o total estimado de 46% para 54%. |
| 29/12/2026 | Hotel completo (exceto multiplayer) | Chat (alcance, config por sala, cores HC, bloqueio/silêncio), Interface (Vista do hotel, câmera com filtros/álbum/PNG, notificações), Comunidade e moderação (perfil, amigos, DMs, grupos, denúncias, silenciar/expulsar/banir), Economia (carteira, preços, `CF_*`, presentes, trocas 9 espaços em 2 etapas, Marketplace, HC/BC e `/economia`), Bots e mascotes (falas, garçom, sprites por espécie, necessidades, 3 carinhos/dia e treinamento) e Jogos e progressão (Battle Banzai, Freeze, Futebol, `/eventos`, 12 conquistas, níveis, missões e 16 emblemas). Total estimado passou de 54% para 83%. |
| 29/12/2026 | Física de bolas e discos | Bolas de futebol, bola de praia, bolinhas de mascote e discos (`bb_puck`, `es_puck`) rolam, quicam no chão, ricocheteiam em paredes, móveis, pessoas paradas e outras bolas. Andar até a bola chuta; passar por ela conduz. Gol nas traves `fball_goal_*` soma no placar da mesma cor e a bola volta ao meio. Sala pronta “Quadra Aurora” para hotéis novos e já salvos. Simulação em Node e `npm test`; ainda não conferido no navegador. Percentual inalterado. |
| 29/12/2026 | Motor gráfico e Contas/multiplayer (100%) | Profundidade ajustada para tapetes e mobis maiores (`profundidadeMobi`), índice espacial em `Sala`, frustum culling (`noQuadro`), cache FIFO de avatares, cache de mascotes e cache de hover; banco SQLite (`banco.mjs` com `node:sqlite`), contas com scrypt/sessão, migração do progresso local, salas persistidas com controle de dono e sincronização em tempo real de avatares, mobis, WIRED e trocas em 2 etapas (`/conta`, `/salas`, `/presenca`, `/troca`, `conta-ui.js`, `rede.js`). Total estimado passou de 83% para **100%**. |
| 29/12/2026 | Entrada com conta, logo e ícones | O site pede a conta ao entrar, e o servidor identifica cada pessoa pela sessão em chat, salas, moderação, amizades, mensagens, economia e eventos. Logo do hotel no topo e barra com ícones no estilo do Habbo. Corrigidos: senha de sala visível para visitantes, moderação por quem não é dono, banido que continuava no chat, gasto de créditos de outra pessoa, créditos criados na troca, senha errada sem limite, salas fora de ordem, configuração de sala que não salvava e presente perdido. A revisão baixou Contas e multiplayer para 80% e Economia para 85%; o total foi de 100% para 96%. |
| 29/12/2026 | Editor de visual e celular deitado | Editor refeito no formato do Habbo: abas, tipos na lateral, duas paletas, palco com setas e guarda-roupa com prévia. O visual só muda ao salvar. No celular, a tela em pé pede para girar, e a barra e as janelas cabem deitadas. Conferido em 740×340, 667×331 e 844×390 simulados; falta aparelho físico. Percentual inalterado. |
| 29/12/2026 | Hospedagem entre amigos | `npm run hospedar` lê o `.env` e só deixa criar conta quem tem o código em `CONVITE`. O chat manda um sinal a cada 25 s para a conexão não cair. Convite e sinal conferidos localmente; falta testar pela internet. Percentual inalterado. |

## Como experimentar a entrega atual

1. Com Node 22 ou superior, execute `npm run dev` e abra [o hotel local](http://127.0.0.1:3000/) e crie uma conta. Para testar com duas pessoas, abra também `http://localhost:3000/` e crie outra. O nome no hotel é único.
2. Clique ou toque no próprio personagem. Com a sala em foco, use Enter ou Espaço. Escolha um gesto ou abra as placas. Ao caminhar, o avatar se levanta e acorda.
3. Envie uma fala com Enter. No modo Falar, Shift + Enter envia um grito. Para sussurrar, escolha a pessoa no seletor ou clique no nome dela no histórico. Uma terceira aba permite conferir a privacidade da mensagem.
4. Digite `:help` para consultar os comandos. O histórico guarda até 100 mensagens por sala em memória nesta aba. Recarregar a página limpa a conversa.
5. Abra **Atalhos** no topo da sala ou use `:help`. A página de ajuda reúne os comandos. Shift + clique gira, Ctrl (ou Cmd no Mac) + clique recolhe e Alt + arrastar move. Alt + clique também permite reposicionar com um segundo clique. Shift gira a peça enquanto ela está sendo posicionada. R gira a peça selecionada, Delete recolhe e Esc cancela. Referência no [guia da Habbox](https://habbox.com/guides/basics/guide-commands).

### Referências e limites das ações

- A [demonstração da Habbox](https://habbox.com/all-articles/habbo/habbo-commands) orientou a risada com a mão junto à boca, o polegar levantado, o aceno e os sinais de sono. O Aurora usa as poses disponíveis no próprio projeto.
- A [lista de comandos](https://habboxwiki.com/Commands) orientou os atalhos e a numeração das placas. São 11 placas numéricas de 0 a 10 e sete símbolos de 11 a 17. A [referência das danças](https://habboxwiki.com/Dance) descreve quatro opções.
- Beijo, coração, risada, salto, sono e placas têm animação ou desenho adaptado. A duração e a aparência exatas não foram validadas quadro a quadro.
- As placas seguem o ponto de apoio da mão no desenho do avatar, inclusive quando está sentado. A haste passa atrás da mão e os cartões vermelho e amarelo têm desenho próprio.
- O servidor escuta em `127.0.0.1`. Chat, avatares e móveis são compartilhados entre as pessoas da mesma sala. Gritar muda o destaque da mensagem. Falar e gritar chegam a toda a sala.
- Visual, inventário, carteira e salas ficam na conta, em `cache/hotel.sqlite`. Apagar esse arquivo apaga as contas. O progresso de antes das contas pode ser levado para uma conta só, e uma cópia fica no navegador em `hotel-antigo`.

## Verificação e manutenção

- **Automatizado** — `npm test` verifica regras do motor, comandos, gatilhos, destinatários, separação de salas, sessões encerradas e limites de mensagem.
- **Conferido no Chrome** — clique, teclado, toque simulado, gestos, 18 placas, quatro danças, três sessões, troca de sala, sussurro, bloqueio de repetição e fala oculta pelo WIRED. Em 200 quadros de teste com cinco gestos nas oito direções, o avatar permaneceu visível.
- **Pendente** — aparelhos físicos, outras famílias de navegadores, carga, reconexões prolongadas e validação visual de todos os itens.
- Prévia do visual corrigida. Rostos são compostos com o renderizador do avatar e demais peças usam esse recurso quando a miniatura falha. Oito rostos anteriormente sem imagem foram conferidos no Chrome.
- Editor de visual reorganizado em uma janela com categorias, paleta, grade de peças e prévia ampliada do avatar lado a lado. Conferido no Chrome em larguras de 1280, 390 e 320 pixels.
- Cinco categorias principais com ícones próprios em pixel art, subdivisões e contador de carregamento das miniaturas. Conferido o carregamento da categoria de casacos nas três larguras.

A cada entrega, registrar data, versão, o que mudou e os testes realizados. Atualizar apenas as áreas afetadas e recalcular o total. Se o escopo ou os pesos mudarem, registrar o motivo para manter o histórico comparável.
