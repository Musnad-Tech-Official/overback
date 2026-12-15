'use server';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess} from '../../../lib/staff-access';
import {requestPosQuote,postPosSale,loadPosCashOptions,searchPosProducts} from '@overback/api';
// These actions are available to the forthcoming cashier UI. No service-role key.
async function authorized(){
 if(process.env.OVERBACK_POS_ENABLED!=='true'||!hasAuthConfig())throw Error('POS disabled');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin','sales'].includes(access.role))throw Error('POS denied');
 return client;
}
export async function quoteCounterSale(input:unknown){try{return {ok:true as const,quote:await requestPosQuote(await authorized(),input)}}catch{return {ok:false as const,error:'تعذر تسعير السلة. تحقق من الأسعار والمخزون والصلاحيات.'}}}
export async function confirmCounterSale(input:unknown){try{return {ok:true as const,id:await postPosSale(await authorized(),input)}}catch(e){
 const code=typeof e==='object'&&e!==null&&'code' in e?e.code:null,message=typeof e==='object'&&e!==null&&'message' in e?e.message:null;
 // These specific database exceptions occur after checking for an existing sale
 // under the commercial lock. They mean this reference did not post.
 const rejected=code==='22023'&&typeof message==='string'&&['pos_cash_account_unavailable','pos_quote_or_amount_changed','insufficient_stock','offer_unavailable','pos_region_currency_unavailable','currency_unavailable','invalid_stock_balance'].includes(message);
 return {ok:false as const,rejected,error:rejected?'لم تسجل العملية. تغير السعر أو المخزون أو الصندوق. أعد التسعير قبل التأكيد.':'تعذر تأكيد نتيجة البيع. أعد المحاولة بنفس مرجع العملية دون إنشاء مرجع جديد.'};
}}
export async function counterCashOptions(){try{return {ok:true as const,options:await loadPosCashOptions(await authorized())}}catch{return {ok:false as const,error:'تعذر تحميل الصناديق النقدية.'}}}

export async function findCounterProducts(input:unknown){try{return {ok:true as const,...await searchPosProducts(await authorized(),input)}}catch{return {ok:false as const,error:'تعذر البحث عن المنتجات.'}}}
