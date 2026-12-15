import {sessionStorage} from './session-storage';
import {idSchema} from '@overback/validation';
const key=(user:string)=>'overback.checkout.pending.v1.'+idSchema.parse(user);
export async function readPendingSubmission(user:string){
 const value=await sessionStorage.getItem(key(user));
 if(value===null)return null;
 return idSchema.parse(value);
}
export async function rememberPendingSubmission(user:string,hold:string){
 await sessionStorage.setItem(key(user),idSchema.parse(hold));
}
export async function clearPendingSubmission(user:string,hold:string){
 if(await readPendingSubmission(user)===hold)await sessionStorage.removeItem(key(user));
}
