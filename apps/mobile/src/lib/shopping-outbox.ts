import {shoppingOutboxSchema,idSchema} from '@overback/validation';
import type {z} from 'zod';
import {sessionStorage} from './session-storage';
export type ShoppingOutbox=z.infer<typeof shoppingOutboxSchema>;
const key=(id:string)=>'overback.shopping.pending.v1.'+idSchema.parse(id).toLowerCase();
export async function readShoppingOutbox(userId:string):Promise<ShoppingOutbox|null>{
 const raw=await sessionStorage.getItem(key(userId));if(raw===null)return null;
 const p=shoppingOutboxSchema.parse(JSON.parse(raw));if(p.userId!==userId.toLowerCase())throw Error('outbox owner mismatch');return p;
}
export async function persistShoppingOutbox(userId:string,pending:ShoppingOutbox){
 const p=shoppingOutboxSchema.parse(pending);if(p.userId!==userId.toLowerCase())throw Error('outbox owner mismatch');
 await sessionStorage.setItem(key(userId),JSON.stringify(p));
}
export async function clearShoppingOutbox(userId:string,operation:string){
 const p=await readShoppingOutbox(userId);
 if(p&&p.write.operation===operation)await sessionStorage.removeItem(key(userId));
}
