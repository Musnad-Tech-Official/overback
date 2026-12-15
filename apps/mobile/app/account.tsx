import {useEffect,useRef} from 'react';
import {useRouter} from 'expo-router';
import {accountReturnParams} from '../src/lib/shop-routes';
import {useAuthReturn,useAuthStore} from '../src/state/app-state';
// The protected account entry handles the allowlisted return, once, after Auth is ready.
export default function Account(){
 const router=useRouter(),ready=useAuthStore(s=>s.ready),session=useAuthStore(s=>s.session);
 const consumed=useRef(false);
 useEffect(()=>{if(!ready||!session||consumed.current)return;consumed.current=true;const {to,section,status}=useAuthReturn.getState();useAuthReturn.getState().clear();router.replace(to==='/my-shop'?{pathname:'/my-shop',params:accountReturnParams(section,status)}:to)},[ready,session,router]);
 return null;
}
