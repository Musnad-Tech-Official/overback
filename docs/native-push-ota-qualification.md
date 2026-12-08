# Native Push / OTA qualification

Current repository has the web-safe interface and server candidate. Neither push nor OTA is enabled by default.

1. Use the actual Overback Expo account and verify the project (slug overback, application ID com.musnadtech.overback). Do not reuse the Siraj project.
2. On an authenticated checkout with Node 24 and pinned pnpm, set OVERBACK_EAS_PROJECT_ID to the verified UUID and run `node scripts/prepare-native-expo.mjs`. This uses Expo's SDK-compatible installer, pins resolved versions, regenerates the lockfile, creates the native adapter and a preview-only EAS profile. Review/commit the generated diff; the script does not build or publish.
3. Configure platform transport credentials: Android FCM v1 and iOS APNs. FCM is only Android transport; Supabase remains the entire backend. Enable Expo push security and store the Expo access token and a strong worker secret in Supabase Edge Function secrets; never add secrets to EXPO_PUBLIC variables.
4. Qualify the push migration, then deploy overback-push-dispatch with its dedicated secret and schedule a bounded POST from Supabase Cron/Vault. No public client invokes this worker. Test permission grant/denial, multiple accounts, logout, token changes, foreground/background/closed delivery, receipt errors, and generic notification deep link. Enable EXPO_PUBLIC_OVERBACK_PUSH_ENABLED only after these tests.
5. OTA uses runtime fingerprint and preview channel; native dependency changes require a new compatible build. Test preview update and rollback using the actual EAS project before any production configuration. No APK or OTA publish is authorized by this setup alone.

References: https://docs.expo.dev/push-notifications/push-notifications-setup/ and https://docs.expo.dev/eas-update/getting-started/ .
