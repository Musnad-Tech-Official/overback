import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const flagPattern = /\b(?:NEXT_PUBLIC_OVERBACK_|OVERBACK_|EXPO_PUBLIC_OVERBACK_|EXPO_PUBLIC_)[A-Z0-9_]+_ENABLED\b/g;
const rpcPattern = /\boverback_[a-z0-9_]+\b/g;
const sourcePath = /^apps\/(dashboard\/src|mobile\/(?:src|app))\/.*\.(?:tsx?|jsx?|mjs|cjs)$/;
const sqlPath = /^supabase\/(?:migrations|proposals)\/[^/]+\.sql$/;
const suffix = name => name.replace(/^(?:NEXT_PUBLIC_OVERBACK_|EXPO_PUBLIC_OVERBACK_|EXPO_PUBLIC_|OVERBACK_)/, '');
const sorted = values => [...new Set(values)].sort();

export function collectInventory(files, snapshot, policy, contracts = {}) {
  const flags = new Map(), definitions = new Map();
  const paths = Object.keys(files).sort();
  const validFlags = new Set();
  const policyMap = new Map();
  for (const group of policy.groups) {
    for (const s of group.suffixes) {
      if (policyMap.has(s)) throw Error('Duplicate policy suffix: ' + s);
      policyMap.set(s, group);
    }
  }
  for (const path of paths) {
    const content = files[path];
    if (sqlPath.test(path)) {
      for (const m of content.matchAll(/\bcreate\s+(?:or\s+replace\s+)?function\s+(?:public\.)?"?(overback_[a-z0-9_]+)"?\s*\(/gi)) {
        const name = m[1].toLowerCase();
        if (!definitions.has(name)) definitions.set(name, new Set());
        definitions.get(name).add(path);
      }
      continue;
    }
    if (!sourcePath.test(path)) continue;
    const app = path.startsWith('apps/dashboard/') ? 'dashboard' : 'web';
    const names = sorted(content.match(flagPattern) ?? []);
    const rpcs = sorted(content.match(rpcPattern) ?? []);
    for (const name of names) {
      const key = app + ':' + name;
      validFlags.add(key);
      if (!flags.has(key)) flags.set(key, {app, name, references: [], rpcCandidates: new Set()});
      const entry = flags.get(key);
      const lines = [];
      content.split('\n').forEach((line, i) => {
        if ((line.match(flagPattern) ?? []).includes(name)) lines.push(i + 1);
      });
      entry.references.push({path, lines});
      for (const rpc of rpcs) entry.rpcCandidates.add(rpc);
    }
  }
  const entries = [...flags.values()].sort((a,b) => (a.app+':'+a.name).localeCompare(b.app+':'+b.name)).map(entry => {
    const group = policyMap.get(suffix(entry.name));
    const env = snapshot.apps[entry.app];
    return {
      app: entry.app, name: entry.name, references: entry.references,
      productionNamePresent: env.production.includes(entry.name),
      previewNamePresent: env.preview.includes(entry.name),
      policy: group ? {area:group.area, rolesToVerify:group.roles, evidence:group.evidence, acceptance:group.acceptance} : null,
      rpcCandidates: [...entry.rpcCandidates].sort().filter(rpc=>definitions.has(rpc)).map(rpc=>({rpc,definitionFiles:sorted(definitions.get(rpc))})),
      activationStatus: 'not-approved-by-inventory'
    };
  });
  // Explicit dependencies can live behind a shared helper, outside the flag's file.
  // A proposal or a same-file RPC match alone cannot satisfy a declared contract.
  const byName = new Map(entries.map(entry => [entry.name, entry]));
  for (const [name, contract] of Object.entries(contracts)) {
    const entry = byName.get(name);
    if (!entry) throw Error('Unknown contract flag: ' + name);
    for (const required of contract.requires) {
      if (!byName.has(required)) throw Error('Missing required flag: ' + required);
    }
    const migrations = contract.rpc.map(rpc => {
      const paths = sorted(definitions.get(rpc) ?? []).filter(p => p.startsWith('supabase/migrations/'));
      if (!paths.length) throw Error('Missing migration for ' + rpc);
      return {rpc, paths};
    });
    entry.contract = {...contract, migrations};
  }
  const configuredWithoutSource = [];
  for (const [app, env] of Object.entries(snapshot.apps)) {
    for (const target of ['production','preview']) {
      for (const name of sorted(env[target])) {
        if (!validFlags.has(app+':'+name)) configuredWithoutSource.push({app,target,name});
      }
    }
  }
  return {
    schema:1, snapshotObservedAt:snapshot.observedAt,
    limitations:'Literal source references only; RPC candidates are same-file co-occurrences with SQL definitions, not proven dependencies. No environment values, runtime status, deployed migration proof or activation approval. Dynamic references and shared wrapper contracts require manual review.',
    summary:{flags:entries.length, productionNamesAbsent:entries.filter(e=>!e.productionNamePresent).length, previewNamesAbsent:entries.filter(e=>!e.previewNamePresent).length, unclassified:entries.filter(e=>!e.policy).length},
    entries, configuredWithoutSource
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const tracked = new Set(execFileSync('git', ['ls-files','-z'], {cwd:root,encoding:'utf8'}).split('\0'));
  const paths = [...tracked].filter(p=>sourcePath.test(p)||sqlPath.test(p));
  const files = Object.fromEntries(paths.map(p=>[p,readFileSync(resolve(root,p),'utf8')]));
  const snapshot = JSON.parse(readFileSync(resolve(root,'docs/release-env-key-snapshot.json'),'utf8'));
  const policy = JSON.parse(readFileSync(resolve(root,'docs/release-feature-policy.json'),'utf8'));
  const contracts = JSON.parse(readFileSync(resolve(root,'docs/release-rpc-contracts.json'),'utf8'));
  const report = collectInventory(files,snapshot,policy,contracts);
  for (const entry of report.entries) {
    if (!entry.policy) throw Error('Unclassified feature: ' + entry.name);
    for (const path of [...entry.policy.evidence, ...(entry.contract?.tests ?? [])]) {
      if (!tracked.has(path)) throw Error('Missing tracked evidence: ' + path);
    }
  }
  report.sourceSha = execFileSync('git', ['rev-parse','HEAD'], {cwd:root,encoding:'utf8'}).trim();
  if (process.argv.includes('--summary')) console.log(JSON.stringify(report.summary,null,2));
  else console.log(JSON.stringify(report,null,2));
}
