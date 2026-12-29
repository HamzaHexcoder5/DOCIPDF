$ErrorActionPreference = 'Stop'
$path = 'D:\QA\hay-pdf (3)\HAY-PDF_QA_Defect_Tracker.xlsx'
$outDir = 'D:\QA\hay-pdf (3)\qa\reports2\xlsx-preview'
$excel = New-Object -ComObject Excel.Application
$excel.Visible = $false
$excel.DisplayAlerts = $false
$wb = $excel.Workbooks.Open($path, 0, $true)
"sheets=" + $wb.Sheets.Count
$tr = $wb.Sheets.Item('Issue Tracker')
$gal = $wb.Sheets.Item('Proof Gallery')
"hyperlinks=" + $tr.Hyperlinks.Count
$h = $tr.Hyperlinks.Item(1)
"first link type=" + $h.Type + " subaddress=" + $h.SubAddress + " display=" + $h.TextToDisplay
"gallery shapes=" + $gal.Shapes.Count
$wb.Sheets.Item(1).ExportAsFixedFormat(0, (Join-Path $outDir 'dashboard.pdf'))
$wb.Sheets.Item(2).ExportAsFixedFormat(0, (Join-Path $outDir 'tracker.pdf'))
$wb.Sheets.Item(3).ExportAsFixedFormat(0, (Join-Path $outDir 'gallery.pdf'))
$wb.Close($false)
$excel.Quit()
[System.Runtime.Interopservices.Marshal]::ReleaseComObject($excel) | Out-Null
"exported"