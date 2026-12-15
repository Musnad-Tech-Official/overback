export type CashierSessionLease={isActive:()=>boolean};
export function claimCashierSession(locks:LockManager|undefined,key:string,onAcquired:(lease:CashierSessionLease)=>void,onUnavailable:(reason:'unsupported'|'occupied')=>void,onError:(error:unknown)=>void):()=>void;
