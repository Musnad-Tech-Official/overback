import {randomUUID} from 'node:crypto';
import {redirect} from 'next/navigation';
import {serverAuth,hasAuthConfig} from '../../../lib/server-auth';
import {resolveStaffAccess} from '../../../lib/staff-access';
import {AdminShell} from '../../../components/admin-shell';
import {PagePagination} from '../../../components/page-pagination';
import {PageToolbar} from '../../../components/page-toolbar';
import {Button} from '../../../components/ui/button';
import {Card} from '../../../components/ui/card';
import {Badge} from '../../../components/ui/badge';
import {Disclosure,DisclosureTrigger,DisclosureContent} from '../../../components/ui/disclosure';
import {Notice} from '../../../components/ui/notice';
import Link from '../../../components/ui/pending-link';
import {VoucherForm} from './form';

const categories:Record<string,string>={rent:'إيجار',salary:'رواتب',power:'كهرباء وخدمات',delivery:'تكاليف التوصيل',maintenance:'صيانة',other:'أخرى'};
type Voucher={id:string;category:string;amount:string;day:string;reason:string;label:string;reversed_on:string|null;reversal_reason:string|null};
type Workspace={accounts:{id:string;label:string;balance:string}[];rows:Voucher[]};
export const dynamic='force-dynamic';
export default async function Expenses({searchParams}:{searchParams:Promise<{page?:string;result?:string}>}){
 if(!hasAuthConfig()||process.env.OVERBACK_REPORTS_ENABLED!=='true')redirect('/');
 const client=await serverAuth(),access=await resolveStaffAccess(client);
 if(access.kind!=='allowed'||access.role!=='owner')redirect('/');
 const params=await searchParams,page=/^[1-9][0-9]{0,4}$/.test(params.page??'')?Math.min(Number(params.page),10000):0;
 const href=(n:number)=>'/reports/expenses?page='+n;
 let data:Workspace|null=null;
 try{
  const res=await client.rpc('overback_owner_expenses',{p_input:{action:'list',page}});
  if(!res.error&&Array.isArray(res.data?.accounts)&&Array.isArray(res.data.rows))data=res.data;
 }catch{}
 return <AdminShell title="مصروفات التشغيل" role={access.role} active="payments">
  <PageToolbar title="مصروفات التشغيل" pageHeading description="سجّل المبالغ المدفوعة اليوم. تظهر السندات في تقرير الأرباح والتكاليف.">
   <Button asChild variant="outline" size="sm"><Link href="/reports">عرض التقرير</Link></Button>
  </PageToolbar>
  {!data?<Notice error>تعذّر تحميل السندات. تحقق من إعداد المحاسبة ثم <a className="underline" href={href(page)}>أعد المحاولة</a>.</Notice>:<>
   {params.result==='pay'&&<Notice>تم تسجيل المصروف وخصم المبلغ.</Notice>}
   {params.result==='reverse'&&<Notice>تم عكس السند وإعادة المبلغ إلى الحساب.</Notice>}
   <Card className="grid gap-3">
    <h2 className="font-bold">سند صرف جديد</h2>
    {data.accounts.length?<VoucherForm key={randomUUID()} request={randomUUID()} accounts={data.accounts} categories={categories}/>:<Link href="/payments/accounts">أضف حساب دفع نشطًا بالريال اليمني أولًا</Link>}
   </Card>
   <h2 className="font-bold">سجل السندات</h2>
   {!data.rows.length&&<Notice>لا توجد سندات في هذه الصفحة.</Notice>}
   {data.rows.slice(0,20).map(row=><Card key={row.id} className="grid gap-2">
    <div className="flex flex-wrap justify-between gap-2"><strong>{categories[row.category]}</strong><bdi>{row.amount} ر.ي</bdi></div>
    <p className="text-sm text-muted-foreground">{row.label} · <bdi>{row.day}</bdi> · <bdi>{row.id.slice(0,8)}</bdi></p>
    <p className="break-words">{row.reason}</p>
    {row.reversed_on?<div className="grid gap-1"><Badge tone="neutral">معكوس</Badge><p>{row.reversal_reason} · <bdi>{row.reversed_on}</bdi></p></div>:
     <Disclosure><DisclosureTrigger>عكس السند</DisclosureTrigger><DisclosureContent><VoucherForm request={randomUUID()} original={row.id}/></DisclosureContent></Disclosure>}
   </Card>)}
   <PagePagination page={page} previousHref={page?href(page-1):undefined} nextHref={data.rows.length>20&&page<10000?href(page+1):undefined}/>
  </>}
 </AdminShell>;
}
