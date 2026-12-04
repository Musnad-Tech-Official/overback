# Overback protected prototype previews

User approved testing/building the prototype only, not commercial launch. Vercel Hobby remains restricted to personal/non-commercial use; prototype guidance in https://community.vercel.com/t/is-hobby-plan-suitable-for-a-saas-prototype/7205 and https://vercel.com/docs/limits/fair-use-guidelines. Do not take actual orders, payments or public commercial traffic. Before commercial use choose an eligible plan or provider with explicit approval. No upgrades authorized.

Created two separate Vercel projects in team_n5e57F1PrYF4jhe0EJ0IhouJ:
- overback-web: prj_sIv50axaiyYmcvIbAd489yQ1dzVl, root apps/mobile, static Expo export.
- overback-dashboard: prj_MHEkfnaqeP75OczR3Spb2b9bsO0v, root apps/dashboard, Next.js.
Both configured Node 24.x, monorepo outside-root files, preview authentication protection, no Git integration or production deployment. Preview-only Supabase URL/publishable key and email OTP enabled flags were created and their names and targets verified. No secret/service-role/SMTP credentials in Vercel. Actual build and browser runtime not verified yet.

Operator: create CircleCI context OVERBACK_VERCEL_DEPLOY restricted to Overback only and expression pipeline.git.branch == "feat/03-auth-rbac" and not job.ssh.enabled. Add a dedicated VERCEL_TOKEN for this team directly; no token in chat, Git or Docs. Project and team IDs are fixed in the job. Do not reuse Siraj credentials. Verify latest exact commit and approve approve-overback-preview only after verify succeeds and the context is ready. Do not approve old workflow. The job checks target identity/root/Node 24 and preview protection. Uses pinned pnpm@12.26.0 and vercel@65.12.0 with vercel pull/build/deploy --prebuilt; CLI never uses --prod. Build runs without VERCEL_TOKEN; only URL artifacts persisted. No production promotion or custom domain assignment.
Test login, account-access, recovery and dashboard role checks with controlled test accounts only; no actual customers. Preview URLs require sign-in to authorized Vercel account. Check email delivery and Supabase logs. Never share password or OTP.
