# PDF Trust Check — How to verify it yourself

## Start it

1. Double-click **`START-TrustCheck.bat`** in this folder.
2. Wait ~20 seconds. Your browser opens:
   **http://localhost:3100/?page=trust-check**
3. Keep the black command window open while testing.

> If the browser opens too early and shows an error, just refresh once the window says `HAY PDF server running...`.

---

## Test each file (drag it onto the drop zone)

| # | File to drop | Expected verdict | What you should see |
|---|---|---|---|
| 1 | `01-GENUINE-valid-signature.pdf` | **GENUINE** (green) | "1 digital signature(s) verified"; Content digest = **Matches the signed bytes**; Public-key signature = **Cryptographically valid** |
| 2 | `02-GENUINE-ecdsa-signature.pdf` | **GENUINE** (green) | Hash / algorithm shows **ECDSA + SHA-256** |
| 3 | `03-GENUINE-pades-signature.pdf` | **GENUINE** (green) | Format shows **ETSI CAdES** (PAdES) |
| 4 | `04-GENUINE-two-signatures.pdf` | **GENUINE** (green) | Heading says **Digital Signatures (2)** |
| 5 | `05-MODIFIED-tampered.pdf` | **MODIFIED** (orange/red) | "Signature broken — this document was changed after signing"; digest = **Does not match** |
| 6 | `06-MODIFIED-appended-after-signing.pdf` | **MODIFIED** (orange/red) | "New content was added after this document was signed"; coverage check = **FAIL** |
| 7 | `07-UNSIGNED-normal.pdf` | **UNSIGNED** (purple) | No signature; forensic checks all pass/info |
| 8 | `08-UNSIGNED-hidden-text.pdf` | **UNSIGNED** | "Invisible text" check = **FAIL** |
| 9 | `09-UNSIGNED-javascript-launch.pdf` | **UNSIGNED** | "Active content" check = **FAIL** |
| 10 | `10-UNSIGNED-embedded-attachment.pdf` | **UNSIGNED** | "Embedded files" check appears as **INFO** |
| 11 | `11-ERROR-encrypted-password.pdf` | Friendly error | "This PDF appears password-protected or encrypted..." |
| 12 | `12-ERROR-corrupt.pdf` | Friendly error | "We could not read this file. It looks damaged or is not a valid PDF." |

Optional: drop **your own normal PDF** → it should show **UNSIGNED** (not an error, no crash).

---

## Also check the report

On the GENUINE file (#1):

1. Click **Download Trust Report**.
2. A PDF downloads (e.g. `trust-check_01-GENUINE-valid-signature.pdf`).
3. Open it — it should show the verdict, signature details, all checks, and the SHA‑256 fingerprint.

---

## Pass criteria (what "good" looks like)

- The three verdict colors are distinct and the headline matches the file.
- GENUINE appears **only** on files 1–4.
- MODIFIED appears **only** on files 5–6.
- Nothing crashes; corrupt/encrypted files show a plain-English message instead of a JS error.
- No horizontal scrolling or overlapping text on desktop or mobile (try narrowing the window).
- The document is never uploaded — you can even disconnect the internet after the page loads and it still works.

---

## If it will not open

- Make sure the black window says `HAY PDF server running on http://0.0.0.0:3100`.
- Try **http://192.168.0.100:3100/?page=trust-check**.
- Port 3000 is sometimes grabbed by a VPN service on this machine; port **3100** avoids that, which is why the launcher uses it.