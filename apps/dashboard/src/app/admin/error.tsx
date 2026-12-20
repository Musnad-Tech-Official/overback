'use client'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'

export default function PageError({ reset }: { reset: () => void }) {
  return <Card role="alert" className="items-center py-10">
    <h2>تعذر تحميل البيانات</h2>
    <Button variant="outline" onClick={reset}>إعادة المحاولة</Button>
  </Card>
}
