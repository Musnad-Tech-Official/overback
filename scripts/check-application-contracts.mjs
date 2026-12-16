// Generate a local PostgreSQL assertion from tracked TS/TSX literals. This includes
// conditional RPC names, named dispatch and the PostgREST computed field.
// Only emit identifiers from the application namespace, never code or env data.
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';

const paths = execFileSync('git', [
  'ls-files','-z','--','apps/dashboard/src','apps/mobile/src','apps/mobile/app','packages'
], {encoding:'utf8'}).split('\0').filter(path=>/\.tsx?$/.test(path));
const names = new Set();
for (const path of paths) {
  const source = readFileSync(path, 'utf8');
  for (const match of source.matchAll(/(['"])(overback_[a-z0-9_]+)\1/g)) {
    names.add(match[2]);
  }
}
if (!names.size) throw Error('No tracked application contracts found');
const identifiers = [...names].sort().map(name=>"'"+name+"'").join(',\n');
console.log(`do $check$
declare missing text;
begin
 select string_agg(name, ', ' order by name) into missing
 from unnest(array[${identifiers}]) as required(name)
 where not exists (
   select from pg_proc p where p.pronamespace='public'::regnamespace
     and p.prokind='f' and p.proname=required.name
     and has_function_privilege('authenticated',p.oid,'execute')
 );
 if missing is not null then raise exception 'Unavailable application contracts: %',missing; end if;
 raise notice '${names.size} application contract names resolved';
end $check$;`);
