'use client';
import {InstallDashboard} from './dashboard-pwa';
import {Brand} from './brand';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import Link from './ui/pending-link';
import {ThemeSwitch} from './theme-switch';
import {AdminCommand} from './admin-command';
import {navigationGroups,commandDestinations,mobileDestinations,type NavArea,type NavItem} from '../lib/admin-navigation';
import {usePathname,useSearchParams} from 'next/navigation';
import {Button} from './ui/button';
import {logout} from '../app/actions';
type Area=NavArea;
type Props={title:string;roleLabel:string;owner:boolean;catalog?:boolean;inventory?:boolean;orders?:boolean;payments?:boolean;courier?:boolean;active:Area;activeSection?:string;children:ReactNode};
const paths={courier:'M3 5h12v13H3z M15 10h4l3 4v4h-7 M7 18v2 M19 18v2',payments:'M3 6h18v12H3z M3 10h18 M7 15h4',content:'M3 5h18v14H3z M7 15l4-5 3 3 3-4 4 6 M7 8h.01',home:'M3 10 12 3l9 7v11h-6v-7H9v7H3z',catalog:'M3 5h18v14H3z M3 10h18 M9 5v14',inventory:'M12 3 3 8v9l9 5 9-5V8z M3 8l9 5 9-5 M12 13v9',orders:'M6 3h12v18l-3-2-3 2-3-2-3 2z M9 8h6 M9 12h6',staff:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M17 4a4 4 0 0 1 0 7 M22 21v-2a4 4 0 0 0-4-4',menu:'M4 6h16M4 12h16M4 18h16',logout:'M10 17l5-5-5-5 M15 12H3 M15 3h6v18h-6',close:'M6 6l12 12M18 6 6 18'} as const;
function Glyph({name}:{name:keyof typeof paths}){return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>}
/** shadcn dashboard-01 / SidebarInset layout adapted to existing RTL theme and authorization. */
export function AdminShell({title,roleLabel,owner,catalog=false,inventory=false,orders=false,payments=false,courier=false,active,activeSection,children}:Props){
 const [collapsed,setCollapsed]=useState(false),drawer=useRef<HTMLDialogElement>(null);
 const [mobileOpen,setMobileOpen]=useState(false);
 const drawerTrigger=useRef<HTMLElement|null>(null);
 const openDrawer=(trigger:HTMLElement)=>{drawerTrigger.current=trigger;setMobileOpen(true)};
 useEffect(()=>{const d=drawer.current;if(!d)return;if(mobileOpen&&!d.open)d.showModal();else if(!mobileOpen&&d.open){d.close();drawerTrigger.current?.focus();drawerTrigger.current=null;}},[mobileOpen]);
 useEffect(()=>{const mq=window.matchMedia('(min-width: 821px)');const close=()=>{if(mq.matches)setMobileOpen(false)};mq.addEventListener('change',close);return()=>mq.removeEventListener('change',close)},[]);
 const pathname=usePathname(),params=useSearchParams();
 const groups=navigationGroups({owner,catalog,inventory,orders,payments,courier});
 const destinations=commandDestinations(groups);
 const mobileItems=mobileDestinations(groups,active);
 const [expanded,setExpanded]=useState<Area[]>([active]);
 useEffect(()=>{setExpanded(old=>old.includes(active)?old:[...old,active]);},[active]);
 const current=(href:string)=>{const [path,query]=href.split('?');if(path!==pathname)return false;if(!query)return !params.has('section')&&!params.has('tab');return [...new URLSearchParams(query)].every(([k,v])=>params.get(k)===v)};
 const renderItem=(item:NavItem)=><div key={item.area} className="admin-nav-group"><div className="admin-nav-row"><Link href={item.href} onClick={()=>setMobileOpen(false)} aria-current={active===item.area?'page':undefined} className="admin-nav-link" title={item.label}><Glyph name={item.area}/><span>{item.label}</span></Link>{item.children&&<button type="button" className="admin-nav-expand" aria-label={(expanded.includes(item.area)?'طي ':'توسيع ')+item.label} aria-expanded={expanded.includes(item.area)} onClick={()=>setExpanded(old=>old.includes(item.area)?old.filter(x=>x!==item.area):[...old,item.area])}><svg aria-hidden="true" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2"><path d={expanded.includes(item.area)?'m6 15 6-6 6 6':'m6 9 6 6 6-6'}/></svg></button>}</div>{item.children&&expanded.includes(item.area)&&<div className="admin-subnav">{item.children.map(child=><Link key={child.href} href={child.href} aria-current={current(child.href)||(active===item.area&&activeSection&&child.href.endsWith('='+activeSection))?'page':undefined} onClick={()=>setMobileOpen(false)}>{child.label}</Link>)}</div>}</div>;
 const navigation=<><Link href="/" className="admin-brand" aria-label="أوفر باك — نظرة عامة" onClick={()=>setMobileOpen(false)}><Brand compact/></Link><nav aria-label="التنقل الإداري" className="admin-nav">{groups.map(g=><div key={g.label} className="admin-nav-section"><p className="admin-nav-label">{g.label}</p>{g.items.map(renderItem)}</div>)}</nav><div className="admin-sidebar-footer"><div className="admin-install-wrap"><InstallDashboard/></div><div className="admin-user"><span className="admin-avatar" aria-hidden="true">{roleLabel.slice(0,1)}</span><span><strong>{roleLabel}</strong><small>إدارة أوفر باك</small></span></div><form action={logout}><Button variant="ghost" type="submit" pendingLabel="جارٍ تسجيل الخروج…" className="justify-start w-full" title="تسجيل الخروج"><Glyph name="logout"/><span>تسجيل الخروج</span></Button></form></div></>;
 return <div dir="rtl" className={'admin-shell'+(collapsed?' admin-collapsed':'')}>
 <a href="#admin-main" className="admin-skip-link">انتقل إلى المحتوى</a><aside className="admin-sidebar">{navigation}</aside>
 <dialog id="admin-mobile-drawer" ref={drawer} className="admin-drawer" aria-label="قائمة الإدارة" onCancel={e=>{e.preventDefault();setMobileOpen(false)}} onClick={e=>{if(e.target===e.currentTarget)setMobileOpen(false)}}><div className="admin-drawer-inner"><Button variant="ghost" type="button" aria-label="إغلاق القائمة" className="self-end" onClick={()=>setMobileOpen(false)}><Glyph name="close"/></Button>{navigation}</div></dialog>
 <div className="admin-workspace"><header className="admin-header"><div className="flex min-w-0 items-center gap-3"><Button className="admin-desktop-toggle !px-2" variant="ghost" type="button" aria-label={collapsed?'توسيع القائمة':'طي القائمة'} aria-expanded={!collapsed} onClick={()=>setCollapsed(v=>!v)}><Glyph name="menu"/></Button><Button className="admin-mobile-toggle !px-2" variant="ghost" type="button" aria-label="فتح القائمة" aria-expanded={mobileOpen} aria-controls="admin-mobile-drawer" onClick={e=>openDrawer(e.currentTarget)}><Glyph name="menu"/></Button><div className="min-w-0"><small>مساحة العمل / {title}</small><h1>{title}</h1></div></div><div className="flex items-center gap-2"><AdminCommand destinations={destinations}/><ThemeSwitch compact/></div></header><main id="admin-main" className="admin-content">{children}</main><nav className="admin-mobile-bar" aria-label="التنقل السريع">{mobileItems.map(item=><Link key={item.area} href={item.href} aria-current={active===item.area?'page':undefined}><Glyph name={item.area}/><span>{{home:'الرئيسية',staff:'الموظفون',catalog:'الكتالوج',inventory:'المخزون',orders:'الطلبات',content:'المحتوى',payments:'المالية',courier:'التوصيل'}[item.area]}</span></Link>)}<button type="button" aria-label="جميع الأقسام" aria-expanded={mobileOpen} onClick={e=>openDrawer(e.currentTarget)}><Glyph name="menu"/><span>المزيد</span></button></nav></div>
 </div>;
}