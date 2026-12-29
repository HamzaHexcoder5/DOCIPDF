import os, shutil, math
from datetime import date
from openpyxl import Workbook
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side, NamedStyle
from openpyxl.worksheet.datavalidation import DataValidation
from openpyxl.formatting.rule import CellIsRule, FormulaRule
from openpyxl.utils import get_column_letter
from openpyxl.drawing.image import Image as XLImage
from openpyxl.worksheet.hyperlink import Hyperlink
from PIL import Image

ROOT = r'D:\QA\hay-pdf (3)'
EV = os.path.join(ROOT, 'qa', 'reports2', 'evidence')
os.makedirs(EV, exist_ok=True)

EGG = '400847'; PLUM = '2E0533'; ORCHID = 'E7B0DE'; ORANGE = 'FF5A0A'
CREAM = 'FAF8FB'; INK = '230527'; GREY = '5D4B61'; LINE = 'D9CFDD'
RED = 'B3261E'; AMBER = 'B45309'; TEAL = '3F6B7D'

FONT = 'Calibri'

def fill(c): return PatternFill('solid', fgColor=c)
def border(color=LINE, style='thin'):
    s = Side(style=style, color=color)
    return Border(left=s, right=s, top=s, bottom=s)

# ---------- evidence copy ----------
ROOTS = [os.path.join(ROOT, 'qa', 'artifacts3'), os.path.join(ROOT, 'qa', 'artifacts2'), os.path.join(ROOT, 'qa', 'artifacts')]
def copy_ev(issue_id, idx, rel):
    if not rel: return None
    if rel.startswith('reports2-evidence-'):
        src = os.path.join(EV, issue_id + '-1.png')
        if os.path.exists(src):
            return 'qa/reports2/evidence/' + issue_id + '-1.png'
        return None
    if os.path.isabs(rel): src = rel
    else:
        src = None
        for r in ROOTS:
            p = os.path.join(r, rel)
            if os.path.exists(p): src = p; break
    if not src or not os.path.exists(src): return None
    out = os.path.join(EV, f'{issue_id}-{idx}.png')
    shutil.copyfile(src, out)
    return f'qa/reports2/evidence/{issue_id}-{idx}.png'

rows = [
 # id, report, sev, area, title, screen, where, when, expected, actual, proof1, proof2, notes
 ('A-01','UI','High','Home · Hero layout','Hero has a 197px empty band and misaligned columns','Desktop 1920 / Mobile 375',
  'Home hero — headline and Quick Launch card','Every desktop load; right card sits 100px higher','Columns share one top line with ≤48px whitespace',
  '197px empty band at 1920px (64px at 375); headline y=260 vs card y=160','ui/U1-hero-gap-1920.png',None,'Reduce hero top padding; align columns'),
 ('A-02','UI','High','Home · Animation','Orange sheen sweeps across the Studio card title','Desktop 1440/1920',
  'Home — Intelligent Studio card','Continuous; 80px bar travels x≈747→1183','Highlight confined to card edge, never over label',
  'Hard orange bar crosses “Diagnosis, Rescue & Redaction” on every pass','img/A2-stack.png',None,'Clip sheen; lower opacity; blur'),
 ('A-03','UI','High','Tools · Hero','Decorative shapes cross the All PDF Tools copy','Desktop 1320 / Tablet 768 / 1920',
  'Tools hero heading and paragraph','Widths 768–1920px','Shapes stay behind and clear of copy',
  '3 pale blobs cross copy at 1320px (2 at 1920); 375px clean','ui/U4-tools-blobs-1320.png',None,'Move blobs outside text column'),
 ('A-04','UI','High','Pricing · Currency','Currency panel leaves 277px empty; band collapses on phones','Desktop 1440 / Mobile 375',
  'Checkout Currency card and billing band','Desktop ≥1024; mobile 375','Balanced card; band stacks on phones',
  'Select ends 277px before card edge; at 375 band wraps one word per line','ui/U6-currency-bar-1440.png','img/A5-mobile.png','Fixed width select; stack copy at <640px'),
 ('A-05','UI','High','Pricing · Table','Comparison table is 623px in a 375px screen','Desktop 1440 / Mobile 375',
  'Plan Comparison table','Viewports <624px; desktop header row','Stacked cards or scrollable table with bold headers',
  '2 columns off-screen at 375px; headers 12px/600 grey; all rows expanded','ui/U7-table-headers-1440.png','img/A6-mobile.png','Stacked cards; sticky bold headers'),
 ('A-06','UI','High','Contact · Responsive','Contact page scrolls sideways at 320px','Mobile 320',
  'Optional Reference Attachment field','Viewport 320px','No horizontal scrolling',
  'Page becomes 367px wide; header and fields slide off-screen','ui/U11-contact-320.png',None,'width:100%; min-width:0 on input'),
 ('A-07','UI','High','Mobile navigation','Menu stays open after a link is tapped','Mobile 375',
  'Header hamburger menu','Tap any menu item (e.g. Pricing)','Menu closes; destination visible',
  'URL changes but overlay remains until X is tapped','img/A8-mobile.png',None,'Close menu in item handler'),
 ('A-08','UI','Medium','Home · Card','Document DNA card has a 202px gap before buttons','Desktop 1440',
  'Home — Document DNA card','Desktop/tablet (32px at 375)','Copy and actions 16–24px apart',
  '202px dead space between paragraph and buttons','img/A8-desktop.png',None,'Remove fixed spacer'),
 ('A-09','UI','Medium','Routing · Resilience','Failed route chunk replaces the whole app','Desktop / Mobile',
  'Any lazy route whose chunk fails','Chunk blocked, flaky or stale deploy','In-shell retry card',
  'Full-screen “Failed to fetch dynamically imported module”; shell disappears','img/A9-chunk-error.png',None,'Scope error boundary; add retry'),
 ('A-10','UI','Medium','Accessibility · Colour','Orange CTA text contrast is 3.12:1','All pages',
  'All orange buttons','Always','≥4.5:1 for normal text',
  'White on #FF5A0A = 3.12:1; 68 axe nodes','ui/A10-cta-contrast.png',None,'Darken CTA or use dark text'),

 ('B-01','Functionality','High','Split · Range','Invalid split ranges “succeed” with empty ZIPs','Desktop 1440',
  'Split PDF → Page Range','abc, 1-, 1--2, 0, -1, 1,2 or blank','Inline range error, no download',
  '6/6 invalid accepted; abc/1-/1--2 → 22-byte empty ZIP','img/B01-strip.png',None,'Validate range before building ZIP'),
 ('B-02','Functionality','High','Upload · Type','.txt file enters queue, then raw parser error','Desktop 1440',
  'Any PDF tool → Choose File','Select notes.txt, press Run','Reject on selection',
  'File listed; Run shows “No PDF header found”','img/B02-strip.png',None,'Check type before queueing'),
 ('B-03','Functionality','High','Entitlements','“5 free credits” never counted or enforced','All tools',
  'Guest workspaces; homepage promise','Set guest uses = 5, process again','Counter decrements; 6th run blocks',
  'No counter; Run enabled at 5; storage stays 5','func/B3-guest-limit.png',None,'Wire entitlement + counter'),
 ('B-04','Functionality','High','Security · API','Export endpoint open without auth on live','API',
  'POST /api/customer-requests/export-xlsx','Call with no token','403 (source uses requireAdminAuth)',
  '200 with 17,241-byte XLSX','reports2-evidence-B-04',None,'Deploy current server build'),
 ('B-05','Functionality','High','Contact · Validation','Whitespace name submits silently (empty record)','Desktop 1440',
  'Contact → Your Name','Type three spaces, fill rest, submit','Trim and block with a message',
  'Firestore stores empty name; API rejects; UI shows nothing','ev/contact-whitespace.png',None,'Trim inputs; surface API error'),
 ('B-06','Functionality','High','Human Review · Submit','Guest submit does nothing at all','Desktop 1440',
  'Human Review → Confirm & Submit','Fill + consent, click while signed out','Sign-in prompt or message',
  'No popup, toast, alert or navigation','ev/human-review-guest.png',None,'Prompt sign-in on submit'),
 ('B-07','Functionality','Medium','Contact · Copy','Confirmation exposes MS_/SMTP_ config','Desktop 1440',
  'Contact confirmation panel','Submit any valid request','Generic confirmation copy',
  'Customer sees env-var names and “SMTP not configured”','annot/A10-contact-config.png',None,'Move diagnostics to admin'),
 ('B-08','Functionality','Medium','Metadata','“Remove metadata” leaves Producer','Desktop 1440',
  'Remove metadata tool','Process a PDF, inspect output','All metadata removed',
  'Producer remains “pdf-lib (Hopding)”','img/B06-metadata.png',None,'Clear Producer after save'),
 ('B-09','Functionality','Medium','Convert · Error copy','Word→PDF exposes JSZip internals','Desktop 1440',
  'Word to PDF tool','Upload a PDF, press Run','Friendly “not a .docx” message',
  '“Can’t find end of central directory … stuk.github.io/jszip”','img/B07-strip.png',None,'Pre-check DOCX signature'),
 ('B-10','Functionality','Medium','Text to PDF','Empty editor outputs a blank PDF','Desktop 1440',
  'Text to PDF editor','Clear text, press Run','Blocked with “Enter some text”',
  'Result Ready with blank page + success toast','func/B9-empty-text2.png',None,'Require non-whitespace input'),
 ('B-11','Functionality','Medium','Extract · Range','Extract accepts -1 but rejects 1;2','Desktop 1440',
  'Extract PDF pages','Try -1, 1- and 1;2 on 3 pages','One consistent range rule',
  '“-1” exports page 1; “1-” and “1;2” error','ev/extract-negative.png',None,'Unify parsing with Split'),
 ('B-12','Functionality','Medium','Crop · Number','Crop margin accepts -5/0/999 and ignores them','Desktop 1440',
  'Crop PDF pages → Crop Margin','Type -5, 0 or 999, run','Clamp to 5–120 or show error',
  'Values persist; run succeeds; output box unchanged 612×792','ev/crop-999.png',None,'Clamp + validate on blur'),
 ('B-13','Functionality','Medium','Localisation','Language switching absent; ?lang=ar ignored','Desktop / Mobile',
  'Header/footer; /?lang=ar','Add lang param or look for selector','9 locales + RTL for Arabic',
  'English only; dir unset; no language control','annot/A13-arabic-ignored.png',None,'Restore selector + dir'),
 ('B-14','Functionality','Medium','Feature parity','Cloud import missing from live uploader','Desktop 1440',
  'Every tool upload panel','Compare with delivered source','Device + Drive + Dropbox + OneDrive',
  'Only Choose File + Try Sample; /api/cloud/status → SPA','img/B10-workspace.png',None,'Deploy cloud build or remove routes'),
 ('B-15','Functionality','Medium','Security · API','Notify endpoint open without auth','API',
  'POST /api/human-review/notify','Call with no token','403 (source uses requireAdminAuth)',
  '200 { sent:false, detail: SMTP not configured }','reports2-evidence-B-15',None,'Add admin auth + rate limit'),
 ('B-16','Functionality','Medium','Security · Headers','No CSP/HSTS/frame headers','All pages',
  'All responses','Inspect headers','CSP, HSTS, frame-ancestors, nosniff',
  'All absent; x-powered-by: Express present','reports2-evidence-B-16',None,'Add Helmet with CSP/HSTS'),
 ('B-17','Functionality','Medium','SEO · Hosts','Sitemap and robots point to old host','All pages',
  '/sitemap.xml · /robots.txt','Open either file','URLs on hay-pdf.ai.studio',
  'All <loc> use hay-pdf-119910269092.asia-southeast1.run.app','img/B13-sitemap.png',None,'Use public origin; retire old host'),
 ('B-18','Functionality','Low','Forms · Attachment','Attachment accepts any type, uploads nothing','Desktop 1440',
  'Contact → Optional Reference Attachment','Pick .txt/.exe/archive','Type + size limits',
  'No accept filter; only filename is submitted','func/B6-attachment.png',None,'Add accept + size cap'),
 ('B-19','Functionality','Low','Contact · Email','“a@b” accepted as valid email','Desktop 1440',
  'Contact → Email Address','Enter a@b, submit','Require dot/TLD',
  'Native validation passes; record stored; confirmation shown','ev/contact-email-at-b.png',None,'Stricter email validation'),
 ('B-20','Functionality','Low','Edit PDF · Queue','Empty text action can be queued and exported','Desktop 1440',
  'Add text tool','Empty text → Queue → Run','Block empty text',
  'Queue accepts; export succeeds with blank edit','reports2-evidence-B-20',None,'Validate queue action'),
 ('B-21','Functionality','Low','Routing','Unknown pages render homepage with 200','Desktop 1440',
  '/?page=does-not-exist · /bad-path','Open either URL','404 / not-found view',
  'Homepage content, status 200, no notice','func/B13-soft-404.png',None,'Add NotFound route'),
 ('B-22','Functionality','Low','Routing','Invalid tool IDs open Merge PDF','Desktop 1440',
  '/?page=tool-workspace&tool=bad','Open broken tool link','Tool not found state',
  'Merge PDF renders; URL keeps bogus id','func/B14-invalid-tool.png',None,'Handle unknown tool id'),
 ('B-23','Functionality','Low','State','Refresh discards files and results','Desktop 1440',
  'Any tool after processing','Reload the tab','Persist or warn',
  'Workspace resets silently','func/B15-before-refresh.png','func/B15-after-refresh.png','Persist job / beforeunload'),
 ('B-24','Functionality','Low','SEO · Metadata','Seven pages share the homepage title','All pages',
  'About, FAQ, Privacy, Terms, Refunds, Security, Blog','Read tab titles','Unique titles/descriptions',
  'All keep “HAY PDF – Every Document. Perfectly Prepared.”','reports2-evidence-B-24',None,'Add per-route metadata'),
 ('B-25','Functionality','Low','Security · Disclosure','Integration status reveals configured services','API',
  'GET /api/integrations/status','Call without auth','Admin-only or “ok”',
  'excelConfigured:false, emailConfigured:false, geminiConfigured:true','reports2-evidence-B-25',None,'Restrict to admins'),
]

STATUS = 'Fixed'
OWNER = 'QA Lead'
TARGET = date(2026, 12, 3)
NEXT = 'Verified locally · deploy'

wb = Workbook()
ws = wb.active
ws.title = 'Dashboard'
tr = wb.create_sheet('Issue Tracker')

for s in (ws, tr):
    s.sheet_view.showGridLines = False
    s.sheet_properties.tabColor = ORANGE if s is ws else EGG

# ================= Tracker layout =================
widths = {'A': 8, 'B': 12.5, 'C': 10.5, 'D': 20, 'E': 38, 'F': 20, 'G': 30, 'H': 30, 'I': 32, 'J': 44, 'K': 8, 'L': 8, 'M': 14, 'N': 13, 'O': 12, 'P': 26}
for col, w in widths.items():
    tr.column_dimensions[col].width = w

tr.merge_cells('A1:P1')
c = tr['A1']
c.value = 'HAY PDF  ·  QA ISSUE TRACKER'
c.font = Font(name=FONT, size=16, bold=True, color='FFFFFF')
c.fill = fill(EGG)
c.alignment = Alignment(vertical='center', horizontal='left', indent=1)
tr.row_dimensions[1].height = 36

tr.merge_cells('A2:P2')
c = tr['A2']
c.value = 'Use the dropdowns for Status / Owner / Severity / Report  ·  Click “View” to jump to the embedded screenshot (works when shared)  ·  30 Nov 2026 · v3.0'
c.font = Font(name=FONT, size=9, color=ORCHID)
c.fill = fill(PLUM)
c.alignment = Alignment(vertical='center', horizontal='left', indent=1)
tr.row_dimensions[2].height = 20

headers = ['ID', 'Report', 'Severity', 'Area', 'Issue', 'Screen', 'Where', 'When / trigger', 'Expected', 'Actual', 'Proof', 'Proof 2', 'Status', 'Owner', 'Target date', 'Next step']
for i, h in enumerate(headers, 1):
    cell = tr.cell(row=3, column=i, value=h)
    cell.font = Font(name=FONT, size=10, bold=True, color='FFFFFF')
    cell.fill = fill(EGG)
    cell.alignment = Alignment(horizontal='center', vertical='center', wrap_text=True)
    cell.border = border(EGG)
tr.row_dimensions[3].height = 30

def est_lines(text, width):
    if text is None: return 1
    text = str(text)
    chars = max(8, int(width * 0.92))
    lines = 0
    for part in text.split('\n'):
        words = part.split(' ')
        cur = 0; ln = 1
        for w in words:
            add = len(w) + (1 if cur else 0)
            if cur + add > chars:
                ln += 1; cur = len(w)
            else:
                cur += add
        lines += ln
    return max(1, lines)

start_row = 4
proof_links = {}
for idx, r in enumerate(rows):
    rid, rep, sev, area, title, screen, where, when, exp, act, p1, p2, note = r
    row = start_row + idx
    link1 = copy_ev(rid, 1, p1)
    link2 = copy_ev(rid, 2, p2)
    proof_links[rid] = (link1, link2)
    values = [rid, rep, sev, area, title, screen, where, when, exp, act, None, None, STATUS, OWNER, TARGET, NEXT]
    for ci, v in enumerate(values, 1):
        cell = tr.cell(row=row, column=ci)
        cell.value = v
        cell.font = Font(name=FONT, size=9, color=INK)
        cell.alignment = Alignment(vertical='top', wrap_text=True, horizontal='center' if ci in (1, 2, 3, 11, 12, 13, 14, 15) else 'left')
        cell.border = Border(bottom=Side(style='thin', color='E5DEE7'))
        if idx % 2 == 1:
            cell.fill = fill(CREAM)
    # proof links
    for ci, link in ((11, link1), (12, link2)):
        cell = tr.cell(row=row, column=ci)
        if link:
            cell.value = 'View'
            cell.font = Font(name=FONT, size=9, bold=True, color=ORANGE, underline='single')
        cell.alignment = Alignment(horizontal='center', vertical='center')
    tr.cell(row=row, column=15).number_format = 'DD-MMM-YYYY'
    # severity/status tint
    sev_fill = {'High': 'FBEEED', 'Medium': 'FEF3C7', 'Low': 'E0F2FE', 'Critical': 'F5D0D0'}[sev]
    sev_col = {'High': RED, 'Medium': AMBER, 'Low': '0B5E75', 'Critical': '7F1D1D'}[sev]
    sc = tr.cell(row=row, column=3)
    sc.fill = fill(sev_fill); sc.font = Font(name=FONT, size=9, bold=True, color=sev_col)
    st = tr.cell(row=row, column=13)
    st.fill = fill('FBEEED'); st.font = Font(name=FONT, size=9, bold=True, color=RED)
    # height
    lines = max(est_lines(title, widths['E']), est_lines(where, widths['G']), est_lines(when, widths['H']), est_lines(exp, widths['I']), est_lines(act, widths['J']), est_lines(note, widths['P']))
    tr.row_dimensions[row].height = max(36, min(130, lines * 12.6 + 8))

end_row = start_row + len(rows) - 1

# validations
dv_status = DataValidation(type='list', formula1='"Open,In Progress,Blocked,Fixed,Verified,Won\'t Fix"', allow_blank=False, showErrorMessage=True, errorTitle='Status', error='Choose a status from the list.')
dv_owner = DataValidation(type='list', formula1='"Unassigned,QA Lead,Frontend,Backend,Design"', allow_blank=True, showErrorMessage=False)
dv_sev = DataValidation(type='list', formula1='"Critical,High,Medium,Low"', allow_blank=False, showErrorMessage=True, errorTitle='Severity', error='Choose Critical, High, Medium or Low.')
dv_rep = DataValidation(type='list', formula1='"UI,Functionality"', allow_blank=False, showErrorMessage=True)
for dv, col in ((dv_status, 'M'), (dv_owner, 'N'), (dv_sev, 'C'), (dv_rep, 'B')):
    tr.add_data_validation(dv)
    dv.add(f'{col}{start_row}:{col}{end_row}')

# conditional formatting
def cf(col, mapping, rng):
    for val, (bg, fg) in mapping.items():
        tr.conditional_formatting.add(rng, CellIsRule(operator='equal', formula=[f'"{val}"'], fill=fill(bg), font=Font(name=FONT, size=9, bold=True, color=fg)))
cf('C', {'High': ('FBEEED', RED), 'Medium': ('FEF3C7', AMBER), 'Low': ('E0F2FE', '0B5E75'), 'Critical': ('F5D0D0', '7F1D1D')}, f'C{start_row}:C{end_row}')
cf('M', {'Open': ('FBEEED', RED), 'In Progress': ('FEF3C7', AMBER), 'Blocked': ('EDE9F0', GREY), 'Fixed': ('DCFCE7', '166534'), 'Verified': ('C7F0D8', '14532D'), "Won't Fix": ('E5E7EB', '374151')}, f'M{start_row}:M{end_row}')

tr.freeze_panes = None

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
        need = math.ceil(nh * 0.75 / 15) + 1
        for rr in range(grow, grow + need):
            gal.row_dimensions[rr].height = 15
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

tr.page_setup.orientation = 'landscape'
tr.page_setup.fitToWidth = 1
tr.print_title_rows = '3:3'
tr.page_setup.fitToHeight = 0
tr.sheet_properties.pageSetUpPr.fitToPage = True

# ================= Dashboard =================
for col, w in {'A': 2.5, 'B': 22, 'C': 16, 'D': 16, 'E': 22, 'F': 16, 'G': 16, 'H': 2.5}.items():
    ws.column_dimensions[col].width = w

ws.merge_cells('A1:H1')
c = ws['A1']; c.value = 'HAY PDF  ·  QA CONTROL CENTRE'
c.font = Font(name=FONT, size=20, bold=True, color='FFFFFF'); c.fill = fill(EGG)
c.alignment = Alignment(vertical='center', indent=1)
ws.row_dimensions[1].height = 52

ws.merge_cells('A2:H2')
c = ws['A2']; c.value = 'UI, Mobile, Functionality & Security audit  ·  35 findings  ·  fixes applied & verified locally  ·  03 December 2026  ·  v3.1  ·  HAY PDF QA'
c.font = Font(name=FONT, size=10, color=ORCHID); c.fill = fill(PLUM)
c.alignment = Alignment(vertical='center', indent=1)
ws.row_dimensions[2].height = 24

ws.merge_cells('A3:H3')
c = ws['A3']; c.value = 'Fix pass applied to the source build and verified on 03 Dec 2026 (qa/fix-verify). Deployment to hay-pdf.ai.studio is the remaining step.'
c.font = Font(name=FONT, size=9, italic=True, color=GREY)
c.alignment = Alignment(vertical='center', indent=1)
ws.row_dimensions[3].height = 18

T = "'Issue Tracker'"
rng = lambda col: f"{T}!${col}${start_row}:${col}${end_row}"

def kpi(cell, value, label, accent=ORANGE, fmt=None):
    ws.merge_cells(start_row=cell[0], start_column=cell[1], end_row=cell[0], end_column=cell[1] + 1)
    v = ws.cell(row=cell[0], column=cell[1], value=value)
    v.font = Font(name=FONT, size=22, bold=True, color=EGG)
    v.alignment = Alignment(vertical='center', horizontal='left', indent=1)
    if fmt: v.number_format = fmt
    for col in (cell[1], cell[1] + 1):
        cc = ws.cell(row=cell[0], column=col)
        cc.border = Border(top=Side(style='medium', color=accent), left=Side(style='thin', color=LINE), right=Side(style='thin', color=LINE))
    ws.merge_cells(start_row=cell[0] + 1, start_column=cell[1], end_row=cell[0] + 1, end_column=cell[1] + 1)
    l = ws.cell(row=cell[0] + 1, column=cell[1], value=label)
    l.font = Font(name=FONT, size=8.5, bold=True, color=GREY)
    l.alignment = Alignment(vertical='center', horizontal='left', indent=1)
    for col in (cell[1], cell[1] + 1):
        cc = ws.cell(row=cell[0] + 1, column=col)
        cc.border = Border(bottom=Side(style='thin', color=LINE), left=Side(style='thin', color=LINE), right=Side(style='thin', color=LINE))
        cc.fill = fill('FFFFFF')
    ws.row_dimensions[cell[0]].height = 30
    ws.row_dimensions[cell[0] + 1].height = 18

ws.merge_cells('A5:H5')
c = ws['A5']; c.value = 'AT A GLANCE'; c.font = Font(name=FONT, size=9, bold=True, color=ORANGE)
c.alignment = Alignment(vertical='center', indent=1)

kpi((6, 2), f'=COUNTA({rng("A")})', 'TOTAL ISSUES', ORANGE)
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

# notes
ws.merge_cells('E21:G21')
c = ws['E21']; c.value = 'HOW TO USE'
c.font = Font(name=FONT, size=9, bold=True, color=ORANGE)
c.alignment = Alignment(vertical='center', indent=1)
ws.merge_cells('E22:G27')
c = ws['E22']
c.value = ('1. Open “Issue Tracker” and use the Status dropdown (Open → In Progress → Fixed → Verified).\n'
           '2. Assign an Owner and Target date; add a one-line Next step.\n'
           '3. Click “View” under Proof to open the screenshot for that defect.\n'
           '4. This dashboard recalculates totals, open counts and progress automatically.\n'
           '5. “View” jumps to the Proof Gallery sheet — images are embedded, so the file keeps working on WhatsApp or email.')

c.font = Font(name=FONT, size=9, color=INK)
c.alignment = Alignment(wrap_text=True, vertical='top', indent=1)
c.fill = fill(CREAM)
c.border = border('E5DEE7')
for r in range(22, 28):
    for col in range(5, 8):
        ws.cell(row=r, column=col).border = Border(left=Side(style='thin', color='E5DEE7'), right=Side(style='thin', color='E5DEE7'))
    ws.row_dimensions[r].height = 18

ws.page_setup.orientation = 'landscape'
ws.page_setup.fitToWidth = 1
ws.page_setup.fitToHeight = 1
ws.sheet_properties.pageSetUpPr.fitToPage = True

tr.sheet_view.zoomScale = 90
wb.properties.title = 'HAY PDF — QA Defect Tracker'
wb.properties.creator = 'HAY PDF QA'
wb.properties.subject = 'UI, Mobile, Functionality & Security QA findings'
wb.active = 0

out = os.path.join(ROOT, 'HAY-PDF_QA_Defect_Tracker.xlsx')
tmp_out = out + '.new.xlsx'
wb.save(tmp_out)
try:
    os.replace(tmp_out, out)
    print('saved', out)
except PermissionError:
    alt = os.path.join(ROOT, 'HAY-PDF_QA_Defect_Tracker_v2.xlsx')
    os.replace(tmp_out, alt)
    print('LOCKED; saved as', alt)
print('rows', len(rows), 'links', sum(1 for v in proof_links.values() for x in v if x))
