#!/usr/bin/env bash
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
pnpm --filter @overback/app exec expo prebuild --platform android --no-install --clean
node --input-type=module <<'NODE'
import fs from 'node:fs';
const dir='apps/mobile/android/app/src/main/res';
const styles=fs.readFileSync(dir+'/values/styles.xml','utf8');
if(!/windowSplashScreenAnimatedIcon|Theme\.SplashScreen/.test(styles))throw Error('Native splash theme missing');
const colors=fs.readFileSync(dir+'/values/colors.xml','utf8');
if(!/#673DE6/i.test(colors))throw Error('Brand splash color missing');
console.log('Android native splash resources verified');
NODE
git diff --exit-code -- pnpm-lock.yaml apps/mobile/package.json apps/mobile/app.json
