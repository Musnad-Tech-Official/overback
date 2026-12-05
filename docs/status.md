# Project status

Stage 02 merged at 750570e. Stage 03 remains open in draft PR #2.
- Hosted customer and staff RLS migration and owner-only staff management/audit migration applied; rollback tests passed.
- Resend default sender delivers signup and recovery OTP to the account email; one confirmed account and profile. Domain verification pending. Password reset OTP verification passed, but changing to a different password is not yet verified.
- First owner assigned with explicit operator approval. One active owner and one initial audit event verified in database. Bootstrap audit actor is the approved owner identity; actual action performed by the operator via SQL.
- CircleCI on 1b6123d passed 37 tests and deployed both test applications. User screenshots confirm actual owner login and successful rendering of /staff with one owner and bootstrap audit record. Actual staff mutations in browser and multi-user denial remain unverified.
- Interim staff select/form/table styling updated; no permission logic changed. New CI pending. Final dashboard visual system, native runtime, email domain, multi-user and recovery checks remain. No commercial release, merge or paid service authorized.

Stage 03.1 started: shared semantic tokens, mobile ThemeProvider (system default), generated dashboard CSS and drift tests. NativeWind/Tailwind/Tajawal/next-themes/shadcn dependency compatibility pilot prepared; no new dependencies committed pending exact candidate lock and CI. Final UI not approved. Stage 03 live recovery/multi-user checks remain.
