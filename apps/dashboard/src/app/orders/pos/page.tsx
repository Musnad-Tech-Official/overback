import {PageToolbar} from '../../../components/page-toolbar';
import {PagePagination} from '../../../components/page-pagination';
import {EmptyState} from '../../../components/ui/empty-state';
import {ResponsiveRecords} from '../../../components/responsive-records';
import {Plus} from 'lucide-react';
import {Suspense} from 'react';
import {ModuleLoading} from '../../../components/module-loading';
import {Card,CardHeader,CardTitle,CardDescription} from '../../../components/ui/card';
import Link from '../../../components/ui/pending-link';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../../components/admin-shell';
import {Button} from '../../../components/ui/button';
import {Notice} from '../../../components/ui/notice';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess,staffRoleLabels} from '../../../lib/staff-access';
import {loadPosReceiptHistory} from '@overback/api';
import {ledgerMicros,ledgerDisplay} from '@overback/validation';
export const dynamic='force-dynamic';
const root='/orders/pos';
export default async function PosHistory({searchParams}:{searchParams:Promise<{page?:string}>}){
 if(!hasAuthConfig())redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||!['owner','admin','sales'].includes(access.role))redirect('/');
 const p=await searchParams,page=/^\d{1,5}$/.test(p.page??'')?Math.min(10000,Number(p.page)):0;
 const enabled=process.env.OVERBACK_POS_ENABLED==='true';
 return <AdminShell title="نقاط البيع" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={access.role!=='sales'} inventory={access.role!=='sales'} orders active="orders">
 <PageToolbar title="سجل مبيعات الكاشير" description="عرض الفواتير النقدية وإعادة طباعتها."><Button asChild size="sm" variant="outline"><Link href="/orders">طلبات التوصيل</Link></Button>{enabled&&<Button asChild size="sm"><Link href={root+'/new'}><Plus aria-hidden="true"/>بيع جديد</Link></Button>}</PageToolbar>
 {!enabled?<Notice>نقاط البيع غير متاحة حتى اعتماد المحاسبة ونشر المحرك.</Notice>:<Suspense key={page} fallback={<ModuleLoading/>}><History client={client} page={page}/></Suspense>}
 </AdminShell>;
}
async function History({client,page}:{client:Awaited<ReturnType<typeof serverAuth>>;page:number}){
 const data=await loadPosReceiptHistory(client,page).catch(()=>null);
 if(!data)return <Notice error>تعذر تحميل سجل المبيعات. حاول مجدداً.</Notice>;
 const totals=new Map<string,bigint>();
 for(const row of data.rows)totals.set(row.currency,(totals.get(row.currency)??BigInt(0))+ledgerMicros(row.amount));
 return <><div className="grid grid-cols-2 gap-2 sm:grid-cols-3"><Card><CardHeader><CardDescription>فواتير الصفحة الحالية</CardDescription><CardTitle className="text-xl tabular-nums">{data.rows.length}</CardTitle></CardHeader></Card>{[...totals].map(([currency,total])=><Card key={currency}><CardHeader><CardDescription>مبيعات الصفحة · {currency}</CardDescription><CardTitle className="text-xl tabular-nums"><bdi>{ledgerDisplay(total)} {currency}</bdi></CardTitle></CardHeader></Card>)}</div>
 <h2 className="sr-only">الفواتير النقدية</h2>
 {!data.rows.length?<EmptyState title="لا توجد مبيعات في هذه الصفحة." description="تظهر فواتير نقطة البيع بعد إتمام عمليات البيع."/>:<ResponsiveRecords label="مبيعات نقطة البيع" titleLabel="الفاتورة" columns={['الأصناف','المبلغ']} rows={data.rows.map(r=>({id:r.id,title:'فاتورة '+r.id.slice(0,8),subtitle:new Date(r.created_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'}),fields:[{label:'الأصناف',value:r.line_count},{label:'المبلغ',value:<bdi>{ledgerDisplay(ledgerMicros(r.amount))} {r.currency}</bdi>}],detailHref:root+'/receipt/'+r.id}))}/>}
 <PagePagination page={page} previousHref={page>0?root+'?page='+(page-1):undefined} nextHref={data.more&&page<10000?root+'?page='+(page+1):undefined}/></>;
}
