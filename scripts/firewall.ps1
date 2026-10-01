# Windows Firewall rules for the poker game. Run as administrator (firewall-setup.cmd does that).
#
#  - Inbound TCP 443 (HTTPS) is allowed ONLY for tools\caddy\caddy.exe: friends on the internet.
#  - Inbound TCP 80 is allowed ONLY for caddy.exe and ONLY from the home network.
#  - Existing node.exe rules are narrowed to the home network, so Node itself can never be
#    reached from the internet (the game servers listen on 127.0.0.1 anyway).
#
# When start.cmd is closed caddy.exe isn't running, so nothing listens on 443/80 at all.
#   -Remove   deletes the rules this script created (node.exe rules stay narrowed).

param([switch]$Remove)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$caddy = Join-Path $root "tools\caddy\caddy.exe"
$group = "Poker game"

Get-NetFirewallRule -Group $group -ErrorAction SilentlyContinue | Remove-NetFirewallRule
if ($Remove) {
  Write-Host "Правила игры удалены."
  return
}

New-NetFirewallRule -Group $group -DisplayName "Poker: Caddy HTTPS (internet)" -Direction Inbound -Action Allow `
  -Program $caddy -Protocol TCP -LocalPort 443 -Profile Any | Out-Null
New-NetFirewallRule -Group $group -DisplayName "Poker: Caddy HTTP (home network only)" -Direction Inbound -Action Allow `
  -Program $caddy -Protocol TCP -LocalPort 80 -RemoteAddress LocalSubnet -Profile Any | Out-Null
Write-Host "Разрешено: caddy.exe — порт 443 (интернет) и порт 80 (только домашняя сеть)."

$node = Get-NetFirewallApplicationFilter -ErrorAction SilentlyContinue | Where-Object { $_.Program -like "*\node.exe" }
foreach ($filter in $node) {
  $rule = $filter | Get-NetFirewallRule
  if ($rule.Direction -eq "Inbound" -and $rule.Action -eq "Allow") {
    $rule | Set-NetFirewallRule -RemoteAddress LocalSubnet
    Write-Host "Сужено до домашней сети: $($rule.DisplayName) ($($filter.Program))"
  }
}
Write-Host "Готово."
