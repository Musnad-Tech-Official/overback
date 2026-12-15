import {OnboardingFlow} from '../src/components/onboarding-flow';
import {useIntroStore} from '../src/state/app-state';
export default function Onboarding(){
 const complete=useIntroStore(s=>s.finishSlides);
 return <OnboardingFlow onComplete={complete}/>;
}
