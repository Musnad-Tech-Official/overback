// Materialize SDK-compatible native modules on an authenticated, networked checkout.
// No build, publish, credential upload, Supabase mutation or tests by default.
import {readFileSync,writeFileSync,existsSync,unlinkSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..'),app=resolve(root,'apps/mobile');
const args=new Set(process.argv.slice(2));
if([...args].some(a=>!['--dependencies-only','--check'].includes(a)))throw Error('Unknown option');
const depsOnly=args.has('--dependencies-only'),project=process.env.OVERBACK_EAS_PROJECT_ID;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
if(!depsOnly&&(!project||!uuid.test(project)))throw Error('Set actual verified OVERBACK_EAS_PROJECT_ID or use --dependencies-only');
if(process.versions.node.split('.')[0]!=='24')throw Error('Use Node 24 as declared by the workspace');
const configPath=resolve(app,'app.json'),pkgPath=resolve(app,'package.json'),lockPath=resolve(root,'pnpm-lock.yaml'),easPath=resolve(app,'eas.json');
const config=JSON.parse(readFileSync(configPath,'utf8'));
if(config.expo.slug!=='overback'||config.expo.android.package!=='com.musnadtech.overback'||config.expo.ios.bundleIdentifier!=='com.musnadtech.overback')throw Error('Wrong Expo project');
if(!depsOnly&&config.expo.extra?.eas?.projectId&&config.expo.extra.eas.projectId!==project)throw Error('Conflicting existing EAS project');
const adapters=[
 ['src/components/push-controls.native.tsx','push-controls.native.tsx.txt'],
 ['src/lib/transfer-clipboard.native.ts','transfer-clipboard.native.ts.txt'],
 ['src/lib/native-receipt-image.native.ts','native-receipt-image.native.ts.txt'],
].map(([dest,src])=>({dest:resolve(app,dest),body:readFileSync(resolve(root,'scripts/native-bootstrap',src),'utf8')}));
for(const {dest,body} of adapters)if(existsSync(dest)&&readFileSync(dest,'utf8')!==body)throw Error('Existing custom adapter: review before replacement: '+dest);
const names=['expo-clipboard','expo-image-manipulator','expo-notifications',...(!depsOnly?['expo-updates']:[])];
const run=(args,cwd=root)=>{const r=spawnSync('pnpm',args,{cwd,stdio:'inherit'});if(r.error||r.status!==0)throw Error('Native dependency/setup command failed: '+args.join(' '))};
const expected=JSON.parse(readFileSync(resolve(root,'package.json'),'utf8')).packageManager;
const pv=spawnSync('pnpm',['--version'],{encoding:'utf8',cwd:root});
if(pv.status!==0||'pnpm@'+pv.stdout.trim()!==expected)throw Error('Use '+expected);
const tracked=[pkgPath,lockPath,configPath,...adapters.map(a=>a.dest),...(!depsOnly?[easPath]:[])];
const original=new Map(tracked.map(p=>[p,existsSync(p)?readFileSync(p):null]));
try{
 run(['install','--frozen-lockfile']);
 run(['--filter','@overback/app','exec','expo','install',...names,'--pnpm']);
 const pkg=JSON.parse(readFileSync(pkgPath,'utf8'));
 for(const name of names){
  const version=JSON.parse(readFileSync(resolve(app,'node_modules',name,'package.json'),'utf8')).version;
  if(typeof version!=='string'||!/^\d+\.\d+\.\d+$/.test(version))throw Error('Invalid stable installed version for '+name);
  pkg.dependencies[name]=version;
 }
 writeFileSync(pkgPath,JSON.stringify(pkg,null,2)+'\n');
 run(['install','--lockfile-only']);
 run(['install','--frozen-lockfile']);
 if(!(config.expo.plugins??[]).some(p=>(Array.isArray(p)?p[0]:p)==='expo-notifications'))config.expo.plugins.push(['expo-notifications',{defaultChannel:'overback-updates'}]);
 if(!depsOnly){
  config.expo.extra={...config.expo.extra,eas:{...config.expo.extra?.eas,projectId:project}};
  config.expo.runtimeVersion={policy:'fingerprint'};
  config.expo.updates={...config.expo.updates,url:'https://u.expo.dev/'+project,checkAutomatically:'ON_LOAD',fallbackToCacheTimeout:0};
  if(!existsSync(easPath))writeFileSync(easPath,JSON.stringify({build:{preview:{distribution:'internal',channel:'preview',android:{buildType:'apk'}}}},null,2)+'\n');
 }
 writeFileSync(configPath,JSON.stringify(config,null,2)+'\n');
 for(const {dest,body} of adapters)writeFileSync(dest,body);
 if(args.has('--check')){run(['--filter','@overback/app','exec','expo','install','--check']);run(['--filter','@overback/app','typecheck'])}
 console.log('Native modules prepared. Commit generated manifest, lockfile, config and adapters. No build or publication. Push requires verified EAS project, transport credentials and qualified backend.');
}catch(error){
 for(const [p,bytes] of original){if(bytes===null){if(existsSync(p))unlinkSync(p)}else writeFileSync(p,bytes)}
 console.error('Tracked setup files restored. Node modules may need reinstalling.');throw error;
}
