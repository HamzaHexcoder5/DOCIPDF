$edge = 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'
$profile = 'D:\QA\hay-pdf (3)\qa\edge-profile\EdgeProfile'
$args = @(
  "--user-data-dir=$profile",
  '--profile-directory=Default',
  '--remote-debugging-port=9333',
  '--remote-allow-origins=*',
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-sync',
  '--disable-features=msEdgeSidebarV2,EdgeCollections',
  '--window-size=1920,1080',
  '--start-maximized',
  'about:blank'
)
Start-Process -FilePath $edge -ArgumentList $args
Start-Sleep -Seconds 6
try {
  $v = Invoke-RestMethod -Uri 'http://127.0.0.1:9333/json/version' -TimeoutSec 5
  'CDP OK: ' + $v.Browser
  $v.webSocketDebuggerUrl
} catch {
  'CDP not ready: ' + $_.Exception.Message
}