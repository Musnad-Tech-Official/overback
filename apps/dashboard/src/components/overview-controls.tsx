'use client';
import {CalendarDays,ChevronDown} from 'lucide-react';
import {useRouter} from 'next/navigation';
import {Button} from './ui/button';
import {DropdownMenu,DropdownMenuTrigger,DropdownMenuContent,DropdownMenuRadioGroup,DropdownMenuRadioItem} from './ui/dropdown-menu';
export function OverviewControls({selected,presets}:{selected:string;presets:{key:string;label:string}[]}){
 const router=useRouter();
 return <div className="ob-overview-controls"><DropdownMenu dir="rtl"><DropdownMenuTrigger asChild><Button size="sm" variant="outline"><CalendarDays/>{presets.find(p=>p.key===selected)?.label??'اليوم'}<ChevronDown/></Button></DropdownMenuTrigger><DropdownMenuContent align="start"><DropdownMenuRadioGroup value={selected} onValueChange={value=>router.push('/?period='+encodeURIComponent(value),{scroll:false})}>{presets.map(p=><DropdownMenuRadioItem key={p.key} value={p.key}>{p.label}</DropdownMenuRadioItem>)}</DropdownMenuRadioGroup></DropdownMenuContent></DropdownMenu></div>
}
