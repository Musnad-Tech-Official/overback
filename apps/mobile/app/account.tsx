import {useEffect,useRef} from 'react';
import {Redirect} from 'expo-router';
import {useAuthStore} from '../src/state/app-state';
export default function Account(){
 const ready=useAuthStore(s=>s.ready),session=useAuthStore(s=>s.session),intent=useAuthStore(s=>s.returnToCart);
 const target=useRef<'/cart'|'/my-shop'|null>(null);
 if(ready&&session&&!target.current)target.current=intent?'/cart':'/my-shop';
 useEffect(()=>{if(ready&&session)useAuthStore.getState().setReturnToCart(false)},[ready,session]);
 if(!ready||!session)return null;
 return <Redirect href={target.current??'/my-shop'}/>;
}
