# Procura — mobile-first procurement prototype

A dependency-free, installable progressive web app for testing a general procurement service, serving individuals and businesses. **Procura** is a temporary working name.

## Publish on GitHub Pages

1. Unzip the ZIP file. Open the extracted folder.
2. Create a GitHub repository (for example, `procura-prototype`). For standard free GitHub Pages hosting, choose a public repository. Do not include any confidential data.
3. Upload **all files and folders inside the extracted folder**, including `index.html`, `style.css`, `app.js`, `model.js`, `manifest.webmanifest`, `sw.js` and `icons/`, into the repository root. Keep the file names unchanged. The `.nojekyll` file is included if uploading with Git; the app can also work without it.
4. Open the repo's **Settings → Pages**. Under Build and deployment, select **Deploy from a branch**, choose **main** (or the branch where you uploaded the files) and **/ (root)**, then Save.
5. After deployment, open the GitHub Pages URL displayed in Settings → Pages on your phone.
6. On iPhone, open it in Safari, tap Share → Add to Home Screen. On Android, open in Chrome and use the install/add-to-home-screen menu if available.

No build step, API key, package install, or backend is needed to host this demo. GitHub Pages is static hosting; it cannot run a private database or secure payment backend.

## Local testing

Use a local web server (ES modules and offline functionality require a web origin, so don't simply double-click index.html).
```sh
python3 -m http.server 4173
```
Open http://localhost:4173 in the browser.

For domain tests (Node.js 18+):
```sh
npm test
```

## Try the complete demo

1. Start in the buyer workspace. Create a new request using fictional information.
2. Switch to Admin from the top bar. Open that request, then start sourcing and publish a supplier quotation. You can add multiple quotations.
3. Switch to Buyer, open Requests, select the quotation and accept it. Simulate protected payment.
4. Switch to Admin, open the request, record a shipment with carrier and tracking reference, then mark it delivered.
5. Switch to Buyer and confirm receipt to simulate release of funds.
6. Alternatively, after simulated payment, report a dispute. In Admin, resolve it by a simulated refund.
7. Try the Plans tab ($99, $199, $500 / month or one-time tiered service). In Account, you can set up an individual/business demo profile or reset data.

Both demo workspaces share the data in the **same browser**. Refreshing retains changes using localStorage. Switching workspaces is intentionally unrestricted for the prototype. On a second browser or device, data is independent.

## Before commercial launch — not production-ready

- No real authentication, identity verification, role enforcement, secure database or multi-user synchronization.
- No money movement, third-party payment/escrow system, real refund/charge, subscription billing, or automatic release of funds. All financial actions are labelled as simulations.
- No actual supplier verification, live carrier tracking, automatic sourcing, or messaging network. Tracking links and messages are entered manually.
- One-time fee tiers and request limits are illustrative. Final legal terms, taxes, customs, fee structure, prohibited-goods policy and dispute process need validation.
- Do not enter real payment details or confidential personal or business information.
- Production requires a server with enforced roles, secure authentication, audit-log and database, supplier verification, licensed payment/conditional payout partner, webhooks, tax/logistics integrations, data-protection controls, security and compliance review. A regular company bank account is not an escrow account.

## Files

- index.html, style.css — responsive interface
- app.js — interactive views and state persistence
- model.js — request lifecycle, quotation totals, mock payment state, demo data
- manifest.webmanifest, sw.js, icons/ — PWA install metadata, offline shell
- tests/model.test.js — lifecycle and fee tests
