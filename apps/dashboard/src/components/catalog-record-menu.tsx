'use client';
import {useEffect,useState} from 'react';
import {useSearchParams} from 'next/navigation';
import {RecordActionStatus} from './record-action-status';
import {QuickCategoryEditor,type CategoryEditorData} from './quick-category-editor';
import {EllipsisVertical,Pencil,Eye,EyeOff,Archive,Trash2,Settings2,Tag,Boxes,Barcode,ArrowUpDown,Copy} from 'lucide-react';
import {Button} from './ui/button';
import Link from './ui/pending-link';
import {DropdownMenu,DropdownMenuTrigger,DropdownMenuContent,DropdownMenuItem,DropdownMenuSeparator} from './ui/dropdown-menu';
import {Dialog} from './ui/dialog';
import {Checkbox} from './ui/checkbox';
import {SubmitButton} from './ui/submit-button';
import {changeCatalogVisibility,manageProductLifecycle,deleteCategory} from '../app/catalog/actions';
import {manageOptionLifecycle} from '../app/catalog/products/[id]/lifecycle-actions';
const icons={edit:Pencil,view:Eye,hide:EyeOff,archive:Archive,delete:Trash2,settings:Settings2,price:Tag,stock:Boxes,label:Barcode,transfer:ArrowUpDown,copy:Copy};
const commands={visibility:changeCatalogVisibility,product:manageProductLifecycle,category:deleteCategory,option:manageOptionLifecycle};
export type CatalogConfirmation={description:string;record:string;command?:keyof typeof commands;fields?:Record<string,string>;submitLabel?:string;blocked?:string};
export type CatalogAction={label:string;href:string;icon:keyof typeof icons;danger?:boolean;confirm?:CatalogConfirmation;categoryEditor?:CategoryEditorData};
export function CatalogRecordMenu({label,actions}:{label:string;actions:CatalogAction[]}){
 const [selected,setSelected]=useState<CatalogAction|null>(null),[saving,setSaving]=useState(false),query=useSearchParams().toString();
 useEffect(()=>setSelected(null),[query]);
 const confirmation=selected?.confirm;
 return <><DropdownMenu dir="rtl"><DropdownMenuTrigger asChild><Button variant="ghost" size="icon" type="button" className="ob-record-menu" aria-label={label}><EllipsisVertical/></Button></DropdownMenuTrigger><DropdownMenuContent align="end" className="min-w-44">{actions.map((a,i)=>{const Icon=icons[a.icon];return <div key={a.label+'|'+a.href}>{a.danger&&i>0&&<DropdownMenuSeparator/>}{a.confirm||a.categoryEditor?<DropdownMenuItem className={a.danger?'text-destructive':undefined} onSelect={()=>setSelected(a)}><Icon/>{a.label}</DropdownMenuItem>:<DropdownMenuItem asChild className={a.danger?'text-destructive':undefined}><Link href={a.href} warm><Icon/>{a.label}</Link></DropdownMenuItem>}</div>})}</DropdownMenuContent></DropdownMenu>
 {selected?.categoryEditor&&<QuickCategoryEditor open data={selected.categoryEditor} onClose={()=>setSelected(null)}/>}
 <Dialog open={!!confirmation} title={selected?.label??'إجراء السجل'} dismissible={!saving} onClose={()=>{if(!saving)setSelected(null)}}>{confirmation&&<div className="grid gap-3"><strong>{confirmation.record}</strong><p className="text-sm text-muted-foreground">{confirmation.description}</p>{confirmation.blocked?<><p role="alert" className="text-sm text-destructive">{confirmation.blocked}</p><Button type="button" variant="outline" onClick={()=>setSelected(null)}>رجوع</Button></>:confirmation.command&&<form action={commands[confirmation.command]} className="grid gap-3"><RecordActionStatus onPending={setSaving} onSettled={()=>setSelected(null)}/>{Object.entries(confirmation.fields??{}).map(([name,value])=><input key={name} type="hidden" name={name} value={value}/>)}<label className="operation-check"><Checkbox name="confirmed" value="yes" required/>أؤكد الإجراء.</label><div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={saving} onClick={()=>setSelected(null)}>إلغاء</Button><SubmitButton variant={selected?.danger?'danger':undefined}>{confirmation.submitLabel??'تأكيد الإجراء'}</SubmitButton></div></form>}</div>}</Dialog></>;
}
