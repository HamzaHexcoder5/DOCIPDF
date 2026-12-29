# DociPDF Security Specification (Phase 0)

## 1. Data Invariants
1. **No Self-Approved Reviews**: A newly created review in `/reviews/{reviewId}` MUST start with `status == 'pending'` and `adminResponse == ''`. Only a verified admin can transition status to `'approved'` or `'rejected'`.
2. **PII Isolation on Reviews**: Publicly readable `/reviews/{reviewId}` documents MUST NOT store email addresses. Reviewer email addresses are isolated in `/review_contacts/{reviewId}`, readable only by verified admins.
3. **Owner-Scoped User Data**: `/processing_jobs`, `/repair_passports`, `/layout_memories`, `/payments`, and `/human_review_orders` MUST enforce `userId == request.auth.uid` on create and restrict reads to the owner or a verified admin.
4. **Customer Request Integrity**: `/customer_requests/{requestId}` MUST initialize with `status == 'New'`, `adminNotes == ''`, and server timestamps (`request.time`). Non-admin users cannot read other users' requests or alter `status` / `adminNotes`.
5. **Strict Key & Size Bounds**: Every collection uses `keys().hasAll(...)` and `keys().hasOnly(...)` on create, `affectedKeys().hasOnly(...)` on update, and `.size()` bounds on every string and array.
6. **Temporal Integrity**: `createdAt` and `updatedAt` MUST match `request.time`, and `createdAt` is immutable on update.
7. **Server-Validated Pricing & Manual One-Time Payment Integrity**: `/payments/{paymentId}` enforces exact server-catalog INR pricing (`pay_as_you_go`: `99 INR` / `10` credits non-expiring, `business_monthly`: `199 INR` / 30 days, `business_yearly`: `899 INR` / 365 days, `simple_repair`: `49 INR`, `advanced_repair`: `69 INR`, `document_dna_passport`: `99 INR`, `human_review`: `199 INR`) plus HMAC `verificationSignature` when `status == 'Confirmed'`. `Failed`, `Cancelled`, and `Pending` records strictly enforce `creditsGranted == 0`. `/users/{userId}` requires `subscriptionAutoRenew == false` (zero auto-renewal), blocks payment replay via `incoming().latestPaymentId != existing().latestPaymentId`, and atomically grants credits/timed plan via `getAfter`. `/human_review_orders/{orderId}` enforces `priceInr == 199` on create.
8. **Immutable Admin Audit Logs & Segmented Settings**: `/admin_audit_logs/{logId}` is readable and append-only by verified admins (updates/deletes denied). `/settings/notifications` containing admin PII is strictly admin-only, while `/settings/platform` exposes read-only capacity/language configuration with admin-only updates.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Shadow Field Injection on Review Create**: `{ ..., isFeatured: true }` -> Blocked by `keys().hasOnly(...)`.
2. **Pre-Approved Review Spoofing**: `{ ..., status: 'approved' }` -> Blocked by `data.status == 'pending'`.
3. **Oversized ID Poisoning**: Document ID of 200 chars or containing `/` -> Blocked by `isValidId()`.
4. **PII Scraping on `review_contacts`**: Unauthenticated or regular user `get` / `list` on `/review_contacts` -> Blocked by `isAdmin()`.
5. **Cross-Tenant Processing Job Read**: User A listing `/processing_jobs` without `where('userId', '==', uid)` -> Blocked by `resource.data.userId == request.auth.uid`.
6. **User UID Spoofing on Job Create**: User A creating `/processing_jobs` with `userId: 'userB'` -> Blocked by `data.userId == request.auth.uid`.
7. **Unverified Email Admin Spoof**: Token with `email: 'shreyaravikumar29@gmail.com'` and `email_verified: false` -> Blocked by `request.auth.token.email_verified == true`.
8. **Customer Request Status Tampering**: Non-admin updating `/customer_requests/{id}` to `{ status: 'Completed' }` -> Blocked by `affectedKeys().hasOnly(...)` / `isAdmin()`.
9. **Client Timestamp Forgery**: Creating a document with `createdAt: '2020-01-01T00:00:00Z'` instead of `serverTimestamp()` -> Blocked by `data.createdAt == request.time`.
10. **Human Review Order Status Bypass**: User creating order with `reviewStatus: 'Completed'` -> Blocked by `data.reviewStatus == 'Submitted'`.
11. **Array Flood on Layout Memory**: Creating `layout_memories` with `fonts` array of 500 items -> Blocked by `data.fonts.size() <= 25`.
12. **Immortal Field Mutation, Payment Replay & Price Tampering**: Updating `createdAt` or `userId`, replaying `latestPaymentId == existing().latestPaymentId`, or creating a `Failed` payment with `creditsGranted: 10` -> Blocked by `incoming().latestPaymentId != existing().latestPaymentId` and `isExpectedPaymentPricing()`.

