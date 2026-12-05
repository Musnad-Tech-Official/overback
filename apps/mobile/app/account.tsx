import {useState} from 'react';

import {AppText} from '../src/theme/typography';
import {useTheme} from '../src/theme/theme-provider';
import {useAuthStore} from '../src/state/app-state';
import {getAuthClient} from '../src/lib/auth-client';
import {Button,Notice} from '../src/components/ui';
import {AuthLayout} from '../src/components/auth-layout';
import {Surface} from '../src/components/store-layout';
import {ThemePicker} from '../src/components/design-primitives';
import {ActiveCheckout} from '../src/components/active-checkout';
import {CustomerOrders} from '../src/components/customer-orders';
import {CustomerProfile} from '../src/components/customer-profile';
export default function Account(){
 const {colors}=useTheme(),session=useAuthStore(s=>s.session),ready=useAuthStore(s=>s.ready);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 async function signOut(){if(busy)return;setBusy(true);setMessage('');try{const {error}=await getAuthClient().auth.signOut({scope:'local'});if(error)setMessage('تعذر تسجيل الخروج. حاول مجدداً.');}catch{setMessage('تعذر تسجيل الخروج.');}finally{setBusy(false);}}
 return <AuthLayout title="حسابي" description="إدارة ملفك الشخصي وتفضيلات التطبيق.">
 {!ready?<AppText style={{color:colors.muted,textAlign:'right'}}>جارٍ التحقق من الجلسة…</AppText>:session?<><Surface><CustomerProfile key={session.user.id} client={getAuthClient()} userId={session.user.id}/></Surface><ActiveCheckout key={'hold-'+session.user.id} userId={session.user.id}/><CustomerOrders key={'orders-'+session.user.id} userId={session.user.id}/><Surface><AppText style={{color:colors.text,textAlign:'right',fontWeight:'700'}}>مظهر التطبيق</AppText><ThemePicker/></Surface><Button label="تسجيل الخروج" variant="secondary" busy={busy} onPress={()=>void signOut()}/></>:null}
 {!!message&&<Notice>{message}</Notice>}
 </AuthLayout>;
}
