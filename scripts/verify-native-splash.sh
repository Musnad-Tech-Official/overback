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
const manifest=fs.readFileSync('apps/mobile/android/app/src/main/AndroidManifest.xml','utf8');
const channel=manifest.match(/<meta-data\b[^>]*android:name="com\.google\.firebase\.messaging\.default_notification_channel_id"[^>]*>/)?.[0];
if(!channel?.includes('android:value="overback-updates"'))throw Error('Android default push channel missing');
console.log('Android splash resources and notification channel metadata verified');
NODE
# Expo prebuild intentionally rewrites the two native launch commands in a
# disposable checkout. Accept only that known change; never accept dependency drift.
node --input-type=module <<'NODE'
import fs from 'node:fs';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const path='apps/mobile/package.json';
const original=execFileSync('git',['show','HEAD:'+path],{encoding:'utf8'});
const before=JSON.parse(original),after=JSON.parse(fs.readFileSync(path,'utf8'));
for(const [key,expected] of [['android','expo run:android'],['ios','expo run:ios']]){
 assert.ok(after.scripts[key]===before.scripts[key]||after.scripts[key]===expected,'Unexpected '+key+' script');
 after.scripts[key]=before.scripts[key];
}
assert.deepEqual(after,before,'Prebuild must not change dependencies or other manifest settings');
fs.writeFileSync(path,original);
console.log('Known native script rewrite verified; manifest restored');
NODE
git diff --exit-code -- pnpm-lock.yaml apps/mobile/package.json apps/mobile/app.json
