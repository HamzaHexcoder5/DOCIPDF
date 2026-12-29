$procs = Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -like '*remote-debugging-port=9333*' -or $_.CommandLine -like '*edge-profile*EdgeProfile*' }
"Stopping $($procs.Count) QA Edge processes"
foreach ($p in $procs) { & taskkill /PID $p.ProcessId /T /F 2>&1 | Out-Null }
Start-Sleep -Seconds 4
$paths = @('D:\QA\hay-pdf (3)\qa\edge-profile','D:\QA\lhprofile','D:\QA\hay-pdf (3)\qa\tools\cookies-test.tmp','D:\QA\hay-pdf (3)\server.qa.ts')
foreach ($p in $paths) {
  if (Test-Path $p) {
    Remove-Item -LiteralPath $p -Recurse -Force -ErrorAction SilentlyContinue
    if (Test-Path $p) { "FAILED $p" } else { "removed $p" }
  } else { "absent $p" }
}
"--- D:\QA contents ---"
Get-ChildItem 'D:\QA' | Select-Object Name, Mode | Format-Table -AutoSize