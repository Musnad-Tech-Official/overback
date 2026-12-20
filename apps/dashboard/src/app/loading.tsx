import { Brand } from '@/console/shell/brand'
import { Spinner } from '@/components/ui/spinner'

export default function Loading() {
  return <div className="grid min-h-dvh place-items-center" data-workspace="loading">
    <div role="status" className="grid justify-items-center gap-4"><Brand /><Spinner /><span className="sr-only">جارٍ التحميل</span></div>
  </div>
}
