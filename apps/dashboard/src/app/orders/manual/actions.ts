'use server';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {idSchema,currencySchema,manualOrderInputSchema} from '@overback/validation';
import {resolveStaffAccess} from '../../../lib/staff-access';
import {searchPosProducts,requestManualOrderQuote,placeManualOrder,findManualOrder,loadManualTransferDestinations,manualReceiptPresent,submitManualTransfer} from '@overback/api';
async function authorized(){
 if(process.env.OVERBACK_MANUAL_ORDERS_ENABLED!=='true'||!hasAuthConfig())throw Error('Manual orders disabled');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin','sales'].includes(access.role))throw Error('Manual order denied');
 return client;
}
export async function searchManualProducts(input:unknown){try{return {ok:true as const,...await searchPosProducts(await authorized(),input)}}catch{return {ok:false as const,error:'تعذر البحث عن المنتجات.'}}}
export async function quoteManual(input:unknown){try{return {ok:true as const,quote:await requestManualOrderQuote(await authorized(),input)}}catch{return {ok:false as const,error:'تعذر التسعير. تحقق من المخزون والمنطقة والعملة.'}}}
export async function createManual(input:unknown){try{const v=manualOrderInputSchema.parse(input);if(v.destination_id&&process.env.OVERBACK_MANUAL_TRANSFERS_ENABLED!=='true')throw Error('disabled');return {ok:true as const,id:await placeManualOrder(await authorized(),v)}}catch(e){
 const code=typeof e==='object'&&e!==null&&'code' in e?e.code:null,message=typeof e==='object'&&e!==null&&'message' in e?e.message:null;
 const rejected=code==='22023'&&typeof message==='string'&&['quote_changed','insufficient_stock','offer_unavailable','address_unavailable','currency_unavailable','collection_cash_account_unavailable','payment_destination_unavailable','payment_destination_account_unavailable','retry_hold'].includes(message);
 return {ok:false as const,rejected,error:rejected?'لم يسجل الطلب. راجع السعر والمخزون والمنطقة ثم أعد التسعير.':'لم تتأكد نتيجة التسجيل. تحقق من الطلب أو أعد المحاولة بالمرجع نفسه.'};
}}
export async function checkManual(id:string){try{return {ok:true as const,id:await findManualOrder(await authorized(),id)}}catch{return {ok:false as const,error:'تعذر التحقق من الطلب.'}}}

export async function manualDestinations(region:string,currency:unknown){try{if(process.env.OVERBACK_MANUAL_TRANSFERS_ENABLED!=='true')throw Error('disabled');return {ok:true as const,rows:await loadManualTransferDestinations(await authorized(),idSchema.parse(region),currencySchema.parse(currency))}}catch{return {ok:false as const,error:'تعذر تحميل حسابات التحويل.'}}}
export async function manualReceiptStatus(id:string){try{if(process.env.OVERBACK_MANUAL_TRANSFERS_ENABLED!=='true')throw Error('disabled');return {ok:true as const,present:await manualReceiptPresent(await authorized(),id)}}catch{return {ok:false as const,error:'تعذر فحص الإيصال أو لا تملك صلاحية هذا الطلب.'}}}
export async function attachManualReceipt(form:FormData){
 try{
 if(process.env.OVERBACK_MANUAL_TRANSFERS_ENABLED!=='true')throw Error('disabled');
 const client=await authorized(),id=idSchema.parse(form.get('order_id')),reference=String(form.get('reference')??'').trim();
 if(!reference||reference.length>120)return {ok:false as const,error:'أدخل رقم مرجع الحوالة.'};
 if(!await manualReceiptPresent(client,id)){
  const file=form.get('receipt');
  if(!(file instanceof File)||file.size<1||file.size>2097152||!['image/jpeg','image/png','image/webp'].includes(file.type))return {ok:false as const,error:'اختر لقطة شاشة JPEG أو PNG أو WebP بحجم لا يتجاوز 2 ميجابايت.'};
  const b=new Uint8Array(await file.slice(0,12).arrayBuffer());
  const jpeg=b[0]===255&&b[1]===216&&b[2]===255,png=[137,80,78,71,13,10,26,10].every((x,i)=>b[i]===x),webp=String.fromCharCode(...b.slice(0,4))==='RIFF'&&String.fromCharCode(...b.slice(8,12))==='WEBP';
  if(!(file.type==='image/jpeg'&&jpeg||file.type==='image/png'&&png||file.type==='image/webp'&&webp))return {ok:false as const,error:'الملف ليس صورة مطابقة للنوع المحدد.'};
  const {error}=await client.storage.from('payment-receipts').upload(id+'/receipt',file,{contentType:file.type,upsert:false});
  if(error&&!await manualReceiptPresent(client,id))throw error;
 }
 const status=await submitManualTransfer(client,id,reference);
 if(status!=='submitted'&&status!=='verified')throw Error('unexpected status');
 return {ok:true as const,status};
 }catch{return {ok:false as const,error:'تعذر إرسال الإيصال. أعد التحقق من الطلب وأرسل المرجع نفسه. لا تنشئ طلباً جديداً.'}}
}
