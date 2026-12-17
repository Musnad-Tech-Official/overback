import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { parseEnv } from 'node:util';
import { pathToFileURL } from 'node:url';
import { validatePublicConfig } from './release-preflight.mjs';

const productionRef='johhgogrpfauevaqjbbk';
const prefixes={dashboard:'NEXT_PUBLIC',web:'EXPO_PUBLIC'};
const flagPattern=/^(?:OVERBACK_|EXPO_PUBLIC_)[A-Z0-9_]+_ENABLED$/;
const shaPattern=/^[0-9a-f]{40}$/;
const refPattern=/^[a-z0-9]{20}$/;
const isObject=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const own=(obj,k)=>Object.hasOwn(obj,k);

export function verifyReleasePair({manifest,inventory,actual,sourceSha}){
 const errors=[];
 if(!isObject(manifest)||manifest.schema!==1||!isObject(manifest.apps))return ['Invalid manifest schema'];
 if(!['staging','production'].includes(manifest.target))errors.push('Invalid release target');
 if(!shaPattern.test(sourceSha)||sourceSha!==manifest.sourceSha||sourceSha!==inventory?.sourceSha)errors.push('Manifest, inventory and checkout SHA must match');
 if(!refPattern.test(manifest.backendRef??''))errors.push('Invalid backend project reference');
 if(manifest.target==='staging'&&manifest.backendRef===productionRef)errors.push('Staging cannot use production backend');
 if(manifest.target==='production'&&manifest.backendRef!==productionRef)errors.push('Production backend identity mismatch');
 if(!Array.isArray(inventory?.entries)||!Array.isArray(inventory?.configuredWithoutSource))return [...errors,'Incomplete source inventory'];
 for(const app of ['dashboard','web']){
  const m=manifest.apps[app], env=actual?.[app];
  if(!isObject(m)||!isObject(m.flags)||!isObject(env)){errors.push(app+': missing flags or effective environment');continue;}
  for(const error of validatePublicConfig(app,env))errors.push(app+': '+error);
  if(env[prefixes[app]+'_SUPABASE_URL']!=='https://'+manifest.backendRef+'.supabase.co'
    && env[prefixes[app]+'_SUPABASE_URL']!=='https://'+manifest.backendRef+'.supabase.co/')errors.push(app+': backend identity mismatch');
  const required=new Set([
   ...inventory.entries.filter(e=>e.app===app).map(e=>e.name),
   ...inventory.configuredWithoutSource.filter(e=>e.app===app).map(e=>e.name),
   ...Object.keys(env).filter(k=>flagPattern.test(k))
  ]);
  for(const name of Object.keys(m.flags)){
   if(!flagPattern.test(name)){errors.push(app+': invalid manifest flag name');continue;}
   if(!required.has(name))errors.push(app+': stale manifest decision: '+name);
  }
  for(const name of required){
   if(!flagPattern.test(name)){errors.push(app+': invalid inventory flag name');continue;}
   if(!own(m.flags,name)){errors.push(app+': missing decision: '+name);continue;}
   const expected=m.flags[name];
   if(expected!==true&&expected!==false&&expected!==null){errors.push(app+': invalid decision: '+name);continue;}
   const observed=own(env,name)?env[name]:undefined;
   if(expected===null ? observed!==undefined : observed!==String(expected))errors.push(app+': flag mismatch: '+name);
   if(manifest.target==='production'&&name.endsWith('DESIGN_GALLERY_ENABLED')&&expected===true)errors.push(app+': development gallery prohibited in production');
  }
 }
 // Web may still need to finish outstanding requests after staff creation is disabled.
 if(actual?.dashboard?.OVERBACK_TRANSFER_CORRECTION_ENABLED==='true'&&
    actual?.web?.EXPO_PUBLIC_OVERBACK_TRANSFER_CORRECTION_ENABLED!=='true'){
  errors.push('dashboard: receipt correction requires web correction support');
 }
 return errors;
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  const [manifestFile,inventoryFile,dashboardEnvFile,webEnvFile]=process.argv.slice(2);
  if(!manifestFile||!inventoryFile||!dashboardEnvFile||!webEnvFile)throw Error('Missing inputs');
  const manifest=JSON.parse(readFileSync(manifestFile,'utf8'));
  const inventory=JSON.parse(readFileSync(inventoryFile,'utf8'));
  const actual={dashboard:parseEnv(readFileSync(dashboardEnvFile,'utf8')),web:parseEnv(readFileSync(webEnvFile,'utf8'))};
  const sourceSha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
  const errors=verifyReleasePair({manifest,inventory,actual,sourceSha});
  for(const error of errors)console.error('Release pair: '+error);
  if(errors.length)process.exitCode=1;
  else console.log('Release pair: source, backend identity and explicit flag decisions matched; functional acceptance remains separate');
 }catch{
  console.error('Release pair: invalid or unavailable inputs; no values printed');
  process.exitCode=1;
 }
}
