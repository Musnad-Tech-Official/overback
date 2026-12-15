import {Redirect,useRouter} from 'expo-router';
import {OnboardingFlow} from '../src/components/onboarding-flow';
/** Independent visual QA route; does not update onboarding or session state. */
export default function OnboardingPreview(){
 const router=useRouter();
 if(!__DEV__&&process.env.EXPO_PUBLIC_DESIGN_GALLERY_ENABLED!=='true')return <Redirect href="/"/>;
 return <OnboardingFlow preview onComplete={()=>router.replace('/design-gallery')}/>;
}
