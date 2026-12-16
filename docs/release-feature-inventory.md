# R0 feature inventory: source-to-environment review

Run `node scripts/release-feature-inventory.mjs` from the checked-out source (or use `--summary`). This report is generated on every candidate qualification and uploaded as a dedicated JSON artifact. Unit tests verify separation of app namespaces, unknown flags, SQL reference indexing and non-disclosure of source values.

- docs/release-env-key-snapshot.json records visible flag names only from the Vercel metadata read on 2026-12-16. It is not a live flag-value export, and branch-specific preview overrides or hidden entries are not proven.
- docs/release-feature-policy.json groups candidate flags by business workflow and identifies roles, migration/test evidence and acceptance prerequisites. File-level SQL/RPC co-occurrence is a review lead, never a proven flag dependency.
- The report explicitly lists missing production/preview names, unclassified flags and configured flags with no literal runtime source reference. No flag is automatically enabled, no missing name is silently marked approved, and no credentials or source text are included.
- Source scan uses tracked dashboard src, mobile src/app and migration/proposal SQL; dynamically assembled flags, indirect RPC wrappers, exact migration application and historical deployments require manual verification.
- Before release, classify every unknown flag, confirm effective non-secret boolean values against an approved per-environment manifest, verify exact RPC/migration and authenticated role evidence, and pass separate staging smoke/rollback. This inventory is informational; it deliberately does not block isolated CI on legacy missing names or declare production readiness.
