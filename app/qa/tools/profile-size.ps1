$d = Join-Path $env:LOCALAPPDATA 'Microsoft\Edge\User Data\Default'
$targets = 'Cookies','Network\Cookies','Local Storage','Session Storage','IndexedDB','Web Data','Preferences','Login Data','History'
foreach ($f in $targets) {
  $p = Join-Path $d $f
  if (Test-Path $p) {
    $s = (Get-ChildItem $p -Recurse -File -ErrorAction SilentlyContinue | Measure-Object Length -Sum).Sum
    '{0} = {1:N1} MB' -f $f, ($s / 1MB)
  }
}
$ls = Join-Path $env:LOCALAPPDATA 'Microsoft\Edge\User Data\Local State'
if (Test-Path $ls) { 'LocalState = {0:N2} MB' -f ((Get-Item $ls).Length / 1MB) }