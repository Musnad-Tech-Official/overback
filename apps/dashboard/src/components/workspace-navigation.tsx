import Link from './ui/pending-link';
import {Button} from './ui/button';
import {DropdownMenu,DropdownMenuContent,DropdownMenuGroup,DropdownMenuItem,DropdownMenuLabel,DropdownMenuSeparator,DropdownMenuTrigger} from './ui/dropdown-menu';
import {ChevronDown,Check,Package} from 'lucide-react';

export type WorkspaceLink={href:string;label:string;key:string;group?:string};
export function WorkspaceNavigation({label,active,items}:{label:string;active:string;items:WorkspaceLink[]}){
 const current=items.find(x=>x.key===active);
 const groups=[...new Set(items.map(x=>x.group??label))];
 return <nav aria-label={label} className="ob-workspace-nav">
  <div className="ob-workspace-nav-wide">{items.map(item=><Button key={item.key} asChild size="sm" variant={item.key===active?'default':'ghost'}><Link href={item.href} aria-current={item.key===active?'page':undefined}>{item.label}</Link></Button>)}</div>
  <div className="ob-workspace-nav-mobile"><DropdownMenu dir="rtl"><DropdownMenuTrigger asChild><Button type="button" variant="outline" className="w-full justify-between" aria-label={'أقسام '+label}><span className="flex min-w-0 items-center gap-2"><Package className="size-4 shrink-0"/><span className="truncate">{current?.label??label}</span></span><ChevronDown className="size-4"/></Button></DropdownMenuTrigger><DropdownMenuContent dir="rtl" align="start" className="min-w-56 max-w-[calc(100vw-2rem)]">
  {groups.map((group,i)=><DropdownMenuGroup key={group}>{i>0&&<DropdownMenuSeparator/>}<DropdownMenuLabel>{group}</DropdownMenuLabel>{items.filter(x=>(x.group??label)===group).map(item=><DropdownMenuItem asChild key={item.key} className="min-h-11"><Link href={item.href} aria-current={item.key===active?'page':undefined}><span className="flex-1">{item.label}</span>{item.key===active&&<Check className="size-4"/>}</Link></DropdownMenuItem>)}</DropdownMenuGroup>)}
  </DropdownMenuContent></DropdownMenu></div>
 </nav>
}
export function InventoryNavigation({active}:{active:string}){
 const items:WorkspaceLink[]=[
 {key:'balances',label:'أرصدة المخزون',href:'/inventory?tab=balances',group:'المخزون'},
 {key:'lots',label:'الدفعات والجرد',href:'/inventory?tab=lots',group:'المخزون'},
 {key:'movements',label:'سجل الحركات',href:'/inventory?tab=movements',group:'المخزون'},
 {key:'dispatch',label:'تسليم واستلام الطلبات',href:'/inventory/dispatch',group:'المخزون'},
 ];
 if(process.env.OVERBACK_INVENTORY_ALERTS_ENABLED==='true')items.push({key:'alerts',label:'تنبيهات المخزون',href:'/inventory/alerts',group:'المخزون'});
 if(process.env.OVERBACK_INVENTORY_RECONCILIATION_ENABLED==='true')items.push({key:'reconciliation',label:'مطابقة الأرصدة',href:'/inventory/reconciliation',group:'المخزون'});
 items.push({key:'suppliers',label:'الموردون',href:'/inventory?tab=suppliers',group:'المشتريات'},{key:'receipts',label:'استلام المشتريات',href:'/inventory?tab=receipts',group:'المشتريات'});
 if(process.env.OVERBACK_PURCHASE_PLANS_ENABLED==='true')items.push({key:'plans',label:'أوامر الشراء',href:'/inventory/purchase-plans',group:'المشتريات'});
 if(process.env.OVERBACK_RETURNS_ENABLED==='true')items.push({key:'returns',label:'استلام المرتجعات',href:'/returns',group:'عمليات مرتبطة'});
 return <WorkspaceNavigation label="المخزون والمشتريات" active={active} items={items}/>
}
