import {randomBytes} from 'node:crypto';
export type RecordCodeKind='sku'|'region';
// Use cryptographic entropy and preserve existing identifiers on edit.
export function formatRecordCode(kind:RecordCodeKind,hex:string){if(!/^[0-9a-f]{12}$/i.test(hex))throw Error('invalid entropy');return kind==='sku'?'SKU-'+hex.toUpperCase():'region-'+hex.toLowerCase();}
export function generateRecordCode(kind:RecordCodeKind){return formatRecordCode(kind,randomBytes(6).toString('hex'));}
