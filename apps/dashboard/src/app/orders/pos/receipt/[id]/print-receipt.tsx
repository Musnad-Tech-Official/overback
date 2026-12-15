'use client';
import {Button} from '../../../../../components/ui/button';
export function PrintReceipt(){return <Button type="button" onClick={()=>window.print()}>طباعة الإيصال</Button>}
