import {redirect} from 'next/navigation'
import Link from '@/components/ui/pending-link'
import {Button} from '@/components/ui/button'
import {Input} from '@/components/ui/input'
import {Card} from '@/components/ui/card'
import {PasswordInput} from '@/components/ui/password-input'
import {Notice} from '@/components/ui/notice'
import {staffApplicationsEnabled,applicationState} from '@/lib/staff-applications'
import {hasAuthConfig,serverAuth} from '@/lib/server-auth'
import {resolveStaffAccess} from '@/lib/staff-access'
import {canManageCatalog} from '@/lib/catalog-admin'
import {login,logout} from './actions'
import {Brand} from '@/console/shell/brand'

const entry = "grid min-h-dvh place-items-center px-4 py-8"
const panel = "w-full max-w-[408px] gap-5 p-5 sm:p-8"
export const dynamic='force-dynamic'
const messages:Record<string,string>={
 unavailable:'تعذر الاتصال بخدمة المصادقة. حاول مرة أخرى.',
 invalid:'تعذر تسجيل الدخول. تحقق من البريد الإلكتروني وكلمة المرور.',
 denied:'هذا الحساب غير مخول للوصول إلى لوحة الإدارة.',
 'logout-failed':'تعذر تسجيل الخروج. حاول مجدداً.'
}
type Params=Record<string,string|string[]|undefined>
export default async function Home({searchParams}:{searchParams:Promise<Params>}){
 const params=await searchParams
 const value=(key:string)=>typeof params[key]==='string'?params[key]:''
 const status=value('status')
 const db=hasAuthConfig()?await serverAuth():null
 const access=db?await resolveStaffAccess(db):null
 if(db&&access?.kind==='allowed'){
  if(access.role==='courier')redirect('/courier')
  if(!canManageCatalog(access.role)){
   const work={sales:'/orders',inventory:'/inventory',accountant:'/payments',support:'/support',content:'/content'}
   return <div className={entry}><Card className={panel}><Brand/><h1>حساب الموظف</h1>
    <Button asChild><Link href={work[access.role as keyof typeof work]}>فتح مساحة العمل</Link></Button>
    <form action={logout}><Button variant="outline">تسجيل الخروج</Button></form></Card></div>
  }
  if(value('view')==='orders'){
   const q=new URLSearchParams({q:value('q'),status:value('filter')})
   if(/^[a-f0-9-]{36}$/i.test(value('order')))redirect('/admin/orders/'+value('order'))
   redirect('/admin/orders?'+q)
  }
  if(status==='logout-failed')redirect('/admin?status=logout-failed')
  redirect('/admin')
 }
 if(db&&access?.kind==='denied'&&staffApplicationsEnabled()){
  const state=await applicationState(db)
  if(state&&state!=='active')redirect('/staff-access')
 }
 const denied=access?.kind==='denied'
 const error=!db?'إعداد الاتصال غير مكتمل.':denied?messages.denied:Object.hasOwn(messages,status)?messages[status]:null
 return <main className="grid min-h-dvh place-items-center !px-4 py-8" data-workspace="sign-in"><Card className={panel}>
  <Brand/>
  <h1 className="!text-xl font-bold">إدارة المتجر</h1>
  {status==='staff-confirmed'&&<Notice>تم تأكيد البريد. سجّل الدخول لاستكمال طلب الانضمام.</Notice>}
  {error&&<Notice error>{error}</Notice>}
  {denied?<form action={logout}><Button>تسجيل الخروج</Button></form>:db&&<>
   <form className="grid gap-4 text-sm" action={login}>
    <label htmlFor="login-email">البريد الإلكتروني<Input id="login-email" type="email" name="email" required maxLength={254} autoComplete="email" autoCapitalize="none" spellCheck={false} dir="ltr" placeholder="name@example.com"/></label>
    <div className="grid gap-2"><div className="flex items-center justify-between"><label htmlFor="login-password">كلمة المرور</label><Link className="flex min-h-11 items-center text-sm text-primary" href="/recover">نسيت كلمة المرور؟</Link></div>
    <PasswordInput compact id="login-password" name="password" required maxLength={1024} autoComplete="current-password" dir="ltr"/></div>
    <Button type="submit" pendingLabel="جارٍ تسجيل الدخول…">تسجيل الدخول</Button>
   </form>
   {staffApplicationsEnabled()&&<Link className="text-center" href="/staff-register">إنشاء حساب موظف</Link>}
  </>}
 </Card></main>
}
