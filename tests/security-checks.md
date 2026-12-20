# Multi-user acceptance/security test (run against a new configured test project)

Use separate browser profiles and confirmed fictional test accounts A and B, and the owner's account. Never use real payments or real customer data.

1. A submits a request. A's list and request detail show only A's request.
2. B submits a different request. B cannot see A, including directly querying the public API with B's token, and cannot execute procura_request_action on A's ID.
3. A/B cannot SELECT procura_suppliers or other customer profiles; their table APIs only expose own profile. Without sign-in, all private table access fails.
4. A/B cannot call procura_update_settings, procura_save_supplier, procura_mail_status or procura_retry_mail; they also cannot run admin-only transitions on own order (source/quote/dispatch/delivered/refund).
5. Owner's password-only session cannot list customer requests, other profiles, suppliers or use admin RPCs. Complete TOTP. Owner now lists every request and can update settings.
6. Owner can create quote, but cannot use buyer approval/payment/release actions. Buyer cannot dispatch or release before delivery. Approved quote and payment totals originate from server-side values.
7. Direct UPDATE/INSERT/DELETE on profile/request/settings/supplier tables fails from anon/authenticated. All modifications must use the validated RPCs.
8. Poll worker with wrong secret: should fail and not return payload. Valid worker secret is in private Google Script Properties. Queue returns at most 10 leased rows; acknowledge with matching lease.
9. Submit request with formula-leading text, confirm Sheets stores literal text (no formula execution); notification uses plain text. Verify ID dedup and email status.
10. Complete test before inviting anyone. Confirm Google Sheet is private, and verify browser has no service_role key or mail worker secret.
