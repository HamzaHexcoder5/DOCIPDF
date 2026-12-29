$stray = 'D:\QA\hay-pdf'
if (Test-Path $stray) {
  $items = Get-ChildItem $stray
  "Stray items: $($items.Count)"
  $items | Select-Object -First 12 -ExpandProperty Name
  Remove-Item -LiteralPath $stray -Recurse -Force -ErrorAction Stop
  "Removed stray profile folder"
}
$edge = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
$profile = 'D:\QA\hay-pdf (3)\qa\edge-profile\EdgeProfile'
$argString = '--user-data-dir="' + $profile + '" --profile-directory=Default --remote-debugging-port=9333 --remote-allow-origins=* --no-first-run --no-default-browser-check --disable-sync --window-size=1920,1080 about:blank'
Start-Process -FilePath $edge -ArgumentList $argString
Start-Sleep -Seconds 7
try {
  $v = Invoke-RestMethod -Uri 'http://127.0.0.1:9333/json/version' -TimeoutSec 5
  'CDP OK: ' + $v.Browser
} catch { 'CDP not ready: ' + $_.Exception.Message }
$main = Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | Where-Object { $_.CommandLine -like '*remote-debugging-port=9333*' -and $_.CommandLine -notlike '*--type=*' }
foreach ($m in $main) { 'MAIN: ' + $m.CommandLine }