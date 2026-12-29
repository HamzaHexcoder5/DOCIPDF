$ErrorActionPreference = 'Stop'
$path = 'D:\QA\hay-pdf (3)\HAY-PDF_QA_Defect_Tracker.xlsx'
$outDir = 'D:\QA\hay-pdf (3)\qa\reports2\xlsx-preview'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null
$excel = New-Object -ComObject Excel.Application
$excel.Visible = $false
$excel.DisplayAlerts = $false
$wb = $excel.Workbooks.Open($path, 0, $true)
"opened; sheets=" + $wb.Sheets.Count
$wb.Sheets.Item(1).ExportAsFixedFormat(0, (Join-Path $outDir 'dashboard.pdf'))
$wb.Sheets.Item(2).ExportAsFixedFormat(0, (Join-Path $outDir 'tracker.pdf'))
$wb.Close($false)
$excel.Quit()
[System.Runtime.Interopservices.Marshal]::ReleaseComObject($excel) | Out-Null
"exported"
Get-ChildItem $outDir | Select-Object Name, Length | Format-Table -AutoSize