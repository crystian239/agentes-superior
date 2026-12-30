; Script do Inno Setup 6 para gerar HotelAurora-Setup-1.0.0.exe
; Como compilar: ISCC.exe HotelAurora.iss

#define AppName "Hotel Aurora"
#define AppVersion "1.0.0"
#define AppExe "HotelAurora.exe"

[Setup]
AppId={{8F54A8A4-6E8B-4A6A-9E32-2B1B7C5D9A10}
AppName={#AppName}
AppVersion={#AppVersion}
AppPublisher=Hotel Aurora
DefaultDirName={localappdata}\Programs\HotelAurora
DefaultGroupName={#AppName}
OutputDir=dist
OutputBaseFilename=HotelAurora-Setup-{#AppVersion}
SetupIconFile=icones\app.ico
UninstallDisplayIcon={app}\{#AppExe}
Compression=lzma2
SolidCompression=yes
ArchitecturesInstallIn64BitMode=x64compatible
PrivilegesRequired=lowest
WizardStyle=modern

[Languages]
Name: "brazilianportuguese"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"

[Tasks]
Name: "desktopicon"; Description: "Criar atalho na Area de Trabalho"; GroupDescription: "Atalhos:"

[Files]
Source: "publish-release\{#AppExe}"; DestDir: "{app}"; Flags: ignoreversion
Source: "icones\app.ico"; DestDir: "{app}\icones"; Flags: ignoreversion

[Icons]
Name: "{group}\{#AppName}"; Filename: "{app}\{#AppExe}"; WorkingDir: "{app}"; IconFilename: "{app}\icones\app.ico"
Name: "{group}\Desinstalar {#AppName}"; Filename: "{uninstallexe}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppExe}"; WorkingDir: "{app}"; IconFilename: "{app}\icones\app.ico"; Tasks: desktopicon

[Run]
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -Command ""if (-not ((dotnet --list-runtimes 2>$null) -match '^Microsoft\.WindowsDesktop\.App 10\.')) {{ winget install --id Microsoft.DotNet.DesktopRuntime.10 --exact --accept-package-agreements --accept-source-agreements --silent }}"""; StatusMsg: "Verificando e instalando .NET 10 Desktop Runtime..."; Flags: runhidden waituntilterminated skipifsilent
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -Command ""if (-not (Get-Command node -ErrorAction SilentlyContinue)) {{ winget install --id OpenJS.NodeJS.LTS --exact --accept-package-agreements --accept-source-agreements --silent }}"""; StatusMsg: "Verificando e instalando Node.js LTS..."; Flags: runhidden waituntilterminated skipifsilent
Filename: "{app}\{#AppExe}"; Description: "Abrir {#AppName} agora"; Flags: nowait postinstall skipifsilent
