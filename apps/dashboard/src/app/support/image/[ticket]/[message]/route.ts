import {serverAuth,hasAuthConfig} from '../../../../../lib/server-auth';
import {resolveStaffAccess} from '../../../../../lib/staff-access';
import {idSchema} from '@overback/validation';
import {loadSupportImageIds,supportImagePath} from '@overback/api';
export const dynamic='force-dynamic';
export async function GET(_request:Request,{params}:{params:Promise<{ticket:string;message:string}>}){
 const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
 const missing=()=>new Response(null,{status:404,headers});
 if(!hasAuthConfig()||process.env.OVERBACK_SUPPORT_IMAGES_ENABLED!=='true')return missing();
 const client=await serverAuth(),access=await resolveStaffAccess(client),p=await params,ticket=idSchema.safeParse(p.ticket),message=idSchema.safeParse(p.message);
 if(access.kind!=='allowed'||!(['owner','admin'].includes(access.role)||access.role==='support'&&process.env.OVERBACK_SPECIALIST_ROLES_ENABLED==='true')||!ticket.success||!message.success)return missing();
 try{
  const ids=await loadSupportImageIds(client,ticket.data);if(!ids.includes(message.data))return missing();
  const {data,error}=await client.storage.from('support-images').download(supportImagePath(ticket.data,message.data));
  if(error||!data||data.size>2097152)return missing();
  const bytes=await data.arrayBuffer(),b=new Uint8Array(bytes);
  const mime=b.length>=8&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v)?'image/png':b.length>=3&&b[0]===255&&b[1]===216&&b[2]===255?'image/jpeg':b.length>=12&&[82,73,70,70].every((v,i)=>b[i]===v)&&[87,69,66,80].every((v,i)=>b[8+i]===v)?'image/webp':null;
  if(!mime)return missing();return new Response(bytes,{headers:{...headers,'Content-Type':mime,'Content-Disposition':'inline'}});
 }catch{return missing()}
}
