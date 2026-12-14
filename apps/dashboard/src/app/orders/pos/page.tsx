import {PageToolbar} from '../../../components/page-toolbar';
import {PagePagination} from '../../../components/page-pagination';
import {EmptyState} from '../../../components/ui/empty-state';
import {Table} from '../../../components/ui/table';
import Link from '../../../components/ui/pending-link';
import {redirect} from 'next/navigation';
import {AdminShell} from '../../../components/admin-shell';
import {Card} from '../../../components/ui/card';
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
 const data=enabled?await loadPosReceiptHistory(client,page).catch(()=>null):null;
 return <AdminShell title="نقاط البيع" roleLabel={staffRoleLabels[access.role]} owner={access.role==='owner'} catalog={access.role!=='sales'} inventory={access.role!=='sales'} orders active="orders">
 <PageToolbar title="سجل مبيعات الكاشير" description="عرض الفواتير النقدية وإعادة طباعتها."><Button asChild size="sm" variant="outline"><Link href="/orders">طلبات التوصيل</Link></Button>{enabled&&<Button asChild size="sm"><Link href={root+'/new'}>بيع جديد</Link></Button>}</PageToolbar>
 {!enabled?<Notice>نقاط البيع غير متاحة حتى اعتماد المحاسبة ونشر المحرك.</Notice>:!data?<Notice error>تعذر تحميل سجل المبيعات. حاول مجدداً.</Notice>:<Card className="grid gap-4">
 <h2 className="font-bold">الفواتير النقدية</h2>
 {!data.rows.length?<EmptyState title="لا توجد مبيعات في هذه الصفحة." description="تظهر فواتير نقطة البيع بعد إتمام عمليات البيع."/>:<div className="overflow-x-auto"><Table label="مبيعات نقطة البيع" className="w-full text-sm"><thead><tr>{['مرجع الفاتورة','التاريخ','الأصناف','المبلغ','الإجراء'].map(h=><th scope="col" key={h} className="p-2 text-start">{h}</th>)}</tr></thead><tbody>{data.rows.map(r=><tr key={r.id} className="border-t"><th scope="row" className="p-2 text-start"><bdi>{r.id.slice(0,8)}</bdi></th><td>{new Date(r.created_at).toLocaleString('ar-YE',{timeZone:'Asia/Aden'})}</td><td>{r.line_count}</td><td><bdi>{ledgerDisplay(ledgerMicros(r.amount))} {r.currency}</bdi></td><td><Button asChild variant="outline"><Link href={root+'/receipt/'+r.id}>عرض وطباعة</Link></Button></td></tr>)}</tbody></Table></div>}
 <PagePagination page={page} previousHref={page>0?root+'?page='+(page-1):undefined} nextHref={data.more&&page<10000?root+'?page='+(page+1):undefined}/></Card>}
 </AdminShell>
}
