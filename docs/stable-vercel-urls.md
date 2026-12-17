> تعليمات CircleCI أدناه تاريخية. اتبع [بوابات GitHub Actions](release-12.md) للتحقق الحالي. لا يُنفذ النشر تلقائيًا.

# Stable Overback prototype URLs

- Store: https://overback-web.vercel.app
- Dashboard: https://overback-dashboard.vercel.app

These are persistent Vercel aliases for the public prototype, not commercial production deployments. The protected CircleCI deploy job retains its approval and preview environment, and verifies both prebuilt targets are READY and match the exact approved SHA before moving either alias. The script checks that the branch has not advanced, refuses aliases belonging to another project, and reads each mapping back. Both aliases are updated sequentially, not atomically; investigate and retry the approved deployment if mapping fails. Application authentication, RLS, database migration and commercial activation gates are unchanged. Stable links were assigned to the latest existing READY deployments on 2026-12-07; their Git metadata was absent from connector results, so they must not be represented as the latest source revision. No production environment switch or paid domain purchase.
