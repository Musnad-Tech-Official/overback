import {Redirect} from 'expo-router';
import {useIntroStore} from '../src/state/app-state';
import {shouldShowOnboarding} from '../src/state/route-policy';
import {CatalogStore} from '../src/components/catalog-store';
export default function Home(){
 const hydrated=useIntroStore(s=>s.hydrated),completed=useIntroStore(s=>s.completed);
 if(!hydrated)return null;
 if(shouldShowOnboarding(hydrated,completed))return <Redirect href="/onboarding"/>;
 return <CatalogStore/>;
}
