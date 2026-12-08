import {serverAuth,hasAuthConfig} from '../../../../lib/server-auth';
import {resolveStaffAccess} from '../../../../lib/staff-access';
import {canManageInventory} from '../../../../lib/inventory-admin';
import {stockReportParams,loadStockMovementReport,stockMovementCsv} from '../../../../lib/stock-movement-report';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
export async function GET(request:Request){
 if(!hasAuthConfig())return new Response(null,{status:503,headers});
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!canManageInventory(access.role))return new Response(null,{status:403,headers});
 const p=stockReportParams(new URL(request.url).searchParams);
 if(!p)return new Response(null,{status:400,headers});
 try{const result=await loadStockMovementReport(client,p);
  return new Response(stockMovementCsv(result.rows),{headers:{...headers,'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="overback-stock-'+p.from+'-'+p.to+'-'+p.kind+'-page-'+(p.page+1)+'.csv"'}});
 }catch{return new Response(null,{status:503,headers});}
}
