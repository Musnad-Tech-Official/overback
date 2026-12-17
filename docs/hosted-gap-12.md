# مطابقة قاعدة أوفر باك مع مستودع الإصدار

أُجري الفحص في 17 ديسمبر 2026 بقراءة سجل الترحيلات وكتالوج PostgreSQL فقط. لم يقرأ الفحص أي صف من جداول العملاء والمبيعات، ولم يغيّر القاعدة. حالة المشروع قد تتغير بعد وقت الفحص.

- تطابق أول 70 ترحيلًا بالاسم والإصدار. آخرها `20261214190419`. لم تظهر إصدارات إضافية في السجل المستضاف.
- غاب 21 ترحيلًا من أصل 91. أكد فحص pg_proc غياب الأسماء العامة الـ27 أدناه. منها 25 اسمًا تتطلبها تطبيقات العميل ولوحة التحكم، ودالتان لعامل الإرسال هما `overback_claim_push_batch` و`overback_finish_push_attempt`. لم يظهر العامل overback-push-dispatch في قائمة Edge Functions.
- شمل فحص public عدد 25 جدولًا، وكلها مفعّلة الحماية على مستوى الصفوف، و71 سياسة. لا يثبت ذلك صحة كل سياسة لكل دور.
- أعاد الفحص المولّد 46 صفًا مانعًا، منها 21 لغياب الترحيلات و25 لغياب دوال من بين 197 اسمًا تستخدمها التطبيقات. اجتازت النسخة المحلية بعد الترحيلات فحص الأسماء الـ197. تتطلب المطابقة الكاملة فحص التواقيع والصلاحيات والأداء الفعلي.

## الفروق المتحققة

| الترحيل الغائب عن السجل | الدوال العامة الغائبة |
| --- | --- |
| [20261216185000_order_confirmation_eligibility](../supabase/migrations/20261216185000_order_confirmation_eligibility.sql) | `overback_can_confirm` |
| [20261216191000_stage_11h_draft_account_setup](../supabase/migrations/20261216191000_stage_11h_draft_account_setup.sql) | `overback_prepare_missing_finance_accounts` |
| [20261216191001_customer_short_referrals](../supabase/migrations/20261216191001_customer_short_referrals.sql) | `overback_customer_referral_v2` |
| [20261216191002_customer_order_timeline](../supabase/migrations/20261216191002_customer_order_timeline.sql) | `overback_customer_order_timeline` |
| [20261216191003_order_historical_media](../supabase/migrations/20261216191003_order_historical_media.sql) | تغيير في البنية أو الدوال الداخلية |
| [20261216191004_customer_address_kinds](../supabase/migrations/20261216191004_customer_address_kinds.sql) | `overback_replace_customer_address_v2` |
| [20261216191005_customer_support_images](../supabase/migrations/20261216191005_customer_support_images.sql) | `overback_support_image_ids` |
| [20261216191006_customer_delivery_contact](../supabase/migrations/20261216191006_customer_delivery_contact.sql) | `overback_customer_delivery_contact` |
| [20261216191007_customer_transfer_correction](../supabase/migrations/20261216191007_customer_transfer_correction.sql) | `overback_request_transfer_correction`، `overback_transfer_correction_status`، `overback_reserve_corrected_receipt`، `overback_submit_corrected_receipt` |
| [20261216191008_receipt_verification_hash](../supabase/migrations/20261216191008_receipt_verification_hash.sql) | `overback_verify_transfer_with_hash` |
| [20261216191009_customer_payment_notifications](../supabase/migrations/20261216191009_customer_payment_notifications.sql) | `overback_notification_inbox_v2` |
| [20261216191010_customer_notification_filtered_inbox](../supabase/migrations/20261216191010_customer_notification_filtered_inbox.sql) | `overback_notification_inbox_filtered` |
| [20261216191011_customer_order_display](../supabase/migrations/20261216191011_customer_order_display.sql) | `overback_customer_order_display` |
| [20261216191012_store_public_preferences](../supabase/migrations/20261216191012_store_public_preferences.sql) | `overback_save_store_public_preferences` |
| [20261216191013_stage_17b_push_delivery](../supabase/migrations/20261216191013_stage_17b_push_delivery.sql) | `overback_register_push_device`، `overback_unregister_push_device`، `overback_claim_push_batch`، `overback_finish_push_attempt` |
| [20261216191014_customer_private_avatar](../supabase/migrations/20261216191014_customer_private_avatar.sql) | تغيير في البنية أو الدوال الداخلية |
| [20261216191015_customer_password_capability](../supabase/migrations/20261216191015_customer_password_capability.sql) | `overback_own_password_capability` |
| [20261216191016_customer_avatar_privacy_review](../supabase/migrations/20261216191016_customer_avatar_privacy_review.sql) | `overback_account_erasure_avatar_present` |
| [20261216191017_customer_support_conversation_summary](../supabase/migrations/20261216191017_customer_support_conversation_summary.sql) | `overback_own_support_conversation_summaries`، `overback_acknowledge_support_replies` |
| [20261216191100_store_overview](../supabase/migrations/20261216191100_store_overview.sql) | `overback_store_overview` |
| [20261217110000_receipt_review_snapshot](../supabase/migrations/20261217110000_receipt_review_snapshot.sql) | `overback_review_proofs`، `overback_reject_reviewed_transfer` |

## إعادة التحقق

يولّد `node scripts/check-application-contracts.mjs --hosted-audit` استعلام SELECT مستقلًا، وتحفظه بوابة GitHub Actions مع فهرس الميزات. يُفحص الاستعلام قبل تشغيله في جلسة إدارية للقراءة فقط على المشروع المقصود. كل صف نتيجة يمنع اعتماد المطابقة ويتطلب مراجعة. الاستعلام لا يطبّق أي SQL مقترح ولا يفعّل وظائف. بعد مطابقة السجل يلزم التحقق بصورة مستقلة من التواقيع والوسائط وصلاحيات الأطراف وخصوصية التخزين وعامل الإرسال، ثم تأهيل مسارات العمل في بيئة اختبار معتمدة.
