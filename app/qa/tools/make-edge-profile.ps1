$src = Join-Path $env:LOCALAPPDATA 'Microsoft\Edge\User Data'
$dst = 'D:\QA\hay-pdf (3)\qa\edge-profile\EdgeProfile'
$dd  = Join-Path $dst 'Default'
New-Item -ItemType Directory -Force -Path $dd | Out-Null
New-Item -ItemType Directory -Force -Path (Join-Path $dd 'Network') | Out-Null

Copy-Item (Join-Path $src 'Local State') (Join-Path $dst 'Local State') -Force -ErrorAction SilentlyContinue
foreach ($f in 'Preferences','Secure Preferences','Web Data','Login Data','History','Bookmarks','Favicons','Top Sites','Shortcuts') {
  $p = Join-Path $src "Default\$f"
  if (Test-Path $p) { Copy-Item $p (Join-Path $dd $f) -Force -ErrorAction SilentlyContinue }
}
Copy-Item (Join-Path $src 'Default\Network\Cookies') (Join-Path $dd 'Network\Cookies') -Force -ErrorAction SilentlyContinue
foreach ($dir in 'Local Storage','Session Storage') {
  $p = Join-Path $src "Default\$dir"
  if (Test-Path $p) { Copy-Item $p (Join-Path $dd $dir) -Recurse -Force -ErrorAction SilentlyContinue }
}
$idxSrc = Join-Path $src 'Default\IndexedDB'
$idxDst = Join-Path $dd 'IndexedDB'
New-Item -ItemType Directory -Force -Path $idxDst | Out-Null
Get-ChildItem $idxSrc -Directory -ErrorAction SilentlyContinue | Where-Object { $_.Name -match 'hay-pdf|firebase|localhost_3000|ai\.studio' } | ForEach-Object {
  Copy-Item $_.FullName (Join-Path $idxDst $_.Name) -Recurse -Force -ErrorAction SilentlyContinue
}
'Copied to ' + $dst
(Get-ChildItem $dst -Recurse -File | Measure-Object Length -Sum).Sum / 1MB