import {shoppingOutboxSchema,idSchema} from '@overback/validation';
import type {z} from 'zod';
import {sessionStorage} from './session-storage';
export type ShoppingOutbox=z.infer<typeof shoppingOutboxSchema>;
export const shoppingOutboxKey=(id:string)=>'overback.shopping.pending.v1.'+idSchema.parse(id).toLowerCase();
export async function readShoppingOutbox(userId:string):Promise<ShoppingOutbox|null>{
 const raw=await sessionStorage.getItem(shoppingOutboxKey(userId));if(raw===null)return null;
 const p=shoppingOutboxSchema.parse(JSON.parse(raw));if(p.userId!==userId.toLowerCase())throw Error('outbox owner mismatch');return p;
}
export async function persistShoppingOutbox(userId:string,pending:ShoppingOutbox){
 const p=shoppingOutboxSchema.parse(pending);if(p.userId!==userId.toLowerCase())throw Error('outbox owner mismatch');
 const current=await readShoppingOutbox(userId);if(current&&current.write.operation!==p.write.operation)throw Error('pending shopping operation exists');
 await sessionStorage.setItem(shoppingOutboxKey(userId),JSON.stringify(p));
}
export async function clearShoppingOutbox(userId:string,operation:string){
 const p=await readShoppingOutbox(userId);
 if(p&&p.write.operation===operation)await sessionStorage.removeItem(shoppingOutboxKey(userId));
}

// Serialize account outbox writes across browser tabs when Web Locks is supported.
export async function withShoppingWriteLock<T>(userId:string,fn:()=>Promise<T>):Promise<T>{
 if(typeof navigator!=='undefined'&&navigator.locks?.request)return navigator.locks.request(shoppingOutboxKey(userId),{mode:'exclusive'},fn);
 return fn();
}
