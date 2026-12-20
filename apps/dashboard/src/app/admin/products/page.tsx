import type { PageProps } from '@/console/params'
import { StockList } from '@/console/stock/list'

export default async function Page({ searchParams }: PageProps) {
  return <StockList query={await searchParams} store />
}
