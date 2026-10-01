# Windows Firewall rules for the poker game. Run as administrator (firewall-setup.cmd does that).
#
#  - Inbound TCP 443 (HTTPS) is allowed ONLY for tools\caddy\caddy.exe: friends on the internet.
#  - Inbound TCP 80 is allowed ONLY for caddy.exe and ONLY from the home network.
#  - Existing node.exe rules are narrowed to the home network, so Node itself can never be
#    reached from the internet (the game servers listen on 127.0.0.1 anyway).
#  - Broad caddy.exe rules Windows created from an "Allow access?" pop-up are removed.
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

# Rules Windows created by itself ("Allow access?" pop-ups) are too broad:
#  - caddy.exe: removed — the two rules above are all it needs;
#  - node.exe: narrowed to the home network (edge traversal off, which Windows requires for that).
$filters = Get-NetFirewallApplicationFilter -ErrorAction SilentlyContinue |
  Where-Object { $_.Program -like "*\node.exe" -or $_.Program -like "*\caddy.exe" }
foreach ($filter in $filters) {
  $rule = $filter | Get-NetFirewallRule
  if ($rule.Group -eq $group -or $rule.Direction -ne "Inbound" -or $rule.Action -ne "Allow") { continue }
  if ($filter.Program -like "*\caddy.exe") {
    $rule | Remove-NetFirewallRule
    Write-Host "Удалено лишнее правило: $($rule.DisplayName) ($($filter.Program))"
  } else {
    $rule | Set-NetFirewallRule -EdgeTraversalPolicy Block -RemoteAddress LocalSubnet
    Write-Host "Сужено до домашней сети: $($rule.DisplayName) ($($filter.Program))"
  }
}
Write-Host "Готово."
