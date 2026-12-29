$procs = Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -like '*9333*' }
foreach ($p in $procs) {
  "PID: $($p.ProcessId)"
  "CMD: $($p.CommandLine)"
  ""
}
$all = Get-CimInstance Win32_Process -Filter "Name='msedge.exe'"
"Total msedge processes: " + $all.Count
"Profiles in use:"
$all | ForEach-Object {
  if ($_.CommandLine -match '--user-data-dir=("([^"]*)"|(\S+))') { $matches[1] }
} | Sort-Object -Unique