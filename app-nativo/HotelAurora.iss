; Script do Inno Setup 6 para gerar HotelAurora-Setup.exe (instalador unico)
; Ele instala o servidor local e sempre busca o HotelAurora.exe mais recente nas Releases do GitHub.
; Como compilar: ISCC.exe HotelAurora.iss

#define AppName "Hotel Aurora"
#define AppExe "HotelAurora.exe"
#define GitHubRepo "crystian239/agentes-superior"

[Setup]
AppId={{8F54A8A4-6E8B-4A6A-9E32-2B1B7C5D9A10}
AppName={#AppName}
AppVersion=1.0.0
AppPublisher=Hotel Aurora
DefaultDirName={localappdata}\Programs\HotelAurora
DefaultGroupName={#AppName}
OutputDir=dist
OutputBaseFilename=HotelAurora-Setup
SetupIconFile=icones\app.ico
UninstallDisplayIcon={app}\{#AppExe}
WizardImageFile=instalador\wizard-banner.bmp
WizardSmallImageFile=instalador\wizard-logo.bmp
WizardImageStretch=yes
WizardSizePercent=115,115
DisableWelcomePage=no
Compression=lzma2
SolidCompression=yes
ArchitecturesInstallIn64BitMode=x64compatible
PrivilegesRequired=lowest
WizardStyle=modern

[Languages]
Name: "brazilianportuguese"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"

[Messages]
WelcomeLabel1=Bem-vindo ao instalador do [name]
WelcomeLabel2=Este assistente vai instalar o [name] no seu computador, verificar o .NET 10 Desktop Runtime e o Node.js, baixar sempre a versao mais recente do jogo e criar os atalhos para voce jogar.

[Tasks]
Name: "desktopicon"; Description: "Criar atalho na Area de Trabalho"; GroupDescription: "Atalhos:"

[Files]
Source: "publish-release\{#AppExe}"; DestDir: "{app}"; Flags: ignoreversion
Source: "icones\app.ico"; DestDir: "{app}\icones"; Flags: ignoreversion
Source: "..\servidor.mjs"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\agentes.mjs"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\banco.mjs"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\construir.mjs"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\ponte.mjs"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\muse.mjs"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\navegador.mjs"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\node_modules\playwright-core\*"; DestDir: "{app}\node_modules\playwright-core"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\node_modules\node-datachannel\*"; DestDir: "{app}\node_modules\node-datachannel"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\node_modules\@node-datachannel\*"; DestDir: "{app}\node_modules\@node-datachannel"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\node_modules\detect-libc\*"; DestDir: "{app}\node_modules\detect-libc"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\package.json"; DestDir: "{app}"; Flags: ignoreversion
Source: "..\.env.example"; DestDir: "{app}"; Flags: ignoreversion
Source: "regras\*"; DestDir: "{app}\app-nativo\regras"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
Name: "{group}\{#AppName}"; Filename: "{app}\{#AppExe}"; WorkingDir: "{app}"; IconFilename: "{app}\icones\app.ico"
Name: "{group}\Desinstalar {#AppName}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppExe}"; WorkingDir: "{app}"; IconFilename: "{app}\icones\app.ico"; Tasks: desktopicon

[Run]
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -Command ""if (-not ((dotnet --list-runtimes 2>$null) -match '^Microsoft\.WindowsDesktop\.App 10\.')) {{ winget install --id Microsoft.DotNet.DesktopRuntime.10 --exact --accept-package-agreements --accept-source-agreements --silent }}"""; StatusMsg: "Verificando e instalando .NET 10 Desktop Runtime..."; Flags: runhidden waituntilterminated skipifsilent
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -Command ""if (-not (Get-Command node -ErrorAction SilentlyContinue)) {{ winget install --id OpenJS.NodeJS.LTS --exact --accept-package-agreements --accept-source-agreements --silent }}"""; StatusMsg: "Verificando e instalando Node.js LTS..."; Flags: runhidden waituntilterminated skipifsilent
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -Command ""try {{ $z = Join-Path $env:TEMP 'HotelAurora-pacote.zip'; Invoke-WebRequest -Uri 'https://github.com/{#GitHubRepo}/releases/latest/download/pacote.zip' -OutFile $z -UseBasicParsing -TimeoutSec 120; if ((Get-Item $z).Length -gt 1024) {{ Expand-Archive -Path $z -DestinationPath '{app}' -Force }}; Remove-Item $z -ErrorAction SilentlyContinue }} catch {{ }}"""; StatusMsg: "Buscando a versao mais recente do Hotel Aurora..."; Flags: runhidden waituntilterminated skipifsilent
Filename: "{app}\{#AppExe}"; Description: "Abrir {#AppName} agora"; Flags: nowait postinstall skipifsilent
