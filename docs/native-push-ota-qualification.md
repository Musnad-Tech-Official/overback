# Native clipboard, image compression, push and OTA qualification

The native adapter, Android default channel, config plugin and SDK dependency are tracked. Expo Router loads push-controls.native.tsx on Android and iOS. Web retains its separate fallback. Push and OTA remain disabled by default.

1. Use Node 24 and the pinned pnpm version. Run `pnpm install --frozen-lockfile`, `pnpm --filter @overback/app exec expo install --check` and `pnpm typecheck`. Rebuild native binaries after changing plugins.
2. Verify the actual Overback Expo account and project (slug overback, application ID com.musnadtech.overback). Do not reuse Siraj. Set OVERBACK_EAS_PROJECT_ID to its verified UUID, then run `node scripts/prepare-native-expo.mjs` for the full native push/OTA preparation. This additionally installs expo-updates, configures fingerprint runtime and preview EAS profile. Review and commit the generated diff.
3. Configure Android FCM v1 and iOS APNs. FCM is only the Android transport; Supabase remains the backend. Store Expo access token and a strong worker secret in Supabase Edge Function secrets; never add secrets to EXPO_PUBLIC variables.
4. Qualify customer-payment-notifications and then stage-17b-push-delivery in the isolated replay. Deploy the worker and schedule bounded POST using Supabase Cron/Vault only after qualification. Test permission grant/denial, verified-phone accounts, multiple accounts, logout, token changes, foreground/background/closed delivery, payment and support events, receipt errors and generic deep link. Enable EXPO_PUBLIC_OVERBACK_PUSH_ENABLED only after these tests.
5. Test real clipboard copy, image preservation/preview and oversized PNG/JPEG compression to 2 MiB; verify unreadable or unsupported sources are rejected and temporary images removed. Test camera permission and private support attachments. Native dependency changes require a new compatible APK/IPA; OTA alone cannot supply them.

No build, deployment, credential upload or hosted SQL mutation is authorized by this preparation alone.

References: https://docs.expo.dev/versions/v58.0.0/sdk/clipboard/ , https://docs.expo.dev/versions/v58.0.0/sdk/imagemanipulator/ , https://docs.expo.dev/push-notifications/push-notifications-setup/ and https://docs.expo.dev/eas-update/getting-started/ .
