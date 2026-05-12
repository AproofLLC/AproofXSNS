# Kill listeners on common dev ports (API, Vite dev/preview, debug).
$ErrorActionPreference = "SilentlyContinue"
# Stack + Vite fallbacks + preview + Node inspect (+ common alternate API ports).
# Omit 8080: often used by unrelated local httpd; repo docker-compose example maps web there.
# Includes this repo’s defaults (3120 API, 5190 Vite), prior defaults (3110, 5180), plus legacy/alternate stack ports so
# `npm run stop:stack` can coexist with other projects on 3000/3100/5173/5174.
$ports = @(
  3000, 3001, 3005, 3100, 3101, 3110, 3111, 3120, 3121, 4173,
  5173, 5174, 5175, 5176, 5177, 5178,
  5180, 5181, 5182, 5183, 5190, 5191, 5192, 5193,
  9229
)
$stopped = New-Object System.Collections.Generic.List[string]

foreach ($port in $ports) {
  $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
  if (-not $conns) { continue }
  $seenPid = @{}
  foreach ($c in $conns) {
    $procId = $c.OwningProcess
    if ($seenPid[$procId]) { continue }
    $seenPid[$procId] = $true
    $p = Get-Process -Id $procId -ErrorAction SilentlyContinue
    $name = if ($p) { $p.ProcessName } else { "unknown" }
    Write-Host "Port $port : PID $procId ($name)"
    Stop-Process -Id $procId -Force -ErrorAction SilentlyContinue
    $stopped.Add("${port}:$procId") | Out-Null
  }
}

if ($stopped.Count -eq 0) {
  Write-Host "No listeners on ports $($ports -join ', ')." -ForegroundColor Yellow
} else {
  Write-Host "Stopped $($stopped.Count) listener(s): $($stopped -join ', ')" -ForegroundColor Green
}
