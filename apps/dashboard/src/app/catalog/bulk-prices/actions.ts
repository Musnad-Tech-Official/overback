'use server';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess} from '../../../lib/staff-access';
import {bulkPriceInputSchema,idSchema} from '@overback/validation';
import {updateRegionalPrices} from '@overback/api';
export async function saveBulkPrices(form:FormData){
 if(!hasAuthConfig()||process.env.OVERBACK_BULK_PRICES_ENABLED!=='true')redirect('/catalog?section=prices');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin'].includes(access.role))redirect('/');
 const region=idSchema.safeParse(form.get('region')),ids=form.getAll('variant_id'),page=String(form.get('page')??'0');
 const root='/catalog/bulk-prices?'+(region.success?'region='+region.data+'&':'')+'page='+(/^[0-9]{1,4}$/.test(page)?page:'0');
 if(!region.success||ids.length>50||form.get('confirmed')!=='yes')redirect(root+'&result=invalid');
 const rows=ids.map(id=>({variant_id:id,expected:form.get('expected_'+id),price:form.get('price_'+id)}));
 const parsed=bulkPriceInputSchema.safeParse({region:region.data,rows:rows.filter(r=>r.expected!==r.price)});
 if(!parsed.success)redirect(root+'&result=invalid');
 let result='failed';try{await updateRegionalPrices(client,parsed.data);result='saved'}catch{}
 redirect(root+'&result='+result);
}
