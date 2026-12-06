'use client';
import {Brand} from './brand';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import Link from 'next/link';
import {ThemeSwitch} from './theme-switch';
import {Button} from './ui/button';
import {logout} from '../app/actions';
type Area='home'|'staff'|'catalog'|'inventory'|'orders'|'content';
type Props={title:string;roleLabel:string;owner:boolean;catalog?:boolean;inventory?:boolean;orders?:boolean;active:Area;activeSection?:string;children:ReactNode};
const paths={content:'M3 5h18v14H3z M7 15l4-5 3 3 3-4 4 6 M7 8h.01',home:'M3 10 12 3l9 7v11h-6v-7H9v7H3z',catalog:'M3 5h18v14H3z M3 10h18 M9 5v14',inventory:'M12 3 3 8v9l9 5 9-5V8z M3 8l9 5 9-5 M12 13v9',orders:'M6 3h12v18l-3-2-3 2-3-2-3 2z M9 8h6 M9 12h6',staff:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M17 4a4 4 0 0 1 0 7 M22 21v-2a4 4 0 0 0-4-4',menu:'M4 6h16M4 12h16M4 18h16',logout:'M10 17l5-5-5-5 M15 12H3 M15 3h6v18h-6',close:'M6 6l12 12M18 6 6 18'} as const;
function Glyph({name}:{name:keyof typeof paths}){return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]}/></svg>}
const catalogLinks=[['products','المنتجات'],['categories','التصنيفات'],['variants','المتغيرات'],['prices','أسعار البيع'],['regions','مناطق التسعير'],['currencies','العملات'],['rates','أسعار الصرف'],['delivery','رسوم التوصيل']];
const inventoryLinks=[['balances','أرصدة المخزون'],['suppliers','الموردون'],['receipts','المشتريات'],['lots','الدفعات والجرد'],['movements','حركات المخزون']];
/** shadcn dashboard-01 / SidebarInset layout adapted to existing RTL theme and authorization. */
export function AdminShell({title,roleLabel,owner,catalog=false,inventory=false,orders=false,active,activeSection,children}:Props){
 const [collapsed,setCollapsed]=useState(false),drawer=useRef<HTMLDialogElement>(null);
 const [mobileOpen,setMobileOpen]=useState(false);
 useEffect(()=>{const d=drawer.current;if(!d)return;if(mobileOpen&&!d.open)d.showModal();else if(!mobileOpen&&d.open)d.close();},[mobileOpen]);
 const link=(area:Area,href:string,label:string)=><Link key={area} href={href} onClick={()=>setMobileOpen(false)} aria-current={active===area?'page':undefined} className="admin-nav-link" title={label}><Glyph name={area}/><span>{label}</span></Link>;
 const group=(area:'catalog'|'inventory',label:string,href:string,items:string[][])=> <div className="admin-nav-group">{link(area,href,label)}{active===area&&<div className="admin-subnav">{items.map(([key,name])=><Link key={key} href={href+'?'+(area==='catalog'?'section':'tab')+'='+key} onClick={()=>setMobileOpen(false)} aria-current={activeSection===key?'page':undefined}>{name}</Link>)}</div>}</div>;
 const navigation=<><Link href="/" className="admin-brand" aria-label="أوفر باك — نظرة عامة" onClick={()=>setMobileOpen(false)}><Brand compact/></Link><nav aria-label="التنقل الإداري" className="admin-nav"><p className="admin-nav-label">مساحة العمل</p>{link('home','/','نظرة عامة')}{(catalog||owner)&&group('catalog','الكتالوج والتسعير','/catalog',catalogLinks)}{(inventory||owner)&&group('inventory','المخزون والمشتريات','/inventory',inventoryLinks)}{(orders||owner)&&link('orders','/orders','الطلبات')}{(catalog||owner)&&link('content','/content','المحتوى التسويقي')}{owner&&<><p className="admin-nav-label">الإعدادات</p>{link('staff','/staff','إدارة الموظفين')}</>}</nav><div className="admin-sidebar-footer"><div className="admin-user"><span className="admin-avatar" aria-hidden="true">{roleLabel.slice(0,1)}</span><span><strong>{roleLabel}</strong><small>إدارة أوفر باك</small></span></div><form action={logout}><Button variant="ghost" type="submit" className="justify-start w-full" title="تسجيل الخروج"><Glyph name="logout"/><span>تسجيل الخروج</span></Button></form></div></>;
 return <div dir="rtl" className={'admin-shell'+(collapsed?' admin-collapsed':'')}>
 <aside className="admin-sidebar">{navigation}</aside>
 <dialog ref={drawer} className="admin-drawer" aria-label="قائمة الإدارة" onCancel={e=>{e.preventDefault();setMobileOpen(false)}} onClick={e=>{if(e.target===e.currentTarget)setMobileOpen(false)}}><div className="admin-drawer-inner"><Button variant="ghost" type="button" aria-label="إغلاق القائمة" className="self-end" onClick={()=>setMobileOpen(false)}><Glyph name="close"/></Button>{navigation}</div></dialog>
 <div className="admin-workspace"><header className="admin-header"><div className="flex min-w-0 items-center gap-3"><Button className="admin-desktop-toggle !px-2" variant="ghost" type="button" aria-label={collapsed?'توسيع القائمة':'طي القائمة'} aria-expanded={!collapsed} onClick={()=>setCollapsed(v=>!v)}><Glyph name="menu"/></Button><Button className="admin-mobile-toggle !px-2" variant="ghost" type="button" aria-label="فتح القائمة" aria-expanded={mobileOpen} onClick={()=>setMobileOpen(true)}><Glyph name="menu"/></Button><div className="min-w-0"><small>مساحة العمل / {title}</small><h1>{title}</h1></div></div><ThemeSwitch compact/></header><main className="admin-content">{children}</main></div>
 </div>;
}