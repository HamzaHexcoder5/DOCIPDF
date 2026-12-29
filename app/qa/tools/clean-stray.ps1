$strayProcs = Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -match 'user-data-dir="?D:\\QA\\hay-pdf"(\s|$)' -or $_.CommandLine -match 'user-data-dir=D:\\QA\\hay-pdf(\s|$)' }
"Stray processes: $($strayProcs.Count)"
foreach ($p in $strayProcs) {
  "Killing PID $($p.ProcessId)"
  & taskkill /PID $p.ProcessId /T /F 2>&1 | Out-Null
}
Start-Sleep -Seconds 4
$stray = 'D:\QA\hay-pdf'
if (Test-Path $stray) {
  Get-ChildItem $stray -Recurse -Force -ErrorAction SilentlyContinue | ForEach-Object { $_.Attributes = 'Normal' }
  Remove-Item -LiteralPath $stray -Recurse -Force -ErrorAction Continue
  if (Test-Path $stray) { 'Still exists' } else { 'Removed stray profile' }
} else { 'Stray already gone' }