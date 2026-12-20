import { redirect } from 'next/navigation'
import { validId } from '@/lib/catalog-admin'
import { read, type PageProps } from '@/console/params'

// Compatibility only. Never render the previous combined editor.
export default async function Bookmark({ searchParams }: PageProps) {
  const p = await searchParams
  const id = read(p, 'edit')
  const listing = p.listing === '1' || p.view === 'store' || p.pick === '1'
  const path = listing ? '/admin/products' : '/admin/inventory'
  if (validId(id)) redirect(path + '/' + id)
  if (p.new === '1') redirect('/admin/inventory/new')
  const q = new URLSearchParams()
  if (p.pick === '1') q.set('pick', '1')
  if (read(p, 'q')) q.set('q', read(p, 'q').slice(0, 100))
  redirect(path + (q.size ? '?' + q : ''))
}
