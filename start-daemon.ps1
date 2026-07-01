# Loku送信デーモン起動スクリプト
# このファイルをダブルクリックするか、PowerShellで実行してください
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $scriptDir

Write-Host "Loku送信デーモンを起動します..." -ForegroundColor Green
Write-Host "停止するにはこのウィンドウを閉じるか Ctrl+C を押してください" -ForegroundColor Yellow
Write-Host ""

node "$scriptDir\loku-daemon.js"
