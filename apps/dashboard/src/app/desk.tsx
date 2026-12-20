import Link from 'next/link'
import {Boxes, House, LogOut, Package, ShoppingBag, Store} from 'lucide-react'
import {Button} from '@/components/ui/button'
import {logout} from './actions'
import styles from './desk.module.css'

const entries = [
 ['home','الرئيسية','/',House],
 ['orders','الطلبات','/?view=orders',ShoppingBag],
 ['stock','المخزون','/manage',Boxes],
 ['products','المنتجات','/manage?view=store',Package],
] as const

export function Brand(){
 return <span className={styles.brand}><i><Store size={23}/></i>أوفر باك</span>
}
export function Desk({active,children}:{active:typeof entries[number][0],children:React.ReactNode}){
 return <div className={styles.desk} data-workspace="store">
  <aside className={styles.rail}>
   <Link href="/" className={styles.desktop}><Brand/></Link>
   <nav aria-label="أقسام المتجر">{entries.map(([id,label,href,Icon])=>
    <Link key={id} href={href} aria-current={active===id?'page':undefined}><Icon size={20}/>{label}</Link>)}</nav>
   <form action={logout}><Button type="submit" variant="ghost" aria-label="تسجيل الخروج"><LogOut/><span>تسجيل الخروج</span></Button></form>
  </aside>
  <main className={styles.content}>{children}</main>
 </div>
}
export function Header({title,children}:{title:string,children?:React.ReactNode}){
 return <header className={styles.header}><div><small>أوفر باك</small><h1>{title}</h1></div>{children}</header>
}
