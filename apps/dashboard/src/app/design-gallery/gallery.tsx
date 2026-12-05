'use client';
import {useState} from 'react';
import {DashboardPreview} from './dashboard-preview';
import {Brand} from '../../components/brand';
import {ThemeSwitch} from '../../components/theme-switch';
import {Button} from '../../components/ui/button';
import {Input} from '../../components/ui/input';
import {PasswordInput} from '../../components/ui/password-input';
import {Select} from '../../components/ui/select';
import {Card} from '../../components/ui/card';
import {Badge} from '../../components/ui/badge';
import {Notice} from '../../components/ui/notice';
import {Table} from '../../components/ui/table';
import {Skeleton} from '../../components/ui/skeleton';
import {EmptyState} from '../../components/ui/empty-state';
import {ConfirmDialog,Dialog} from '../../components/ui/dialog';
import {useToast} from '../../components/ui/toast';
export function Gallery(){
 const [preview,setPreview]=useState(false);
 const [open,setOpen]=useState(false),[confirm,setConfirm]=useState(false);const toast=useToast();
 if(preview)return <DashboardPreview onExit={()=>setPreview(false)}/>;
 return <div className="mx-auto grid max-w-6xl gap-4 p-4 sm:p-8"><header className="flex flex-wrap items-center justify-between gap-4"><Brand/><ThemeSwitch/></header><h1 className="text-3xl font-bold">معرض المكونات</h1><Notice>معاينة بصرية مستقلة؛ لا تعرض بيانات المتجر أو العملاء ولا تنفذ عمليات حقيقية.</Notice><Button type="button" onClick={()=>setPreview(true)}>معاينة تصميم لوحة الإدارة V2</Button><div className="grid gap-4 md:grid-cols-2">
 <Card className="grid gap-4"><h2 className="text-xl font-bold">الأزرار والحقول</h2><div className="flex flex-wrap gap-2"><Button type="button" onClick={()=>toast({message:'تمت معاينة الإشعار',tone:'success'})}>أساسي</Button><Button type="button" variant="accent" onClick={()=>setOpen(true)}>مميز</Button><Button type="button" variant="outline" onClick={()=>setConfirm(true)}>ثانوي</Button><Button type="button" variant="danger" onClick={()=>toast({message:'معاينة خطأ',tone:'danger'})}>خطر</Button></div><label>البريد الإلكتروني<Input type="email" placeholder="example@example.com" dir="ltr"/></label><label>كلمة المرور التجريبية<PasswordInput dir="ltr"/></label><label>حالة تجريبية<Select defaultValue="active"><option value="active">نشط</option><option value="inactive">معطّل</option></Select></label></Card>
 <Card className="grid gap-4"><h2 className="text-xl font-bold">الحالات</h2><div className="flex flex-wrap gap-2">{(['success','warning','danger','info','neutral'] as const).map((tone,i)=><Badge key={tone} tone={tone}>{['ناجح','تنبيه','خطأ','معلومة','محايد'][i]}</Badge>)}</div><Skeleton/><Skeleton className="w-2/3"/><EmptyState title="لا توجد عناصر" description="حالة عدم وجود بيانات"/></Card>
 <Card className="grid gap-4 md:col-span-2"><h2 className="text-xl font-bold">الجداول</h2><Table label="جدول معاينة"><thead><tr><th>الحقل</th><th>الحالة</th></tr></thead><tbody><tr><td>صف تجريبي</td><td><Badge tone="success">جاهز</Badge></td></tr></tbody></Table></Card>
 </div><Dialog open={open} title="نافذة تجريبية" onClose={()=>setOpen(false)}><p>محتوى تجريبي فقط.</p><Button type="button" onClick={()=>setOpen(false)}>إغلاق</Button></Dialog><ConfirmDialog open={confirm} title="تأكيد تجريبي" description="لا يتم تعديل أي بيانات." onClose={()=>setConfirm(false)} onConfirm={()=>{setConfirm(false);toast({message:'تم التأكيد',tone:'success'});}}/></div>;
}
