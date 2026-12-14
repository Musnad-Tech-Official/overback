'use client';
import {Printer} from 'lucide-react';
import {Button} from '../../../../../components/ui/button';
export function PrintReceipt(){return <Button type="button" size="sm" onClick={()=>window.print()}><Printer aria-hidden="true"/>طباعة الإيصال</Button>}
