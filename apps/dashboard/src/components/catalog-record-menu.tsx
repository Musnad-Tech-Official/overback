'use client';
import Link from 'next/link';
import {EllipsisVertical,Pencil,Eye,EyeOff,Archive,Trash2,Settings2,Tag,Boxes,Barcode,ArrowUpDown,Copy} from 'lucide-react';
import {Button} from './ui/button';
import {DropdownMenu,DropdownMenuTrigger,DropdownMenuContent,DropdownMenuItem,DropdownMenuSeparator} from './ui/dropdown-menu';
const icons={edit:Pencil,view:Eye,hide:EyeOff,archive:Archive,delete:Trash2,settings:Settings2,price:Tag,stock:Boxes,label:Barcode,transfer:ArrowUpDown,copy:Copy};
export type CatalogAction={label:string;href:string;icon:keyof typeof icons;danger?:boolean};
export function CatalogRecordMenu({label,actions}:{label:string;actions:CatalogAction[]}){return <DropdownMenu dir="rtl"><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" type="button" className="ob-record-menu" aria-label={label}><EllipsisVertical/></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="min-w-44">{actions.map((a,i)=>{const Icon=icons[a.icon];return <div key={a.href}>{a.danger&&i>0&&<DropdownMenuSeparator/>}<DropdownMenuItem asChild className={a.danger?'text-destructive':undefined}><Link href={a.href}><Icon/>{a.label}</Link></DropdownMenuItem></div>})}</DropdownMenuContent></DropdownMenu>}
