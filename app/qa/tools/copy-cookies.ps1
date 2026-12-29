$src = Join-Path $env:LOCALAPPDATA 'Microsoft\Edge\User Data\Default\Network\Cookies'
$dst = 'D:\QA\hay-pdf (3)\qa\edge-profile\EdgeProfile\Default\Network\Cookies'
$in = [System.IO.File]::Open($src, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]::ReadWrite)
$out = [System.IO.File]::Create($dst)
$in.CopyTo($out)
$out.Close(); $in.Close()
'Cookies copied: ' + (Get-Item $dst).Length