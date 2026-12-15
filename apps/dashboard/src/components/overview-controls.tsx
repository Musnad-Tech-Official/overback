'use client';
import {CalendarDays,ChevronDown,Plus} from 'lucide-react';
import {useRouter} from 'next/navigation';
import {Button} from './ui/button';
import {DropdownMenu,DropdownMenuTrigger,DropdownMenuContent,DropdownMenuItem,DropdownMenuRadioGroup,DropdownMenuRadioItem} from './ui/dropdown-menu';
import Link from './ui/pending-link';
export function OverviewControls({selected,presets,actions}:{selected:string;presets:{key:string;label:string}[];actions:{label:string;href:string}[]}){
 const router=useRouter();
 return <div className="ob-overview-controls"><DropdownMenu dir="rtl"><DropdownMenuTrigger asChild><Button size="sm" variant="outline"><CalendarDays/>{presets.find(p=>p.key===selected)?.label??'اليوم'}<ChevronDown/></Button></DropdownMenuTrigger><DropdownMenuContent align="start"><DropdownMenuRadioGroup value={selected} onValueChange={value=>router.push('/?period='+encodeURIComponent(value),{scroll:false})}>{presets.map(p=><DropdownMenuRadioItem key={p.key} value={p.key}>{p.label}</DropdownMenuRadioItem>)}</DropdownMenuRadioGroup></DropdownMenuContent></DropdownMenu>{actions.length>0&&<DropdownMenu dir="rtl"><DropdownMenuTrigger asChild><Button size="sm"><Plus/>إجراء جديد<ChevronDown/></Button></DropdownMenuTrigger><DropdownMenuContent align="end">{actions.map(a=><DropdownMenuItem asChild key={a.href}><Link href={a.href}>{a.label}</Link></DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>}</div>
}
