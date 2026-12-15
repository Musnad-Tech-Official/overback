import {redirect} from 'next/navigation';
import {AuthMark} from '../../components/auth-mark';
import {Notice} from '../../components/ui/notice';
import {RefreshCw,LogOut} from 'lucide-react';
import {Button} from '../../components/ui/button';
import {Input} from '../../components/ui/input';
import {hasAuthConfig,serverAuth} from '../../lib/server-auth';
import {staffApplicationsEnabled,applicationState} from '../../lib/staff-applications';
import {logout} from '../actions';
import {requestMembership} from './actions';
export const dynamic='force-dynamic';
export default async function StaffAccessPage({searchParams}:{searchParams:Promise<{status?:string}>}){
 if(!hasAuthConfig()||!staffApplicationsEnabled())redirect('/');
 const client=await serverAuth();const {data,error}=await client.auth.getUser();
 if(error||!data.user)redirect('/');
 const state=await applicationState(client),p=await searchParams;
 if(state==='active')redirect('/');
 const labels={none:'طلب الانضمام إلى الفريق',pending:'حسابك قيد المراجعة',approved:'العضوية غير نشطة',rejected:'لم يتم قبول طلب الانضمام',disabled:'الحساب معطّل'} as const;
 return <main className="login-page"><section className="login-panel"><header className="login-heading"><AuthMark/><span className="login-brand-name">أوفر باك</span><h1>{state?labels[state]:'تعذر التحقق من حالة الحساب'}</h1><p>{state==='none'?'أكمل بياناتك ليتمكن مالك المتجر من مراجعة طلبك.':state==='pending'?'تم تسجيل طلبك. يمكنك متابعة حالته هنا حتى تعتمد الإدارة دورك.':'لا تتوفر صلاحية الدخول إلى لوحة الإدارة. تواصل مع الإدارة عند الحاجة.'}</p></header>
 {state==='none'&&<form action={requestMembership} className="login-form"><label>الاسم الكامل<Input name="name" required minLength={2} maxLength={100} autoComplete="name"/></label><label>رقم الهاتف<Input name="phone" type="tel" dir="ltr" required pattern="[+]?[0-9]{7,15}" maxLength={16} autoComplete="tel"/></label>{p.status&&<Notice error>تعذر تسجيل الطلب. تحقق من البيانات وحاول مجدداً.</Notice>}<Button type="submit" pendingLabel="جارٍ إرسال الطلب…">إرسال طلب الانضمام</Button></form>}
 <Button asChild variant="outline"><a href="/staff-access"><RefreshCw aria-hidden="true"/>تحديث حالة الحساب</a></Button><form action={logout}><Button type="submit" variant="ghost" pendingLabel="جارٍ تسجيل الخروج…"><LogOut aria-hidden="true"/>تسجيل الخروج</Button></form></section></main>;
}
