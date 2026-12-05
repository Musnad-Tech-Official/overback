#!/usr/bin/env bash
# Isolated experiment: no changes to the checkout or deployed applications.
set -euo pipefail
umask 077
root="$(git rev-parse --show-toplevel)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
git -C "$root" archive HEAD | tar -x -C "$work"
cd "$work"
pnpm install --frozen-lockfile
pnpm --filter @overback/app exec expo install --pnpm expo-font react-native-reanimated react-native-worklets react-native-safe-area-context expo-system-ui react-native-svg
pnpm --filter @overback/app add --save-exact nativewind@5.0.0-rc.0 react-native-css@3.1.0-rc.0 @expo-google-fonts/tajawal@0.4.1
pnpm --filter @overback/app add --save-dev --save-exact tailwindcss@4.1.12 @tailwindcss/postcss@4.1.12 postcss@8.5.6 lightningcss@1.30.1
pnpm --filter @overback/dashboard add --save-exact next-themes@0.4.6 clsx@2.1.1 class-variance-authority@0.7.1 tailwind-merge@3.3.1 @radix-ui/react-slot@1.2.3 @fontsource/tajawal
pnpm --filter @overback/dashboard add --save-dev --save-exact tailwindcss@4.1.12 @tailwindcss/postcss@4.1.12 postcss@8.5.6
pnpm --filter @overback/app exec expo install --check
cat > apps/mobile/metro.config.js <<'EOF'
const {getDefaultConfig}=require('expo/metro-config');
const {withNativewind}=require('nativewind/metro');
module.exports=withNativewind(getDefaultConfig(__dirname));
EOF
for target in apps/mobile apps/dashboard; do
 cat > "$target/postcss.config.mjs" <<'EOF'
export default {plugins:{"@tailwindcss/postcss":{}}};
EOF
done
cat > apps/mobile/global.css <<'EOF'
@import "tailwindcss/theme.css" layer(theme);
@import "tailwindcss/preflight.css" layer(base);
@import "tailwindcss/utilities.css";
@import "nativewind/theme";
EOF
cat > apps/mobile/styles.d.ts <<'EOF'
declare module "*.css";
EOF
node --input-type=module <<'NODE'
import fs from 'node:fs';
const layout='apps/mobile/app/_layout.tsx';
let text=fs.readFileSync(layout,'utf8');
text="import '../global.css';\nimport {useFonts,Tajawal_400Regular,Tajawal_700Bold} from '@expo-google-fonts/tajawal';\n"+text;
text=text.replace('export default function RootLayout() {','export default function RootLayout() {\n  const [fontsLoaded,fontError]=useFonts({Tajawal_400Regular,Tajawal_700Bold});');
text=text.replace('return <ThemeProvider>','if(!fontsLoaded&&!fontError)return null;\n  return <ThemeProvider>');
fs.writeFileSync(layout,text);
const home='apps/mobile/app/index.tsx';
text=fs.readFileSync(home,'utf8').replace('<View style={[styles.panel','<View className="rounded-2xl" style={[styles.panel').replace('fontSize:32,fontWeight:',"fontFamily:'Tajawal_700Bold',fontSize:32,fontWeight:").replace('body:{fontSize:',"body:{fontFamily:'Tajawal_400Regular',fontSize:");
fs.writeFileSync(home,text);
const css='apps/dashboard/src/app/globals.css';
fs.writeFileSync(css,'@import "tailwindcss";\n'+fs.readFileSync(css,'utf8')+'\nbody{font-family:Tajawal,system-ui,sans-serif}\n');
const dash='apps/dashboard/src/app/layout.tsx';
text=fs.readFileSync(dash,'utf8');
text="import '@fontsource/tajawal/400.css';\nimport '@fontsource/tajawal/700.css';\nimport {ThemeProvider} from './pilot-theme-provider';\n"+text;
text=text.replace('<html lang="ar" dir="rtl"><body>{children}</body>','<html lang="ar" dir="rtl" suppressHydrationWarning><body><ThemeProvider>{children}</ThemeProvider></body>');
fs.writeFileSync(dash,text);
NODE
cat > apps/dashboard/src/app/pilot-theme-provider.tsx <<'EOF'
'use client';
import {ThemeProvider as NextThemes} from 'next-themes';
import type {ReactNode} from 'react';
export function ThemeProvider({children}:{children:ReactNode}){return <NextThemes attribute="class" defaultTheme="system" enableSystem>{children}</NextThemes>;}
EOF
# Build before typecheck so Metro can generate the v5 augmentation.
pnpm build
pnpm typecheck
mkdir -p /tmp/overback-design-pilot
cp pnpm-lock.yaml /tmp/overback-design-pilot/
cp apps/mobile/package.json /tmp/overback-design-pilot/mobile-package.json
cp apps/dashboard/package.json /tmp/overback-design-pilot/dashboard-package.json
git hash-object pnpm-lock.yaml > /tmp/overback-design-pilot/lock-blob
printf 'Design dependency candidate built successfully; native runtime still unverified.\n'
