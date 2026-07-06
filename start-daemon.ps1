# Loku送信デーモン起動スクリプト
# このファイルをダブルクリックするか、PowerShellで実行してください
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $scriptDir

Write-Host "Loku送信デーモンを起動します..." -ForegroundColor Green
Write-Host "停止するにはこのウィンドウを閉じるか Ctrl+C を押してください" -ForegroundColor Yellow
Write-Host ""

# .env.local から SUPABASE_SERVICE_ROLE_KEY / SUPABASE_URL を読み込んで環境変数に注入
# （キーをコードに埋め込まず、追記するだけで daemon が service_role で動くようにする）
$envFile = Join-Path $scriptDir ".env.local"
if (Test-Path $envFile) {
  foreach ($line in Get-Content $envFile) {
    if ($line -match '^\s*(SUPABASE_SERVICE_ROLE_KEY|SUPABASE_URL)\s*=\s*(.*)$') {
      $name  = $matches[1]
      $value = $matches[2].Trim().Trim('"')
      [Environment]::SetEnvironmentVariable($name, $value, "Process")
    }
  }
}
if ([string]::IsNullOrEmpty($env:SUPABASE_SERVICE_ROLE_KEY)) {
  Write-Host "⚠️ SUPABASE_SERVICE_ROLE_KEY が未設定です。anon で縮退運転になります。" -ForegroundColor Red
  Write-Host "   .env.local に SUPABASE_SERVICE_ROLE_KEY=... を追記してください。" -ForegroundColor Red
  Write-Host ""
}

node "$scriptDir\loku-daemon.js"
