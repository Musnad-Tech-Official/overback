'use client';
import {useTransition} from 'react';
import {useRouter} from 'next/navigation';
import {Button} from '../../components/ui/button';
import {Spinner} from '../../components/ui/spinner';
import {RefreshCw} from 'lucide-react';
export function CourierRefresh(){
 const router=useRouter(),[pending,start]=useTransition();
 return <Button type="button" variant="outline" disabled={pending} aria-busy={pending} onClick={()=>start(()=>router.refresh())}>{pending?<><Spinner aria-hidden="true"/>جارٍ التحديث…</> :<><RefreshCw aria-hidden="true"/>تحديث</>}</Button>;
}
