# Historical order media — implementation boundary and acceptance contract

Current order lines already freeze names, SKU, quantity and prices. They do not freeze an image. The public catalog-media uploader uses random object names, no upsert, and no client update/delete policy (see docs/public-catalog-media.md and stage_15_public_media). However the dashboard also accepts external URLs and administrative cleanup may delete unreferenced objects. Merely saving the current URL cannot prove historical immutability.

## Required next backend implementation
- Generate an additive migration in a disposable local Supabase instance; retain the existing authenticated order ownership policy and existing order creation contracts. Capture managed image object identity at order-line insertion, not from a customer-supplied URL. Cover checkout, transfer, coupon, staff/manual and replacement orders.
- Retain referenced managed media objects for the documented order retention period. Enforce this in the administrative cleanup workflow, not by directly deleting storage metadata. External or mutable images need a separately qualified ingestion/copy path; never fetch arbitrary remote URLs from privileged order creation. Do not backfill old orders with present-day images and call them historical.
- Expose only the order-owned historical image reference to the authorized reader; keep a distinct current-catalog fallback for legacy/missing images. No payment proof or private documents in public catalog storage.
- Add tests for old orders, new orders, image replacement/archival, unauthorized access, cleanup retention and all order creation paths. Real Storage object lifecycle test is mandatory, not just SQL metadata replay.

No migration or hosted database change made in this UI batch. The user has expressly withheld test/build/deployment permission. The current application continues to label catalog-current imagery accurately.
