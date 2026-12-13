'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess} from '../../../lib/staff-access';
import {catalogImportSchema,catalogImportV2Schema} from '@overback/validation';
import {importCatalogDrafts} from '@overback/api';
export async function importDrafts(form:FormData){
 if(!hasAuthConfig()||process.env.OVERBACK_CATALOG_IMPORT_ENABLED!=='true')redirect('/catalog/transfer');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin'].includes(access.role))redirect('/');
 const raw=form.get('payload');
 if(typeof raw!=='string'||new TextEncoder().encode(raw).length>240000||form.get('confirmed')!=='yes')redirect('/catalog/transfer?result=invalid');
 const custom=process.env.OVERBACK_CUSTOM_OPTIONS_ENABLED==='true';
 let parsed:ReturnType<typeof catalogImportV2Schema.safeParse>|null=null;try{parsed=(custom?catalogImportV2Schema:catalogImportSchema).safeParse(JSON.parse(raw))}catch{}
 if(!parsed?.success)redirect('/catalog/transfer?result=invalid');
 if(process.env.OVERBACK_VARIANT_ATTRIBUTES_ENABLED!=='true'&&parsed.data.some(p=>p.variants.some(v=>['color_ar','size_ar','capacity_ar','material_ar'].some(key=>Object.hasOwn(v,key)))))redirect('/catalog/transfer?result=invalid');
 let result='failed';try{await importCatalogDrafts(client,parsed.data,custom);result='saved'}catch{}
 redirect('/catalog/transfer?result='+result);
}
