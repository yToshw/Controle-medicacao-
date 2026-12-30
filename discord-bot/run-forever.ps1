$ErrorActionPreference = "Continue"
$botDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $botDir

# Impede duas instancias simultaneas do bot
$createdNew = $false
$mutex = New-Object System.Threading.Mutex($true, "Local\FazendaDiscordBotRunner", [ref]$createdNew)
if (-not $createdNew) {
    exit 0
}

$nodeExe = "C:\Program Files\nodejs\node.exe"
if (-not (Test-Path $nodeExe)) {
    $cmd = Get-Command node -ErrorAction SilentlyContinue
    if ($cmd) { $nodeExe = $cmd.Source }
}

$logFile = Join-Path $botDir "bot.log"

try {
    while ($true) {
        if ((Test-Path $logFile) -and ((Get-Item $logFile).Length -gt 2MB)) {
            $tail = Get-Content $logFile -Tail 200 -ErrorAction SilentlyContinue
            Set-Content -Path $logFile -Value $tail -Encoding UTF8
        }

        $ts = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
        Add-Content -Path $logFile -Value "[$ts] [runner] Iniciando bot Discord..." -Encoding UTF8

        & $nodeExe "src/index.js" 2>&1 | ForEach-Object {
            $lineTs = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
            Add-Content -Path $logFile -Value "[$lineTs] $_" -Encoding UTF8
        }

        $exitCode = $LASTEXITCODE
        $tsEnd = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
        Add-Content -Path $logFile -Value "[$tsEnd] [runner] Bot encerrou (codigo $exitCode). Reiniciando em 5s..." -Encoding UTF8
        Start-Sleep -Seconds 5
    }
} finally {
    if ($mutex) {
        $mutex.ReleaseMutex()
        $mutex.Dispose()
    }
}
