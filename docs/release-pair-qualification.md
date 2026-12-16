# R0 paired release qualification

## Observed facts (2026-12-16)
The Vercel metadata exposes literal non-secret boolean values without decryption: 37 dashboard and 25 web flags, all true in both preview and production. No value mismatch among those configured names. This does not establish flags embedded in historical builds or permission to activate missing features. See release-observed-flag-values.json (observation only).

Connected Supabase account contains the Overback production project, no separately named Overback staging project found. Both Vercel projects report zero custom environments and account limit zero. Do not repurpose another project, create a billable resource without approval, or use production as a staging fixture. Disposable PostgreSQL and browser fixture CI remain useful but do not establish hosted qualification.

## Executable pair gate
Use a reviewed external manifest for the exact checkout SHA and target (staging or production). It must have schema 1, sourceSha (full Git SHA), backendRef (project ref), target, and apps.dashboard.flags / apps.web.flags mapping every source, configured, and actual flag name to a boolean or null (absent). Do not commit a self-referential manifest into the candidate commit. A release owner reviews decisions; this script checks consistency, not authorization.

Generate source inventory with node scripts/release-feature-inventory.mjs > /tmp/overback-feature-inventory.json.
Then run node scripts/verify-release-pair.mjs /secure/approved-manifest.json /tmp/overback-feature-inventory.json /secure/dashboard.env /secure/web.env from the exact reviewed checkout. The env files must be the actual effective build inputs, including overrides; keep them private and delete after use. No secrets, env files or values should be attached as CI artifacts. Only a sanitized summary and approved non-secret manifest may be retained.

The checker fails closed on SHA mismatch, mismatched backend identity, use of the production backend for staging, missing/extra/incorrect flag decisions and development gallery enabled in production. It checks public configuration format, not key validity or network connectivity. Unit tests use synthetic values only. It is deliberately not wired into isolated QA as a production deployment gate; no approved manifest/staging credentials exist.

## Remaining hosted gates
1. Establish separate approved Supabase staging and protected preview build targets; use isolated synthetic accounts and catalog data, no production data clone.
2. Apply exact migrations and compare RPC signatures, role/grant and storage permissions; perform allowed/denied tests with separate authenticated users and staff.
3. Classify unknown source flags from CI artifact and review exact RPC dependencies and effective build values. Qualify actual web and dashboard builds with the pair gate.
4. Record both deployment IDs, Git SHA, smoke and rollback targets. Test login, public catalog, and authenticated cross-app workflows. Verify rollback of both aliases without reverting data; no production promotion until explicit approval.
