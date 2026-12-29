from pathlib import Path
from html import escape
from PIL import Image
from reportlab.lib.pagesizes import A4
from reportlab.lib.colors import HexColor, white
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen.canvas import Canvas
from reportlab.platypus import Paragraph
import pymupdf

scratch = Path('tmp/pdfs/razorpay-guide')
out = Path('output/pdf/DociPDF_Razorpay_Test_Setup.pdf')
out.parent.mkdir(parents=True, exist_ok=True)

fonts = Path('C:/Windows/Fonts')
for name, file in [('Segoe','segoeui.ttf'),('SegoeBold','segoeuib.ttf'),('Mono','consola.ttf')]:
    pdfmetrics.registerFont(TTFont(name, str(fonts / file)))
pdfmetrics.registerFontFamily('Segoe', normal='Segoe', bold='SegoeBold', italic='Segoe', boldItalic='SegoeBold')

W, H = A4
M = 44
CW = W - 2 * M
ink = '#26162b'
plum = '#400847'
muted = '#59475d'
orange = '#a8320a'
line = '#ebdfeb'
pink = '#f7edf6'
peach = '#fef0e7'
light = '#fcf9fc'
c = Canvas(str(out), pagesize=A4, pageCompression=1)
c.setTitle('DociPDF | Razorpay test setup')
c.setAuthor('DociPDF')
c.setSubject('Client setup guide for Razorpay test mode, Hostinger and the Firebase service account')

raz_mode = 'https://razorpay.com/docs/payments/dashboard/test-live-modes'
raz_keys = 'https://razorpay.com/docs/payments/dashboard/account-settings/api-keys'
raz_hooks = 'https://razorpay.com/docs/webhooks/setup-edit-payments'
host_doc = 'https://www.hostinger.com/support/how-to-edit-or-add-environment-variables-after-deployment/'
host_fresh = 'https://www.hostinger.com/support/how-to-add-environment-variables-during-node-js-application-deployment/'
firebase_doc = 'https://firebase.google.com/docs/admin/setup'
iam_doc = 'https://docs.cloud.google.com/iam/docs/keys-create-delete'
firebase_image_doc = 'https://learn.microsoft.com/en-us/azure/communication-services/tutorials/call-chat-register-android-push-fcm-v1'
auth_doc = 'https://docs.cloud.google.com/iam/docs/roles-permissions/firebaseauth'
firestore_doc = 'https://docs.cloud.google.com/iam/docs/roles-permissions/firestore'

def box(x, top, width, height, fill, border=None, radius=10):
    c.setFillColor(HexColor(fill))
    c.setStrokeColor(HexColor(border or fill))
    c.roundRect(x,H-top-height,width,height,radius,stroke=bool(border),fill=1)

def text_at(txt,x,top,size=11,font='Segoe',color=ink):
    c.setFont(font,size)
    c.setFillColor(HexColor(color))
    c.drawString(x,H-top-size,txt)

def para(txt,x,top,width,size=10.6,leading=15.2,color=ink,font='Segoe'):
    st=ParagraphStyle('copy',fontName=font,fontSize=size,leading=leading,textColor=HexColor(color),splitLongWords=True)
    p=Paragraph(txt,st)
    _,h=p.wrap(width,950)
    p.drawOn(c,x,H-top-h)
    return top+h

def line_at(top,x1=M,x2=W-M,color=line):
    c.setStrokeColor(HexColor(color))
    c.setLineWidth(.75)
    c.line(x1,H-top,x2,H-top)

def heading(page,title,summary):
    c.setFillColor(HexColor('#F1D7EE'))
    c.rect(0,H-8,W,8,stroke=0,fill=1)
    text_at('Doci',M,33,17,'SegoeBold',plum)
    brand_w=pdfmetrics.stringWidth('Doci','SegoeBold',17)
    text_at('PDF',M+brand_w,33,17,'SegoeBold',orange)
    label='TEST MODE ONLY'
    lw=pdfmetrics.stringWidth(label,'SegoeBold',8.8)
    box(W-M-lw-22,34,lw+22,23,peach)
    text_at(label,W-M-lw-11,39,8.8,'SegoeBold',orange)
    line_at(72)
    text_at(title,M,88,27,'SegoeBold',plum)
    return para(summary,M,130,CW,11.1,15.7,muted)+15

def step(n,title,body,y,x=M,width=CW):
    box(x,y+1,23,23,plum,radius=7)
    text_at(str(n),x+8,y+4,10,'SegoeBold','#ffffff')
    text_at(title,x+34,y,13,'SegoeBold',plum)
    return para(body,x+34,y+23,width-34)+13

def note(title,body,y,fill=pink,border=line):
    st=ParagraphStyle('measure',fontName='Segoe',fontSize=10.25,leading=14.6)
    p=Paragraph(body,st)
    _,height=p.wrap(CW-28,950)
    box(M,y,CW,height+44,fill,border)
    text_at(title,M+14,y+10,11.3,'SegoeBold',plum)
    para(body,M+14,y+29,CW-28,10.25,14.6)
    return y+height+54

def figure(file,crop,x,top,w,h,caption,url,mask=None):
    img=Image.open(scratch/file).convert('RGB').crop(crop)
    iw,ih=img.size
    scale=min((w-12)/iw,(h-11)/ih)
    sw,sh=iw*scale,ih*scale
    dx,dy=x+(w-sw)/2,top+(h-sh)/2
    box(x,top,w,h,'#ffffff',line,8)
    c.drawImage(ImageReader(img),dx,H-dy-sh,sw,sh)
    if mask:
        left,upper,right,lower=mask
        c.setFillColor(HexColor('#e9e4ee'))
        c.rect(dx+left*scale,H-dy-lower*scale,(right-left)*scale,(lower-upper)*scale,stroke=0,fill=1)
        text_at('Use the staging URL from Hamza',dx+left*scale+4,dy+upper*scale+2,7.8,'SegoeBold',plum)
    para(f'<link href="{url}" color="{plum}">{escape(caption)}</link>',x+1,top+h+5,w-2,8.3,11.4,muted)
    return top+h+24

def footer(n,sources):
    line_at(789)
    link_text=' &nbsp;&nbsp;·&nbsp;&nbsp; '.join(f'<link href="{url}" color="{muted}">{escape(label)}</link>' for label,url in sources)
    para(link_text,M,798,CW-37,8,10.5,muted)
    c.setFont('SegoeBold',8.6)
    c.setFillColor(HexColor(plum))
    c.drawRightString(W-M,H-808,f'{n} / 2')
    c.showPage()

# Page 1
y=heading(1,'Razorpay test setup','DociPDF client checklist for Shreya')
y=note('Prepare credentials in staging only','The current build uses Stripe. Hamza will connect Razorpay before testing.',y,peach,'#f3d9cd')
y=step(1,'Generate the test keys','In <link href="https://dashboard.razorpay.com/" color="#400847"><b>Razorpay Dashboard</b></link>, switch on <b>Test Mode</b>. Open <b>Account &amp; Settings → API Keys → Generate Key</b>. Use the existing test pair if you already have it saved.',y)
half=(CW-14)/2
figure('rz-mode.png',(0,669,264,788),M,y,half,93,'Razorpay · Test Mode',raz_mode)
figure('host.png',(935,659,1326,768),M+half+14,y,half,93,'Hostinger · Apply changes',host_doc)
y+=119
y=step(2,'Save the keys in Hostinger','In <link href="https://hpanel.hostinger.com/" color="#400847"><b>hPanel</b></link>, open <b>Websites → staging site → Dashboard → Environment variables → Add environment variable</b>. Enter the rows below and select <b>Apply changes</b>. During first deployment, use <b>Review build settings → Environment variables → Edit</b>.',y)
rows=[
 ('RAZORPAY_KEY_ID','Test Key ID starting with <font name="Mono">rzp_test_</font>.'),
 ('RAZORPAY_KEY_SECRET','Matching test Key Secret.'),
 ('GOOGLE_SERVICE_ACCOUNT_JSON','Full Firebase JSON. Ask your Google Cloud admin to add it using page 2.'),
]
namew=219
box(M,y,CW,28,pink,line,7)
text_at('Name',M+12,y+6,9.7,'SegoeBold',plum)
text_at('Value',M+namew,y+6,9.7,'SegoeBold',plum)
y+=31
for i,(key,value) in enumerate(rows):
    ht=39
    box(M,y,CW,ht,light if i%2==0 else '#ffffff',line,6)
    text_at(key,M+12,y+10,9.25,'Mono',plum)
    para(value,M+namew,y+9,CW-namew-12,9.5,12.5)
    y+=ht+3
y+=10
y=note('Confirm when saved','Reply with the setup status only. Enter secrets in Hostinger and keep live keys out of staging.',y)
assert y<782,y
footer(1,[('Razorpay Test Mode',raz_mode),('API keys',raz_keys),('Hostinger settings',host_doc),('First deployment',host_fresh)])

# Page 2
y=heading(2,'Firebase and the webhook','The Firebase admin access and rules are already verified.')
y=step(3,'Ask your Google Cloud admin to add the Firebase credential','Open <b>Google Cloud → IAM &amp; Admin → Service Accounts → approved account → Keys → Add key → Create new key → JSON</b>. For the approved Firebase Admin SDK account, use <b>Firebase → Project settings → Service accounts → Generate new private key</b>.',y)
top=y
figure('firebase.png',(0,0,780,107),M,top,half,58,'Firebase · Service accounts tab',firebase_image_doc)
figure('firebase.png',(353,642,596,725),M+half+14,top,half,58,'Firebase · Generate new private key',firebase_image_doc)
y=top+81
y=para('Paste the complete JSON into <font name="Mono">GOOGLE_SERVICE_ACCOUNT_JSON</font> on staging. Its project ID must match the Firebase project used by the app.',M,y,CW,10.3,14.8)+12
y=note('If access is blocked','Ask an admin with <b>Service Account Key Admin</b> on that account to handle it. If an organisation policy blocks key creation, leave it in place and send Hamza the error text only.',y)
y=step(4,'Add the webhook after Hamza sends the staging URL','In Razorpay <b>Test Mode</b>, open <b>Account &amp; Settings → Webhooks → Add New Webhook</b>. Enter Hamza’s HTTPS URL, a separate signing secret and the confirmed event (<font name="Mono">order.paid</font> planned). Save the same signing secret in Hostinger under the variable name Hamza confirms.',y)
y=figure('rz-hook.png',(0,4,893,231),M,y,292,72,'Razorpay · Webhook URL and signing secret',raz_hooks,mask=(258,87,851,123))
y=note('Live payments stay off','Hamza will verify that one paid test order grants the right balance once. Live activation needs your approval.',y,peach,'#f3d9cd')
assert y<782,y
footer(2,[('Firebase Admin SDK',firebase_doc),('Google Cloud key permissions',iam_doc),('Razorpay webhooks',raz_hooks)])
c.save()

doc=pymupdf.open(out)
assert len(doc)==2
expected=['RAZORPAY_KEY_SECRET','GOOGLE_SERVICE_ACCOUNT_JSON']
for i,page in enumerate(doc):
    value=page.get_text()
    assert expected[i] in value, (i,value)
    assert page.get_links(), i
    for block in page.get_text('blocks'):
        x0,y0,x1,y1=block[:4]
        assert 26 <= x0 < x1 <= W-25 and 20 <= y0 < y1 <= H-19, (i,block)
    page.get_pixmap(matrix=pymupdf.Matrix(1.25,1.25),alpha=False).save(scratch/f'page-{i+1}.png')
print(str(out.resolve())+' | 2 pages rendered')
