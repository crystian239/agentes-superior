# MEMORY.md — Hotel Aurora (`app-nativo`)

Guia rápido para futuras IAs que trabalharem neste repositório.

## Estrutura do projeto
- Pasta raiz do git: `C:\Users\Bakeend\Downloads\HabboAgentes`
  - Contém `servidor.mjs`, `agentes.mjs`, `banco.mjs`, `construir.mjs`, `muse.mjs`, `package.json`, `.env.example` (sem dependências npm — requer Node.js >= 22.9).
- App nativo Windows: `app-nativo/` (`HotelAurora.csproj`, WPF, `net10.0-windows`, `win-x64`, `PublishSingleFile=true`).
  - `regras/` contém os módulos JS (`regras/motor/*.js`, etc.) importados por `servidor.mjs`, `banco.mjs` e `construir.mjs` via caminho relativo `./app-nativo/regras/...`.
- Remoto GitHub: `agentes-superior` (`https://github.com/crystian239/agentes-superior.git`).
  - Branch de trabalho local: `salas-e-teleportes` -> remota: `habbo-agentes`.

## Build e publicação
- Build de desenvolvimento: `dotnet build HotelAurora.csproj --no-restore`
- Publish Release: `dotnet publish HotelAurora.csproj -c Release --no-restore -o publish-release`
  - O target `LevarParaOProjeto` no `.csproj` tenta copiar `publish-release\HotelAurora.exe` para `..\HotelAurora.exe`. No sandbox, esse copy final pode dar `Access denied`, mas o binário em `publish-release\HotelAurora.exe` já estará gerado.

## Instalador único e Releases do GitHub
- **Não** publicar `HotelAurora.exe` solto junto com o instalador na Release (confunde o usuário).
- Cada Release no GitHub deve conter apenas:
  1. `HotelAurora-Setup.exe` — único `.exe` visível para download (gerado com Inno Setup 6 a partir de `HotelAurora.iss`, sem número de versão no nome).
  2. `pacote.zip` — pacote interno baixado automaticamente tanto pelo `HotelAurora-Setup.exe` quanto pelo atualizador interno (`Atualizacao.cs`).
- Conteúdo obrigatório dentro do `pacote.zip` e do `HotelAurora.iss`:
  - `HotelAurora.exe`
  - `icones\app.ico`
  - `servidor.mjs`, `agentes.mjs`, `banco.mjs`, `construir.mjs`, `muse.mjs`, `package.json`, `.env.example`
  - `app-nativo\regras\*` (se faltar, `servidor.mjs` quebra com `ERR_MODULE_NOT_FOUND` em `app-nativo/regras/motor/social.js`).
- **Artes do instalador (`instalador/`):**
  - `wizard-banner.bmp` (328x628, arte vertical do hotel em pixel art com aurora boreal).
  - `wizard-logo.bmp` (116x116, emblema `H` dourado com aurora, **sem cantos/fundo branco**).
- **Como lançar nova versão:**
  1. Atualizar `<Version>` em `app-nativo/HotelAurora.csproj` e `AppVersion` em `app-nativo/HotelAurora.iss`.
  2. Gerar `publish-release\HotelAurora.exe` (`dotnet publish -c Release --no-restore -o publish-release`).
  3. Montar `dist\pacote.zip` com todos os arquivos obrigatórios acima (incluindo `app-nativo\regras\*`).
  4. Testar imports em pasta limpa antes de publicar: `import('./banco.mjs')`, `import('./construir.mjs')`, `import('./agentes.mjs')`, `import('./muse.mjs')`.
  5. Publicar a tag `vX.Y.Z` no GitHub com `HotelAurora-Setup.exe` e `pacote.zip` (não é preciso recompilar o Setup se nada mudou no instalador, mas vale manter atualizado quando mudar `.iss`, ícones ou arquivos `.mjs`).
- **Notas de release:** escrever em português, **sem emojis**, listando todas as funcionalidades.
- **SmartScreen do Windows:** o aviso "O Windows protegeu o computador" só some de forma legítima assinando os `.exe` com certificado Code Signing (ex.: SignPath Foundation para open-source ou Azure Trusted Signing). Enquanto não houver assinatura, manter a orientação curta nas notas: *Mais informações -> Executar assim mesmo*.

## Atualização automática no app
- `Atualizacao.cs`: consulta `https://api.github.com/repos/crystian239/agentes-superior/releases/latest`, prioriza o asset `pacote.zip` (com fallback para `HotelAurora.exe`), baixa com progresso (`IProgress`), extrai via `ZipFile.ExtractToDirectory`, aplica via script `.cmd` após encerrar o PID atual e reinicia o app.
- `TelaAtualizacao.cs`: janela WPF usando `Tema.xaml`, mostra versão atual/nova, notas completas, barra de progresso, cancelamento e botão para abrir no GitHub.
- `Janela.xaml.cs`: chama `ConferirAtualizacaoAsync()` silenciosamente em segundo plano ao ligar.

## Decisões importantes já tomadas
- **Git:** nunca adicionar `Co-Authored-By: Claude ...` nos commits.
- **Itens de parede (`Motor.cs`):** não recortar itens de parede pela `mascaraParede` ao desenhar nem ao selecionar (`AlvoEm`), para peças mais altas que a parede aparecerem completas. Manter `mascaraParede` e `DesenharRecortado` intactos para compatibilidade com os testes em `Programa.cs`.
- **Agentes (`AgentesObra.cs` e `AgentesSala.cs`):**
  - `ConstruirNoQuartoAsync` injeta no contexto inicial a lista de itens de parede já colocados em `motor.Sala`.
  - A instrução de `quarto.png` é opcional (evita travar agentes sem suporte a imagem/visão).
  - Não mencionar `memoria/{apelido}.txt` nem escrever `"Fonte de trabalho:"` no chat.
- **Multiplayer:** o cliente (`Rede.cs`) já usa HTTP + SSE (`/chat` e `/presenca`). Para multiplayer fora do PC local, hospedar `servidor.mjs` em serviço contínuo (ex.: Oracle Cloud Always Free ou Render + banco externo) e apontar `Rede` para a URL remota.
- **Arquivos auxiliares no app-nativo:** `instalar.bat` e `instalar.ps1` continuam disponíveis como instalador gráfico via PowerShell/WPF.
