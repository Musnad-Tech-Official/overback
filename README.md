# Overback | أوفر باك

متجر إلكتروني يمني تابع لمسند تك. هذا الفرع أساس تقني فقط، وليس متجراً جاهزاً للبيع.

## تشغيل التطوير
Node 24 LTS و pnpm 12.26.0 مطلوبان.

```sh
npm install -g pnpm@12.26.0
pnpm install --frozen-lockfile
pnpm --filter @overback/app exec expo install --check
pnpm typecheck
pnpm dev:app
# in another terminal
pnpm dev:dashboard
```

انسخ .env.example في كل تطبيق إلى .env.local وأضف مفتاح Supabase العام (publishable) فقط. لا تضع مفاتيح service_role أو secret في الواجهات. إعدادات المصادقة والجداول في المرحلة 03. ملف pnpm-lock.yaml محفوظ ومتحقق منه؛ لا تعد توليده إلا عند تغيير الحزم. يستخدم اختبار CI مفتاح النشر العام فقط للوصول إلى Auth وData API دون كتابة بيانات. لا تُعد المصادقة أو وظائف الأعمال مكتملة في هذه المرحلة.
