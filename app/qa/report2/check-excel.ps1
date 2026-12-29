try {
  $x = [Runtime.InteropServices.Marshal]::GetActiveObject('Excel.Application')
  foreach ($wb in $x.Workbooks) {
    "WB: " + $wb.FullName + " | saved=" + $wb.Saved + " | readonly=" + $wb.ReadOnly
  }
} catch {
  "no active excel: " + $_.Exception.Message
}