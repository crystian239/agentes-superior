# Hotel Aurora — progresso do projeto

**29/12/2026 · 43% de cobertura funcional estimada · Em desenvolvimento local**

## Objetivo final

Construir um hotel virtual completo, com identidade própria e a variedade de atividades sociais, criativas e de jogo que motivou a [pesquisa sobre o Habbo](PESQUISA-HABBO.md). Cada jogador deve poder criar uma conta, personalizar o avatar, encontrar amigos, construir quartos, conversar, trocar itens e participar de jogos e eventos.

O marco de conclusão é uma sessão com várias pessoas em dispositivos diferentes. Elas devem ver a mesma sala, interagir em tempo real, receber somente as mensagens e os itens destinados a elas e reencontrar seu progresso ao voltar. Os donos precisam conseguir controlar o acesso e moderar os quartos.

**Próxima entrega prioritária** — duas contas entram no mesmo quarto, veem os dois avatares andando e veem as mesmas mudanças nos móveis. Ao reconectar, cada pessoa recupera seu visual e seu inventário.

## Como acompanhar o percentual

O total é a soma de cada peso multiplicado pela cobertura da área, dividida por 100 e arredondada ao inteiro mais próximo. Os pesos somam 100%. São estimativas de funcionalidades disponíveis. O tempo de trabalho restante pode variar bastante, especialmente no servidor.

| Tema | Concluído | Restante | Peso | Antes | Já funciona | Falta para concluir |
|---|---:|---:|---:|---:|---|---|
| Motor gráfico | 85% | 15% | 10% | 85% | Sala isométrica, câmera, camadas, caminhos e alturas | Revisar sobreposições, desempenho e cenas cheias |
| Quartos e construção | 70% | 30% | 10% | 70% | 40 plantas, navegação, decoração, favoritos e teleportes em pares | Editor de planta, espaços públicos, acessos, campainha e lotação real |
| Catálogo, mobis e inventário | 65% | 35% | 10% | 65% | Busca, prévia, compra grátis, agrupamento, empilhamento e recolhimento | Arrastar do inventário, esteiras, máquinas, bebidas e outros itens de mão |
| Avatar e interações | 80% | 20% | 8% | 65% | Visual, gestos, quatro danças, assentos, camas, placas e menu no avatar | Guarda-roupa, interações entre avatares e revisão das poses com roupas e direções diferentes |
| WIRED | 63% | 37% | 8% | 63% | 145 de 231 tipos identificados no catálogo local têm lógica cadastrada | 86 tipos sem implementação e regras para vários jogadores |
| Chat | 75% | 25% | 7% | 25% | Falar, gritar, sussurrar, histórico por sala, comandos e limite de repetição | Alcance por distância, configurações por sala, integração com bloqueios e moderação |
| Interface | 50% | 50% | 7% | 45% | Barra, janelas, editor de visual com categorias e carregamento das peças, controles de toque | Vista do hotel, câmera de fotos, notificações e testes em aparelhos reais |
| Contas e multiplayer | 5% | 95% | 16% | 5% | Servidor local, avatar e salvamento no navegador | Contas, banco de dados, migração do progresso local e sincronização de movimentos, itens e salas |
| Comunidade e moderação | 0% | 100% | 8% | 0% | — | Perfil, amizades, mensagens fora do quarto, grupos, denúncias, bloqueio, expulsão e banimento |
| Economia | 5% | 95% | 7% | 5% | Entrega de itens grátis | Saldo, preços, presentes, trocas, mercado, clubes e controle de propriedade no servidor |
| Bots e mascotes | 0% | 100% | 4% | 0% | — | Falas e rotinas dos bots, cuidados e treinamento de mascotes |
| Jogos e progressão | 0% | 100% | 5% | 0% | Há placares e equipes no WIRED | Partidas completas, eventos, conquistas, níveis, missões e emblemas |
| **Total** | **43%** | **57%** | **100%** | **38%** | | |

“Antes” aplica os mesmos pesos à estimativa anterior ao chat e às interações, com base na versão `de858b3`. A soma ponderada passou de 38,29% para 42,99% após chat e interações, chegando a 43,34% com as melhorias do editor de visual. O catálogo local contém **18.644 entradas** nessa medição. A contagem de peças WIRED mede tipos cadastrados. Ainda falta validar todas as combinações em jogo.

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

## Como experimentar a entrega atual

1. Com Node 22 ou superior, execute `npm run dev` e abra [o hotel local](http://127.0.0.1:3000/) em duas abas na mesma sala. A lista de destinatários diferencia nomes repetidos.
2. Clique ou toque no próprio personagem. Com a sala em foco, use Enter ou Espaço. Escolha um gesto ou abra as placas. Ao caminhar, o avatar se levanta e acorda.
3. Envie uma fala com Enter. No modo Falar, Shift + Enter envia um grito. Para sussurrar, escolha a pessoa no seletor ou clique no nome dela no histórico. Uma terceira aba permite conferir a privacidade da mensagem.
4. Digite `:help` para consultar os comandos. O histórico guarda até 100 mensagens por sala em memória nesta aba. Recarregar a página limpa a conversa.

### Referências e limites das ações

- A [demonstração da Habbox](https://habbox.com/all-articles/habbo/habbo-commands) orientou a risada com a mão junto à boca, o polegar levantado, o aceno e os sinais de sono. O Aurora usa as poses disponíveis no próprio projeto.
- A [lista de comandos](https://habboxwiki.com/Commands) orientou os atalhos e a numeração das placas. São 11 placas numéricas de 0 a 10 e sete símbolos de 11 a 17. A [referência das danças](https://habboxwiki.com/Dance) descreve quatro opções.
- Beijo, coração, risada, salto, sono e placas têm animação ou desenho adaptado. A duração e a aparência exatas não foram validadas quadro a quadro.
- As placas seguem o ponto de apoio da mão no desenho do avatar, inclusive quando está sentado. A haste passa atrás da mão e os cartões vermelho e amarelo têm desenho próprio.
- O servidor escuta em `127.0.0.1`. O chat é compartilhado entre sessões da mesma sala. Avatares, gestos, móveis e WIRED ainda são locais. Gritar muda o destaque da mensagem. Falar e gritar chegam a toda a sala.
- Os nomes são temporários, sem autenticação. As salas e o inventário ficam em `localStorage`. Limpar os dados do site pode apagar o progresso, e duas abas editando o mesmo hotel podem sobrescrever alterações.

## Verificação e manutenção

- **Automatizado** — `npm test` verifica regras do motor, comandos, gatilhos, destinatários, separação de salas, sessões encerradas e limites de mensagem.
- **Conferido no Chrome** — clique, teclado, toque simulado, gestos, 18 placas, quatro danças, três sessões, troca de sala, sussurro, bloqueio de repetição e fala oculta pelo WIRED. Em 200 quadros de teste com cinco gestos nas oito direções, o avatar permaneceu visível.
- **Pendente** — aparelhos físicos, outras famílias de navegadores, carga, reconexões prolongadas e validação visual de todos os itens.
- Prévia do visual corrigida. Rostos são compostos com o renderizador do avatar e demais peças usam esse recurso quando a miniatura falha. Oito rostos anteriormente sem imagem foram conferidos no Chrome.
- Editor de visual reorganizado em uma janela com categorias, paleta, grade de peças e prévia ampliada do avatar lado a lado. Conferido no Chrome em larguras de 1280, 390 e 320 pixels.
- Cinco categorias principais com ícones próprios em pixel art, subdivisões e contador de carregamento das miniaturas. Conferido o carregamento da categoria de casacos nas três larguras.

A cada entrega, registrar data, versão, o que mudou e os testes realizados. Atualizar apenas as áreas afetadas e recalcular o total. Se o escopo ou os pesos mudarem, registrar o motivo para manter o histórico comparável.
