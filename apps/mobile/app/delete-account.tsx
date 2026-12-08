import {useEffect,useState} from 'react';
import {useRouter} from 'expo-router';
import {AccountDeletion} from '../src/components/account-deletion';
import {StoreLayout,AppBar,Surface} from '../src/components/store-layout';
import {Button,Notice} from '../src/components/ui';
import {useAuthStore,useIntroStore} from '../src/state/app-state';
import {getAuthClient} from '../src/lib/auth-client';
const enabled=process.env.EXPO_PUBLIC_OVERBACK_ACCOUNT_DELETION_REQUESTS_ENABLED==='true';
export default function DeleteAccount(){
 const router=useRouter(),ready=useAuthStore(s=>s.ready),session=useAuthStore(s=>s.session);
 const hydrated=useIntroStore(s=>s.hydrated),completed=useIntroStore(s=>s.completed),complete=useIntroStore(s=>s.complete);
 const [signIn,setSignIn]=useState(false);
 // An explicit sign-in choice skips the shopping tutorial only, never authentication.
 useEffect(()=>{if(signIn&&hydrated&&completed&&ready&&!session){setSignIn(false);router.replace({pathname:'/login',params:{next:'delete-account'}})}},[signIn,hydrated,completed,ready,session,router]);
 return <StoreLayout header={<AppBar title="طلب حذف حساب أوفر باك"/>}>
 <Surface>
 <Notice>هذه الصفحة مخصصة لطلب حذف حسابك وبياناتك ومتابعة حالة الطلب. تقديم الطلب لا يعني أن الحذف اكتمل. تراجع الإدارة الالتزامات والبيانات التي يجب الاحتفاظ بها.</Notice>
 {!enabled?<Notice>خدمة طلب حذف الحساب غير متاحة حالياً في هذه النسخة.</Notice>:!ready||!hydrated?<Notice>جارٍ التحقق من الجلسة…</Notice>:session?<AccountDeletion key={session.user.id} client={getAuthClient()} userId={session.user.id}/>:<><Notice>سجّل الدخول إلى حسابك الحالي للتحقق من هويتك قبل إرسال الطلب.</Notice><Button label="تسجيل الدخول لمتابعة طلب الحذف" busy={signIn} onPress={()=>{setSignIn(true);if(!completed)complete()}}/></>}
 <Button label="العودة إلى المتجر" variant="outline" onPress={()=>router.replace('/')}/>
 </Surface>
 </StoreLayout>;
}
