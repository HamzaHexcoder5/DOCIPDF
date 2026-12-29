# DociPDF — How to disable the Hostinger auto mandate (auto-renewal)

**Why you couldn't find it:** Hostinger does **not** have a separate switch called
"auto mandate". The auto-renewal *is* the mandate — it is switched off by
**cancelling the renewal** of the plan. It lives under Payments, not under Hosting.

---

## Step 1 — Turn off auto-renewal in hPanel (2 minutes)

1. Log in to **hPanel** (hostinger.com → Log in).
2. Top bar → **Account** → **Payments** → **Subscriptions**.
3. Click the hosting/domain plan you want to stop.
4. Click **Cancel subscription** (wording may be "Turn off auto-renewal").
   - If asked, choose **Cancel renewal** / **Keep services until the end of the
     paid period** — this is the correct option. Your site stays online until the
     date already paid for; nothing new is charged.
5. Confirm. The plan line now shows **"Expires on: <date>"** instead of
   **"Renews on: <date>"**.

> Shortcut: hPanel → **Account** → **Payments** → **Invoices** → the plan row has a
> **Cancel** link on the right.

**Take a screenshot of the "Expires on" line** — that is the proof that the
recurring charge from Hostinger is off.

---

## Step 2 — Revoke the payment mandate itself (this is the part that hides)

Cancelling in hPanel stops Hostinger from *asking*. The mandate in your bank/UPI
app is what actually lets them *take*. Revoke it too — it lives in **your payment
app, not in Hostinger**, which is exactly why you could not find it.

**If you paid by UPI (e-mandate):**

| App | Where |
|---|---|
| PhonePe | My Money → **AutoPay** → Hostinger → **Delete / Cancel** |
| Google Pay | **Autopay** → Hostinger → Manage → **Cancel** |
| Paytm | **AutoPay Payments** → Hostinger → **Cancel** |
| BHIM | **UPI AutoPay** → Hostinger → **Revoke** |
| Bank app (HDFC / ICICI / SBI / Kotak …) | NetBanking → **e-Mandate / Auto-Pay / Recurring** → Hostinger → **Revoke** |

**If you paid by card:** cards have no Hostinger screen for this. Open your card
net-banking or the bank app → **Auto-debit / Recurring payments (e-mandate)** →
Hostinger → **Cancel**.

**If you paid via PayPal:** paypal.com → **Settings** → **Payments** →
**Manage automatic payments** → Hostinger → **Cancel**.

---

## Step 3 — Verify it is really off

1. hPanel → **Payments** → **Subscriptions**: status reads **Cancelled /
   Expires on <date>**, no "Renew" price shown.
2. Your payment app → AutoPay / e-mandate list: **Hostinger no longer appears**
   (or shows Revoked).
3. No new invoice appears under **Payments → Invoices** on the renewal date.

---

## Notes

- Cancelling renewal **does not** delete the site or the domain. It only stops
  the next charge. Everything keeps working until the paid period ends.
- If the plan is later needed again, reactivate from the same screen before the
  expiry date — nothing is lost.
- Same process applies to the **domain** and any **add-ons** shown as separate
  lines under Subscriptions — cancel each line you do not want renewed.
- If a charge still appears after all of this, raise it from
  **Payments → Invoices → Report an issue**, or open a Hostinger ticket; a
  mandate revoked on the bank side cannot be re-activated by Hostinger without a
  new approval from you.

---

*Prepared for DociPDF (docipdf.com) — December 2026.*
