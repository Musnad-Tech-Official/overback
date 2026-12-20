import { itemData } from '@/console/stock/data'
import { StockEditor } from '@/console/stock/editor'

export default async function NewItem() {
  return <StockEditor data={await itemData()} />
}
