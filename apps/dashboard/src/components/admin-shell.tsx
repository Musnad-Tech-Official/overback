import {Brand} from './brand';
import type {ReactNode} from 'react';
import Link from 'next/link';
import {ThemeSwitch} from './theme-switch';
import {Button} from './ui/button';
import {logout} from '../app/actions';
type Props={title:string;roleLabel:string;owner:boolean;catalog?:boolean;active:'home'|'staff'|'catalog';children:ReactNode};
export function AdminShell({title,roleLabel,owner,catalog=false,active,children}:Props){
 const nav=[{href:'/',label:'نظرة عامة',id:'home'},...(catalog||owner?[{href:'/catalog',label:'الكتالوج والتسعير',id:'catalog'}]:[]),...(owner?[{href:'/staff',label:'إدارة الموظفين',id:'staff'}]:[])];
 return <div className="admin-shell" dir="rtl">
 <aside className="admin-sidebar">
 <Link href="/" className="admin-brand"><Brand/></Link>
 <nav aria-label="التنقل الإداري" className="admin-nav">{nav.map(item=><Link key={item.id} href={item.href} aria-current={active===item.id?'page':undefined}>{item.label}</Link>)}</nav>
 <div className="admin-sidebar-footer"><span>{roleLabel}</span><form action={logout}><Button type="submit" variant="outline" className="w-full">تسجيل الخروج</Button></form></div>
 </aside>
 <div className="admin-workspace">
 <header className="admin-header"><div><small>مساحة العمل</small><h1>{title}</h1></div><ThemeSwitch/></header>
 <main className="admin-content">{children}</main>
 </div>
 </div>;
}
