'use client';
import {useTransition} from 'react';
import {useRouter} from 'next/navigation';
import {Button} from '../../components/ui/button';
export function CourierRefresh(){
 const router=useRouter(),[pending,start]=useTransition();
 return <Button type="button" variant="outline" disabled={pending} aria-busy={pending} onClick={()=>start(()=>router.refresh())}>{pending?<><span className="ui-spinner" aria-hidden="true"/>جارٍ التحديث…</>:'تحديث'}</Button>;
}
