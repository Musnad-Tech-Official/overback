import {useIntroStore,useAuthStore} from '../src/state/app-state';
import {Redirect,useRouter} from 'expo-router';
import {AppText} from '../src/theme/typography';
import {useTheme} from '../src/theme/theme-provider';
import {StoreLayout,StoreHeader,HeroBanner,SectionHeading,Surface} from '../src/components/store-layout';
import {EmptyState} from '../src/components/storefront';
import {ThemePicker} from '../src/components/design-primitives';
import {Button} from '../src/components/ui';
import {shouldShowOnboarding} from '../src/state/route-policy';
export default function Home(){
 const router=useRouter(),{colors}=useTheme(),session=useAuthStore(s=>s.session);
 const hydrated=useIntroStore(s=>s.hydrated),completed=useIntroStore(s=>s.completed);
 if(!hydrated)return null;
 if(shouldShowOnboarding(hydrated,completed))return <Redirect href="/onboarding"/>;
 const openAccount=()=>router.push(session?'/account':'/login');
 return <StoreLayout>
 <StoreHeader onAccount={openAccount}/>
 <HeroBanner title="كل ما تحتاجه، في مكان واحد" subtitle="تجربة تسوّق يمنية حديثة."/>
 <SectionHeading title="أقسام التسوق"/>
 <Surface><EmptyState title="الأقسام قيد التجهيز" description="ستظهر الأقسام والمنتجات بعد تجهيز الكتالوج من لوحة الإدارة." icon="categories"/></Surface>
 <SectionHeading title="حسابك"/>
 <Surface><AppText style={{color:colors.muted,textAlign:'right',lineHeight:24}}>سجّل الدخول لإدارة بيانات حسابك.</AppText><Button label="تسجيل الدخول / حسابي" onPress={openAccount}/><ThemePicker/></Surface>
 </StoreLayout>;
}
