import re, io
p = r'D:\QA\hay-pdf (3)\qa\report2\make_xlsx.py'
s = open(p, encoding='utf-8').read()

# 1) taller, safer row heights
s = s.replace("    chars = max(8, int(width * 1.08))", "    chars = max(8, int(width * 0.92))")
s = s.replace("    tr.row_dimensions[row].height = max(34, min(96, lines * 11.4 + 8))",
              "    tr.row_dimensions[row].height = max(36, min(130, lines * 12.6 + 8))")

# 2) print titles for page 2 (not freeze)
s = s.replace("tr.page_setup.fitToWidth = 1", "tr.page_setup.fitToWidth = 1\ntr.print_title_rows = '3:3'")

# 3) replace dashboard middle (from first kpi call to '# notes')
start = s.index("kpi((6, 2)")
end = s.index("# notes")
new_mid = '''kpi((6, 2), f'=COUNTA({rng("A")})', 'TOTAL ISSUES', ORANGE)
kpi((6, 4), f'=COUNTIF({rng("M")},"Open")', 'OPEN', RED)
kpi((6, 6), f'=COUNTIF({rng("M")},"Fixed")+COUNTIF({rng("M")},"Verified")', 'FIXED + VERIFIED', '1F7A4D')

ws.merge_cells('A9:H9')
c = ws['A9']; c.value = 'RESOLUTION PROGRESS'; c.font = Font(name=FONT, size=9, bold=True, color=ORANGE)
c.alignment = Alignment(vertical='center', indent=1)

ws['B10'] = f'=IFERROR((COUNTIF({rng("M")},"Fixed")+COUNTIF({rng("M")},"Verified"))/COUNTA({rng("A")}),0)'
ws['B10'].number_format = '0%'
ws['B10'].font = Font(name=FONT, size=14, bold=True, color=EGG)
ws['B10'].alignment = Alignment(vertical='center', indent=1)
ws['B10'].border = border(LINE)
ws.merge_cells('C10:G10')
ws['C10'].value = 'Every row starts as Open. Set Status to Fixed or Verified to move progress.'
ws['C10'].font = Font(name=FONT, size=8.5, italic=True, color=GREY)
ws['C10'].alignment = Alignment(vertical='center', indent=1)
ws.row_dimensions[9].height = 20
ws.row_dimensions[10].height = 24

from openpyxl.formatting.rule import DataBarRule
ws.conditional_formatting.add('B10', DataBarRule(start_type='num', start_value=0, end_type='num', end_value=1, color=ORANGE, showValue=True))

# Severity table
ws.merge_cells('B12:D12')
c = ws['B12']; c.value = 'BY SEVERITY'; c.font = Font(name=FONT, size=8.5, bold=True, color='FFFFFF'); c.fill = fill(EGG)
c.alignment = Alignment(vertical='center', horizontal='center')
for col in ('C', 'D'):
    ws[f'{col}12'].fill = fill(EGG)
for i, label in enumerate(['Severity', 'Open', 'Total']):
    cell = ws.cell(row=13, column=2 + i, value=label)
    cell.font = Font(name=FONT, size=8, bold=True, color=GREY); cell.fill = fill(ORCHID)
    cell.alignment = Alignment(horizontal='center', vertical='center'); cell.border = border()

sev_rows = [('Critical', 'D5D0D0', '7F1D1D'), ('High', 'FBEEED', RED), ('Medium', 'FEF3C7', AMBER), ('Low', 'E0F2FE', '0B5E75')]
for i, (sv, bg, fg) in enumerate(sev_rows):
    r = 14 + i
    a = ws.cell(row=r, column=2, value=sv); a.font = Font(name=FONT, size=9, bold=True, color=fg); a.fill = fill(bg)
    b = ws.cell(row=r, column=3, value=f'=COUNTIFS({rng("C")},"{sv}",{rng("M")},"Open")'); b.font = Font(name=FONT, size=9); b.alignment = Alignment(horizontal='center')
    d = ws.cell(row=r, column=4, value=f'=COUNTIF({rng("C")},"{sv}")'); d.font = Font(name=FONT, size=9); d.alignment = Alignment(horizontal='center')
    for col in (2, 3, 4):
        ws.cell(row=r, column=col).border = Border(bottom=Side(style='thin', color='E5DEE7'))

# Status table
ws.merge_cells('E12:G12')
c = ws['E12']; c.value = 'BY STATUS'; c.font = Font(name=FONT, size=8.5, bold=True, color='FFFFFF'); c.fill = fill(EGG)
c.alignment = Alignment(vertical='center', horizontal='center')
for col in ('F', 'G'):
    ws[f'{col}12'].fill = fill(EGG)
for i, label in enumerate(['Status', 'Count', 'Share']):
    cell = ws.cell(row=13, column=5 + i, value=label)
    cell.font = Font(name=FONT, size=8, bold=True, color=GREY); cell.fill = fill(ORCHID)
    cell.alignment = Alignment(horizontal='center', vertical='center'); cell.border = border()

status_rows = [('Open', 'FBEEED', RED), ('In Progress', 'FEF3C7', AMBER), ('Blocked', 'EDE9F0', GREY), ('Fixed', 'DCFCE7', '166534'), ('Verified', 'C7F0D8', '14532D'), ("Won't Fix", 'E5E7EB', '374151')]
for i, (sv, bg, fg) in enumerate(status_rows):
    r = 14 + i
    a = ws.cell(row=r, column=5, value=sv); a.font = Font(name=FONT, size=9, bold=True, color=fg); a.fill = fill(bg)
    b = ws.cell(row=r, column=6, value=f'=COUNTIF({rng("M")},"{sv}")'); b.font = Font(name=FONT, size=9); b.alignment = Alignment(horizontal='center')
    d = ws.cell(row=r, column=7, value=f'=IFERROR(F{r}/COUNTA({rng("A")}),0)'); d.font = Font(name=FONT, size=9); d.number_format = '0%'; d.alignment = Alignment(horizontal='center')
    for col in (5, 6, 7):
        ws.cell(row=r, column=col).border = Border(bottom=Side(style='thin', color='E5DEE7'))

# Report split
ws.merge_cells('B21:D21')
c = ws['B21']; c.value = 'BY REPORT'; c.font = Font(name=FONT, size=8.5, bold=True, color='FFFFFF'); c.fill = fill(EGG)
c.alignment = Alignment(vertical='center', horizontal='center')
for col in ('C', 'D'):
    ws[f'{col}21'].fill = fill(EGG)
for i, label in enumerate(['Report', 'Open', 'Total']):
    cell = ws.cell(row=22, column=2 + i, value=label)
    cell.font = Font(name=FONT, size=8, bold=True, color=GREY); cell.fill = fill(ORCHID)
    cell.alignment = Alignment(horizontal='center', vertical='center'); cell.border = border()
for i, (rep, label) in enumerate([('UI', 'Report 01 · UI & Mobile'), ('Functionality', 'Report 02 · Functional & Security')]):
    r = 23 + i
    a = ws.cell(row=r, column=2, value=label); a.font = Font(name=FONT, size=9, bold=True, color=EGG)
    b = ws.cell(row=r, column=3, value=f'=COUNTIFS({rng("B")},"{rep}",{rng("M")},"Open")'); b.font = Font(name=FONT, size=9); b.alignment = Alignment(horizontal='center')
    d = ws.cell(row=r, column=4, value=f'=COUNTIF({rng("B")},"{rep}")'); d.font = Font(name=FONT, size=9); d.alignment = Alignment(horizontal='center')
    for col in (2, 3, 4):
        ws.cell(row=r, column=col).border = Border(bottom=Side(style='thin', color='E5DEE7'))

'''
s = s[:start] + new_mid + s[end:]

# notes block shift (B29 -> B27)
s = s.replace("ws.merge_cells('B29:G29')", "ws.merge_cells('B27:G27')")
s = s.replace("ws.merge_cells('B30:G32')", "ws.merge_cells('B28:G30')")
s = s.replace("c = ws['B30']", "c = ws['B28']")
s = s.replace("for r in range(30, 33):", "for r in range(28, 31):")

# tab colors + tracker zoom
s = s.replace("wb.properties.title = 'HAY PDF — QA Defect Tracker'", "tr.sheet_view.zoomScale = 90\nwb.properties.title = 'HAY PDF — QA Defect Tracker'")

open(p, 'w', encoding='utf-8').write(s)
print('patched dashboard layout')