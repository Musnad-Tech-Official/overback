'use client'
import { Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function Print({label}:{label:string}) {
  return <Button type="button" className="print:hidden" size="sm" variant="outline" onClick={() => window.print()}><Printer />{label}</Button>
}
