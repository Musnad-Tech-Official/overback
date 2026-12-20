import Link from 'next/link'
import { toQR } from 'toqr'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Notice } from '@/components/ui/notice'
import { Print } from '@/console/shell/print'
import { itemData } from '@/console/stock/data'
import { StockEditor } from '@/console/stock/editor'
import type { PageProps } from '@/console/params'

function Label({sku}:{sku:string}) {
  const bits = toQR(sku)
  const width = Math.sqrt(bits.length)
  const squares = Array.from(bits,(on,i) => on ? 'M'+(4+i%width)+' '+(4+Math.floor(i/width))+'h1v1h-1z' : '').join('')
  return <svg role="img" aria-label={'رمز '+sku} viewBox={'0 0 '+(width+8)+' '+(width+8)} width="132" shapeRendering="crispEdges">
    <rect width="100%" height="100%" fill="white"/><path d={squares} fill="black"/>
  </svg>
}
export default async function Item({params,searchParams}: PageProps & { params:Promise<{id:string}> }) {
  const {id} = await params
  const data = await itemData(id)
  return <>
    <div className="mx-auto grid w-full max-w-4xl gap-3 print:hidden">
      {(await searchParams).status==='saved' && <Notice>تم حفظ الصنف في المخزون.</Notice>}
      <div className="flex flex-wrap justify-between gap-2">
        <Button asChild size="sm"><Link href={'/admin/products/'+id}>{data.product?.active?'إدارة العرض':'إضافة الصور والنشر'}</Link></Button>
        <Print label="طباعة الملصقات" />
      </div>
    </div>
    <div className="print:hidden"><StockEditor key={data.token} data={data} /></div>
    <Card className="mx-auto w-full max-w-4xl print:border-0">
      <h2 className="print:hidden">ملصقات الخيارات</h2>
      <div className="flex flex-wrap gap-3">{data.variants.map(v =>
        <div className="grid w-44 break-inside-avoid justify-items-center bg-white p-2 text-center text-black" key={v.id}>
          <b>{data.product?.name_ar}</b><span>{v.name_ar}</span><Label sku={v.sku}/><small className="break-all" dir="ltr">{v.sku}</small>
        </div>)}</div>
    </Card>
  </>
}
