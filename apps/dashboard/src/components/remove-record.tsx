'use client';
import {useEffect,useState} from 'react';
import {useSearchParams} from 'next/navigation';
import {RecordActionStatus} from './record-action-status';
import {Button} from './ui/button';
import {Dialog} from './ui/dialog';
import {Checkbox} from './ui/checkbox';
import {SubmitButton} from './ui/submit-button';
import {Trash2,Archive,UserRoundX,Eye,EyeOff} from 'lucide-react';
export function RemoveRecord({label,title,record,description,blocked,action,fields,confirmLabel='تأكيد الحذف',confirmationLabel='أؤكد الحذف.',kind='delete'}:{kind?:'delete'|'archive'|'disable'|'enable'|'staff';confirmationLabel?:string;label:string;title?:string;record:string;description:string;blocked?:string;action:(data:FormData)=>void|Promise<void>;fields:Record<string,string>;confirmLabel?:string}){
 const Icon=kind==='archive'?Archive:kind==='staff'?UserRoundX:kind==='enable'?Eye:kind==='disable'?EyeOff:Trash2;
 const [open,setOpen]=useState(false),[saving,setSaving]=useState(false),query=useSearchParams().toString();useEffect(()=>setOpen(false),[query]);
 return <><Button type="button" size="sm" variant="ghost" className={kind==='enable'?undefined:'text-destructive'} onClick={()=>setOpen(true)}><Icon size={16}/>{label}</Button><Dialog open={open} title={title??label} dismissible={!saving} onClose={()=>{if(!saving)setOpen(false)}}><div className="grid gap-3"><strong>{record}</strong><p className="text-sm text-muted-foreground">{description}</p>{blocked?<><p role="alert" className="text-sm text-destructive">{blocked}</p><Button variant="outline" type="button" onClick={()=>setOpen(false)}>رجوع</Button></>:<form action={action} className="grid gap-3"><RecordActionStatus onPending={setSaving} onSettled={()=>setOpen(false)}/>{Object.entries(fields).map(([k,v])=><input key={k} type="hidden" name={k} value={v}/>)}<label className="operation-check"><Checkbox name="confirmed" value="yes" required/>{confirmationLabel}</label><div className="flex justify-end gap-2"><Button type="button" variant="outline" disabled={saving} onClick={()=>setOpen(false)}>إلغاء</Button><SubmitButton variant={kind==='enable'?'default':'danger'}>{confirmLabel}</SubmitButton></div></form>}</div></Dialog></>;
}
