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
  <div className="ob-workspace-nav-mobile"><DropdownMenu dir="rtl"><DropdownMenuTrigger asChild><Button type="button" variant="outline" className="w-full justify-between" aria-label={'أقسام '+label}><span className="flex min-w-0 items-center gap-2"><Package className="size-4 shrink-0"/><span className="truncate">{current?.label??label}</span></span><ChevronDown className="size-4"/></Button></DropdownMenuTrigger><DropdownMenuContent align="start" className="min-w-56 max-w-[calc(100vw-2rem)]">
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

export function FinanceNavigation({active}:{active:string}){
 const items:WorkspaceLink[]=[
 {key:'review',label:'مراجعة الحوالات',href:'/payments?tab=review&status=submitted',group:'المدفوعات'},
 {key:'destinations',label:'البنوك والمحافظ',href:'/payments',group:'المدفوعات'},
 {key:'collections',label:'تحصيل المندوبين',href:'/payments/collections',group:'المدفوعات'},
 {key:'accounts',label:'الحسابات المالية',href:'/payments/accounts',group:'المحاسبة'},
 {key:'details',label:'الأرصدة وربط الدفع',href:'/payments/accounts/details',group:'المحاسبة'},
 {key:'trial',label:'ميزان المراجعة',href:'/payments/trial-balance',group:'المحاسبة'},
 {key:'opening',label:'التسويات الافتتاحية',href:'/payments/opening',group:'المحاسبة'},
 ];
 if(process.env.OVERBACK_SUPPLIER_SETTLEMENTS_ENABLED==='true')items.push({key:'suppliers',label:'حسابات الموردين',href:'/payments/suppliers',group:'المحاسبة'});
 if(process.env.OVERBACK_FAILED_PREPAID_REFUNDS_ENABLED==='true')items.push({key:'refunds',label:'استرداد الطلبات غير المسلمة',href:'/payments/failed-refunds',group:'العمليات المرتبطة'});
 if(process.env.OVERBACK_RETURNS_ENABLED==='true')items.push({key:'returns',label:'المرتجعات والاسترداد',href:'/returns',group:'العمليات المرتبطة'});
 return <WorkspaceNavigation label="المالية والمحاسبة" active={active} items={items}/>;
}

export function MarketingNavigation({active,admin=true}:{active:string;admin?:boolean}){
 const items:WorkspaceLink[]=[{key:'banners',label:'بنرات الرئيسية',href:'/content',group:'المحتوى'}];
 if(admin&&process.env.OVERBACK_HOME_SECTIONS_ENABLED==='true')items.push({key:'sections',label:'أقسام الرئيسية',href:'/content/sections',group:'المحتوى'});
 if(admin&&process.env.OVERBACK_STORE_INFORMATION_ENABLED==='true')items.push({key:'information',label:'صفحات المتجر',href:'/content/information',group:'المحتوى'});
 if(admin&&process.env.OVERBACK_PROMOTIONS_DRAFTS_ENABLED==='true')items.push({key:'promotions',label:'العروض والكوبونات',href:'/promotions',group:'التسويق'});
 if(admin&&process.env.OVERBACK_REVIEWS_ENABLED==='true')items.push({key:'reviews',label:'تقييمات المنتجات',href:'/reviews',group:'العملاء'});
 if(admin&&process.env.OVERBACK_SUPPORT_ENABLED==='true')items.push({key:'support',label:'خدمة العملاء',href:'/support',group:'العملاء'});
 return items.length>1?<WorkspaceNavigation label="المحتوى والتسويق" active={active} items={items}/>:null;
}
