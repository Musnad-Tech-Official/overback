import {useEffect} from 'react';
import {useRouter} from 'expo-router';
import {CatalogStore} from '../../src/components/catalog-store';
import {useIntroStore,useAuthStore} from '../../src/state/app-state';
export default function Route(){
 const router=useRouter(),intent=useIntroStore(s=>s.entryIntent),ready=useAuthStore(s=>s.ready),session=useAuthStore(s=>s.session);
 useEffect(()=>{if(intent!=='login'||!ready)return;if(!session)router.replace({pathname:'/login',params:{next:'home'}});useIntroStore.getState().consumeEntryIntent()},[intent,ready,session,router]);
 if(intent)return null;
 return <CatalogStore tab="home"/>;
}
