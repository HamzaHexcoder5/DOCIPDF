$procs = Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -like '*remote-debugging-port=9333*' }
$pids = $procs | Select-Object -ExpandProperty ProcessId
"QA Edge PIDs: $($pids -join ', ')"
$procs | ForEach-Object { if ($_.ParentProcessId -eq 0 -or $_.CommandLine -notlike '*--type=*') { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue } }
Start-Sleep -Seconds 3
$left = Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -like '*remote-debugging-port=9333*' }
"Remaining QA Edge: " + $left.Count
if (Test-Path 'D:\QA\hay-pdf') {
  "Found D:\QA\hay-pdf created: " + (Get-Item 'D:\QA\hay-pdf').CreationTime
  Get-ChildItem 'D:\QA\hay-pdf' | Select-Object -First 5 Name, CreationTime | Format-Table
}