import { Skeleton } from '@/components/ui/skeleton'

export default function Loading() {
  return <div className="grid gap-4" role="status" aria-label="جارٍ تحميل الصفحة">
    <Skeleton className="h-10 w-44" />
    <Skeleton className="h-52 w-full" />
  </div>
}
