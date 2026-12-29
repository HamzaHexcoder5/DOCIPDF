$all = Get-CimInstance Win32_Process -Filter "Name='msedge.exe'"
$stray = @()
foreach ($p in $all) {
  $cl = [string]$p.CommandLine
  if ($cl -match 'user-data-dir=(?:"D:\\QA\\hay-pdf"|D:\\QA\\hay-pdf)(\s|$)') { $stray += $p }
}
"Stray count: $($stray.Count)"
foreach ($p in $stray) {
  "PID $($p.ProcessId) parent $($p.ParentProcessId)"
  & taskkill /PID $p.ProcessId /T /F 2>&1 | Out-Null
}
Start-Sleep -Seconds 5
$left = @()
foreach ($p in (Get-CimInstance Win32_Process -Filter "Name='msedge.exe'")) {
  $cl = [string]$p.CommandLine
  if ($cl -match 'D:\\QA\\hay-pdf"') { $left += $p.ProcessId }
}
"Left: $($left -join ', ')"