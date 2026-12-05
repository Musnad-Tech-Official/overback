import {Redirect,useRouter} from 'expo-router';
import {Brand} from '../src/components/brand';
import {Screen,Card,Heading,Button,Notice} from '../src/components/ui';
import {ThemePicker} from '../src/components/design-primitives';
/** QA entry only. All shopping interactions run against the real storefront. */
function Gallery(){
 const router=useRouter();
 return <Screen><Card><Brand/><Heading>معرض المكونات</Heading><Notice>انتقل إلى المتجر الحقيقي لاختبار البيانات المحفوظة من لوحة الإدارة. لا يحتوي هذا المسار على كتالوج تجريبي.</Notice><ThemePicker/><Button label="معاينة المقدمة" variant="secondary" onPress={()=>router.push('/onboarding-preview')}/><Button label="فتح المتجر" onPress={()=>router.replace('/')}/></Card></Screen>;
}
export default function DesignGallery(){if(!__DEV__&&process.env.EXPO_PUBLIC_DESIGN_GALLERY_ENABLED!=='true')return <Redirect href="/"/>;return <Gallery/>;}
