import {randomBytes} from 'node:crypto';
export type RecordCodeKind='sku'|'region';
// Use cryptographic entropy and preserve existing identifiers on edit.
export function formatRecordCode(kind:RecordCodeKind,hex:string){if(!/^[0-9a-f]{12}$/i.test(hex))throw Error('invalid entropy');return kind==='sku'?'SKU-'+hex.toUpperCase():'region-'+hex.toLowerCase();}
export function generateRecordCode(kind:RecordCodeKind){return formatRecordCode(kind,randomBytes(6).toString('hex'));}

// Financial identities are internal and immutable; derive from the operation ID for exact replay.
export function financeIdentityFromId(id:unknown){if(typeof id!=='string'||!/^([a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12})$/i.test(id))return null;return 'account-'+id.toLowerCase();}
