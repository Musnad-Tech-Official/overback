import Link from 'next/link'
import { Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'

type Filters = Record<string,string>
export function SearchBar({path,filters,q,label,children}:{
  path:string; filters:Filters; q:string; label:string; children?:React.ReactNode
}) {
  return <form action={path} className="!flex flex-wrap items-center !gap-2">
    {Object.entries(filters).map(([name,v]) => <input key={name} type="hidden" name={name} value={v} />)}
    <Input key={q} name="q" defaultValue={q} placeholder={label} aria-label={label} maxLength={80} className="min-w-32 flex-1" />
    {children}
    <Button variant="outline" aria-label="بحث" type="submit"><Search /></Button>
    {q && <Button asChild size="sm" variant="ghost"><Link href={path+'?'+new URLSearchParams(filters)}>مسح البحث</Link></Button>}
  </form>
}
export function Pager({page,more,path,filters}:{page:number;more:boolean;path:string;filters:Filters}) {
  if (!more && page === 1) return null
  const url = (n:number) => path+'?'+new URLSearchParams({...filters,page:String(n)})
  return <nav aria-label="الصفحات" className="flex items-center justify-center gap-3">
    {page > 1 && <Button size="sm" variant="outline" asChild><Link href={url(page-1)}>السابق</Link></Button>}
    <span>{page}</span>
    {more && <Button size="sm" variant="outline" asChild><Link href={url(page+1)}>التالي</Link></Button>}
  </nav>
}
