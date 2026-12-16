import Link from './ui/pending-link';
import {workspaceDestinations,type WorkspaceDestination} from '../lib/admin-navigation';
import {readNavigationFeatures} from '../lib/admin-navigation-features';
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
function localLinks(items:WorkspaceDestination[]):WorkspaceLink[]{
 return items.map(({key,label,href,workspaceHref,group})=>({key,label,href:workspaceHref??href,group}));
}
export function InventoryNavigation({active}:{active:string}){
 return <WorkspaceNavigation label="المخزون والمشتريات" active={active} items={localLinks(workspaceDestinations('inventory',readNavigationFeatures()))}/>;
}
export function FinanceNavigation({active}:{active:string}){
 return <WorkspaceNavigation label="المالية والمحاسبة" active={active} items={localLinks(workspaceDestinations('payments',readNavigationFeatures()))}/>;
}
export function MarketingNavigation({active,admin=true}:{active:string;admin?:boolean}){
 const items=localLinks(workspaceDestinations('content',readNavigationFeatures(),admin));
 return items.length>1?<WorkspaceNavigation label="المحتوى والتسويق" active={active} items={items}/>:null;
}
