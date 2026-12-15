'use client';
import { Ellipsis, Pencil, Settings2 } from "lucide-react";
import Link from "next/link";
import { Button } from "./ui/button";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuItem } from "./ui/dropdown-menu";
export function RecordActions({label,editHref,variantsHref,lifecycleLinks,archived=false}:{label:string;editHref:string;variantsHref:string;lifecycleLinks?:{label:string;href:string}[];archived?:boolean}){
 return <DropdownMenu dir="rtl"><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" type="button" aria-label={'إجراءات '+label}><Ellipsis aria-hidden="true"/></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="min-w-40">{!archived&&<><DropdownMenuItem asChild><Link href={editHref}><Pencil/>تعديل المنتج</Link></DropdownMenuItem><DropdownMenuItem asChild><Link href={variantsHref}><Settings2/>خيارات المنتج</Link></DropdownMenuItem></>}{lifecycleLinks?.map(a=><DropdownMenuItem key={a.href} asChild><Link href={a.href}>{a.label}</Link></DropdownMenuItem>)}</DropdownMenuContent></DropdownMenu>;
}
