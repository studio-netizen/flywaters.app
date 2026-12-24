# Security architecture
- Admin credentials remain server-validated; every admin token must match an unexpired, unrevoked hash in service-role-only `admin_sessions`, including media endpoints, so logout invalidates retained tokens.
- R2 signed PUT requests require a positive integer size within 10 MB and sign all supplied headers, including content-length, to enforce the byte limit at storage.
- TurnstileCheck is shared across auth and contact forms; load the provider only on those forms and clear single-use tokens after each attempt.
- Auth CAPTCHA must be enabled in Lovable Cloud after publishing every auth flow; a client widget or separate signup proxy is not enforcement.
- Contact submissions go through submit-contact with server-side Turnstile action/hostname validation; direct client inserts are forbidden to prevent bypass.- Client writes to messages, posts, comments, reviews and profiles use column-level grants; never grant created_at, counters, review spot changes or guide fields to clients, so server values cannot be forged.
- Owner-only member flags (onboarding, age confirmation, referral) live in `profile_private`; the same-named `profiles` columns are deprecated and unreadable by clients, so select explicit profile columns, never `*`.
- Admin suspension writes `account_suspensions`, which restrictive row policies check on member writes, so a ban takes effect before the session expires.
