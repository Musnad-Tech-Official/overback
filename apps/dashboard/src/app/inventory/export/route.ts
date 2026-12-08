import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess} from '../../../lib/staff-access';
import {canManageInventory} from '../../../lib/inventory-admin';
import {inventoryExportParams,reportCsv,textCell,numberCell} from '../../../lib/report-export';
import {loadInventoryMonitor,loadInventoryReconciliation} from '@overback/api';

export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};

export async function GET(request:Request){
 if(!hasAuthConfig())return new Response('Unavailable',{status:503,headers});
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageInventory(access.role))return new Response('Forbidden',{status:403,headers});
 const params=inventoryExportParams(new URL(request.url).searchParams);
 if(!params)return new Response('Invalid inventory report parameters',{status:400,headers});
 const enabled=params.kind==='alerts'?process.env.OVERBACK_INVENTORY_ALERTS_ENABLED==='true':process.env.OVERBACK_INVENTORY_RECONCILIATION_ENABLED==='true';
 if(!enabled)return new Response('Unavailable',{status:503,headers});
 try{
  let csv:string;
  if(params.kind==='alerts'){
   const data=await loadInventoryMonitor(client,params.mode,params.page,params.days);
   if(params.mode==='low'||params.mode==='settings'){
    csv=reportCsv(['رمز المتغير','المنتج','المتغير','الرصيد الفعلي','حد إعادة الطلب'],data.stock.map(r=>[textCell(r.sku),textCell(r.product_name),textCell(r.name_ar),numberCell(r.physical_quantity),r.reorder_quantity===null?textCell(''):numberCell(r.reorder_quantity)]));
   }else{
    csv=reportCsv(['رمز المتغير','المنتج','المتغير','رمز الدفعة','تاريخ الصلاحية','الرصيد الفعلي'],data.lots.map(r=>[textCell(r.sku),textCell(r.product_name),textCell(r.name_ar),textCell(r.lot_code),textCell(r.expires_on),numberCell(r.physical_quantity)]));
   }
  }else{
   const data=await loadInventoryReconciliation(client,params.page,params.onlyDifferences);
   csv=reportCsv(['رمز المتغير','المنتج','المتغير','الرصيد المسجل','مجموع الدفعات','صافي الحركات','فرق الدفعات','فرق الحركات'],data.rows.map(r=>[textCell(r.sku),textCell(r.product_name),textCell(r.name_ar),numberCell(r.balance_quantity),numberCell(r.lot_quantity),numberCell(r.movement_quantity),numberCell(r.lot_difference),numberCell(r.movement_difference)]));
  }
  const filename='overback-inventory-'+params.kind+'-'+params.mode+(params.kind==='alerts'?'-'+params.days+'d':'')+'-page-'+(params.page+1)+'.csv';
  return new Response(csv,{headers:{...headers,'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="'+filename+'"'}});
 }catch{return new Response('Inventory report unavailable',{status:503,headers});}
}
