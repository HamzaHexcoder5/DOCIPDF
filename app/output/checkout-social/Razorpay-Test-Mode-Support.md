# Razorpay Test Mode checkout support request

DociPDF staging: https://staging.docipdf.com/pricing

A signed-in user selects 10 PDF pages for ₹99. DociPDF has successfully created Razorpay Test Mode orders for 9,900 paise in INR. Standard Checkout opens, but the payment form never renders on the affected connection. The recovery screen appears after 20 seconds.

The browser previously recorded HTTP 406 for /v1/checkout/public. A direct diagnostic request to the same path with the public Test Mode key and staging referrer independently returned HTTP 406 with an empty body and Server: awselb/2.0 at 17:54:36 UTC on 27 Dec 2026. The browser also logged HTTP 403 for a separate telemetry request.

Could Razorpay confirm which edge policy or account setting produced the 406 and what supported change is required for Test Mode checkout on staging.docipdf.com? The account owner can provide the test order ID, public key ID and a redacted Network capture privately in the support case.

A genuine test payment and the 10-page balance increase are still unverified.

## Latest staging verification

The current staging build serves the signed-in header update. On 27 Dec 2026, the app created a fresh Razorpay Test Mode order for INR 9,900 paise, with 10 pages recorded on the order and zero pages credited before payment. A direct diagnostic request to the checkout endpoint using the matching public Test Mode key and order returned HTTP 406 at 18:31:02 UTC. Temporary Firebase test records were removed. No real money was charged.
