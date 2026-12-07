import {useEffect} from 'react';
import {useRouter} from 'expo-router';
import {useAuthReturn,useAuthStore} from '../src/state/app-state';
// The protected account entry handles the allowlisted return, once, after Auth is ready.
export default function Account(){
 const router=useRouter(),ready=useAuthStore(s=>s.ready),session=useAuthStore(s=>s.session);
 useEffect(()=>{if(!ready||!session)return;const to=useAuthReturn.getState().to;useAuthReturn.getState().clear();router.replace(to)},[ready,session,router]);
 return null;
}
