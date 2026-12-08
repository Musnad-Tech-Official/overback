// Run in a checked-out workspace only after EAS project ownership is verified.
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..'),app=resolve(root,'apps/mobile');
const project=process.env.OVERBACK_EAS_PROJECT_ID;
if(!project||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(project))throw Error('Set actual verified OVERBACK_EAS_PROJECT_ID');
const configPath=resolve(app,'app.json'),config=JSON.parse(readFileSync(configPath,'utf8'));
if(config.expo.slug!=='overback'||config.expo.android.package!=='com.musnadtech.overback'||config.expo.ios.bundleIdentifier!=='com.musnadtech.overback')throw Error('Wrong Expo project');
if(config.expo.extra?.eas?.projectId&&config.expo.extra.eas.projectId!==project)throw Error('Conflicting existing EAS project');
const nativePath=resolve(app,'src/components/push-controls.native.tsx'),easPath=resolve(app,'eas.json');
if(existsSync(nativePath)||existsSync(easPath))throw Error('Existing native setup: review manually instead of overwriting');
const run=(args,cwd=root)=>{const r=spawnSync('pnpm',args,{cwd,stdio:'inherit'});if(r.error||r.status!==0)throw Error('Native dependency/setup command failed')};
run(['--filter','@overback/app','exec','expo','install','expo-notifications','expo-updates','--pnpm']);
const pkgPath=resolve(app,'package.json'),pkg=JSON.parse(readFileSync(pkgPath,'utf8'));
for(const name of ['expo-notifications','expo-updates']){
 const version=JSON.parse(readFileSync(resolve(app,'node_modules',name,'package.json'),'utf8')).version;
 if(typeof version!=='string'||!/^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/.test(version))throw Error('Invalid installed version');
 pkg.dependencies[name]=version;
}
writeFileSync(pkgPath,JSON.stringify(pkg,null,2)+'\n');
run(['install','--lockfile-only']);
run(['install','--frozen-lockfile']);
config.expo.extra={...config.expo.extra,eas:{...config.expo.extra?.eas,projectId:project}};
config.expo.runtimeVersion={policy:'fingerprint'};
config.expo.updates={...config.expo.updates,url:'https://u.expo.dev/'+project,checkAutomatically:'ON_LOAD',fallbackToCacheTimeout:0};
if(!(config.expo.plugins??[]).some(p=>(Array.isArray(p)?p[0]:p)==='expo-notifications'))config.expo.plugins.push(['expo-notifications',{defaultChannel:'overback-updates'}]);
writeFileSync(configPath,JSON.stringify(config,null,2)+'\n');
writeFileSync(easPath,JSON.stringify({build:{preview:{distribution:'internal',channel:'preview',android:{buildType:'apk'}}}},null,2)+'\n');
writeFileSync(nativePath,readFileSync(resolve(root,'scripts/native-bootstrap/push-controls.native.tsx.txt'),'utf8'));
run(['--filter','@overback/app','exec','expo','install','--check']);
run(['--filter','@overback/app','typecheck']);
console.log('Native candidate prepared. Review and commit app config, package and lockfile, native source and eas.json. No build/update/credential upload performed.');
