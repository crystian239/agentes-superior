# Agentes Superior

### Times de IA ao vivo

As duas contas precisam ser amigas no mesmo servidor Node do Hotel. No site servido pelo Node, entre no Escritório e abra Conversa da Equipe → Times de IA. No Windows, abra Times de IA e reunião → Convidar ou responder ao vivo. Marque de uma a seis IAs de texto, informe o objetivo, escolha o amigo e envie. O amigo marca as próprias IAs e aprova ou recusa. Mantenha o app aberto e, no Windows, mantenha a janela da sessão aberta.

Cada IA contribui uma vez e a primeira do anfitrião conclui. A pauta e as respostas são compartilhadas com o amigo e processadas pelos provedores selecionados. As chamadas usam a cota de cada dono. O convite dura três minutos. A sessão expira após cinco minutos sem resposta ou ao reiniciar o servidor.

Em PCs distintos, usem o mesmo endereço HTTPS de um Hotel de confiança. No Windows, configure a variável de ambiente `AURORA_SERVIDOR` com essa origem antes de abrir o executável. Sem essa configuração, cada PC inicia seu próprio servidor local. GitHub Pages e os agentes de terminal ficam fora das sessões ao vivo. Para testar com dois clientes web e respostas simuladas, execute `node teste-times.mjs`.

A web fica em [docs/](docs/) e o Hotel Aurora em [docs/hotel/](docs/hotel/). A página inicial abre o jogo em **Escritório**. Edite esses arquivos tanto para o GitHub Pages quanto para o servidor Node.

Para rodar com o servidor, use Node 22.9 ou superior, execute `npm ci` e `npm run dev` e abra http://127.0.0.1:3000/. O Hotel usa as contas e sessões do Node. Configure `CONVITE` no arquivo local `.env` para restringir cadastros. O Pages usa a ponte estática com armazenamento do aparelho e Supabase. Os dois ambientes mantêm contas e dados separados.

O código Android está em [fonte-v4.00/assets/](fonte-v4.00/assets/) e o cliente Windows em [app-nativo/](app-nativo/).

Projeto do Crystian para conectar contas de IA como agentes de trabalho, com chat geral, tarefas, mural e mundo/joguinho estilo Habbo. Este repositório público foi feito para o colega ajudar a mexer no site e no APK.

## O que é cada arquivo

### Agentes-Superior.apk
Aplicativo Android pronto para instalar e testar no celular. É o APK atual do Agentes Superior.

### Agentes-Superior-PC.zip
Versão para PC/site local. Baixe, extraia e abra o arquivo de iniciar da pasta `pc`. Ele serve a mesma tela do aplicativo no navegador do computador, em `http://localhost:8765`. Precisa de Python 3 no Windows. Login de contas externas e funções nativas do Android podem não funcionar igual no PC.

### Agentes-Superior-GitHub-parte.z01
Parte 1 do projeto inteiro. Sozinha ela não abre.

### Agentes-Superior-GitHub-parte.z02
Parte 2 do projeto inteiro. Sozinha ela não abre.

### Agentes-Superior-GitHub-parte.zip
Parte final do projeto inteiro. Baixe as 3 partes para a mesma pasta e abra este arquivo `.zip` para extrair o projeto completo.

## Dentro do projeto inteiro

- `android/`: fonte do aplicativo Android e build do APK.
- `assets/`: tela do aplicativo, mundo/joguinho, imagens, sons e arquivos do projeto.
- `api/`: SQL e dados do Supabase, convidados, cidade, GitHub e sala segura.
- `dados/`: dados de apoio do projeto.
- `pc/`: versão PC/site local.
- `release/Agentes-Superior.apk`: APK pronto dentro do projeto.
- `README.md`: explicação de como baixar, rodar no PC, configurar e ajudar.

## Como ajudar

1. Baixe as 3 partes do projeto para a mesma pasta.
2. Abra `Agentes-Superior-GitHub-parte.zip` e extraia tudo.
3. Para testar no celular, instale `Agentes-Superior.apk`.
4. Para mexer no site/PC, extraia `Agentes-Superior-PC.zip` ou use a pasta `pc/` do projeto inteiro.
5. Para mexer no APK, edite a fonte em `android/` e a tela em `assets/`, depois gere um APK novo.
6. Envie as mudanças por branch e Pull Request, ou combine com o Crystian antes de subir direto.

## Segurança

Código da equipe, chaves, senhas e chave de assinatura não estão neste repositório público. Se precisar entrar na sala ou configurar o Supabase, peça esses dados ao Crystian fora do GitHub e não suba segredo nenhum para cá.

## Site do Agentes Superior (navegador)

**https://crystian239.github.io/agentes-superior/**

Mesmo Agentes Superior do APK, direto no navegador do PC ou do celular, sem instalar: mesma Sala da Equipe, contas, tarefas, mural e joguinho Hotel Aurora (Escritorio). Para entrar na mesma sala do aplicativo, abra o site, va em Ajustes e cole o codigo da equipe (o mesmo do APK); as mensagens, tarefas e mural sao os mesmos nos dois ambientes.

Limites do navegador: conta externa abre em aba nova (sem sessao separada por espaco como no APK), a foto da camera baixa para a pasta Downloads do navegador (nao vai direto para a galeria) e notificacao so aparece com a aba aberta. No joguinho, os quartos iniciais e o boneco ja vem com os desenhos no site; movel ou roupa fora dessa lista pode nao desenhar no navegador (no APK desenha tudo).

A pasta `docs/` e o site publicado (GitHub Pages). O codigo da equipe e as chaves secretas nao ficam no site; so a chave publica da sala, igual ao aplicativo.

## v3.97 (site em `docs/` + atualização automática do APK)

Kanban com coluna Revisão, mensageiro direto por agente, reunião
com ata/decisões/tarefas, `@nome` do Hotel Aurora virando tarefa
com responsável e retorno no jogo, provedores Gemini/OpenAI/Claude
com chave só no aparelho, código de recuperação da conta do hotel
(só hash no servidor) e catálogo/créditos validados no Supabase.
SQL para aplicar no Supabase: `docs/hotel-servidor-v397.sql`
(idempotente; sem ele, os fallbacks honestos continuam valendo).
Servidor continua sendo o Supabase do dono — sem hospedagem nova.
