#Requires -Version 5.1
$ErrorActionPreference = "Stop"

Add-Type -AssemblyName PresentationFramework
Add-Type -AssemblyName PresentationCore
Add-Type -AssemblyName WindowsBase

$Repo = "crystian239/agentes-superior"
$ExeNome = "HotelAurora.exe"
$PastaOrigem = Split-Path -Parent $MyInvocation.MyCommand.Path
$PastaDestino = if (Test-Path (Join-Path (Split-Path -Parent $PastaOrigem) "servidor.mjs")) {
    Split-Path -Parent $PastaOrigem
} else {
    $PastaOrigem
}
$ExePath = Join-Path $PastaDestino $ExeNome
$IconePath = Join-Path $PastaOrigem "icones\app.ico"

[xml]$xaml = @"
<Window xmlns="http://schemas.microsoft.com/winfx/2006/xaml/presentation"
        xmlns:x="http://schemas.microsoft.com/winfx/2006/xaml"
        Title="Instalador - Hotel Aurora"
        Width="520" Height="430"
        ResizeMode="NoResize"
        WindowStartupLocation="CenterScreen"
        Background="#101a20" Foreground="#e8f1f5">
  <Grid Margin="18">
    <Grid.RowDefinitions>
      <RowDefinition Height="Auto"/>
      <RowDefinition Height="Auto"/>
      <RowDefinition Height="*"/>
      <RowDefinition Height="Auto"/>
      <RowDefinition Height="Auto"/>
    </Grid.RowDefinitions>

    <StackPanel Grid.Row="0" Margin="0,0,0,14">
      <TextBlock Text="Hotel Aurora" FontSize="20" FontWeight="SemiBold"/>
      <TextBlock Text="Verificacao e instalacao de dependencias e atualizacoes" FontSize="12" Foreground="#9eb3bd" Margin="0,2,0,0"/>
    </StackPanel>

    <Border Grid.Row="1" Background="#16242c" BorderBrush="#263b47" BorderThickness="1" CornerRadius="6" Padding="12" Margin="0,0,0,12">
      <StackPanel>
        <DockPanel Margin="0,0,0,6">
          <TextBlock Text=".NET 10 Desktop Runtime (x64)" FontSize="12.5"/>
          <TextBlock x:Name="StatusDotnet" Text="Aguardando" DockPanel.Dock="Right" Foreground="#9eb3bd" FontWeight="SemiBold"/>
        </DockPanel>
        <DockPanel Margin="0,0,0,6">
          <TextBlock Text="Node.js LTS" FontSize="12.5"/>
          <TextBlock x:Name="StatusNode" Text="Aguardando" DockPanel.Dock="Right" Foreground="#9eb3bd" FontWeight="SemiBold"/>
        </DockPanel>
        <DockPanel Margin="0,0,0,6">
          <TextBlock Text="HotelAurora.exe" FontSize="12.5"/>
          <TextBlock x:Name="StatusExe" Text="Aguardando" DockPanel.Dock="Right" Foreground="#9eb3bd" FontWeight="SemiBold"/>
        </DockPanel>
        <DockPanel>
          <TextBlock Text="Atalhos (Area de Trabalho e Menu Iniciar)" FontSize="12.5"/>
          <TextBlock x:Name="StatusAtalhos" Text="Aguardando" DockPanel.Dock="Right" Foreground="#9eb3bd" FontWeight="SemiBold"/>
        </DockPanel>
      </StackPanel>
    </Border>

    <TextBox x:Name="LogBox" Grid.Row="2" IsReadOnly="True" TextWrapping="Wrap"
             VerticalScrollBarVisibility="Auto" Background="#0c1419" Foreground="#c8d8e0"
             BorderBrush="#263b47" BorderThickness="1" Padding="8" FontFamily="Consolas" FontSize="11"
             Margin="0,0,0,12"/>

    <StackPanel Grid.Row="3" Margin="0,0,0,14">
      <ProgressBar x:Name="Barra" Height="14" Minimum="0" Maximum="100" Value="0" Background="#16242c" Foreground="#2fa4c7"/>
      <TextBlock x:Name="TextoStatus" Text="Pronto para verificar o ambiente e instalar." FontSize="11.5" Foreground="#b8cad3" Margin="0,6,0,0"/>
    </StackPanel>

    <DockPanel Grid.Row="4" LastChildFill="False">
      <CheckBox x:Name="CheckAtualizar" Content="Sempre baixar a versao mais recente" IsChecked="False"
                Foreground="#c8d8e0" VerticalAlignment="Center" DockPanel.Dock="Left"/>
      <Button x:Name="BtnAbrir" Content="Abrir Hotel Aurora" Padding="12,6" Margin="8,0,0,0"
              IsEnabled="False" DockPanel.Dock="Right"/>
      <Button x:Name="BtnInstalar" Content="Instalar / Verificar" Padding="14,6" Margin="8,0,0,0"
              DockPanel.Dock="Right"/>
      <Button x:Name="BtnFechar" Content="Fechar" Padding="12,6" DockPanel.Dock="Right"/>
    </DockPanel>
  </Grid>
</Window>
"@

$reader = New-Object System.Xml.XmlNodeReader $xaml
$janela = [Windows.Markup.XamlReader]::Load($reader)

$StatusDotnet  = $janela.FindName("StatusDotnet")
$StatusNode    = $janela.FindName("StatusNode")
$StatusExe     = $janela.FindName("StatusExe")
$StatusAtalhos = $janela.FindName("StatusAtalhos")
$LogBox        = $janela.FindName("LogBox")
$Barra         = $janela.FindName("Barra")
$TextoStatus   = $janela.FindName("TextoStatus")
$CheckAtualizar = $janela.FindName("CheckAtualizar")
$BtnInstalar   = $janela.FindName("BtnInstalar")
$BtnAbrir      = $janela.FindName("BtnAbrir")
$BtnFechar     = $janela.FindName("BtnFechar")

function AtualizarUi {
    $frame = New-Object System.Windows.Threading.DispatcherFrame
    $janela.Dispatcher.BeginInvoke(
        [System.Windows.Threading.DispatcherPriority]::Background,
        [System.Windows.Threading.DispatcherOperationCallback]{ param($f) $f.Continue = $false; $null },
        $frame
    ) | Out-Null
    [System.Windows.Threading.Dispatcher]::PushFrame($frame)
}

function Log($msg) {
    $hora = (Get-Date).ToString("HH:mm:ss")
    $LogBox.AppendText("[$hora] $msg`r`n")
    $LogBox.ScrollToEnd()
    $TextoStatus.Text = $msg
    AtualizarUi
}

function Marcar($controle, $texto, $cor) {
    $controle.Text = $texto
    $controle.Foreground = $cor
    AtualizarUi
}

function TemDotnetDesktop10 {
    try {
        $saida = & dotnet --list-runtimes 2>$null
        return [bool]($saida | Select-String -Pattern "^Microsoft\.WindowsDesktop\.App 10\.")
    } catch {
        return $false
    }
}

function TemNode {
    try {
        $null = & node --version 2>$null
        return ($LASTEXITCODE -eq 0)
    } catch {
        return $false
    }
}

function InstalarViaWinget($id, $nome) {
    if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
        return $false
    }
    Log "Instalando $nome via winget..."
    $proc = Start-Process -FilePath "winget" -ArgumentList "install --id $id --exact --accept-package-agreements --accept-source-agreements --silent" -PassThru -NoNewWindow
    while (-not $proc.HasExited) {
        Start-Sleep -Milliseconds 150
        AtualizarUi
    }
    return ($proc.ExitCode -eq 0)
}

function ExecutarInstalacao {
    $BtnInstalar.IsEnabled = $false
    $BtnAbrir.IsEnabled = $false
    $Barra.Value = 0

    try {
        # 1. .NET 10 Desktop Runtime
        Marcar $StatusDotnet "Verificando..." "#ffd24a"
        if (TemDotnetDesktop10) {
            Marcar $StatusDotnet "Instalado" "#6ee7b7"
            Log ".NET 10 Desktop Runtime ja instalado."
        } else {
            Marcar $StatusDotnet "Instalando..." "#ffd24a"
            if (InstalarViaWinget "Microsoft.DotNet.DesktopRuntime.10" ".NET 10 Desktop Runtime") {
                Marcar $StatusDotnet "Instalado" "#6ee7b7"
                Log ".NET 10 Desktop Runtime instalado com sucesso."
            } else {
                Marcar $StatusDotnet "Pendente" "#f87171"
                Log "Nao foi possivel instalar .NET 10 automaticamente. Abrindo pagina oficial..."
                Start-Process "https://dotnet.microsoft.com/download/dotnet/10.0"
                return
            }
        }
        $Barra.Value = 25; AtualizarUi

        # 2. Node.js LTS
        Marcar $StatusNode "Verificando..." "#ffd24a"
        if (TemNode) {
            Marcar $StatusNode "Instalado" "#6ee7b7"
            Log "Node.js ja instalado ($(node --version))."
        } else {
            Marcar $StatusNode "Instalando..." "#ffd24a"
            if (InstalarViaWinget "OpenJS.NodeJS.LTS" "Node.js LTS") {
                $env:Path = [System.Environment]::GetEnvironmentVariable("Path", "Machine") + ";" + [System.Environment]::GetEnvironmentVariable("Path", "User")
                Marcar $StatusNode "Instalado" "#6ee7b7"
                Log "Node.js LTS instalado com sucesso."
            } else {
                Marcar $StatusNode "Pendente" "#f87171"
                Log "Nao foi possivel instalar Node.js automaticamente. Abrindo pagina oficial..."
                Start-Process "https://nodejs.org/"
                return
            }
        }
        $Barra.Value = 50; AtualizarUi

        # 3. HotelAurora.exe (baixa se nao existir ou se marcado para atualizar)
        $precisaBaixar = (-not (Test-Path $ExePath)) -or ($CheckAtualizar.IsChecked -eq $true)
        if ($precisaBaixar) {
            Marcar $StatusExe "Baixando..." "#ffd24a"
            $url = "https://github.com/$Repo/releases/latest/download/$ExeNome"
            Log "Baixando $ExeNome da ultima release do GitHub..."
            $temp = "$ExePath.tmp"
            Invoke-WebRequest -Uri $url -OutFile $temp -UseBasicParsing
            Move-Item -Path $temp -Destination $ExePath -Force
            Marcar $StatusExe "Atualizado" "#6ee7b7"
            Log "$ExeNome salvo em: $ExePath"
        } else {
            Marcar $StatusExe "Encontrado" "#6ee7b7"
            Log "$ExeNome encontrado em: $ExePath"
        }
        $Barra.Value = 80; AtualizarUi

        # 4. Atalhos
        Marcar $StatusAtalhos "Criando..." "#ffd24a"
        $shell = New-Object -ComObject WScript.Shell
        $atalhos = @(
            (Join-Path ([Environment]::GetFolderPath("Desktop")) "Hotel Aurora.lnk"),
            (Join-Path ([Environment]::GetFolderPath("Programs")) "Hotel Aurora.lnk")
        )
        foreach ($caminho in $atalhos) {
            $lnk = $shell.CreateShortcut($caminho)
            $lnk.TargetPath = $ExePath
            $lnk.WorkingDirectory = $PastaDestino
            $lnk.Description = "Hotel Aurora"
            if (Test-Path $IconePath) { $lnk.IconLocation = $IconePath }
            $lnk.Save()
        }
        Marcar $StatusAtalhos "Pronto" "#6ee7b7"
        $Barra.Value = 100; AtualizarUi
        Log "Instalacao concluida. Voce ja pode abrir o Hotel Aurora."
        $BtnAbrir.IsEnabled = $true
    }
    catch {
        Log "Erro: $($_.Exception.Message)"
    }
    finally {
        $BtnInstalar.IsEnabled = $true
    }
}

$BtnInstalar.Add_Click({ ExecutarInstalacao })
$BtnAbrir.Add_Click({
    if (Test-Path $ExePath) {
        Start-Process -FilePath $ExePath -WorkingDirectory $PastaDestino
        $janela.Close()
    }
})
$BtnFechar.Add_Click({ $janela.Close() })

if (Test-Path $ExePath) { $BtnAbrir.IsEnabled = $true }
Log "Pasta de destino: $PastaDestino"
[void]$janela.ShowDialog()
