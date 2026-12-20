import {Skeleton} from '@/components/ui/skeleton'
export default function Loading(){
 return <div role="status" aria-label="تحميل المخزون" className="mx-auto grid max-w-4xl gap-4 px-4 py-8">
  <Skeleton className="h-10 w-36"/>
  {[0,1,2,3].map(i=><Skeleton key={i} className="h-12 w-full"/>)}
 </div>
}
