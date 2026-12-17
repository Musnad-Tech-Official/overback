// Hosted build guard: never log environment values or contact the backend.
import { pathToFileURL } from 'node:url';

const prefixes = { dashboard: 'NEXT_PUBLIC', web: 'EXPO_PUBLIC' };

export function validatePublicConfig(app, env) {
  if (!Object.hasOwn(prefixes, app)) return ['Unknown application: use dashboard or web'];
  const prefix = prefixes[app];
  const urlName = prefix + '_SUPABASE_URL';
  const keyName = prefix + '_SUPABASE_PUBLISHABLE_KEY';
  const errors = [];
  try {
    const url = new URL(env[urlName]);
    if (url.protocol !== 'https:' || !/^[a-z0-9]{20}\.supabase\.co$/.test(url.hostname)
      || url.username || url.password || url.port || url.pathname !== '/' || url.search || url.hash) {
      errors.push(urlName + ': expected a hosted HTTPS Supabase project origin');
    }
  } catch {
    errors.push(urlName + ': missing or invalid hosted project origin');
  }
  const key = env[keyName];
  if (typeof key !== 'string' || !/^sb_publishable_[A-Za-z0-9_-]{12,}$/.test(key)
    || key === 'sb_publishable_isolated_browser_fixture') {
    errors.push(keyName + ': missing or invalid publishable key (not a secret or QA fixture)');
  }
  const dependencies = app === 'dashboard' ? [
    ['TRANSFER_CORRECTION', 'RECEIPT_HASH'],
    ['MANUAL_TRANSFERS', 'MANUAL_ORDERS'],
    ['POS_PARTIAL_RETURNS', 'POS_RETURNS'],
    ['PARTIAL_RETURNS', 'RETURNS']
  ] : [['PUSH', 'NOTIFICATIONS'], ['NOTIFICATION_FILTERS', 'NOTIFICATIONS'], ['PARTIAL_RETURNS', 'RETURNS'], ['TRANSFER_CORRECTION', 'RECEIPT_REPLACEMENTS']];
  if (app === 'web' && env.EXPO_PUBLIC_OVERBACK_TRANSFER_CORRECTION_ENABLED === 'true' &&
      env.EXPO_PUBLIC_CHECKOUT_TEST_ENABLED !== 'true') {
    errors.push('EXPO_PUBLIC_OVERBACK_TRANSFER_CORRECTION_ENABLED requires EXPO_PUBLIC_CHECKOUT_TEST_ENABLED');
  }
  const flag = name => (app === 'dashboard' ? 'OVERBACK_' : 'EXPO_PUBLIC_OVERBACK_') + name + '_ENABLED';
  for (const [feature, dependency] of dependencies) {
    if (env[flag(feature)] === 'true' && env[flag(dependency)] !== 'true') {
      errors.push(flag(feature) + ' requires ' + flag(dependency));
    }
  }
  return errors;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const errors = validatePublicConfig(process.argv[2], process.env);
  if (errors.length) {
    for (const error of errors) console.error('Release preflight: ' + error);
    process.exitCode = 1;
  } else {
    console.log('Release preflight: public configuration format passed');
  }
}
