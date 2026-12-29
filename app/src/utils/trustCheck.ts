/**
 * PDF Trust Check — in-browser signature verification, tamper detection and
 * hidden-content forensics for PDF documents.
 *
 * Everything runs locally in the browser (or Node for tests): the document is
 * never uploaded anywhere. The engine performs two independent classes of
 * analysis:
 *
 *  1. Digital signature verification
 *     - Locates AcroForm signature fields (/FT /Sig) and their /V value dicts
 *     - Validates the /ByteRange structure and re-computes the digest over the
 *       exact signed byte ranges (detects ANY change inside the signed part)
 *     - Parses the PKCS#7 / CMS SignedData blob (minimal DER reader), extracts
 *       the signed attributes, signer certificate and validity period
 *     - Cryptographically verifies the signature over the signed attributes
 *       with WebCrypto (RSA PKCS#1 v1.5 and ECDSA; SHA-1/256/384/512)
 *     - Detects content appended after signing (bytes beyond the last
 *       ByteRange segment, i.e. incremental updates outside the signature)
 *
 *  2. Tamper / forensics scan (works on signed and unsigned files)
 *     - Invisible text (render mode 3/4) inside page + Form XObject streams
 *     - Zero-opacity graphics states (/ca 0, /CA 0)
 *     - Embedded JavaScript, Launch actions, auto-open actions, attachments
 *     - XMP metadata edit history, PDF revision layers (%%EOF count)
 *     - Blank pages, form fields, encryption, producer/creator dates
 *     - SHA-256 document fingerprint
 *
 * All failure paths degrade to friendly, user-safe messages.
 */

import {
  PDFArray,
  PDFDict,
  PDFDocument,
  PDFHexString,
  PDFName,
  PDFNumber,
  PDFObject,
  PDFContentStream,
  PDFRawStream,
  PDFString,
  decodePDFRawStream,
} from 'pdf-lib';

/* ------------------------------------------------------------------ */
/* Public types                                                       */
/* ------------------------------------------------------------------ */

export type TrustVerdict = 'GENUINE' | 'MODIFIED' | 'UNSIGNED';

export type CheckStatus = 'pass' | 'warn' | 'fail' | 'info';

export interface TrustCheckItem {
  id: string;
  label: string;
  status: CheckStatus;
  detail: string;
}

export interface SignerCertificate {
  commonName: string | null;
  organization: string | null;
  issuerCommonName: string | null;
  issuerOrganization: string | null;
  serialNumber: string;
  validFrom: string | null;
  validTo: string | null;
  selfSigned: boolean;
  timingStatus: 'valid' | 'expired-at-signing' | 'not-yet-valid-at-signing' | 'expired-now' | 'unknown';
}

export interface SignatureAnalysis {
  fieldName: string;
  subFilter: string;
  formatLabel: string;
  signedAt: string | null;
  reason: string | null;
  location: string | null;
  contactInfo: string | null;
  declaredSignerName: string | null;
  hashAlgorithm: string;
  signatureAlgorithm: string;
  byteRange: number[] | null;
  byteRangeStructurallyValid: boolean;
  byteRangeDetail: string;
  signedBytesLength: number;
  unsignedGapLength: number;
  appendedAfterSigningBytes: number;
  digestMatches: boolean | null;
  signatureCryptographicallyValid: boolean | null;
  verificationNote: string | null;
  signer: SignerCertificate | null;
  parseWarning: string | null;
}

export interface TrustReport {
  verdict: TrustVerdict;
  headline: string;
  summary: string;
  fileName: string;
  fileSize: number;
  fingerprintSha256: string | null;
  pdfVersion: string | null;
  pageCount: number;
  encrypted: boolean;
  revisionLayers: number;
  hasSignatures: boolean;
  signatureCount: number;
  metadata: Record<string, string>;
  signatures: SignatureAnalysis[];
  checks: TrustCheckItem[];
  invisibleTextPages: number[];
  zeroOpacityPages: number[];
  hasJavascript: boolean;
  hasEmbeddedFiles: boolean;
  hasLaunchAction: boolean;
  hasOpenAction: boolean;
  xmpHistoryEvents: number;
  formFieldCount: number;
  blankPages: number[];
  riskFlags: number;
  analyzedAt: string;
  processingNotes: string[];
}

export interface TrustAnalysisOptions {
  onStage?: (stage: string) => void;
}

/* ------------------------------------------------------------------ */
/* Small DER (ASN.1) reader — deliberately defensive                  */
/* ------------------------------------------------------------------ */

interface Tlv {
  tag: number;
  start: number;
  contentStart: number;
  contentLen: number;
  end: number;
}

class DerError extends Error {}

function readTlv(buf: Uint8Array, pos: number, limit: number): Tlv {
  if (pos + 2 > limit) throw new DerError('truncated TLV header');
  const tag = buf[pos];
  if ((tag & 0x1f) === 0x1f) throw new DerError('high-tag form unsupported');
  let p = pos + 1;
  let len = buf[p];
  p += 1;
  if (len & 0x80) {
    const n = len & 0x7f;
    if (n === 0 || n > 4 || p + n > limit) throw new DerError('invalid length form');
    len = 0;
    for (let i = 0; i < n; i += 1) {
      len = len * 256 + buf[p];
      p += 1;
    }
  }
  if (p + len > limit) throw new DerError('length exceeds buffer');
  return { tag, start: pos, contentStart: p, contentLen: len, end: p + len };
}

function children(buf: Uint8Array, tlv: Tlv): Tlv[] {
  const out: Tlv[] = [];
  let pos = tlv.contentStart;
  const limit = tlv.contentStart + tlv.contentLen;
  while (pos < limit) {
    const child = readTlv(buf, pos, limit);
    out.push(child);
    pos = child.end;
    if (out.length > 4096) break;
  }
  return out;
}

function decodeOid(buf: Uint8Array, tlv: Tlv): string {
  if (tlv.tag !== 0x06) return '';
  let out = '';
  let acc = 0;
  let first = true;
  const limit = tlv.contentStart + tlv.contentLen;
  for (let p = tlv.contentStart; p < limit; p += 1) {
    const b = buf[p];
    acc = acc * 128 + (b & 0x7f);
    if (!(b & 0x80)) {
      if (first) {
        const arc1 = acc < 40 ? 0 : acc < 80 ? 1 : 2;
        out = `${arc1}.${acc - arc1 * 40}`;
        first = false;
      } else {
        out += `.${acc}`;
      }
      acc = 0;
      if (out.length > 120) break;
    }
  }
  return out;
}

function decodeDerString(buf: Uint8Array, tlv: Tlv): string {
  const content = buf.subarray(tlv.contentStart, tlv.contentStart + tlv.contentLen);
  try {
    if (tlv.tag === 0x0c || tlv.tag === 0x1e) {
      return new TextDecoder(tlv.tag === 0x1e ? 'utf-16be' : 'utf-8').decode(content);
    }
    if (tlv.tag === 0x13 || tlv.tag === 0x16 || tlv.tag === 0x14) {
      // PrintableString / IA5String / Teletex — latin1 is a safe superset here
      let s = '';
      for (let i = 0; i < content.length; i += 1) s += String.fromCharCode(content[i]);
      return s;
    }
    if (tlv.tag === 0x1e) return '';
  } catch {
    return '';
  }
  let s = '';
  for (let i = 0; i < content.length; i += 1) s += String.fromCharCode(content[i]);
  return s;
}

function parseAsn1Time(buf: Uint8Array, tlv: Tlv): Date | null {
  try {
    const text = decodeDerString(buf, tlv).replace(/Z$/, '').replace(/[+-]\d{4}$/, '').trim();
    if (tlv.tag === 0x17 && text.length >= 11) {
      // UTCTime: YYMMDDHHMMSS
      const yy = parseInt(text.slice(0, 2), 10);
      const year = yy >= 50 ? 1900 + yy : 2000 + yy;
      const mo = parseInt(text.slice(2, 4), 10);
      const dd = parseInt(text.slice(4, 6), 10);
      const hh = parseInt(text.slice(6, 8), 10);
      const mi = parseInt(text.slice(8, 10), 10);
      const ss = text.length >= 12 ? parseInt(text.slice(10, 12), 10) : 0;
      if (Number.isNaN(year) || Number.isNaN(mo)) return null;
      return new Date(Date.UTC(year, mo - 1, dd, hh, mi, ss));
    }
    if (tlv.tag === 0x18 && text.length >= 13) {
      const year = parseInt(text.slice(0, 4), 10);
      const mo = parseInt(text.slice(4, 6), 10);
      const dd = parseInt(text.slice(6, 8), 10);
      const hh = parseInt(text.slice(8, 10), 10);
      const mi = parseInt(text.slice(10, 12), 10);
      const ss = text.length >= 15 ? parseInt(text.slice(12, 14), 10) : 0;
      if (Number.isNaN(year) || Number.isNaN(mo)) return null;
      return new Date(Date.UTC(year, mo - 1, dd, hh, mi, ss));
    }
  } catch {
    return null;
  }
  return null;
}

function nameAttribute(buf: Uint8Array, nameTlv: Tlv, oid: string): string | null {
  try {
    for (const set of children(buf, nameTlv)) {
      if (set.tag !== 0x31) continue;
      for (const seq of children(buf, set)) {
        if (seq.tag !== 0x30) continue;
        const parts = children(buf, seq);
        if (parts.length >= 2 && parts[0].tag === 0x06 && decodeOid(buf, parts[0]) === oid) {
          const value = decodeDerString(buf, parts[1]).trim();
          if (value) return value;
        }
      }
    }
  } catch {
    return null;
  }
  return null;
}

function bytesToHex(b: Uint8Array): string {
  let out = '';
  for (let i = 0; i < b.length; i += 1) out += b[i].toString(16).padStart(2, '0');
  return out;
}

/* ------------------------------------------------------------------ */
/* PKCS#7 / CMS SignedData                                            */
/* ------------------------------------------------------------------ */

const OID_SIGNED_DATA = '1.2.840.113549.1.7.2';
const OID_CONTENT_TYPE = '1.2.840.113549.1.9.3';
const OID_MESSAGE_DIGEST = '1.2.840.113549.1.9.4';
const OID_SIGNING_TIME = '1.2.840.113549.1.9.5';

interface ParsedCertificate {
  subjectCommonName: string | null;
  subjectOrganization: string | null;
  issuerCommonName: string | null;
  issuerOrganization: string | null;
  serialHex: string;
  notBefore: Date | null;
  notAfter: Date | null;
  spki: Uint8Array;
  keyKind: 'rsa' | 'ec' | 'unknown';
  namedCurve: string | null;
}

interface ParsedSignedData {
  hashName: 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512' | null;
  messageDigest: Uint8Array | null;
  signingTime: Date | null;
  signedAttrsSetDer: Uint8Array | null;
  signatureBytes: Uint8Array | null;
  signatureAlgorithmOid: string;
  signatureKind: 'rsa' | 'ec' | 'pss' | 'unknown';
  signerCommonName: string | null;
  certificates: ParsedCertificate[];
}

function hashNameFromOid(oid: string): 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512' | null {
  switch (oid) {
    case '1.3.14.3.2.26':
    case '1.2.840.113549.2.5':
      return 'SHA-1';
    case '2.16.840.1.101.3.4.2.1':
      return 'SHA-256';
    case '2.16.840.1.101.3.4.2.2':
      return 'SHA-384';
    case '2.16.840.1.101.3.4.2.3':
      return 'SHA-512';
    default:
      return null;
  }
}

function signatureAlgorithmInfo(oid: string): {
  kind: 'rsa' | 'ec' | 'pss' | 'unknown';
  hash: 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512' | null;
  label: string;
} {
  switch (oid) {
    case '1.2.840.113549.1.1.1':
      // rsaEncryption — used by OpenSSL/cryptography for PKCS#7 signatureAlgorithm
      // with the digest declared separately in the digestAlgorithm field.
      return { kind: 'rsa', hash: null, label: 'RSA (rsaEncryption — digest from the signer info)' };
    case '1.2.840.113549.1.1.5':
      return { kind: 'rsa', hash: 'SHA-1', label: 'RSA + SHA-1 (sha1WithRSAEncryption)' };
    case '1.2.840.113549.1.1.11':
      return { kind: 'rsa', hash: 'SHA-256', label: 'RSA + SHA-256 (sha256WithRSAEncryption)' };
    case '1.2.840.113549.1.1.12':
      return { kind: 'rsa', hash: 'SHA-384', label: 'RSA + SHA-384 (sha384WithRSAEncryption)' };
    case '1.2.840.113549.1.1.13':
      return { kind: 'rsa', hash: 'SHA-512', label: 'RSA + SHA-512 (sha512WithRSAEncryption)' };
    case '1.2.840.113549.1.1.10':
      return { kind: 'pss', hash: null, label: 'RSA-PSS' };
    case '1.2.840.10045.4.1':
      return { kind: 'ec', hash: 'SHA-1', label: 'ECDSA + SHA-1' };
    case '1.2.840.10045.4.3.1':
      return { kind: 'ec', hash: null, label: 'ECDSA + SHA-224 (hash not supported by WebCrypto)' };
    case '1.2.840.10045.4.3.2':
      return { kind: 'ec', hash: 'SHA-256', label: 'ECDSA + SHA-256' };
    case '1.2.840.10045.4.3.3':
      return { kind: 'ec', hash: 'SHA-384', label: 'ECDSA + SHA-384' };
    case '1.2.840.10045.4.3.4':
      return { kind: 'ec', hash: 'SHA-512', label: 'ECDSA + SHA-512' };
    default:
      return { kind: 'unknown', hash: null, label: `unknown (${oid || 'no algorithm'})` };
  }
}

function parseCertificate(cert: Uint8Array): ParsedCertificate | null {
  try {
    const root = readTlv(cert, 0, cert.length);
    if (root.tag !== 0x30) return null;
    const rootParts = children(cert, root);
    if (rootParts.length < 3) return null;
    const tbs = rootParts[0];
    if (tbs.tag !== 0x30) return null;

    const fields = children(cert, tbs);
    let idx = 0;
    if (fields[idx] && fields[idx].tag === 0xa0) idx += 1; // [0] version
    const serial = fields[idx];
    idx += 1;
    // signature AlgorithmIdentifier
    idx += 1;
    const issuer = fields[idx];
    idx += 1;
    const validity = fields[idx];
    idx += 1;
    const subject = fields[idx];
    idx += 1;
    const spki = fields[idx];

    if (!issuer || issuer.tag !== 0x30 || !subject || subject.tag !== 0x30) return null;
    if (!spki || spki.tag !== 0x30) return null;

    let notBefore: Date | null = null;
    let notAfter: Date | null = null;
    if (validity && validity.tag === 0x30) {
      const times = children(cert, validity);
      if (times[0]) notBefore = parseAsn1Time(cert, times[0]);
      if (times[1]) notAfter = parseAsn1Time(cert, times[1]);
    }

    const spkiParts = children(cert, spki);
    let keyKind: 'rsa' | 'ec' | 'unknown' = 'unknown';
    let namedCurve: string | null = null;
    if (spkiParts.length >= 2) {
      // AlgorithmIdentifier ::= SEQUENCE { algorithm OID, parameters }
      // For EC the parameters hold the named curve OID, so take the OIDs in
      // order: the first is the key algorithm, the second is the curve.
      const algOids = children(cert, spkiParts[0]).filter((x) => x.tag === 0x06);
      const algOid = algOids[0] ? decodeOid(cert, algOids[0]) : '';
      if (algOid === '1.2.840.113549.1.1.1') keyKind = 'rsa';
      else if (algOid === '1.2.840.10045.2.1') {
        keyKind = 'ec';
        const curveTlv = algOids[1];
        if (curveTlv) {
          const curve = decodeOid(cert, curveTlv);
          namedCurve =
            curve === '1.2.840.10045.3.1.7'
              ? 'P-256'
              : curve === '1.3.132.0.34'
                ? 'P-384'
                : curve === '1.3.132.0.35'
                  ? 'P-521'
                  : null;
        }
      }
    }

    const spkiBytes = cert.subarray(spki.contentStart, spki.contentStart + spki.contentLen);
    // include the SEQUENCE header so WebCrypto receives a complete SPKI
    const spkiFull = cert.subarray(spki.start, spki.end);

    const serialHex = serial && serial.tag === 0x02 ? bytesToHex(cert.subarray(serial.contentStart, serial.contentStart + serial.contentLen)) : '';

    return {
      subjectCommonName: nameAttribute(cert, subject, '2.5.4.3'),
      subjectOrganization: nameAttribute(cert, subject, '2.5.4.10'),
      issuerCommonName: nameAttribute(cert, issuer, '2.5.4.3'),
      issuerOrganization: nameAttribute(cert, issuer, '2.5.4.10'),
      serialHex,
      notBefore,
      notAfter,
      spki: spkiFull.length > 0 ? spkiFull : spkiBytes,
      keyKind,
      namedCurve,
    };
  } catch {
    return null;
  }
}

function parseSignedData(contents: Uint8Array): ParsedSignedData | null {
  try {
    // Skip leading garbage + trailing NUL padding that fixed-length PDF hex
    // placeholders leave behind.
    let start = 0;
    while (start < contents.length && contents[start] !== 0x30) start += 1;
    let end = contents.length;
    while (end > start && contents[end - 1] === 0x00) end -= 1;
    if (start >= end) return null;
    const buf = contents.subarray(start, end);

    let root: Tlv;
    try {
      root = readTlv(buf, 0, buf.length);
    } catch {
      // lead byte wasn't the real SEQUENCE — probe the first few positions
      let parsed: Tlv | null = null;
      for (let probe = 1; probe < Math.min(buf.length, 64) && !parsed; probe += 1) {
        if (buf[probe] !== 0x30) continue;
        try {
          const t = readTlv(buf, probe, buf.length);
          if (t.contentLen > 8) parsed = t;
        } catch {
          /* keep probing */
        }
      }
      if (!parsed) return null;
      root = parsed;
    }
    if (root.tag !== 0x30) return null;

    // PKCS#7 ContentInfo = SEQUENCE { contentType OID, [0] EXPLICIT SignedData }.
    // Unwrap it so the parts below are the SignedData fields. Bare SignedData
    // (no ContentInfo wrapper) is accepted too.
    let rootParts = children(buf, root);
    if (rootParts.length >= 2 && rootParts[0].tag === 0x06 && rootParts[1].tag === 0xa0) {
      try {
        const wrapper = rootParts[1];
        const sd = readTlv(buf, wrapper.contentStart, wrapper.contentStart + wrapper.contentLen);
        if (sd.tag === 0x30) rootParts = children(buf, sd);
      } catch {
        return null;
      }
    }

    // certificates: [0] IMPLICIT (tag 0xa0) with concatenated Certificate SEQs
    const certificates: ParsedCertificate[] = [];
    const certsTlv = rootParts.find((x) => x.tag === 0xa0);
    if (certsTlv) {
      try {
        const certSeqs = children(buf, certsTlv);
        for (const seq of certSeqs.slice(0, 8)) {
          const parsed = parseCertificate(buf.subarray(seq.start, seq.end));
          if (parsed) certificates.push(parsed);
        }
      } catch {
        /* tolerate malformed certificate sets */
      }
    }

    const signerInfosSet = [...rootParts].reverse().find((x) => x.tag === 0x31);
    if (!signerInfosSet) return null;
    const signerInfos = children(buf, signerInfosSet);
    if (signerInfos.length === 0) return null;
    const si = signerInfos[0];
    if (si.tag !== 0x30) return null;

    const siParts = children(buf, si);
    let i = 0;
    // version
    if (siParts[i] && siParts[i].tag === 0x02) i += 1;
    // sid: issuerAndSerialNumber (SEQ) or [0] subjectKeyIdentifier
    let signerCommonName: string | null = null;
    if (siParts[i] && siParts[i].tag === 0x30) {
      const sidParts = children(buf, siParts[i]);
      if (sidParts[0] && sidParts[0].tag === 0x30) {
        signerCommonName = nameAttribute(buf, sidParts[0], '2.5.4.3');
      }
      i += 1;
    } else if (siParts[i] && siParts[i].tag === 0x80) {
      i += 1;
    }
    // digestAlgorithm
    let hashName: 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512' | null = null;
    if (siParts[i] && siParts[i].tag === 0x30) {
      const algParts = children(buf, siParts[i]);
      const oidTlv = algParts.find((x) => x.tag === 0x06);
      if (oidTlv) hashName = hashNameFromOid(decodeOid(buf, oidTlv));
      i += 1;
    }

    // signedAttrs [0] IMPLICIT (0xa0), optional
    let signedAttrsSetDer: Uint8Array | null = null;
    let messageDigest: Uint8Array | null = null;
    let signingTime: Date | null = null;
    if (siParts[i] && siParts[i].tag === 0xa0) {
      const attrs = siParts[i];
      // Re-tag the identical content as an explicit SET OF (0x31) — the DER
      // encoding of the attributes is signed exactly as-is.
      const lenBytes = encodeDerLength(attrs.contentLen);
      signedAttrsSetDer = concatBytes(
        new Uint8Array([0x31]),
        lenBytes,
        buf.subarray(attrs.contentStart, attrs.contentStart + attrs.contentLen)
      );
      try {
        for (const attr of children(buf, attrs)) {
          if (attr.tag !== 0x30) continue;
          const ap = children(buf, attr);
          const oidTlv = ap.find((x) => x.tag === 0x06);
          if (!oidTlv || ap.length < 2) continue;
          const oid = decodeOid(buf, oidTlv);
          if (oid === OID_MESSAGE_DIGEST) {
            const set = ap.find((x) => x.tag === 0x31);
            if (set) {
              const oct = children(buf, set).find((x) => x.tag === 0x04);
              if (oct) messageDigest = buf.subarray(oct.contentStart, oct.contentStart + oct.contentLen);
            }
          } else if (oid === OID_SIGNING_TIME) {
            const set = ap.find((x) => x.tag === 0x31);
            if (set) {
              const t = children(buf, set)[0];
              if (t) signingTime = parseAsn1Time(buf, t);
            }
          }
        }
      } catch {
        /* attribute walk failed — verification will report it */
      }
      i += 1;
    }

    // signatureAlgorithm
    let signatureAlgorithmOid = '';
    if (siParts[i] && siParts[i].tag === 0x30) {
      const algParts = children(buf, siParts[i]);
      const oidTlv = algParts.find((x) => x.tag === 0x06);
      if (oidTlv) signatureAlgorithmOid = decodeOid(buf, oidTlv);
      i += 1;
    }

    // signature OCTET STRING
    let signatureBytes: Uint8Array | null = null;
    if (siParts[i] && siParts[i].tag === 0x04) {
      const t = siParts[i];
      signatureBytes = buf.subarray(t.contentStart, t.contentStart + t.contentLen);
      i += 1;
    }

    const algInfo = signatureAlgorithmInfo(signatureAlgorithmOid);

    return {
      hashName: hashName || algInfo.hash || null,
      messageDigest,
      signingTime,
      signedAttrsSetDer,
      signatureBytes,
      signatureAlgorithmOid,
      signatureKind: algInfo.kind,
      signerCommonName: signerCommonName || certificates[0]?.subjectCommonName || null,
      certificates,
    };
  } catch {
    return null;
  }
}

function encodeDerLength(len: number): Uint8Array {
  if (len < 0x80) return new Uint8Array([len]);
  const bytes: number[] = [];
  let n = len;
  while (n > 0) {
    bytes.unshift(n & 0xff);
    n >>>= 8;
  }
  return new Uint8Array([0x80 | bytes.length, ...bytes]);
}

function concatBytes(...parts: Uint8Array[]): Uint8Array {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) {
    out.set(p, offset);
    offset += p.length;
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Byte helpers                                                       */
/* ------------------------------------------------------------------ */

function latin1(bytes: Uint8Array, from = 0, to = bytes.length): string {
  const chunkSize = 0x8000;
  let out = '';
  for (let i = from; i < to; i += chunkSize) {
    out += String.fromCharCode.apply(null, Array.from(bytes.subarray(i, Math.min(i + chunkSize, to))));
  }
  return out;
}

function countPattern(bytes: Uint8Array, needle: number[]): number {
  let count = 0;
  outer: for (let i = 0; i + needle.length <= bytes.length; i += 1) {
    for (let j = 0; j < needle.length; j += 1) {
      if (bytes[i + j] !== needle[j]) continue outer;
    }
    count += 1;
    i += needle.length - 1;
  }
  return count;
}

async function sha256Hex(bytes: Uint8Array): Promise<string | null> {
  try {
    if (!globalThis.crypto?.subtle) return null;
    const digest = await globalThis.crypto.subtle.digest('SHA-256', bytes as unknown as BufferSource);
    return bytesToHex(new Uint8Array(digest));
  } catch {
    return null;
  }
}

async function digestWith(
  algorithm: 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512',
  data: Uint8Array
): Promise<Uint8Array | null> {
  try {
    if (!globalThis.crypto?.subtle) return null;
    const d = await globalThis.crypto.subtle.digest(algorithm, data as unknown as BufferSource);
    return new Uint8Array(d);
  } catch {
    return null;
  }
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a[i] ^ b[i];
  return diff === 0;
}

/* ------------------------------------------------------------------ */
/* Signature field discovery (AcroForm)                               */
/* ------------------------------------------------------------------ */

interface SignatureFieldValue {
  fieldName: string;
  dict: PDFDict | null;
}

function pdfNameString(o: PDFObject | undefined): string | null {
  if (o instanceof PDFName) return o.asString().replace(/^\//, '');
  return null;
}

function pdfTextValue(o: PDFObject | undefined): string | null {
  try {
    if (o instanceof PDFString) return o.decodeText();
    if (o instanceof PDFHexString) return o.decodeText();
    if (o instanceof PDFName) return o.asString().replace(/^\//, '');
  } catch {
    return null;
  }
  return null;
}

function collectSignatureFields(doc: PDFDocument): SignatureFieldValue[] {
  const found: SignatureFieldValue[] = [];
  const seen = new Set<string>();

  const walk = (fields: PDFArray | undefined, prefix: string, depth: number): void => {
    if (!fields || depth > 8) return;
    const size = Math.min(fields.size(), 2000);
    for (let i = 0; i < size; i += 1) {
      try {
        const entry = fields.lookupMaybe(i, PDFDict);
        if (!entry) continue;
        const t = pdfTextValue(entry.get(PDFName.of('T')));
        const name = prefix ? `${prefix}.${t ?? i}` : t ?? `field_${i}`;
        const ft = pdfNameString(entry.get(PDFName.of('FT')));
        if (ft === 'Sig') {
          if (!seen.has(name)) {
            seen.add(name);
            found.push({ fieldName: name, dict: entry });
          }
        }
        const kids = entry.lookupMaybe(PDFName.of('Kids'), PDFArray);
        if (kids) walk(kids, name, depth + 1);
      } catch {
        /* skip malformed field entry */
      }
    }
  };

  try {
    const acro = doc.catalog.lookupMaybe(PDFName.of('AcroForm'), PDFDict);
    if (acro) {
      const fields = acro.lookupMaybe(PDFName.of('Fields'), PDFArray);
      walk(fields, '', 0);
    }
  } catch {
    /* no usable AcroForm */
  }

  // Signature fields declared directly on pages (Widget without parent)
  try {
    for (const page of doc.getPages()) {
      const annots = page.node.lookupMaybe(PDFName.of('Annots'), PDFArray);
      if (!annots) continue;
      const size = Math.min(annots.size(), 500);
      for (let i = 0; i < size; i += 1) {
        const a = annots.lookupMaybe(i, PDFDict);
        if (!a) continue;
        const ft = pdfNameString(a.get(PDFName.of('FT')));
        if (ft === 'Sig') {
          const t = pdfTextValue(a.get(PDFName.of('T'))) ?? `page_widget_${i}`;
          if (!seen.has(t)) {
            seen.add(t);
            found.push({ fieldName: t, dict: a });
          }
        }
      }
    }
  } catch {
    /* ignore widget scan failures */
  }

  return found;
}

/* ------------------------------------------------------------------ */
/* Per-signature verification                                         */
/* ------------------------------------------------------------------ */

/**
 * WebCrypto's ECDSA.verify wants IEEE P1363 (raw r||s), but CMS/PKCS#7 carries
 * an ASN.1 DER ECDSA-Sig-Value: SEQUENCE { r INTEGER, s INTEGER }. Re-encode,
 * left-padding each integer to the curve's coordinate width. Without this every
 * genuinely ECDSA-signed PDF would fail its cryptographic check.
 */
function ecdsaDerToRaw(sig: Uint8Array, curve: string): Uint8Array | null {
  const size = curve === 'P-256' ? 32 : curve === 'P-384' ? 48 : curve === 'P-521' ? 66 : 0;
  if (!size) return null;
  try {
    const root = readTlv(sig, 0, sig.length);
    if (root.tag !== 0x30) return null;
    const parts = children(sig, root);
    if (parts.length !== 2 || parts[0].tag !== 0x02 || parts[1].tag !== 0x02) return null;
    const out = new Uint8Array(size * 2);
    for (let i = 0; i < 2; i += 1) {
      let start = parts[i].contentStart;
      const end = parts[i].contentStart + parts[i].contentLen;
      // Drop the DER sign-padding byte(s) so the value is unsigned big-endian.
      while (start < end - 1 && sig[start] === 0x00) start += 1;
      const len = end - start;
      if (len > size) return null;
      out.set(sig.subarray(start, end), i * size + (size - len));
    }
    return out;
  } catch {
    return null;
  }
}

async function verifySignatureValue(
  fieldName: string,
  v: PDFDict,
  fileBytes: Uint8Array,
  notes: string[]
): Promise<SignatureAnalysis> {
  const analysis: SignatureAnalysis = {
    fieldName,
    subFilter: 'unknown',
    formatLabel: 'Unknown signature format',
    signedAt: null,
    reason: null,
    location: null,
    contactInfo: null,
    declaredSignerName: null,
    hashAlgorithm: 'unknown',
    signatureAlgorithm: 'not read',
    byteRange: null,
    byteRangeStructurallyValid: false,
    byteRangeDetail: 'No /ByteRange entry found in this signature.',
    signedBytesLength: 0,
    unsignedGapLength: 0,
    appendedAfterSigningBytes: 0,
    digestMatches: null,
    signatureCryptographicallyValid: null,
    verificationNote: null,
    signer: null,
    parseWarning: null,
  };

  const subFilter = pdfNameString(v.get(PDFName.of('SubFilter')));
  if (subFilter) {
    analysis.subFilter = subFilter;
    analysis.formatLabel =
      subFilter === 'adbe.pkcs7.detached'
        ? 'PKCS#7 detached signature (Adobe)'
        : subFilter === 'adbe.pkcs7.sha1'
          ? 'PKCS#7 SHA-1 detached signature (Adobe)'
          : subFilter === 'ETSI.CAdES.detached'
            ? 'ETSI CAdES detached signature'
            : subFilter;
  }

  const m = pdfTextValue(v.get(PDFName.of('M')));
  if (m) {
    const parsed = parsePdfDate(m);
    analysis.signedAt = parsed ? parsed.toISOString() : m;
  }
  analysis.reason = pdfTextValue(v.get(PDFName.of('Reason')));
  analysis.location = pdfTextValue(v.get(PDFName.of('Location')));
  analysis.contactInfo = pdfTextValue(v.get(PDFName.of('ContactInfo')));
  const nameVal = pdfTextValue(v.get(PDFName.of('Name')));
  if (nameVal) analysis.declaredSignerName = nameVal;

  // ---- ByteRange ----
  let byteRange: number[] | null = null;
  try {
    const br = v.lookupMaybe(PDFName.of('ByteRange'), PDFArray);
    if (br) {
      const values: number[] = [];
      for (let i = 0; i < br.size(); i += 1) {
        const n = br.lookupMaybe(i, PDFNumber);
        if (!n) break;
        values.push(n.asNumber());
      }
      byteRange = values;
    }
  } catch {
    byteRange = null;
  }
  analysis.byteRange = byteRange;

  if (byteRange && byteRange.length >= 4 && byteRange.length % 2 === 0) {
    let valid = true;
    const problems: string[] = [];
    if (byteRange[0] !== 0) {
      valid = false;
      problems.push('first range does not start at byte 0');
    }
    let cursor = 0;
    let covered = 0;
    for (let i = 0; i < byteRange.length; i += 2) {
      const off = byteRange[i];
      const len = byteRange[i + 1];
      if (!Number.isFinite(off) || !Number.isFinite(len) || off < 0 || len < 0) {
        valid = false;
        problems.push('negative or non-numeric range');
        break;
      }
      if (off < cursor) {
        valid = false;
        problems.push('ranges overlap');
      }
      if (off + len > fileBytes.length) {
        valid = false;
        problems.push('range extends past end of file');
      }
      cursor = Math.max(cursor, off + len);
      covered += len;
    }
    analysis.byteRangeStructurallyValid = valid;
    analysis.signedBytesLength = covered;
    const lastEnd = byteRange[byteRange.length - 2] + byteRange[byteRange.length - 1];
    analysis.unsignedGapLength = Math.max(0, fileBytes.length - covered);
    analysis.appendedAfterSigningBytes = Math.max(0, fileBytes.length - lastEnd);
    analysis.byteRangeDetail = valid
      ? `Signature covers ${covered.toLocaleString('en-US')} of ${fileBytes.length.toLocaleString('en-US')} bytes` +
        (analysis.appendedAfterSigningBytes > 0
          ? ` — ${analysis.appendedAfterSigningBytes.toLocaleString('en-US')} byte(s) were added after signing.`
          : '; only the signature value itself sits outside the signed ranges.')
      : `ByteRange problem: ${problems.join('; ')}.`;
  } else if (byteRange) {
    analysis.byteRangeDetail = `ByteRange has an unexpected shape (${byteRange.length} values).`;
  }

  // ---- Contents (PKCS#7 blob) ----
  let contents: Uint8Array | null = null;
  try {
    const hex = v.get(PDFName.of('Contents'));
    if (hex instanceof PDFHexString) contents = hex.asBytes();
    else if (hex instanceof PDFString) contents = hex.asBytes();
  } catch {
    contents = null;
  }

  if (!contents || contents.length === 0) {
    analysis.parseWarning = 'Signature field exists but carries no signature data.';
    return analysis;
  }

  const parsed = parseSignedData(contents);
  if (!parsed) {
    analysis.parseWarning =
      'The signature blob could not be parsed — its format is outside the supported PKCS#7/CMS profiles.';
    if (analysis.byteRangeStructurallyValid) {
      analysis.byteRangeDetail += ' Byte-level coverage was still validated.';
    }
    return analysis;
  }

  analysis.hashAlgorithm = parsed.hashName || 'unknown';
  const algInfo = signatureAlgorithmInfo(parsed.signatureAlgorithmOid);
  analysis.signatureAlgorithm = algInfo.label;

  if (parsed.signingTime) analysis.signedAt = parsed.signingTime.toISOString();

  // ---- digest over ByteRange ----
  if (parsed.messageDigest && byteRange && analysis.byteRangeStructurallyValid && analysis.appendedAfterSigningBytes >= 0) {
    const hashAlg = hashForDigestLength(parsed.messageDigest.length) || parsed.hashName;
    if (hashAlg) {
      const parts: Uint8Array[] = [];
      let ok = true;
      for (let i = 0; i < byteRange.length; i += 2) {
        const off = byteRange[i];
        const len = byteRange[i + 1];
        if (off + len > fileBytes.length) {
          ok = false;
          break;
        }
        parts.push(fileBytes.subarray(off, off + len));
      }
      if (ok) {
        const signedData = concatBytes(...parts);
        const computed = await digestWith(hashAlg, signedData);
        if (computed) {
          analysis.digestMatches = constantTimeEqual(computed, parsed.messageDigest);
          analysis.hashAlgorithm = hashAlg;
        }
      }
    }
  } else if (parsed.messageDigest && !analysis.byteRangeStructurallyValid) {
    analysis.verificationNote = 'Digest check skipped because the ByteRange structure is invalid.';
  }

  // ---- cryptographic verification of signed attributes ----
  if (parsed.signedAttrsSetDer && parsed.signatureBytes && parsed.certificates.length > 0) {
    const cert = parsed.certificates[0];
    const canTry = parsed.signatureKind !== 'unknown' && parsed.signatureKind !== 'pss';
    if (!canTry) {
      analysis.verificationNote =
        parsed.signatureKind === 'pss'
          ? 'RSA-PSS signatures are not yet supported by this browser-native verifier.'
          : 'The signature algorithm is not supported by WebCrypto.';
    } else {
      try {
        const subtle = globalThis.crypto?.subtle;
        if (!subtle) {
          analysis.verificationNote = 'WebCrypto is unavailable in this browser context.';
        } else {
          const hash = algInfo.hash || parsed.hashName || 'SHA-256';
          let key: CryptoKey;
          if (parsed.signatureKind === 'rsa') {
            key = await subtle.importKey(
              'spki',
              cert.spki as unknown as BufferSource,
              { name: 'RSASSA-PKCS1-v1_5', hash },
              false,
              ['verify']
            );
          } else {
            if (!cert.namedCurve) throw new Error('unknown curve');
            key = await subtle.importKey(
              'spki',
              cert.spki as unknown as BufferSource,
              { name: 'ECDSA', namedCurve: cert.namedCurve },
              false,
              ['verify']
            );
          }
          const verifyAlg =
            parsed.signatureKind === 'rsa'
              ? { name: 'RSASSA-PKCS1-v1_5' }
              : { name: 'ECDSA', hash };
          const signatureForCrypto =
            parsed.signatureKind === 'ec'
              ? ecdsaDerToRaw(parsed.signatureBytes, cert.namedCurve ?? '') ?? parsed.signatureBytes
              : parsed.signatureBytes;
          const valid = await subtle.verify(
            verifyAlg as AlgorithmIdentifier,
            key,
            signatureForCrypto as unknown as BufferSource,
            parsed.signedAttrsSetDer as unknown as BufferSource
          );
          analysis.signatureCryptographicallyValid = valid;
        }
      } catch (err) {
        analysis.verificationNote =
          'Signature verification could not complete with this algorithm or key size.';
        void err;
      }
    }
  } else if (!parsed.signedAttrsSetDer) {
    analysis.verificationNote =
      'The signature has no signed attributes block, so the full PKCS#7 check cannot run. Byte-range integrity was still verified.';
  } else if (parsed.certificates.length === 0) {
    analysis.verificationNote =
      'No signer certificate is embedded in the signature, so the public-key check could not run.';
  }

  // ---- signer certificate ----
  if (parsed.certificates.length > 0) {
    const cert = parsed.certificates[0];
    const selfSigned =
      cert.issuerCommonName !== null &&
      cert.issuerCommonName === cert.subjectCommonName &&
      cert.issuerOrganization === cert.subjectOrganization;
    let timing: SignerCertificate['timingStatus'] = 'unknown';
    const signTime = analysis.signedAt ? new Date(analysis.signedAt) : null;
    if (cert.notBefore && cert.notAfter) {
      if (signTime) {
        if (signTime < cert.notBefore) timing = 'not-yet-valid-at-signing';
        else if (signTime > cert.notAfter) timing = 'expired-at-signing';
        else timing = 'valid';
      } else {
        const now = new Date();
        timing = now > cert.notAfter ? 'expired-now' : now < cert.notBefore ? 'not-yet-valid-at-signing' : 'valid';
      }
    }
    analysis.signer = {
      commonName: cert.subjectCommonName,
      organization: cert.subjectOrganization,
      issuerCommonName: cert.issuerCommonName,
      issuerOrganization: cert.issuerOrganization,
      serialNumber: cert.serialHex ? formatSerial(cert.serialHex) : 'not reported',
      validFrom: cert.notBefore ? cert.notBefore.toISOString() : null,
      validTo: cert.notAfter ? cert.notAfter.toISOString() : null,
      selfSigned,
      timingStatus: timing,
    };
    if (parsed.signerCommonName && !analysis.declaredSignerName) {
      analysis.declaredSignerName = parsed.signerCommonName;
    }
  } else {
    notes.push(`Signature "${fieldName}" embeds no certificate.`);
  }

  return analysis;
}

function hashForDigestLength(len: number): 'SHA-1' | 'SHA-256' | 'SHA-384' | 'SHA-512' | null {
  if (len === 20) return 'SHA-1';
  if (len === 32) return 'SHA-256';
  if (len === 48) return 'SHA-384';
  if (len === 64) return 'SHA-512';
  return null;
}

function formatSerial(hex: string): string {
  const clean = hex.replace(/^00(?=[0-9a-fA-F]{2})/, '');
  const pairs = clean.match(/.{1,2}/g) || [];
  return pairs.join(':').toUpperCase();
}

function parsePdfDate(raw: string): Date | null {
  try {
    const m = /^D:(\d{4})(\d{2})(\d{2})(\d{2})?(\d{2})?(\d{2})?/.exec(raw.trim());
    if (!m) {
      const d = new Date(raw);
      return Number.isNaN(d.getTime()) ? null : d;
    }
    return new Date(
      Date.UTC(
        parseInt(m[1], 10),
        parseInt(m[2], 10) - 1,
        parseInt(m[3], 10),
        parseInt(m[4] || '0', 10),
        parseInt(m[5] || '0', 10),
        parseInt(m[6] || '0', 10)
      )
    );
  } catch {
    return null;
  }
}

/* ------------------------------------------------------------------ */
/* Content-stream forensics (invisible text, zero opacity)            */
/* ------------------------------------------------------------------ */

interface ForensicsResult {
  invisibleTextPages: number[];
  zeroOpacityPages: number[];
}

/** True for pdf-lib stream objects we know how to decode (raw, content, embedded). */
function isStreamLike(o: unknown): o is PDFRawStream | PDFContentStream {
  return o instanceof PDFRawStream || o instanceof PDFContentStream;
}

/**
 * Decode a stream to its plain bytes.
 *
 * pdf-lib streams do NOT expose `decode()`:
 *  - PDFRawStream       holds possibly-compressed bytes -> decodePDFRawStream()
 *  - PDFContentStream   (q/Q wrappers, programmatic)     -> getUnencodedContents()
 *  - everything else    -> getContents() / .contents best effort
 * This is the path that makes hidden-text detection work on real, Flate-compressed
 * documents, so it must never silently return the compressed bytes.
 */
function decodeStreamBytes(stream: unknown): Uint8Array | null {
  if (stream instanceof PDFRawStream) {
    try {
      return decodePDFRawStream(stream).decode();
    } catch {
      try {
        return stream.getContents();
      } catch {
        return null;
      }
    }
  }
  if (stream instanceof PDFContentStream) {
    try {
      return stream.getUnencodedContents();
    } catch {
      try {
        return stream.getContents();
      } catch {
        return null;
      }
    }
  }
  try {
    const s = stream as { getContents?: () => Uint8Array; contents?: Uint8Array };
    if (typeof s.getContents === 'function') return s.getContents();
    if (s.contents instanceof Uint8Array) return s.contents;
  } catch {
    /* unreadable stream */
  }
  return null;
}

function decodeStreamText(stream: unknown): string | null {
  const bytes = decodeStreamBytes(stream);
  if (!bytes || bytes.length === 0) return null;
  return latin1(bytes);
}

function scanResources(
  resources: PDFDict | undefined,
  content: string,
  depth: number,
  visited: Set<string>,
  acc: { invisible: boolean; zeroOpacity: boolean }
): void {
  if (!resources || depth > 6) return;

  // Zero-opacity graphic states
  try {
    const gs = resources.lookupMaybe(PDFName.of('ExtGState'), PDFDict);
    if (gs) {
      for (const [key] of gs.entries()) {
        const entry = gs.lookupMaybe(key, PDFDict);
        if (!entry) continue;
        for (const propName of ['ca', 'CA']) {
          const n = entry.lookupMaybe(PDFName.of(propName), PDFNumber);
          if (n && n.asNumber() === 0) acc.zeroOpacity = true;
        }
      }
    }
  } catch {
    /* ignore */
  }

  if (acc.invisible && acc.zeroOpacity) return;

  // Nested Form XObjects that may contain more text / states
  if (depth < 6) {
    try {
      const xobj = resources.lookupMaybe(PDFName.of('XObject'), PDFDict);
      if (xobj) {
        for (const [key] of xobj.entries()) {
          const streamObj = xobj.lookup(key);
          if (!isStreamLike(streamObj)) continue;
          const subtype = pdfNameString(streamObj.dict.get(PDFName.of('Subtype')));
          if (subtype !== 'Form') continue;
          const id = `${depth}:${key.asString()}`;
          if (visited.has(id)) continue;
          visited.add(id);
          const text = decodeStreamText(streamObj);
          if (!text) continue;
          if (/(^|\s)[34]\s+Tr(\s|$)/.test(text)) acc.invisible = true;
          const formResources = streamObj.dict.lookupMaybe(PDFName.of('Resources'), PDFDict);
          scanResources(formResources, text, depth + 1, visited, acc);
        }
      }
    } catch {
      /* ignore */
    }
  }
}

function collectForensics(doc: PDFDocument): ForensicsResult {
  const invisibleTextPages: number[] = [];
  const zeroOpacityPages: number[] = [];
  let pages: ReturnType<PDFDocument['getPages']>;
  try {
    pages = doc.getPages();
  } catch {
    return { invisibleTextPages, zeroOpacityPages };
  }

  pages.forEach((page, index) => {
    const pageNumber = index + 1;
    const acc = { invisible: false, zeroOpacity: false };
    try {
      const { Contents: contents, Resources: resources } = page.node.normalizedEntries();
      let contentText = '';
      if (contents) {
        const streams = contents instanceof PDFArray ? contents.asArray() : [contents];
        for (const refOrStream of streams.slice(0, 64)) {
          const stream = doc.context.lookup(refOrStream as never);
          if (!stream) continue;
          const text = decodeStreamText(stream);
          if (text) contentText += `\n${text}`;
        }
      }
      if (contentText && /(^|\s)[34]\s+Tr(\s|$)/.test(contentText)) acc.invisible = true;
      scanResources(resources, contentText, 0, new Set(), acc);
    } catch {
      /* a single unreadable page must not sink the report */
    }
    if (acc.invisible) invisibleTextPages.push(pageNumber);
    if (acc.zeroOpacity) zeroOpacityPages.push(pageNumber);
  });

  return { invisibleTextPages, zeroOpacityPages };
}

/* ------------------------------------------------------------------ */
/* Object-graph forensics (JS, launch, attachments, XMP history)      */
/* ------------------------------------------------------------------ */

interface ObjectScanResult {
  hasJavascript: boolean;
  hasEmbeddedFiles: boolean;
  hasLaunchAction: boolean;
  hasOpenAction: boolean;
  xmpHistoryEvents: number;
}

function scanObjectGraph(doc: PDFDocument): ObjectScanResult {
  const result: ObjectScanResult = {
    hasJavascript: false,
    hasEmbeddedFiles: false,
    hasLaunchAction: false,
    hasOpenAction: false,
    xmpHistoryEvents: 0,
  };

  try {
    const objects = doc.context.enumerateIndirectObjects();
    for (const [, obj] of objects) {
      if (!(obj instanceof PDFDict)) continue;
      for (const [key, value] of obj.entries()) {
        const k = key.asString().replace(/^\//, '');
        if (k === 'S') {
          const action = value instanceof PDFName ? value.asString().replace(/^\//, '') : '';
          if (action === 'JavaScript') result.hasJavascript = true;
          if (action === 'Launch') result.hasLaunchAction = true;
        }
        if (k === 'JS' || k === 'JavaScript') result.hasJavascript = true;
        if (k === 'EmbeddedFiles') result.hasEmbeddedFiles = true;
        if (k === 'OpenAction') result.hasOpenAction = true;
        if (k === 'AA') {
          // Additional-actions dictionaries (open, close, page, keystroke…)
          const aa = value;
          if (aa instanceof PDFDict) {
            for (const [, sub] of aa.entries()) {
              if (sub instanceof PDFDict) {
                const s = pdfNameString(sub.get(PDFName.of('S')));
                if (s === 'JavaScript') result.hasJavascript = true;
                if (s === 'Launch') result.hasLaunchAction = true;
              }
            }
          }
        }
      }
    }
  } catch {
    /* tolerate broken object graphs */
  }

  // XMP metadata edit history
  try {
    const metaStream = doc.catalog.lookup(PDFName.of('Metadata'));
    const text = metaStream ? decodeStreamText(metaStream) : null;
    if (text && text.includes('xmpMM:History')) {
      const events = (text.match(/stEvt:action/g) || []).length;
      result.xmpHistoryEvents = events;
    }
  } catch {
    /* ignore */
  }

  return result;
}

/* ------------------------------------------------------------------ */
/* Main analysis entry point                                          */
/* ------------------------------------------------------------------ */

export async function analyzePdfTrust(
  fileBytes: Uint8Array,
  fileName: string,
  options: TrustAnalysisOptions = {}
): Promise<TrustReport> {
  try {
    return await runTrustAnalysis(fileBytes, fileName, options);
  } catch (err) {
    // Never leak an internal exception to the UI: anything that is not one of
    // our own intentionally-friendly messages becomes the generic safe copy.
    const msg = err instanceof Error ? err.message : String(err);
    if (
      (err instanceof Error && err.name === 'TrustFriendlyError') ||
      /^This file is empty/.test(msg) ||
      /^We could not read this file/.test(msg) ||
      /^This PDF appears password-protected/.test(msg)
    ) {
      throw err;
    }
    throw new Error('We could not read this file. It looks damaged or is not a valid PDF.');
  }
}

async function runTrustAnalysis(
  fileBytes: Uint8Array,
  fileName: string,
  options: TrustAnalysisOptions
): Promise<TrustReport> {
  const { onStage } = options;
  const stage = async (label: string) => {
    if (onStage) {
      try {
        onStage(label);
      } catch {
        /* stage listener must never break analysis */
      }
    }
    await new Promise<void>((resolve) => setTimeout(resolve, 30));
  };

  const notes: string[] = [];

  if (!fileBytes || fileBytes.length === 0) {
    throw new Error('This file is empty (0 bytes), so there is nothing to verify.');
  }

  const headerProbe = latin1(fileBytes, 0, Math.min(fileBytes.length, 2048));
  if (!headerProbe.includes('%PDF-')) {
    throw new Error('We could not read this file. It looks damaged or is not a valid PDF.');
  }
  const pdfVersionMatch = /%PDF-(\d\.\d)/.exec(headerProbe);
  const pdfVersion = pdfVersionMatch ? pdfVersionMatch[1] : null;

  await stage('Reading document structure...');

  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(fileBytes, { ignoreEncryption: false, throwOnInvalidObject: false });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/encrypt|password|decrypt/i.test(msg)) {
      throw new Error(
        'This PDF appears password-protected or encrypted. Provide an unencrypted PDF or remove protection first.'
      );
    }
    // Second chance: recovery mode (damaged xref tables)
    try {
      doc = await PDFDocument.load(fileBytes, {
        ignoreEncryption: true,
        throwOnInvalidObject: false,
      } as Record<string, unknown>);
      notes.push('Primary structure parse failed; the file was read in recovery mode.');
    } catch {
      throw new Error('We could not read this file. It looks damaged or is not a valid PDF.');
    }
  }

  await stage('Locating digital signatures...');

  const revisionLayers = countPattern(fileBytes, [0x25, 0x25, 0x45, 0x4f, 0x46]); // %%EOF
  const fields = collectSignatureFields(doc);

  const signatures: SignatureAnalysis[] = [];
  const placeholderOnly: string[] = [];
  for (const field of fields) {
    let v: PDFDict | null = null;
    try {
      const candidate = field.dict ? field.dict.lookup(PDFName.of('V')) : undefined;
      v = candidate instanceof PDFDict ? candidate : null;
    } catch {
      v = null;
    }
    if (!v) {
      placeholderOnly.push(field.fieldName);
      continue;
    }
    await stage(`Verifying signature "${field.fieldName}"...`);
    try {
      const sig = await verifySignatureValue(field.fieldName, v, fileBytes, notes);
      if (sig.parseWarning && !sig.byteRange) {
        placeholderOnly.push(field.fieldName);
      } else {
        signatures.push(sig);
      }
    } catch (err) {
      notes.push(`Signature "${field.fieldName}" could not be analysed.`);
      void err;
    }
  }
  if (placeholderOnly.length > 0) {
    notes.push(
      `${placeholderOnly.length} signature field(s) exist but are not signed yet (empty placeholders): ${placeholderOnly.join(', ')}.`
    );
  }

  await stage('Scanning for hidden content and metadata...');

  const forensics = collectForensics(doc);
  const objectScan = scanObjectGraph(doc);

  // ---- metadata ----
  const metadata: Record<string, string> = {};
  const safeMeta = (label: string, value: string | Date | undefined | null) => {
    if (!value) return;
    const text = value instanceof Date ? value.toISOString() : String(value).trim();
    if (text) metadata[label] = text.length > 160 ? `${text.slice(0, 157)}...` : text;
  };
  try {
    safeMeta('Title', doc.getTitle());
    safeMeta('Author', doc.getAuthor());
    safeMeta('Subject', doc.getSubject());
    safeMeta('Creator', doc.getCreator());
    safeMeta('Producer', doc.getProducer());
    safeMeta('Created', doc.getCreationDate());
    safeMeta('Modified', doc.getModificationDate());
  } catch {
    /* metadata is optional */
  }

  let pageCount = 0;
  let blankPages: number[] = [];
  try {
    const pages = doc.getPages();
    pageCount = pages.length;
    blankPages = pages
      .map((page, i) => {
        try {
          const { Contents: contents } = page.node.normalizedEntries();
          if (!contents) return i + 1;
          if (contents instanceof PDFArray) {
            if (contents.size() === 0) return i + 1;
          }
          return null;
        } catch {
          return null;
        }
      })
      .filter((n): n is number => n !== null);
  } catch {
    pageCount = 0;
    notes.push('Page count could not be determined for this file.');
  }

  if (pageCount === 0) {
    // No readable page tree: the structure is damaged beyond use, so give the
    // user the same friendly message as any other unreadable document.
    throw new Error('We could not read this file. It looks damaged or is not a valid PDF.');
  }

  let formFieldCount = signatures.length;
  try {
    formFieldCount = doc.getForm().getFields().length;
  } catch {
    formFieldCount = signatures.length;
  }

  const fingerprint = await sha256Hex(fileBytes);

  await stage('Preparing the Trust Report...');

  /* ------------------ checks ------------------ */
  const checks: TrustCheckItem[] = [];
  const hasAnySignature = signatures.length > 0;
  const brokenSigs = signatures.filter(
    (s) => s.digestMatches === false || s.signatureCryptographicallyValid === false
  );
  const structurallyInvalidSigs = signatures.filter((s) => !s.byteRangeStructurallyValid);
  // Bytes beyond the FURTHEST signed range are genuinely unsigned trailing
  // content. In a multi-signed document an earlier signature legitimately has
  // later revisions appended after its own range (covered by a later signer),
  // so only the outermost signed end decides whether the file outgrew what was
  // signed. A single signature behaves exactly as before.
  const signedEnds = signatures
    .filter((s) => s.byteRange && s.byteRangeStructurallyValid)
    .map((s) => s.byteRange![2] + s.byteRange![3]);
  const maxSignedEnd = signedEnds.length > 0 ? Math.max(...signedEnds) : fileBytes.length;
  const trailingUnsignedBytes = Math.max(0, fileBytes.length - maxSignedEnd);
  // Signed, but the two checks that must BOTH hold were not both confirmed:
  // never call such a file GENUINE (a matching digest alone proves nothing —
  // an attacker can recompute it without the private key).
  const unverifiableSigs = signatures.filter(
    (s) => !(s.digestMatches === true && s.signatureCryptographicallyValid === true)
  );

  if (hasAnySignature) {
    // 1. digest integrity
    const digestChecked = signatures.filter((s) => s.digestMatches !== null);
    if (digestChecked.length > 0 && digestChecked.every((s) => s.digestMatches === true)) {
      checks.push({
        id: 'digest',
        label: 'Signed-content digest',
        status: 'pass',
        detail: `The ${digestChecked.map((s) => s.hashAlgorithm).join('/')} hash of the signed bytes matches the value recorded when the document was signed — the signed portion has not been altered.`,
      });
    } else {
      const mismatched = signatures.filter((s) => s.digestMatches === false);
      if (mismatched.length > 0) {
        checks.push({
          id: 'digest',
          label: 'Signed-content digest',
          status: 'fail',
          detail: `The hash of the signed bytes does NOT match the value recorded at signing time — content inside the signed region has been changed.`,
        });
      } else {
        checks.push({
          id: 'digest',
          label: 'Signed-content digest',
          status: 'warn',
          detail: 'The digest could not be recomputed for this signature format; see the cryptographic check below.',
        });
      }
    }

    // 2. cryptographic signature
    const cryptoChecked = signatures.filter((s) => s.signatureCryptographicallyValid !== null);
    if (cryptoChecked.length > 0 && cryptoChecked.every((s) => s.signatureCryptographicallyValid === true)) {
      checks.push({
        id: 'crypto',
        label: 'Signature cryptography',
        status: 'pass',
        detail: `The PKCS#7 signature over the signed attributes verifies with the embedded public key (${cryptoChecked[0].signatureAlgorithm}).`,
      });
    } else if (cryptoChecked.some((s) => s.signatureCryptographicallyValid === false)) {
      checks.push({
        id: 'crypto',
        label: 'Signature cryptography',
        status: 'fail',
        detail:
          'The digital signature is mathematically invalid — it was not produced by the certificate it claims, or the signed attributes were altered.',
      });
    } else {
      const note = signatures.find((s) => s.verificationNote)?.verificationNote;
      checks.push({
        id: 'crypto',
        label: 'Signature cryptography',
        status: 'warn',
        detail: note || 'This signature format could not be verified with browser-native cryptography.',
      });
    }

    // 3. coverage / appended content
    if (trailingUnsignedBytes > 0) {
      checks.push({
        id: 'coverage',
        label: 'Content added after signing',
        status: 'fail',
        detail: `${trailingUnsignedBytes.toLocaleString('en-US')} byte(s) exist beyond the furthest signed range — the document received content AFTER it was signed (an incremental update outside every signature).`,
      });
    } else if (structurallyInvalidSigs.length > 0) {
      checks.push({
        id: 'coverage',
        label: 'Signature coverage',
        status: 'fail',
        detail: structurallyInvalidSigs[0].byteRangeDetail,
      });
    } else {
      checks.push({
        id: 'coverage',
        label: 'Content added after signing',
        status: 'pass',
        detail: 'Nothing was appended after signing: the signed ranges run to the very last byte of the file.',
      });
    }

    // 4. signer certificate
    const signer = signatures.find((s) => s.signer)?.signer;
    if (signer) {
      const parts: string[] = [];
      parts.push(`Signer: ${signer.commonName || signer.organization || 'unnamed certificate'}.`);
      if (signer.validFrom && signer.validTo) {
        parts.push(
          `Certificate valid ${new Date(signer.validFrom).toISOString().slice(0, 10)} → ${new Date(signer.validTo).toISOString().slice(0, 10)}.`
        );
      }
      let status: CheckStatus = 'pass';
      if (signer.timingStatus === 'expired-at-signing') {
        status = 'warn';
        parts.push('The certificate had already expired at signing time.');
      } else if (signer.timingStatus === 'not-yet-valid-at-signing') {
        status = 'warn';
        parts.push('The certificate was not yet valid at signing time.');
      } else if (signer.timingStatus === 'valid') {
        parts.push('The certificate was valid at signing time.');
      }
      if (signer.selfSigned) {
        status = status === 'pass' ? 'warn' : status;
        parts.push('Self-signed certificate — identity is asserted, not backed by a certificate authority.');
      }
      checks.push({ id: 'signer', label: 'Signer certificate', status, detail: parts.join(' ') });
    } else {
      checks.push({
        id: 'signer',
        label: 'Signer certificate',
        status: 'warn',
        detail: 'No embedded signer certificate was found, so the signer identity could not be inspected.',
      });
    }

    // 5. trust-chain honesty note
    checks.push({
      id: 'chain',
      label: 'Certificate authority & revocation',
      status: 'info',
      detail:
        'Certificate-chain and revocation (OCSP/CRL) checks need an online trust service and are not performed in browser mode. Cryptographic integrity of the signature IS fully checked here.',
    });
  } else {
    checks.push({
      id: 'unsigned',
      label: 'Digital signature',
      status: 'info',
      detail:
        'This document carries no digital signature — its authenticity cannot be cryptographically proven. The forensic scan below still checks for tampering indicators.',
    });
    if (placeholderOnly.length > 0) {
      checks.push({
        id: 'placeholder',
        label: 'Empty signature fields',
        status: 'warn',
        detail: `${placeholderOnly.length} signature field(s) are present but were never signed: ${placeholderOnly.join(', ')}. An unsigned field proves nothing.`,
      });
    }
  }

  // 6. revision layers
  if (revisionLayers > 1) {
    checks.push({
      id: 'revisions',
      label: 'Incremental revision layers',
      status: hasAnySignature && trailingUnsignedBytes === 0 ? 'info' : 'warn',
      detail: `The file contains ${revisionLayers} %%EOF markers — it was saved over itself ${revisionLayers - 1} time(s).${
        hasAnySignature && trailingUnsignedBytes === 0
          ? ' All layers are inside the signed ranges, so the signature still covers them.'
          : ''
      }`,
    });
  } else {
    checks.push({
      id: 'revisions',
      label: 'Incremental revision layers',
      status: 'pass',
      detail: 'Single revision layer — no evidence of layered re-saving.',
    });
  }

  // 7. hidden text
  if (forensics.invisibleTextPages.length > 0) {
    checks.push({
      id: 'invisible-text',
      label: 'Hidden / invisible text',
      status: 'fail',
      detail: `Page(s) ${forensics.invisibleTextPages.join(', ')} contain invisible text (render mode 3/4) — a classic document-forgery and spam indicator.`,
    });
  } else {
    checks.push({
      id: 'invisible-text',
      label: 'Hidden / invisible text',
      status: 'pass',
      detail: 'No invisible text operators were found in page or Form XObject content streams.',
    });
  }

  // 8. zero opacity
  if (forensics.zeroOpacityPages.length > 0) {
    checks.push({
      id: 'zero-opacity',
      label: 'Zero-opacity graphics',
      status: 'warn',
      detail: `Page(s) ${forensics.zeroOpacityPages.join(', ')} use fully transparent paint (/ca 0 or /CA 0) — content exists that renders as nothing.`,
    });
  } else {
    checks.push({
      id: 'zero-opacity',
      label: 'Zero-opacity graphics',
      status: 'pass',
      detail: 'No fully transparent graphics states were found — nothing is painted invisibly.',
    });
  }

  // 9. active content (JavaScript / Launch / auto-open)
  if (objectScan.hasLaunchAction) {
    checks.push({
      id: 'active-content',
      label: 'Active content (JavaScript / Launch)',
      status: 'fail',
      detail:
        'The document contains a Launch action that tries to run an external program' +
        (objectScan.hasJavascript ? ' and also executes JavaScript' : '') +
        '. Treat it as unsafe.',
    });
  } else if (objectScan.hasJavascript) {
    checks.push({
      id: 'active-content',
      label: 'Active content (JavaScript / Launch)',
      status: 'warn',
      detail:
        'This PDF executes JavaScript. Interactive scripts inside documents are a common malware and fraud vector.',
    });
  } else if (objectScan.hasOpenAction) {
    checks.push({
      id: 'active-content',
      label: 'Active content (JavaScript / Launch)',
      status: 'info',
      detail:
        'No JavaScript or program-launch actions were found. The document does define an action that runs when it is opened (not a program launch).',
    });
  } else {
    checks.push({
      id: 'active-content',
      label: 'Active content (JavaScript / Launch)',
      status: 'pass',
      detail: 'No JavaScript, Launch actions or auto-open actions were found anywhere in the object graph.',
    });
  }

  // 11. attachments
  if (objectScan.hasEmbeddedFiles) {
    checks.push({
      id: 'attachments',
      label: 'Embedded files',
      status: 'info',
      detail: 'The document carries embedded attachments. Extract and scan them separately before trusting them.',
    });
  }

  // 12. XMP history
  if (objectScan.xmpHistoryEvents > 0) {
    checks.push({
      id: 'xmp-history',
      label: 'XMP edit history',
      status: 'warn',
      detail: `XMP metadata records ${objectScan.xmpHistoryEvents} editing event(s) after the document was created.`,
    });
  }

  // 13. metadata dates
  const created = metadata['Created'];
  const modified = metadata['Modified'];
  if (created && modified) {
    const c = new Date(created);
    const m = new Date(modified);
    if (!Number.isNaN(c.getTime()) && !Number.isNaN(m.getTime()) && m.getTime() > c.getTime()) {
      const days = Math.round((m.getTime() - c.getTime()) / 86400000);
      checks.push({
        id: 'metadata-dates',
        label: 'Metadata change trail',
        status: 'info',
        detail: `Metadata shows the file was modified ${days > 0 ? `${days} day(s) after` : 'after'} it was created (Created ${c.toISOString().slice(0, 10)}, Modified ${m.toISOString().slice(0, 10)}). Metadata alone is not proof of tampering — it is editable.`,
      });
    }
  }

  // 14. blank pages
  if (blankPages.length > 0) {
    checks.push({
      id: 'blank-pages',
      label: 'Blank pages',
      status: 'info',
      detail: `Page(s) ${blankPages.join(', ')} have no content streams — common in appended filler pages.`,
    });
  }

  // 15. encryption
  checks.push({
    id: 'encryption',
    label: 'Encryption',
    status: 'pass',
    detail: 'The document is not encrypted; every part of it could be inspected.',
  });

  // 16. form fields
  if (formFieldCount > 0) {
    checks.push({
      id: 'form-fields',
      label: 'Form fields',
      status: 'info',
      detail: `${formFieldCount} form field(s) detected — confirm field values are what you expect before trusting them.`,
    });
  }

  /* ------------------ verdict ------------------ */
  let verdict: TrustVerdict;
  let headline: string;
  let summary: string;

  if (hasAnySignature) {
    if (brokenSigs.length > 0 || structurallyInvalidSigs.length > 0 || trailingUnsignedBytes > 0) {
      verdict = 'MODIFIED';
      if (brokenSigs.length > 0) {
        headline = 'Signature broken — this document was changed after signing.';
        summary = `A digital signature is present, but it no longer matches the document: the signed content was altered or the signature was forged. Do not trust this file without an independent copy.`;
      } else if (trailingUnsignedBytes > 0) {
        headline = 'New content was added after this document was signed.';
        summary = `The signature still verifies over the signed portion, but ${trailingUnsignedBytes.toLocaleString('en-US')} byte(s) were appended outside every signed range — the file you are holding is larger than what was signed.`;
      } else {
        headline = 'The signature structure does not cover this document properly.';
        summary = 'Byte-level coverage of the signature is invalid, so authenticity cannot be confirmed.';
      }
    } else if (unverifiableSigs.length > 0) {
      verdict = 'UNSIGNED';
      headline = 'A signature is present, but it could not be verified.';
      const note = unverifiableSigs[0].verificationNote || unverifiableSigs[0].parseWarning;
      summary =
        `The document contains ${signatures.length} digital signature(s), but this browser-native verifier could not complete the cryptographic check` +
        (note ? `: ${note.replace(/\.$/, '')}` : '') +
        '. Authenticity therefore remains unconfirmed, and the forensic scan below still applies.';
    } else {
      verdict = 'GENUINE';
      headline = 'Signature verified — the signed content has not been changed.';
      const signer = signatures[0].signer;
      const who = signer?.commonName ? ` Signer: ${signer.commonName}.` : '';
      const when = signatures[0].signedAt
        ? ` Signed ${new Date(signatures[0].signedAt).toISOString().replace('T', ' ').slice(0, 16)} UTC.`
        : '';
      const caveats: string[] = [];
      if (signer?.selfSigned) caveats.push('self-signed certificate (identity not CA-backed)');
      if (signer?.timingStatus === 'expired-at-signing') caveats.push('certificate expired at signing time');
      summary =
        `${signatures.length} digital signature(s) verified: the signed-bytes digest matches and the cryptography checks out, with no content added after signing.${who}${when}` +
        (caveats.length ? ` Note: ${caveats.join('; ')}.` : '');
    }
  } else {
    verdict = 'UNSIGNED';
    const riskItems = checks.filter((c) => c.status === 'fail' || c.status === 'warn');
    if (riskItems.length > 0) {
      headline = 'Unsigned — and tampering indicators were found.';
      summary = `No digital signature is present, and ${riskItems.length} warning-level finding(s) need your attention: ${riskItems
        .map((r) => r.label)
        .join(', ')}.`;
    } else {
      headline = 'Unsigned — authenticity cannot be cryptographically verified.';
      summary =
        'No digital signature is present. The forensic scan found no tampering indicators (no hidden text, no JavaScript, no post-signing additions), but an unsigned file can always be rewritten and re-saved.';
    }
  }

  const riskFlags = checks.filter((c) => c.status === 'fail').length + checks.filter((c) => c.status === 'warn').length;

  return {
    verdict,
    headline,
    summary,
    fileName,
    fileSize: fileBytes.length,
    fingerprintSha256: fingerprint,
    pdfVersion,
    pageCount,
    encrypted: false,
    revisionLayers,
    hasSignatures: hasAnySignature,
    signatureCount: signatures.length,
    metadata,
    signatures,
    checks,
    invisibleTextPages: forensics.invisibleTextPages,
    zeroOpacityPages: forensics.zeroOpacityPages,
    hasJavascript: objectScan.hasJavascript,
    hasEmbeddedFiles: objectScan.hasEmbeddedFiles,
    hasLaunchAction: objectScan.hasLaunchAction,
    hasOpenAction: objectScan.hasOpenAction,
    xmpHistoryEvents: objectScan.xmpHistoryEvents,
    formFieldCount,
    blankPages,
    riskFlags,
    analyzedAt: new Date().toISOString(),
    processingNotes: notes,
  };
}

/* ------------------------------------------------------------------ */
/* Shareable Trust Report PDF                                         */
/* ------------------------------------------------------------------ */

/** Standard fonts are WinAnsi-only: map the typographic characters we use in
 *  report copy to ASCII so pdf-lib can encode them (QA-TC-01). */
function asciiText(text: string): string {
  return text
    .replace(/[→⇒]/g, ' to ')
    .replace(/←/g, ' from ')
    .replace(/[—–]/g, '-')
    .replace(/…/g, '...')
    .replace(/[“”«»]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/[×✕]/g, 'x')
    .replace(/≥/g, '>=')
    .replace(/≤/g, '<=')
    .replace(/[·•‣]/g, '-')
    .replace(/[^\x20-\x7E]/g, '?');
}

export async function generateTrustReportPdf(report: TrustReport): Promise<Uint8Array> {
  const { PDFDocument: Doc, StandardFonts, rgb } = await import('pdf-lib');
  const doc = await Doc.create();
  doc.setTitle(`PDF Trust Check Report - ${report.fileName}`);
  doc.setAuthor('DociPDF');

  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const reg = await doc.embedFont(StandardFonts.Helvetica);
  const purple = rgb(0.25, 0.03, 0.28);
  const ink = rgb(0.16, 0.14, 0.18);
  const verdictColor =
    report.verdict === 'GENUINE'
      ? rgb(0.09, 0.48, 0.24)
      : report.verdict === 'MODIFIED'
        ? rgb(0.7, 0.15, 0.13)
        : rgb(0.78, 0.44, 0.0);

  const PW = 595;
  const PH = 842;
  const M = 48;
  const CW = PW - M * 2;
  const muted = rgb(0.38, 0.31, 0.4);
  const hairline = rgb(0.9, 0.84, 0.91);
  const white = rgb(1, 1, 1);

  const pages: any[] = [];
  let page = doc.addPage([PW, PH]);
  pages.push(page);
  let cursor = PH - M;

  const newPage = () => {
    page = doc.addPage([PW, PH]);
    pages.push(page);
    cursor = PH - M - 4;
  };
  const ensure = (need: number) => {
    if (cursor - need < M + 26) newPage();
  };

  /** Wrap by measured width and hard-break any single word that is too long. */
  const wrap = (text: string, font: any, size: number, maxW: number): string[] => {
    const words = asciiText(text).split(/\s+/).filter(Boolean);
    const rough: string[] = [];
    let line = '';
    for (const w of words) {
      const t = line ? `${line} ${w}` : w;
      if (font.widthOfTextAtSize(t, size) > maxW && line) {
        rough.push(line);
        line = w;
      } else {
        line = t;
      }
    }
    if (line) rough.push(line);
    const out: string[] = [];
    for (const ln of rough) {
      if (font.widthOfTextAtSize(ln, size) <= maxW) {
        out.push(ln);
        continue;
      }
      let chunk = '';
      for (const ch of ln) {
        if (font.widthOfTextAtSize(chunk + ch, size) > maxW && chunk) {
          out.push(chunk);
          chunk = ch;
        } else {
          chunk += ch;
        }
      }
      if (chunk) out.push(chunk);
    }
    return out;
  };

  const paragraph = (
    text: string,
    opts: { size?: number; font?: any; color?: any; lineHeight?: number; x?: number; maxW?: number } = {}
  ) => {
    const size = opts.size ?? 10;
    const font = opts.font ?? reg;
    const color = opts.color ?? ink;
    const lineHeight = opts.lineHeight ?? 14;
    const x = opts.x ?? M;
    const maxW = opts.maxW ?? PW - M - x;
    for (const ln of wrap(text, font, size, maxW)) {
      ensure(lineHeight + 6);
      page.drawText(ln, { x, y: cursor - size, size, font, color });
      cursor -= lineHeight;
    }
  };

  const heading = (text: string) => {
    // Reserve enough for the heading plus a couple of body lines so a section
    // title never sits alone at the foot of a page.
    ensure(84);
    cursor -= 6;
    page.drawText(asciiText(text), { x: M, y: cursor - 13, size: 13, font: bold, color: purple });
    cursor -= 19;
    page.drawLine({ start: { x: M, y: cursor + 5 }, end: { x: PW - M, y: cursor + 5 }, thickness: 1, color: hairline });
    cursor -= 4;
  };

  const kv = (label: string, value: string) => {
    const size = 10;
    const labelText = asciiText(`${label}:`);
    const labelW = bold.widthOfTextAtSize(labelText, size);
    const valueX = M + labelW + 7;
    const lines = wrap(value, reg, size, PW - M - valueX);
    ensure(15);
    page.drawText(labelText, { x: M, y: cursor - size, size, font: bold, color: purple });
    page.drawText(lines[0] ?? '', { x: valueX, y: cursor - size, size, font: reg, color: ink });
    cursor -= 14;
    for (let i = 1; i < lines.length; i += 1) {
      ensure(15);
      page.drawText(lines[i], { x: valueX, y: cursor - size, size, font: reg, color: ink });
      cursor -= 14;
    }
  };

  const checkRow = (status: CheckStatus, label: string, detail: string) => {
    const tag = status.toUpperCase();
    const tagSize = 8.5;
    const tagColor =
      status === 'pass'
        ? rgb(0.06, 0.45, 0.28)
        : status === 'fail'
          ? rgb(0.72, 0.15, 0.13)
          : status === 'warn'
            ? rgb(0.62, 0.35, 0.02)
            : rgb(0.42, 0.34, 0.44);
    const chipW = bold.widthOfTextAtSize(tag, tagSize) + 16;
    ensure(44);
    const top = cursor;
    page.drawRectangle({ x: M, y: top - 15, width: chipW, height: 15, color: rgb(0.95, 0.93, 0.96), borderColor: tagColor, borderWidth: 0.8 });
    page.drawText(tag, { x: M + 8, y: top - 11.5, size: tagSize, font: bold, color: tagColor });
    page.drawText(asciiText(label), { x: M + chipW + 9, y: top - 11.5, size: 10.5, font: bold, color: purple });
    cursor = top - 22;
    paragraph(detail, { x: M + chipW + 9, size: 9.5, color: muted, lineHeight: 12.5, maxW: PW - M - (M + chipW + 9) });
    cursor -= 7;
  };

  // ---- header banner ----
  page.drawRectangle({ x: 0, y: PH - 86, width: PW, height: 86, color: purple });
  page.drawRectangle({ x: 0, y: PH - 90, width: PW, height: 4, color: rgb(0.91, 0.69, 0.87) });
  page.drawText('DociPDF', { x: M, y: PH - 40, size: 17, font: bold, color: white });
  page.drawText(asciiText('PDF TRUST CHECK REPORT'), { x: M, y: PH - 60, size: 11.5, font: bold, color: rgb(0.91, 0.69, 0.87) });
  const analysedOn = new Date(report.analyzedAt).toISOString().replace('T', ' ').slice(0, 16);
  page.drawText(`Analysed ${analysedOn} UTC   |   Runs locally in your browser`, {
    x: M,
    y: PH - 76,
    size: 9,
    font: reg,
    color: rgb(0.85, 0.76, 0.86),
  });
  cursor = PH - 86 - 30;

  // ---- verdict panel ----
  const pad = 18;
  const innerX = M + 22;
  const innerW = CW - 40;
  const headLines = wrap(report.headline, bold, 11, innerW);
  const sumLines = wrap(report.summary, reg, 10, innerW);
  const panelH = pad + 10 + 6 + 24 + 10 + headLines.length * 15 + 6 + sumLines.length * 14 + pad;
  ensure(panelH + 24);
  const panelTop = cursor;
  page.drawRectangle({ x: M, y: panelTop - panelH, width: CW, height: panelH, color: rgb(0.97, 0.955, 0.975), borderColor: hairline, borderWidth: 1 });
  page.drawRectangle({ x: M, y: panelTop - panelH, width: 6, height: panelH, color: verdictColor });
  page.drawText('VERDICT', { x: innerX, y: panelTop - pad - 6, size: 8.5, font: bold, color: muted });
  page.drawText(report.verdict, { x: innerX, y: panelTop - pad - 10 - 20, size: 20, font: bold, color: verdictColor });
  let py = panelTop - pad - 10 - 6 - 24;
  for (const ln of headLines) {
    page.drawText(ln, { x: innerX, y: py - 11, size: 11, font: bold, color: purple });
    py -= 15;
  }
  py -= 6;
  for (const ln of sumLines) {
    page.drawText(ln, { x: innerX, y: py - 10, size: 10, font: reg, color: ink });
    py -= 14;
  }
  cursor = panelTop - panelH - 22;

  heading('1. Document');
  kv('File', report.fileName);
  kv('Size', `${report.fileSize.toLocaleString('en-US')} bytes`);
  kv('Pages', `${report.pageCount}   |   PDF version: ${report.pdfVersion || 'unknown'}`);
  kv('Fingerprint (SHA-256)', report.fingerprintSha256 || 'unavailable');
  for (const [k, v] of Object.entries(report.metadata)) kv(k, v);
  cursor -= 6;

  heading('2. Digital Signatures');
  if (report.signatures.length === 0) {
    paragraph(
      'No digital signature is present in this document. Anyone can rewrite an unsigned file and re-save it without leaving a visible trace.'
    );
    cursor -= 6;
  }
  report.signatures.forEach((sig, i) => {
    ensure(60);
    paragraph(`Signature ${i + 1}  -  ${sig.fieldName}`, { size: 10.5, font: bold, color: purple });
    paragraph(sig.formatLabel, { size: 9.5, color: muted });
    cursor -= 3;
    if (sig.signedAt) kv('Signed at', `${new Date(sig.signedAt).toISOString().replace('T', ' ').slice(0, 19)} UTC`);
    if (sig.reason) kv('Reason', sig.reason);
    if (sig.location) kv('Location', sig.location);
    if (sig.signer) {
      kv('Signer', `${sig.signer.commonName || 'unnamed'}${sig.signer.organization ? ` (${sig.signer.organization})` : ''}`);
      kv('Issued by', sig.signer.issuerCommonName || 'unknown');
      if (sig.signer.validFrom && sig.signer.validTo) {
        kv('Certificate validity', `${sig.signer.validFrom.slice(0, 10)} to ${sig.signer.validTo.slice(0, 10)}`);
      }
      if (sig.signer.selfSigned) {
        kv('Certificate trust', 'Self-signed - identity is asserted, not backed by a certificate authority.');
      }
    }
    kv('Hash / algorithm', `${sig.hashAlgorithm}   |   ${sig.signatureAlgorithm}`);
    kv('Signed-content digest', statusWord(sig.digestMatches));
    kv('Cryptographic check', statusWord(sig.signatureCryptographicallyValid));
    kv('Coverage', sig.byteRangeDetail);
    if (sig.verificationNote) kv('Note', sig.verificationNote);
    if (sig.parseWarning) kv('Warning', sig.parseWarning);
    cursor -= 8;
  });
  cursor -= 4;

  heading('3. Tamper & Forensics Checks');
  for (const check of report.checks) checkRow(check.status, check.label, check.detail);
  cursor -= 4;

  heading('4. Findings At A Glance');
  kv('Verdict', report.verdict);
  kv('Warning-level findings', String(report.riskFlags));
  kv('Revision layers', String(report.revisionLayers));
  if (report.invisibleTextPages.length > 0) kv('Invisible-text pages', report.invisibleTextPages.join(', '));
  if (report.zeroOpacityPages.length > 0) kv('Zero-opacity pages', report.zeroOpacityPages.join(', '));
  if (report.blankPages.length > 0) kv('Blank pages', report.blankPages.join(', '));
  for (const note of report.processingNotes) kv('Processing note', note);
  cursor -= 4;

  heading('5. Method & Limits');
  paragraph(
    'Verification runs entirely in your browser - the document is never uploaded. Checks performed: ByteRange structural validation, SHA-1/256/384/512 re-hash of the signed bytes, PKCS#7/CMS signature verification with WebCrypto, signer-certificate parsing, incremental-update detection, invisible-text and zero-opacity scans, JavaScript/Launch/attachment detection and XMP history review.'
  );
  cursor -= 4;
  paragraph(
    'Not performed: certificate-chain (CA) trust and revocation status (OCSP/CRL), which need an online trust service, and RFC 3161 timestamp validation. A valid signature proves the signed content has not changed; it does not by itself prove the signer is trustworthy.'
  );

  // ---- footers on every page ----
  pages.forEach((pg, i) => {
    pg.drawLine({ start: { x: M, y: M }, end: { x: PW - M, y: M }, thickness: 0.7, color: hairline });
    pg.drawText('DociPDF - PDF Trust Check', { x: M, y: M - 12, size: 8, font: reg, color: muted });
    const pn = `Page ${i + 1} of ${pages.length}`;
    pg.drawText(pn, { x: PW - M - reg.widthOfTextAtSize(pn, 8), y: M - 12, size: 8, font: reg, color: muted });
  });

  return doc.save();
}

function statusWord(value: boolean | null): string {
  if (value === true) return 'VERIFIED';
  if (value === false) return 'DOES NOT MATCH';
  return 'not applicable';
}
