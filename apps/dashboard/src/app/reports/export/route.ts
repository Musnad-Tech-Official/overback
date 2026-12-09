import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess} from '../../../lib/staff-access';
import {adenReportDate,validReportRange,reportCsv,textCell,numberCell} from '../../../lib/report-export';
import {loadOrderOperationsReport,loadPeriodFinanceReport,orderStatusLabels} from '@overback/api';
import {summarizeOrderOperations} from '../../../lib/order-operations-summary';
import {ledgerMicros} from '@overback/validation';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
export async function GET(request:Request){
 if(!hasAuthConfig()||process.env.OVERBACK_REPORTS_ENABLED!=='true')return new Response('Unavailable',{status:503,headers});
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin','accountant'].includes(access.role))return new Response('Forbidden',{status:403,headers});
 const p=new URL(request.url).searchParams,from=p.get('from'),to=p.get('to'),kind=p.get('kind');
 if(!from||!to||!validReportRange(from,to,adenReportDate())||(kind!=='orders'&&kind!=='finance'&&kind!=='order-summary'))return new Response('Invalid report parameters',{status:400,headers});
 try{
  let csv:string;
  if(kind==='orders'){
   const r=await loadOrderOperationsReport(client,from,to);
   csv=reportCsv(['من','إلى','العملة','حالة الطلب الحالية','طريقة الدفع','عدد الطلبات','القيمة الإجمالية قبل الاسترداد'],r.rows.map(x=>[textCell(from),textCell(to),textCell(x.currency_code),textCell(orderStatusLabels[x.status]),textCell(x.payment_method==='cash_on_delivery'?'دفع عند الاستلام':'تحويل يدوي'),numberCell(x.order_count),numberCell(x.gross_order_value)]));
  }else if(kind==='order-summary'){
   const r=await loadOrderOperationsReport(client,from,to);
   csv=reportCsv(['من','إلى','العملة','عدد الطلبات','المسلّمة','الملغاة','الحالات الأخرى','الدفع عند الاستلام','التحويل اليدوي','إجمالي القيمة قبل الاسترداد','قيمة المسلّمة قبل الاسترداد','قيمة الملغاة'],summarizeOrderOperations(r.rows).map(x=>[textCell(from),textCell(to),textCell(x.currency),numberCell(x.total),numberCell(x.delivered),numberCell(x.cancelled),numberCell(x.other),numberCell(x.cod),numberCell(x.transfer),numberCell(x.gross),numberCell(x.deliveredGross),numberCell(x.cancelledGross)]));
  }else{
   const r=await loadPeriodFinanceReport(client,from,to);
   if(!r.balanced)return new Response('Unbalanced period ledger',{status:409,headers});
   csv=reportCsv(['من','إلى','العملة','رمز الحساب','اسم الحساب','تصنيف الحساب','مدين','دائن','صافي الحركة'],r.accounts.filter(x=>ledgerMicros(x.debit_yer)!==BigInt(0)||ledgerMicros(x.credit_yer)!==BigInt(0)).map(x=>[textCell(from),textCell(to),textCell(r.currency),textCell(x.code),textCell(x.name_ar),textCell(x.class),numberCell(x.debit_yer),numberCell(x.credit_yer),numberCell(x.balance_yer)]));
  }
  return new Response(csv,{headers:{...headers,'Content-Type':'text/csv; charset=utf-8','Content-Disposition':'attachment; filename="overback-'+kind+'-'+from+'-'+to+'.csv"'}});
 }catch{return new Response('Report unavailable',{status:503,headers});}
}
