import {serverAuth,hasAuthConfig} from '../../../../lib/server-auth';
import {resolveStaffAccess} from '../../../../lib/staff-access';
import {idSchema,isOrderReceiptPath} from '@overback/validation';
export const dynamic='force-dynamic';
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
 const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
 if(!hasAuthConfig())return new Response(null,{status:503,headers});
 const client=await serverAuth(),access=await resolveStaffAccess(client),id=idSchema.safeParse((await params).id);
 if(!id.success||access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role))return new Response(null,{status:404,headers});
 const {data:t,error}=await client.from('order_transfers').select('receipt_path').eq('order_id',id.data).maybeSingle();
 if(error||!isOrderReceiptPath(id.data,t?.receipt_path))return new Response(null,{status:404,headers});
 const version=new URL(request.url).searchParams.get('version');
 if(version!==null&&(!/^receipt(?:-v[1-3])?$/.test(version)||t!.receipt_path!==id.data+'/'+version))return new Response(null,{status:409,headers});
 const {data,error:failure}=await client.storage.from('payment-receipts').download(t!.receipt_path!);
 if(failure||!data||data.size<1||data.size>2097152)return new Response(null,{status:404,headers});
 const mime=['image/jpeg','image/png','image/webp'].includes(data.type)?data.type:'application/octet-stream';
 return new Response(await data.arrayBuffer(),{headers:{...headers,'Content-Type':mime,'Content-Disposition':mime==='application/octet-stream'?'attachment':'inline'}});
}
