$procs = Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like '*tools-sweep*' }
foreach ($p in $procs) {
  $proc = Get-Process -Id $p.ProcessId -ErrorAction SilentlyContinue
  "PID $($p.ProcessId) CPU=$($proc.CPU) WS=$([math]::Round($proc.WorkingSet64/1MB))MB"
  Stop-Process -Id $p.ProcessId -Force -ErrorAction SilentlyContinue
  "killed"
}