# Overback | أوفر باك

متجر إلكتروني يمني تابع لمسند تك. هذا الفرع أساس تقني فقط، وليس متجراً جاهزاً للبيع.

## تشغيل التطوير
Node 24 LTS و pnpm 12.26.0 مطلوبان.

```sh
npm install -g pnpm@12.26.0
pnpm install
pnpm --filter @overback/app exec expo install --fix
pnpm typecheck
pnpm dev:app
# in another terminal
pnpm dev:dashboard
```

انسخ .env.example في كل تطبيق إلى .env.local وأضف مفتاح Supabase العام (publishable) فقط. لا تضع مفاتيح service_role أو secret في الواجهات. إعدادات المصادقة والجداول في المرحلة 03. التزم بملف pnpm-lock.yaml بعد توليده وفحصه. لا يُعد هذا الفرع صالحاً للدمج قبل نجاح الفحوصات وتثبيت ملف القفل.
