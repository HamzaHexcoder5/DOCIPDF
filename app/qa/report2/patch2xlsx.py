import re
p = r'D:\QA\hay-pdf (3)\qa\report2\make_xlsx.py'
s = open(p, encoding='utf-8').read()

# imports
s = s.replace("from openpyxl.utils import get_column_letter",
"from openpyxl.utils import get_column_letter\nfrom openpyxl.drawing.image import Image as XLImage\nfrom openpyxl.worksheet.hyperlink import Hyperlink\nfrom PIL import Image")

# no filters
s = s.replace("tr.auto_filter.ref = f'A3:P{end_row}'\n", "")

# keep View text/font but drop external hyperlink assignment
s = s.replace("""    for ci, link in ((11, link1), (12, link2)):
        cell = tr.cell(row=row, column=ci)
        if link:
            cell.value = 'View'
            cell.hyperlink = link
            cell.font = Font(name=FONT, size=9, bold=True, color=ORANGE, underline='single')
        cell.alignment = Alignment(horizontal='center', vertical='center')""",
"""    for ci, link in ((11, link1), (12, link2)):
        cell = tr.cell(row=row, column=ci)
        if link:
            cell.value = 'View'
            cell.font = Font(name=FONT, size=9, bold=True, color=ORANGE, underline='single')
        cell.alignment = Alignment(horizontal='center', vertical='center')""")

# subtitle text
s = s.replace("Use the dropdowns in Status / Owner / Severity / Report  ·  Click “View” in Proof columns to open the screenshot  ·  30 Nov 2026 · v3.0",
"Use the dropdowns for Status / Owner / Severity / Report  ·  Click “View” to jump to the embedded screenshot (works when shared)  ·  30 Nov 2026 · v3.0")

# how-to line 5
s = s.replace("'5. Keep the qa/reports2/evidence folder beside the workbook so the Proof links keep working.')",
"'5. “View” jumps to the Proof Gallery sheet — images are embedded, so the file keeps working on WhatsApp or email.')\n")

# gallery + internal links inserted before print setup of tracker
marker = "tr.page_setup.orientation = 'landscape'"
gallery = '''
# ---------- Proof Gallery (embedded images, internal links) ----------
gal = wb.create_sheet('Proof Gallery')
gal.sheet_view.showGridLines = False
gal.sheet_properties.tabColor = ORCHID
gal.sheet_view.zoomScale = 85
gal.column_dimensions['A'].width = 3
for c in 'BCDEFGHIJK':
    gal.column_dimensions[c].width = 11

gal.merge_cells('A1:K1')
c = gal['A1']; c.value = 'HAY PDF  ·  PROOF GALLERY'
c.font = Font(name=FONT, size=16, bold=True, color='FFFFFF'); c.fill = fill(EGG)
c.alignment = Alignment(vertical='center', indent=1)
gal.row_dimensions[1].height = 34

gal.merge_cells('A2:K2')
c = gal['A2']; c.value = 'Every screenshot is embedded in this workbook. In “Issue Tracker”, click View to jump to the matching image.'
c.font = Font(name=FONT, size=9, color=ORCHID); c.fill = fill(PLUM)
c.alignment = Alignment(vertical='center', indent=1)
gal.row_dimensions[2].height = 20

anchors = {}
grow = 4
for (rid, rep, sev, area, title, screen, where, when, exp, act, p1, p2, note) in rows:
    files = [x for x in proof_links.get(rid, (None, None)) if x]
    if not files:
        continue
    gal.merge_cells(start_row=grow, start_column=2, end_row=grow, end_column=11)
    lc = gal.cell(row=grow, column=2, value=f'{rid}  ·  {sev.upper()}  ·  {title}')
    lc.font = Font(name=FONT, size=10, bold=True, color=EGG)
    lc.fill = fill(CREAM)
    lc.alignment = Alignment(vertical='center', indent=1)
    for cc in range(2, 12):
        gal.cell(row=grow, column=cc).border = Border(bottom=Side(style='thin', color=LINE))
    gal.row_dimensions[grow].height = 22
    grow += 1
    anchors[rid] = []
    for fi, rel in enumerate(files):
        src = os.path.join(ROOT, rel)
        im = Image.open(src).convert('RGB')
        w, h = im.size
        scale = min(640.0 / w, 1.0)
        nw, nh = max(1, int(w * scale)), max(1, int(h * scale))
        im = im.resize((nw, nh), Image.LANCZOS)
        tmp = os.path.join(EV, f'_tmp_{rid}_{fi}.jpg')
        im.save(tmp, 'JPEG', quality=82)
        xl = XLImage(tmp)
        xl.width = nw; xl.height = nh
        gal.add_image(xl, f'B{grow}')
        anchors[rid].append(grow)
        need = math.ceil(nh / 20) + 1
        for rr in range(grow, grow + need):
            gal.row_dimensions[rr].height = 20
        grow += need + 1
    grow += 1

gal.page_setup.orientation = 'portrait'
gal.page_setup.fitToWidth = 1
gal.page_setup.fitToHeight = 0
gal.sheet_properties.pageSetUpPr.fitToPage = True

# internal hyperlinks from tracker
for idx, r in enumerate(rows):
    rid = r[0]
    trow = start_row + idx
    for ci, fi in ((11, 0), (12, 1)):
        a = anchors.get(rid)
        if a and fi < len(a):
            cell = tr.cell(row=trow, column=ci)
            cell.hyperlink = Hyperlink(ref=cell.coordinate, location=f"'Proof Gallery'!B{a[fi]}", display='View')

'''
s = s.replace(marker, gallery + marker, 1)

open(p, 'w', encoding='utf-8').write(s)
print('patched gallery + filters')