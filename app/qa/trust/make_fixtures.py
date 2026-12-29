"""
Builds the PDF Trust Check fixture set.

Run:  python qa/trust/make_fixtures.py

Produces, under qa/fixtures/trust/:

  signed-valid.pdf        real PKCS#7 (CMS) detached signature, self-signed cert -> GENUINE
  signed-tampered.pdf     signed file with a byte changed inside the signed range -> MODIFIED
  signed-appended.pdf     signed file with a genuine incremental update after %%EOF -> MODIFIED
  signed-empty-field.pdf  signature field present but never signed -> UNSIGNED + warning
  hidden-text.pdf         invisible text (render mode 3 Tr)            -> UNSIGNED + FAIL check
  zero-opacity.pdf        fully transparent paint (/ca 0, /CA 0)         -> UNSIGNED + WARN check
  js-launch.pdf            embedded JavaScript + Launch action + OpenAction -> FAIL check
  js-only.pdf             embedded JavaScript only                        -> WARN check
  embedded-files.pdf      file attachment                                 -> INFO check
  image-only.pdf          page containing only a JPEG image               -> UNSIGNED
  blank-page.pdf          page with no content stream                     -> INFO check
  incremental-update.pdf  unsigned document saved over itself twice       -> revision-layer check
  encrypted.pdf           password-protected (AES-256)                    -> friendly error

Everything is ASCII so byte offsets can be computed exactly (needed for /ByteRange).
"""

import datetime as dt
import hashlib
import os
import shutil

from cryptography import x509
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import ec, rsa
from cryptography.hazmat.primitives.serialization import Encoding, pkcs7
from cryptography.x509.oid import NameOID

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(ROOT, "qa", "fixtures", "trust")
FIX = os.path.join(ROOT, "qa", "fixtures")

HEX_PAD = 16384          # signature <Contents> hex width (chars)
BR_WIDTH = 12            # zero-padded /ByteRange integer width (chars)


# --------------------------------------------------------------------------- #
# tiny PDF assembler                                                          #
# --------------------------------------------------------------------------- #

def assemble(bodies: dict, root: int = 1, extra_trailer: str = "") -> bytes:
    """bodies: {obj_number: body_text (without the 'N 0 obj' wrapper)}"""
    out = "%PDF-1.7\n%\xe2\xe3\xcf\xd3\n".encode("latin1")
    offsets = {}
    for num in sorted(bodies):
        offsets[num] = len(out)
        out += f"{num} 0 obj\n{bodies[num]}\nendobj\n".encode("latin1")

    xref = len(out)
    max_obj = max(bodies)
    out += f"xref\n0 {max_obj + 1}\n".encode("latin1")
    out += b"0000000000 65535 f \n"
    for num in range(1, max_obj + 1):
        if num in offsets:
            out += f"{offsets[num]:010d} 00000 n \n".encode("latin1")
        else:
            out += b"0000000000 65535 f \n"
    out += (
        f"trailer\n<< /Size {max_obj + 1} /Root {root} 0 R {extra_trailer}>>\n"
        f"startxref\n{xref}\n%%EOF\n"
    ).encode("latin1")
    return out


def append_incremental(base: bytes, bodies: dict, root: int = 1) -> bytes:
    """Append a genuine incremental update layer re-declaring the given objects."""
    prev_xref = int(base.decode("latin1").rsplit("startxref", 1)[1].split("%%EOF")[0].strip())
    out = bytearray(base)
    if not base.endswith(b"\n"):
        out += b"\n"
    offsets = {}
    for num in sorted(bodies):
        offsets[num] = len(out)
        out += f"{num} 0 obj\n{bodies[num]}\nendobj\n".encode("latin1")

    xref = len(out)
    out += b"xref\n"
    # emit contiguous runs so the xref section is valid
    nums = sorted(offsets)
    runs = []
    start = prev = nums[0]
    for n in nums[1:]:
        if n == prev + 1:
            prev = n
        else:
            runs.append((start, prev))
            start = prev = n
    runs.append((start, prev))
    for a, b in runs:
        out += f"{a} {b - a + 1}\n".encode("latin1")
        for n in range(a, b + 1):
            out += f"{offsets[n]:010d} 00000 n \n".encode("latin1")
    prev_size = int(
        base.decode("latin1").rsplit("/Size", 1)[1].split(">>")[0].strip().split()[0]
    )
    out += (
        f"trailer\n<< /Size {max(prev_size, max(bodies) + 1)} /Root {root} 0 R /Prev {prev_xref} >>\n"
        f"startxref\n{xref}\n%%EOF\n"
    ).encode("latin1")
    return bytes(out)


# --------------------------------------------------------------------------- #
# identity: self-signed certificate                                           #
# --------------------------------------------------------------------------- #

def make_identity():
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([
        x509.NameAttribute(NameOID.COUNTRY_NAME, "PK"),
        x509.NameAttribute(NameOID.ORGANIZATION_NAME, "HAY PDF QA Lab"),
        x509.NameAttribute(NameOID.COMMON_NAME, "HAY QA Signer"),
    ])
    now = dt.datetime(2024, 1, 1, 0, 0, 0, tzinfo=dt.timezone.utc)
    cert = (
        x509.CertificateBuilder()
        .subject_name(name)
        .issuer_name(name)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now)
        .not_valid_after(dt.datetime(2035, 1, 1, 0, 0, 0, tzinfo=dt.timezone.utc))
        .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
        .add_extension(
            x509.KeyUsage(
                digital_signature=True, content_commitment=False,
                key_encipherment=False, data_encipherment=False,
                key_agreement=False, key_cert_sign=False, crl_sign=False,
                encipher_only=False, decipher_only=False,
            ),
            critical=True,
        )
        .sign(key, hashes.SHA256())
    )
    return key, cert


def make_ec_identity():
    """ECDSA P-256 signer — exercises the WebCrypto ECDSA path."""
    key = ec.generate_private_key(ec.SECP256R1())
    name = x509.Name([
        x509.NameAttribute(NameOID.COUNTRY_NAME, "PK"),
        x509.NameAttribute(NameOID.ORGANIZATION_NAME, "HAY PDF QA Lab"),
        x509.NameAttribute(NameOID.COMMON_NAME, "HAY QA EC Signer"),
    ])
    now = dt.datetime(2024, 1, 1, 0, 0, 0, tzinfo=dt.timezone.utc)
    cert = (
        x509.CertificateBuilder()
        .subject_name(name)
        .issuer_name(name)
        .public_key(key.public_key())
        .serial_number(x509.random_serial_number())
        .not_valid_before(now)
        .not_valid_after(dt.datetime(2035, 1, 1, 0, 0, 0, tzinfo=dt.timezone.utc))
        .add_extension(x509.BasicConstraints(ca=False, path_length=None), critical=True)
        .sign(key, hashes.SHA256())
    )
    return key, cert


# --------------------------------------------------------------------------- #
# signed fixtures                                                              #
# --------------------------------------------------------------------------- #

PAGE_CONTENT = (
    "BT /F1 20 Tf 60 760 Td (Service contract value: USD 5000) Tj ET\n"
    "BT /F1 13 Tf 60 720 Td (Parties agree to the terms listed in Appendix A.) Tj ET\n"
    "BT /F1 13 Tf 60 696 Td (Payment is due thirty days after invoice.) Tj ET\n"
)


def base_signed_document(sub_filter: str = "adbe.pkcs7.detached") -> bytes:
    """One-page document carrying an empty signature widget with fixed-size placeholders."""
    hex_ph = "F" * HEX_PAD
    br_ph = " ".join(["0" * BR_WIDTH] * 4)
    bodies = {
        1: "<< /Type /Catalog /Pages 2 0 R /AcroForm << /Fields [6 0 R] /SigFlags 3 >> >>",
        2: "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        3: (
            "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] "
            "/Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R /Annots [6 0 R] >>"
        ),
        4: f"<< /Length {len(PAGE_CONTENT)} >>\nstream\n{PAGE_CONTENT}endstream",
        5: "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>",
        6: (
            "<< /Type /Annot /Subtype /Widget /FT /Sig /T (Signature1) "
            "/Rect [40 40 320 110] /P 3 0 R /F 4 /V 7 0 R >>"
        ),
        7: (
            "<< /Type /Sig /Filter /Adobe.PPKLite /SubFilter /" + sub_filter + " "
            f"/ByteRange [{br_ph}] /Contents <{hex_ph}> "
            "/M (D:20250615103000Z) /Reason (Contract approval) "
            "/Location (Islamabad) /Name (HAY QA Signer) >>"
        ),
    }
    return assemble(bodies)


def append_second_signature_layer(base: bytes, sub_filter: str = "adbe.pkcs7.detached") -> bytes:
    """Add a second signature field as a real incremental update layer."""
    hex_ph = "F" * HEX_PAD
    br_ph = " ".join(["0" * BR_WIDTH] * 4)
    bodies = {
        1: "<< /Type /Catalog /Pages 2 0 R /AcroForm << /Fields [6 0 R 8 0 R] /SigFlags 3 >> >>",
        3: (
            "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] "
            "/Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R /Annots [6 0 R 8 0 R] >>"
        ),
        8: (
            "<< /Type /Annot /Subtype /Widget /FT /Sig /T (Signature2) "
            "/Rect [40 130 320 200] /P 3 0 R /F 4 /V 9 0 R >>"
        ),
        9: (
            "<< /Type /Sig /Filter /Adobe.PPKLite /SubFilter /" + sub_filter + " "
            f"/ByteRange [{br_ph}] /Contents <{hex_ph}> "
            "/M (D:20250616120000Z) /Reason (Countersignature) "
            "/Location (Karachi) /Name (HAY QA Second Signer) >>"
        ),
    }
    return append_incremental(base, bodies)


def sign_document(raw: bytes, key, cert) -> bytes:
    # 1. patch ByteRange placeholders with real values (width preserving)
    br_placeholder = "[" + " ".join(["0" * BR_WIDTH] * 4) + "]"
    assert raw.count(br_placeholder.encode()) == 1
    marker = ("<" + "F" * HEX_PAD + ">").encode()
    idx = raw.index(marker)
    g1, g2 = idx, idx + len(marker)
    # ByteRange = [offset1 len1 offset2 len2]: everything except <Contents>
    real_br = f"[{0:0{BR_WIDTH}d} {g1:0{BR_WIDTH}d} {g2:0{BR_WIDTH}d} {len(raw) - g2:0{BR_WIDTH}d}]"
    assert len(real_br) == len(br_placeholder)
    raw = raw.replace(br_placeholder.encode(), real_br.encode(), 1)

    # 2. digest over the signed byte ranges
    idx = raw.index(marker)
    g1, g2 = idx, idx + len(marker)
    signed_bytes = raw[:g1] + raw[g2:]
    digest = hashlib.sha256(signed_bytes).digest()

    # 3. real detached CMS / PKCS#7 signature over those bytes
    # Binary is essential: without it the backend applies MIME CRLF
    # canonicalisation and the messageDigest would not equal sha256(bytes).
    blob = pkcs7.PKCS7SignatureBuilder(
        data=signed_bytes,
        signers=[(cert, key, hashes.SHA256(), None)],
    ).sign(Encoding.DER, [pkcs7.PKCS7Options.DetachedSignature, pkcs7.PKCS7Options.Binary])

    # self-check: the embedded messageDigest must equal sha256(signed_bytes)
    needle = bytes.fromhex("06092a864886f70d010904")
    at = blob.find(needle)
    attr_digest = blob[at + len(needle) + 4: at + len(needle) + 4 + 32]
    if attr_digest != hashlib.sha256(signed_bytes).digest():
        raise RuntimeError("PKCS#7 messageDigest does not equal sha256(signed bytes)")
    hexval = blob.hex().upper()
    if len(hexval) > HEX_PAD:
        raise RuntimeError(f"signature too large for placeholder: {len(hexval)} > {HEX_PAD}")
    hexval = hexval + "0" * (HEX_PAD - len(hexval))
    assert raw.count(marker) == 1
    return raw.replace(marker, ("<" + hexval + ">").encode(), 1)


def plain_document(text_lines) -> bytes:
    content = "".join(
        f"BT /F1 14 Tf 60 {780 - i * 26} Td ({line}) Tj ET\n" for i, line in enumerate(text_lines)
    )
    return assemble({
        1: "<< /Type /Catalog /Pages 2 0 R >>",
        2: "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        3: "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
        4: f"<< /Length {len(content)} >>\nstream\n{content}endstream",
        5: "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    })


def write(path: str, data: bytes):
    with open(path, "wb") as fh:
        fh.write(data)
    print(f"  wrote {os.path.basename(path):26s} {len(data):>9,d} bytes")


# --------------------------------------------------------------------------- #
# main                                                                         #
# --------------------------------------------------------------------------- #

def main():
    os.makedirs(OUT, exist_ok=True)
    print("Building PDF Trust Check fixtures ->", OUT)

    key, cert = make_identity()
    signed = sign_document(base_signed_document(), key, cert)
    write(os.path.join(OUT, "signed-valid.pdf"), signed)

    # ECDSA P-256 signature (different algorithm path in WebCrypto)
    ec_key, ec_cert = make_ec_identity()
    signed_ec = sign_document(base_signed_document(), ec_key, ec_cert)
    write(os.path.join(OUT, "signed-ecdsa.pdf"), signed_ec)

    # PAdES / CAdES detached subfilter (same CMS, different declared profile)
    signed_pades = sign_document(base_signed_document("ETSI.CAdES.detached"), key, cert)
    write(os.path.join(OUT, "signed-pades.pdf"), signed_pades)

    # two genuine signatures: second signer countersigns over an incremental update
    key2, cert2 = make_identity()
    multi = sign_document(append_second_signature_layer(signed), key2, cert2)
    write(os.path.join(OUT, "signed-multisig.pdf"), multi)

    # tamper: same-length edit inside the signed region (digest must break)
    tampered = signed.replace(b"USD 5000", b"USD 9000", 1)
    assert tampered != signed and len(tampered) == len(signed)
    write(os.path.join(OUT, "signed-tampered.pdf"), tampered)

    # genuine incremental update after signing (coverage must break)
    appended = append_incremental(signed, {
        3: (
            "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] "
            "/Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R /Annots [6 0 R 21 0 R] >>"
        ),
        21: "<< /Type /Annot /Subtype /Text /Rect [100 640 122 662] /Contents (Edited after signing) /F 4 >>",
    })
    write(os.path.join(OUT, "signed-appended.pdf"), appended)

    # signature field declared but never signed
    empty_field = assemble({
        1: "<< /Type /Catalog /Pages 2 0 R /AcroForm << /Fields [6 0 R] /SigFlags 3 >> >>",
        2: "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        3: "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R /Annots [6 0 R] >>",
        4: f"<< /Length {len(PAGE_CONTENT)} >>\nstream\n{PAGE_CONTENT}endstream",
        5: "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        6: "<< /Type /Annot /Subtype /Widget /FT /Sig /T (Signature1) /Rect [40 40 320 110] /P 3 0 R /F 4 >>",
    })
    write(os.path.join(OUT, "signed-empty-field.pdf"), empty_field)

    # invisible text (render mode 3)
    hidden = (
        "BT /F1 20 Tf 60 760 Td (Visible headline on the page) Tj ET\n"
        "BT /F1 20 Tf 3 Tr 60 700 Td (HIDDEN - cheap loans no credit check) Tj ET\n"
        "BT /F1 20 Tf 0 Tr 60 660 Td (Visible again) Tj ET\n"
    )
    write(os.path.join(OUT, "hidden-text.pdf"), assemble({
        1: "<< /Type /Catalog /Pages 2 0 R >>",
        2: "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        3: "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> /ExtGState << /GS1 6 0 R >> >> /Contents 4 0 R >>",
        4: f"<< /Length {len(hidden)} >>\nstream\n{hidden}endstream",
        5: "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        6: "<< /Type /ExtGState /ca 0 /CA 0 >>",
    }))

    # zero-opacity graphics state used by the page
    zero = (
        "q /GS1 gs BT /F1 14 Tf 60 700 Td (This line is painted at zero opacity) Tj ET Q\n"
        "BT /F1 14 Tf 60 760 Td (Visible line) Tj ET\n"
    )
    write(os.path.join(OUT, "zero-opacity.pdf"), assemble({
        1: "<< /Type /Catalog /Pages 2 0 R >>",
        2: "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        3: "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> /ExtGState << /GS0 6 0 R >> >> /Contents 4 0 R >>",
        4: f"<< /Length {len(zero)} >>\nstream\n{zero}endstream",
        5: "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        6: "<< /Type /ExtGState /ca 0 /CA 0 >>",
    }))

    # JavaScript + Launch action + OpenAction
    write(os.path.join(OUT, "js-launch.pdf"), assemble({
        1: "<< /Type /Catalog /Pages 2 0 R /OpenAction 6 0 R /Names 7 0 R >>",
        2: "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        3: "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
        4: f"<< /Length {len(PAGE_CONTENT)} >>\nstream\n{PAGE_CONTENT}endstream",
        5: "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        6: "<< /S /Launch /F (payload.exe) /Win (WinAnsi) >>",
        7: "<< /JavaScript << /Names [(boot.js) 8 0 R] >> >>",
        8: "<< /S /JavaScript /JS (app.alert\\(\"script executed\"\\);) >>",
    }))

    # JavaScript only (no Launch)
    write(os.path.join(OUT, "js-only.pdf"), assemble({
        1: "<< /Type /Catalog /Pages 2 0 R /Names 7 0 R >>",
        2: "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        3: "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
        4: f"<< /Length {len(PAGE_CONTENT)} >>\nstream\n{PAGE_CONTENT}endstream",
        5: "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        7: "<< /JavaScript << /Names [(hello.js) 8 0 R] >> >>",
        8: "<< /S /JavaScript /JS (var t = 1;) >>",
    }))

    # embedded file attachment
    note = "Congratulations, you found the attached note."
    write(os.path.join(OUT, "embedded-files.pdf"), assemble({
        1: "<< /Type /Catalog /Pages 2 0 R /Names 7 0 R >>",
        2: "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        3: "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>",
        4: f"<< /Length {len(PAGE_CONTENT)} >>\nstream\n{PAGE_CONTENT}endstream",
        5: "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        7: "<< /EmbeddedFiles << /Names [(note.txt) 8 0 R] >> >>",
        8: (
            "<< /Type /Filespec /F (note.txt) /EF << /F 9 0 R >> >>"
        ),
        9: f"<< /Type /EmbeddedFile /Subtype /text#2Fplain /Length {len(note)} >>\nstream\n{note}\nendstream",
    }))

    # blank page (no content stream at all)
    write(os.path.join(OUT, "blank-page.pdf"), assemble({
        1: "<< /Type /Catalog /Pages 2 0 R >>",
        2: "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        3: "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << >> >>",
    }))

    # unsigned document that was saved over itself (two revision layers)
    base = plain_document([
        "Quarterly report - original revision.",
        "This layer was written first.",
    ])
    updated_content = (
        "BT /F1 14 Tf 60 780 Td (Quarterly report - REVISED revision.) Tj ET\n"
        "BT /F1 14 Tf 60 754 Td (This layer was written second.) Tj ET\n"
    )
    updated = append_incremental(base, {
        4: f"<< /Length {len(updated_content)} >>\nstream\n{updated_content}endstream",
    })
    write(os.path.join(OUT, "incremental-update.pdf"), updated)

    # password-protected PDF built with pypdf (real AES encryption)
    try:
        import pypdf
        from pypdf import PdfWriter, PdfReader
        w = PdfWriter()
        w.add_blank_page(width=595, height=842)
        buf = os.path.join(OUT, "_tmp_plain.pdf")
        w.write(buf)
        r = PdfReader(buf)
        w2 = PdfWriter()
        w2.append(r)
        w2.encrypt("hay2026", algorithm="AES-256")
        enc_path = os.path.join(OUT, "encrypted.pdf")
        w2.write(enc_path)
        os.remove(buf)
        print(f"  wrote {'encrypted.pdf':26s} {os.path.getsize(enc_path):>9,d} bytes")
    except Exception as exc:  # pragma: no cover
        print("  !! encrypted fixture failed:", exc)

    # image-only page (real JPEG painted on the page) via PyMuPDF
    try:
        import pymupdf
        jpg = os.path.join(FIX, "tiny.jpg")
        doc = pymupdf.open()
        page = doc.new_page(width=595, height=842)
        rect = pymupdf.Rect(60, 400, 535, 700)
        if os.path.exists(jpg):
            page.insert_image(rect, filename=jpg)
        else:
            page.draw_rect(rect, color=(1, 0, 0), fill=(1, 0.4, 0))
        page.insert_text((60, 760), "Image-only sample page for Trust Check QA.", fontsize=14)
        doc.save(os.path.join(OUT, "image-only.pdf"))
        doc.close()
        print(f"  wrote {'image-only.pdf':26s} {os.path.getsize(os.path.join(OUT, 'image-only.pdf')):>9,d} bytes")
    except Exception as exc:  # pragma: no cover
        print("  !! image fixture failed:", exc)

    # a real-world style text document produced by MuPDF (different producer)
    try:
        import pymupdf
        doc = pymupdf.open()
        for n, title in enumerate(["Section one", "Section two", "Section three"], start=1):
            page = doc.new_page(width=595, height=842)
            page.insert_text((60, 90), f"Chapter {n}: {title}", fontsize=20)
            page.insert_text((60, 130), "Produced by MuPDF to exercise another PDF writer.", fontsize=12)
            for i in range(30):
                page.insert_text((60, 170 + i * 16), f"Line {i + 1} of ordinary body text for scanning.", fontsize=11)
        doc.set_metadata({
            "title": "Trust Check Multi Page Sample",
            "author": "HAY PDF QA",
            "subject": "Signature and forensics verification sample",
            "producer": "MuPDF",
            "creator": "HAY PDF QA script",
        })
        doc.save(os.path.join(OUT, "mupdf-3page.pdf"))
        doc.close()
        print(f"  wrote {'mupdf-3page.pdf':26s} {os.path.getsize(os.path.join(OUT, 'mupdf-3page.pdf')):>9,d} bytes")
    except Exception as exc:  # pragma: no cover
        print("  !! mupdf fixture failed:", exc)

    print("Done.")


if __name__ == "__main__":
    main()
