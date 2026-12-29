<div align="center">
<img width="1200" height="475" alt="GHBanner" src="https://ai.google.dev/static/site-assets/images/share-ais-513315318.png" />
</div>

# Run and deploy your AI Studio app

This contains everything you need to run your app locally.

View your app in AI Studio: https://ai.studio/apps/bffe546d-efeb-4b66-adcf-06bf741006bb

## Run Locally

**Prerequisites:** Node.js 22.12 or later


1. Install dependencies:
   `npm ci`
2. Set the `GEMINI_API_KEY` in [.env.local](.env.local) to your Gemini API key
3. Run the app:
   `npm run dev`


## Admin access and Stripe rollout

1. Before publishing the rules or deploying this build, create an `admins/{uid}` document for each verified Firebase administrator, including the existing owner. Use Firebase Console or the Admin SDK. Verify the document by UID before switching the environment over to this build.
2. Set welcome credits in Admin → Platform & Config. If an earlier `pricing.overrides.json` contained a welcome-credit override, carry the intended value over there. Deploy the app and its `firestore.rules` together. Review balances and payment records from earlier builds before accepting live payments. The updated rules secure future writes and preserve existing records.
3. On an isolated staging Firebase project, use the matching `firebase-applet-config.json` and server-only `GOOGLE_SERVICE_ACCOUNT_JSON`. Set `APP_URL` to the staging origin. Add Stripe test credentials and enable `STRIPE_ALLOW_TEST` if staging runs in production mode.
4. Register `/api/payments/stripe/webhook` for `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed` and `checkout.session.expired`. Store its signing secret in `STRIPE_WEBHOOK_SECRET`.
5. Verify a page purchase, subscription and per-use product. Repeat the webhook and reload the return URL after a server restart. The wallet and payment history should change only once per paid Checkout Session. Verify expired, unpaid and invalid sessions leave balances unchanged.
6. Enable live mode only after staging passes and the owner authorizes live charging. Stripe refunds and disputes require manual reconciliation. Review earlier Document Rescue payments before launch. Its server-side AI requires a verified grant from the new checkout flow. Changing a legacy payment status in Admin is a record edit and has no effect on Stripe or balances.

## Search rollout

1. After deploying the archive, confirm that the public sitemap lists the canonical HTTPS URLs and that Home, Pricing and the main tool pages serve distinct titles and descriptions. Old query-string URLs should redirect to their canonical paths.
2. Use the verified domain property in Google Search Console to submit the sitemap. Inspect the home page, pricing, and priority tools such as Merge PDF, Compress PDF and PDF to Word.
3. Monitor branded queries such as DociPDF and Doci PDF alongside tool searches. Review indexing, impressions, clicks and average positions over time.
