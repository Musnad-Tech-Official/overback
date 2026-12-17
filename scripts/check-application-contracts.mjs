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
// An operator can inspect an authorized hosted target without installing any
// functions, reading customer data or applying the pending migrations.
if (process.argv.includes('--hosted-audit')) {
  const migrations = execFileSync('git', ['ls-files','-z','--','supabase/migrations/*.sql'], {encoding:'utf8'})
    .split('\0').filter(Boolean).map(path => {
      const version = /^supabase\/migrations\/(\d{14})_/.exec(path)?.[1];
      if (!version) throw Error('Unexpected migration name: ' + path);
      return version;
    });
  if (!migrations.length || new Set(migrations).size !== migrations.length) throw Error('Invalid migration inventory');
  console.log(`with expected(version) as (select unnest(array['${migrations.join("','")}'])),
  required(name) as (select unnest(array[${identifiers}])),
  blockers as (
    select 'missing_migration' as reason, e.version as identifier from expected e
    where not exists (select from supabase_migrations.schema_migrations m where m.version=e.version)
    union all
    select 'unexpected_migration', m.version from supabase_migrations.schema_migrations m
    where not exists (select from expected e where m.version=e.version)
    union all
    select 'unavailable_rpc', r.name from required r
    where not exists (
      select from pg_catalog.pg_proc p where p.pronamespace='public'::regnamespace
        and p.prokind='f' and p.proname=r.name
        and has_function_privilege('authenticated',p.oid,'execute')
    )
    union all
    select 'public_table_without_rls', c.relname::text from pg_catalog.pg_class c
    where c.relnamespace='public'::regnamespace and c.relkind in ('r','p') and not c.relrowsecurity
  )
  select reason, identifier from blockers order by reason, identifier;`);
} else {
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
}
