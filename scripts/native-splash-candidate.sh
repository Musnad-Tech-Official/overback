#!/usr/bin/env bash
# Resolve and validate native splash in the disposable CircleCI checkout.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
test -z "$(git status --porcelain --untracked-files=no)"
pnpm install --frozen-lockfile
pnpm --filter @overback/app exec expo install --pnpm expo-splash-screen
node --input-type=module <<'NODE'
import fs from 'node:fs';
const path='apps/mobile/app.json';
const app=JSON.parse(fs.readFileSync(path,'utf8'));
const plugin=['expo-splash-screen',{image:'./assets/brand/splash-icon.png',imageWidth:180,resizeMode:'contain',backgroundColor:'#673DE6',dark:{image:'./assets/brand/splash-icon.png',backgroundColor:'#673DE6'}}];
app.expo.plugins=app.expo.plugins.filter(p=>(Array.isArray(p)?p[0]:p)!=='expo-splash-screen');
app.expo.plugins.push(plugin);
fs.writeFileSync(path,JSON.stringify(app,null,2)+'\n');
const layout='apps/mobile/app/_layout.tsx';
let source=fs.readFileSync(layout,'utf8');
if(!source.includes("import {View} from 'react-native';")||!source.includes('if(!loaded&&!error)'))throw Error('Unexpected root layout');
source=source.replace("import {View} from 'react-native';","import {View,Platform} from 'react-native';\nimport * as SplashScreen from 'expo-splash-screen';");
source=source.replace('function AppNavigator(){',"if(Platform.OS!=='web')void SplashScreen.preventAutoHideAsync().catch(()=>{});\nfunction AppNavigator(){");
source=source.replace('  if(!loaded&&!error)',"  useEffect(()=>{if(Platform.OS!=='web'&&(loaded||error))void SplashScreen.hideAsync().catch(()=>{});},[loaded,error]);\n  if(!loaded&&!error)");
fs.writeFileSync(layout,source);
NODE
pnpm install --frozen-lockfile
pnpm --filter @overback/app exec expo install --check
pnpm --filter @overback/app typecheck
pnpm --filter @overback/app export:web
pnpm --filter @overback/app exec expo prebuild --platform android --no-install --clean
# The generated Android project is a validation output, not a committed artifact.
node --input-type=module <<'NODE'
import fs from 'node:fs';
const dir='apps/mobile/android/app/src/main/res';
const styles=fs.readFileSync(dir+'/values/styles.xml','utf8');
if(!/windowSplashScreenAnimatedIcon|Theme\.SplashScreen/.test(styles))throw Error('Native splash theme missing');
const colors=fs.readFileSync(dir+'/values/colors.xml','utf8');
if(!/#673DE6/i.test(colors))throw Error('Brand splash color missing');
console.log('Android native splash resources verified');
NODE
# Publish only the ordinary Git diff of the known, reviewed project files.
mkdir -p /tmp/overback-splash
git diff --binary -- pnpm-lock.yaml pnpm-workspace.yaml apps/mobile/package.json apps/mobile/app.json apps/mobile/app/_layout.tsx > /tmp/overback-splash/splash.patch
test -s /tmp/overback-splash/splash.patch
git diff --check -- pnpm-lock.yaml pnpm-workspace.yaml apps/mobile/package.json apps/mobile/app.json apps/mobile/app/_layout.tsx
git rev-parse HEAD > /tmp/overback-splash/source-commit.txt
