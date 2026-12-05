import {useState} from 'react';
import {Link} from 'expo-router';
import {AppText,useAppFont} from '../src/theme/typography';
import {useTheme} from '../src/theme/theme-provider';
import {useAuthStore} from '../src/state/app-state';
import {getAuthClient} from '../src/lib/auth-client';
import {Screen,Card,Heading,Button,Notice} from '../src/components/ui';
import {Brand} from '../src/components/brand';
import {CustomerProfile} from '../src/components/customer-profile';
export default function Account(){
 const {colors}=useTheme(),fontFamily=useAppFont(),session=useAuthStore(s=>s.session),ready=useAuthStore(s=>s.ready);
 const [busy,setBusy]=useState(false),[message,setMessage]=useState('');
 async function signOut(){if(busy)return;setBusy(true);setMessage('');try{const {error}=await getAuthClient().auth.signOut({scope:'local'});if(error)setMessage('تعذر تسجيل الخروج. حاول مجدداً.');}catch{setMessage('تعذر تسجيل الخروج.');}finally{setBusy(false);}}
 return <Screen><Card><Brand/><Heading>حسابي</Heading>
 {!ready?<AppText style={{color:colors.muted,textAlign:'right'}}>جارٍ التحقق من الجلسة…</AppText>:session?<><CustomerProfile key={session.user.id} client={getAuthClient()} userId={session.user.id}/><Button label="تسجيل الخروج" variant="secondary" busy={busy} onPress={()=>void signOut()}/></>:null}
 {!!message&&<Notice>{message}</Notice>}
 <Link href="/" style={{color:colors.link,fontFamily,textAlign:'center'}}>متابعة تصفح المتجر</Link>
 </Card></Screen>;
}
