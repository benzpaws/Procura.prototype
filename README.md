# Procura V2 — cloud-connected procurement prototype

Keep the existing public V1 online until this V2 has been configured and tested. V2 uses Supabase for account access, shared requests and server-side permissions; your private Google Sheet receives an audit row and Gmail notification for each new request. No actual payment processing.

## 1 — Create Supabase (do this first)

1. Go to https://supabase.com/dashboard and create a project in your account. Keep the database password private.
2. In SQL Editor create a new query, paste the ENTIRE contents of `backend/01-schema.sql`, and click Run. Use a **new project** only; this schema is a fresh installation, not a migration.
3. In Authentication → Providers / Sign In methods enable the Email provider and confirmation. For public registration beyond testing, configure your own SMTP provider; Supabase's default email service may only send to project-team addresses and is rate-limited.
4. In Authentication → URL Configuration set Site URL to your published buyer URL (currently https://benzpaws.github.io/Procura.prototype/). Add the exact redirect URLs:
   - https://benzpaws.github.io/Procura.prototype/
   - https://benzpaws.github.io/Procura.prototype/admin.html
   - for local testing only: http://localhost:4173/ and http://localhost:4173/admin.html (remove these after testing).
5. Create your owner account in Authentication → Users → Add user: **brandwisepro@gmail.com**. Set a strong unique password privately and confirm the email. Do not send passwords to ChatGPT or place them in any repository.
6. In SQL Editor paste and run `backend/02-owner.sql`. Ensure the returned admin list contains exactly your account. This allowlist uses the verified user's UUID, not a frontend email comparison.
7. In project Connect / Settings → API Keys copy the Project URL and **publishable** key (or legacy **anon** key). In `config.js`, replace only the two placeholder values. NEVER use the service_role/secret key in GitHub or Google. The frontend relies on database RLS to secure its public key.

## 2 — Publish V2 (after setting the config)

For a safe test, create a separate GitHub Pages repository and add that exact URL and admin URL to Supabase's Redirect URLs first. Or preserve a backup/tag of V1 before replacing the root files of your existing repo.

Upload these frontend files to the chosen repository root: index.html, admin.html, app.js, cloud.js, config.js, model.js, style.css, sw.js, manifest.webmanifest, icons/ and .nojekyll. Backend scripts are setup files, NOT deployed endpoints. They contain no credentials; you can keep them private and need not upload them.

In repository Settings → Pages, deploy from main / root. Once deployed, the buyer app is https://benzpaws.github.io/Procura.prototype/ and your private owner interface is https://benzpaws.github.io/Procura.prototype/admin.html if you replaced the original site. Otherwise use your new test URL. Update URLs in the email script if you choose a new URL.

Open the admin URL, sign in with your owner account and enroll an authenticator (scan the QR or manually enter its secret). Enter the current 6-digit code. Store your authenticator backup safely; do not share the QR/key. Customers cannot access admin data even if they know the URL. Server-side access requires the administrator UUID AND an aal2 token. No Switch to admin button.

## 3 — Google Sheets + Gmail notification setup

1. Log in to your Google account and create a PRIVATE [Google Sheet](https://sheets.new). Do not make it public or share it with customers. Name it Procura Requests. Copy its spreadsheet ID from the URL between /d/ and /edit.
2. In Supabase SQL Editor run `backend/03-mail-secret.sql` ONCE. Copy the returned random **worker_secret** directly into Google Script Properties. It is a private, narrow-scope secret. Running this script again rotates it and invalidates the old worker.
3. In your Google Sheet open Extensions → Apps Script. Replace Code.gs with the contents of `backend/Google-Apps-Script.gs`.
4. Open Apps Script Project Settings → Script Properties and add these exact pairs:
   - SUPABASE_URL — the project URL.
   - SUPABASE_PUBLISHABLE_KEY — the public publishable/anon key.
   - MAIL_WORKER_SECRET — the secret from step 2 (not the service-role key).
   - SPREADSHEET_ID — the private spreadsheet ID from step 1.
5. Save. Select function `installProcuraTrigger` and click Run. Authorize access to the private sheet, outgoing email and external HTTPS requests in your own Google account. The script does NOT need deployment as a public web app.
6. Select and run `pollProcuraRequests` once to check connectivity. It runs every five minutes thereafter (trigger timing is approximate). Every new request generates a durable database job; the script logs it once to the private sheet and sends a notification to brandwisepro@gmail.com. The admin Settings page displays queue status. Failed jobs retry with an interval and can be manually requeued; Apps Script quota and trigger delays apply. In a crash between sending and recording, duplicate notification emails are possible; request ID is the deduplication reference.

No mail is sent until Google authorization and trigger are configured. The script sends from the Google account that authorizes it. Do not put the mail secret or server keys in GitHub; do not share Script Properties.

## 4 — Acceptance test before going live

- Confirm you can sign in to admin and complete authenticator verification.
- Use a different confirmed customer email in a separate browser/private window. Register, confirm email, sign in and submit a fictional request.
- On your administrator device, click Refresh. You should see the new request and buyer information.
- Poll the Google worker manually or wait around five minutes, and confirm both the private sheet row and notification email. Check Settings → Email queue for sent/failed state.
- Send a quote; switch to the customer device, refresh, approve quote, simulate payment, record shipment in admin, mark delivered and simulate release in customer app.
- Test customer A cannot read customer B's requests, cannot use admin RPCs, and cannot access admin with password alone. See `tests/security-checks.md`.
- Modify settings in admin, then refresh customer app. Check prices, fees, announcement and category changes.
- Test the iPhone Safari layout and home-screen installation. V2 requires internet. If an older service worker serves V1, reload or remove and re-add the installed app after deployment.
- Test signup, email confirmation, reset, logout, amount validation, notification retry and app refresh before any pilot.

## What V2 does and does not do

- Shared persistent database, separate account types, owner-only admin plus TOTP MFA, server-controlled actions and row visibility.
- Change brand name, announcement, category list, open/paused request intake, demo pricing, active request limits and suggested sourcing fee tiers. Manage supplier records, customer profiles/demo plan assignment, requests, quotes, simulated transactions and messages.
- Email and Sheet polling through a narrow secret-protected queue. Not true real-time push. Refresh to retrieve new records. New requests are stored even if mail fails.
- **No real escrow, live billing, money movement, shipment API, customer confirmation emails beyond auth or production-grade fraud controls.** No reference image upload in V2 until private object storage and access policies are implemented; reference links remain supported.
- No public demo admin switch. V1 browser-local records are not migrated. No account credentials included. Public sign-up requires verified email, and the test email delivery service may have restrictions.
- This is an integration starter, not a completed security audit. Enforce rate limits, use a dedicated SMTP sender, establish privacy/retention practices, test RLS using two distinct customer accounts, and review operational compliance before real customers. Admin password reset and MFA recovery should be tested with owner-controlled backup procedures.
- Google MailApp daily quotas and time-driven trigger limits apply. Commercial payment integrations would need licensed providers and a server-side payment ledger.

## Checks included
`npm test` exercises V1-compatible pure workflow calculations only; SQL integration and real Google mail must be tested with the user's configured project. JS syntax and package structure are verified independently.
