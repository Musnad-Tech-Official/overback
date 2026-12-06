'use server';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess} from '../../../lib/staff-access';
import {searchPosProducts,requestManualOrderQuote,placeManualOrder,findManualOrder} from '@overback/api';
async function authorized(){
 if(process.env.OVERBACK_MANUAL_ORDERS_ENABLED!=='true'||!hasAuthConfig())throw Error('Manual orders disabled');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin','sales'].includes(access.role))throw Error('Manual order denied');
 return client;
}
export async function searchManualProducts(input:unknown){try{return {ok:true as const,...await searchPosProducts(await authorized(),input)}}catch{return {ok:false as const,error:'تعذر البحث عن المنتجات.'}}}
export async function quoteManual(input:unknown){try{return {ok:true as const,quote:await requestManualOrderQuote(await authorized(),input)}}catch{return {ok:false as const,error:'تعذر التسعير. تحقق من المخزون والمنطقة والعملة.'}}}
export async function createManual(input:unknown){try{return {ok:true as const,id:await placeManualOrder(await authorized(),input)}}catch(e){
 const code=typeof e==='object'&&e!==null&&'code' in e?e.code:null,message=typeof e==='object'&&e!==null&&'message' in e?e.message:null;
 const rejected=code==='22023'&&typeof message==='string'&&['quote_changed','insufficient_stock','offer_unavailable','address_unavailable','currency_unavailable','collection_cash_account_unavailable','retry_hold'].includes(message);
 return {ok:false as const,rejected,error:rejected?'لم يسجل الطلب. راجع السعر والمخزون والمنطقة ثم أعد التسعير.':'لم تتأكد نتيجة التسجيل. تحقق من الطلب أو أعد المحاولة بالمرجع نفسه.'};
}}
export async function checkManual(id:string){try{return {ok:true as const,id:await findManualOrder(await authorized(),id)}}catch{return {ok:false as const,error:'تعذر التحقق من الطلب.'}}}
