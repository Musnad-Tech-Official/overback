'use client';
import {Minus,Plus,Package,ShoppingBasket,Trash2} from 'lucide-react';
import {Button} from './ui/button';
import {Card} from './ui/card';
import {Badge} from './ui/badge';
import {EmptyState} from './ui/empty-state';
import {ledgerMicros,ledgerDisplay} from '@overback/validation';

export type SaleProduct={variant_id:string;product_name:string;variant_name:string;display_price:string;in_stock:boolean};
export type SaleLine=SaleProduct&{quantity:number};
const money=(amount:bigint,currency:string)=>ledgerDisplay(amount)+' '+currency;

export function SaleSearchResults<T extends SaleProduct>({rows,lines,currency,disabled,onAdd,addLabel='إضافة'}:{
 rows:T[];lines:SaleLine[];currency:string;disabled:boolean;onAdd:(row:T)=>void;addLabel?:string;
}){
 if(!rows.length)return null;
 return <div data-slot="sale-search-results" className="grid gap-2 sm:grid-cols-2">{rows.map(row=>{const quantity=lines.find(line=>line.variant_id===row.variant_id)?.quantity??0;return <Card key={row.variant_id} className="gap-2 p-3">
  <div className="flex min-w-0 items-start gap-2"><span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground"><Package aria-hidden="true" className="size-5"/></span><div className="min-w-0"><strong className="block break-words text-sm">{row.product_name}</strong><small className="block text-muted-foreground">{row.variant_name}</small>{quantity>0&&<Badge variant="secondary" className="mt-1">{quantity} في السلة</Badge>}</div></div>
  <div className="flex flex-wrap items-center justify-between gap-2"><bdi className="font-medium">{money(ledgerMicros(row.display_price),currency)}</bdi><Button type="button" size="sm" variant="outline" disabled={disabled||!row.in_stock||quantity>=99||(!quantity&&lines.length>=30)} onClick={()=>onAdd(row)}>{row.in_stock?<><Plus aria-hidden="true"/>{addLabel}</>:'غير متاح'}</Button></div>
 </Card>})}</div>;
}
export function SaleBasket({lines,currency,disabled,onAdjust}:{lines:SaleLine[];currency:string;disabled:boolean;onAdjust:(id:string,delta:number)=>void}){
 if(!lines.length)return <EmptyState title="السلة فارغة" description="أضف المنتجات من البحث أو قارئ الباركود."/>;
 const subtotal=lines.reduce((sum,line)=>sum+ledgerMicros(line.display_price)*BigInt(line.quantity),BigInt(0));
 return <div data-slot="sale-basket" className="grid gap-3">
 <div className="grid divide-y divide-border">{lines.map(line=><div key={line.variant_id} className="grid gap-2 py-3 first:pt-0">
 <div className="flex min-w-0 items-start gap-2"><span className="flex size-10 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground"><Package aria-hidden="true" className="size-5"/></span><div className="min-w-0 flex-1"><strong className="block break-words text-sm">{line.product_name}</strong><small className="block text-muted-foreground">{line.variant_name}</small><bdi className="text-xs">{money(ledgerMicros(line.display_price),currency)}</bdi></div></div>
 <div className="flex flex-wrap items-center gap-2"><Button type="button" size="icon" variant="outline" disabled={disabled} aria-label={'إنقاص كمية '+line.product_name+' '+line.variant_name} onClick={()=>onAdjust(line.variant_id,-1)}><Minus aria-hidden="true"/></Button><bdi className="min-w-5 text-center font-medium">{line.quantity}</bdi><Button type="button" size="icon" variant="outline" disabled={disabled||line.quantity===99} aria-label={'زيادة كمية '+line.product_name+' '+line.variant_name} onClick={()=>onAdjust(line.variant_id,1)}><Plus aria-hidden="true"/></Button><Button type="button" size="icon" variant="ghost" className="text-destructive" disabled={disabled} aria-label={'إزالة '+line.product_name+' '+line.variant_name+' من السلة'} onClick={()=>onAdjust(line.variant_id,-line.quantity)}><Trash2 aria-hidden="true"/></Button><bdi className="ms-auto font-semibold">{money(ledgerMicros(line.display_price)*BigInt(line.quantity),currency)}</bdi></div>
 </div>)}</div>
 <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3"><div className="grid gap-1"><span className="flex items-center gap-2 text-sm text-muted-foreground"><ShoppingBasket aria-hidden="true" className="size-4"/>مجموع المنتجات قبل التحقق</span><small className="text-muted-foreground">{lines.length} أصناف · {lines.reduce((sum,line)=>sum+line.quantity,0)} قطع</small></div><bdi className="font-bold">{money(subtotal,currency)}</bdi></div>
 </div>;
}
