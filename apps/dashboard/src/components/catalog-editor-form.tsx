'use client';
import {useEffect,useRef,useState,type ReactNode,type FormEvent} from 'react';
import {Check,ChevronLeft,ChevronRight} from 'lucide-react';
import {Button} from './ui/button';
import {SubmitButton} from './ui/submit-button';
import {Notice} from './ui/notice';
import {Card,CardHeader,CardTitle,CardDescription,CardContent} from './ui/card';
import {RecordActionStatus} from './record-action-status';
import Link from 'next/link';
const labels=['البيانات','الخيارات','الأسعار','المراجعة'];
export function CatalogEditorForm({action,wizard,editingProduct=false,optionsHref,pricesHref,closeHref,submitLabel,children,onCancel,onSettled,onPending}:{onCancel?:()=>void;onSettled?:()=>void;onPending?:(pending:boolean)=>void;editingProduct?:boolean;optionsHref?:string;pricesHref?:string;action:(form:FormData)=>void|Promise<void>;wizard:boolean;closeHref:string;submitLabel:string;children:ReactNode}){
 const form=useRef<HTMLFormElement>(null),[step,setStep]=useState(0),[advancedStarted,setAdvancedStarted]=useState(false),[editorTab,setEditorTab]=useState<'details'|'media'>('details'),[dirty,setDirty]=useState(false),[error,setError]=useState(''),[review,setReview]=useState<{name:string;mode:string;options:number;prices:number}|null>(null);
 useEffect(()=>{if(!dirty)return;const listener=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=''};window.addEventListener('beforeunload',listener);return()=>window.removeEventListener('beforeunload',listener)},[dirty]);
 const validate=(stage:number)=>{
  if(!form.current)return false;
  const root=form.current;if(root.querySelector('[data-media-busy=true]')){setError('انتظر اكتمال رفع الصور قبل المتابعة.');return false}const fd=new FormData(root),selector=stage===0?'.ob-product-basics':stage===1?'.ob-product-options':stage===2?'[data-price-stage]':'.ob-form-fields';
  const missing=[...root.querySelectorAll<HTMLElement>(selector+' [data-required-field="true"]')].find(el=>el.getClientRects().length>0);
  if(missing){missing.focus();setError('أكمل الحقول المطلوبة أولاً.');return false}
  const invalid=[...root.querySelectorAll<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>(selector+' input, '+selector+' select, '+selector+' textarea')].find(el=>el.willValidate&&el.getClientRects().length>0&&!el.checkValidity());
  if(invalid){setError('تحقق من قيمة الحقل المطلوب قبل المتابعة.');invalid.reportValidity();return false}
  if(stage===1&&root.querySelector('.ob-product-options [data-option-stage] [role=alert],.ob-product-options [data-option-stage][role=alert]')){setError('راجع خصائص الخيارات قبل المتابعة.');return false}
  if(stage===2&&root.querySelector('[data-price-stage] [role=alert]')){setError('راجع عدد الأسعار قبل المتابعة.');return false}
  if(stage===1&&((fd.get('mode')==='multiple'&&!fd.getAll('option').length)||(fd.get('mode')==='custom'&&!fd.getAll('custom_option').length))){setError('حدد خياراً واحداً على الأقل.');return false}
  setError('');return true
 };
 const quickSimple=wizard&&step===0&&!advancedStarted;
 const move=(next:number)=>{if(next>step&&!validate(step))return;if(next>0)setAdvancedStarted(true);if(next<step)setError('');if(form.current&&new FormData(form.current).get('mode')==='later'&&next===2)next=step===3?1:3;
 if(next===3&&form.current){const d=new FormData(form.current);setReview({name:String(d.get('name_ar')??''),mode:String(d.get('mode')??'later'),options:d.get('mode')==='simple'?1:d.getAll('option').length+d.getAll('custom_option').length,prices:[...d.entries()].filter(([k,v])=>k.startsWith('initial_cell_')&&String(v).trim()).length+[...d.entries()].filter(([k,v])=>k.startsWith('initial_price_')&&!['initial_price_region','initial_price_cell'].includes(k)&&String(v).trim()).length*(d.get('mode')==='simple'?1:d.getAll('option').length+d.getAll('custom_option').length)})}setStep(next);
 requestAnimationFrame(()=>form.current?.querySelector<HTMLElement>('[aria-current=step]')?.scrollIntoView({block:'nearest'}))};
 const submit=(e:FormEvent<HTMLFormElement>)=>{if(e.currentTarget.querySelector('[data-media-busy=true]')){e.preventDefault();setError('انتظر اكتمال رفع الصور.');return}if(wizard&&step!==3){
  const submitter=(e.nativeEvent as SubmitEvent).submitter;
  if(!quickSimple||submitter?.getAttribute('name')!=='wizard_intent'||submitter.getAttribute('value')!=='save-simple'){e.preventDefault();move(step+1);return}
  if(!validate(0)||!validate(2)){e.preventDefault();return}
  const current=new FormData(e.currentTarget);
  if(current.get('mode')!=='simple'||current.has('option')||current.has('custom_option')){e.preventDefault();setError('راجع الخيارات قبل حفظ المسودة.');return}
 }if(editingProduct){const invalid=[...e.currentTarget.querySelectorAll<HTMLInputElement|HTMLTextAreaElement>('input,textarea')].find(el=>el.willValidate&&!el.checkValidity());if(invalid){e.preventDefault();setEditorTab(invalid.closest('.ob-product-media')?'media':'details');setError('راجع الحقول المطلوبة قبل الحفظ.');requestAnimationFrame(()=>invalid.reportValidity());return}}const missing=e.currentTarget.querySelector<HTMLElement>('[data-required-field="true"]');if(missing){e.preventDefault();if(wizard)setStep(0);if(editingProduct)setEditorTab('details');setError('أكمل الحقول المطلوبة قبل الحفظ.');requestAnimationFrame(()=>missing.focus());return}setDirty(false)};
 return <form ref={form} action={action} className={'ob-record-form'+(wizard?' ob-wizard':'')+(editingProduct?' ob-edit-tabs':'')} data-editor-tab={editorTab} data-step={step} data-quick={quickSimple?'true':'false'} data-dirty={dirty?'true':'false'} onChange={()=>setDirty(true)} onInput={()=>setDirty(true)} onClickCapture={e=>{if(e.target instanceof Element&&e.target.closest('button[aria-pressed],button[role=combobox],button[role=switch],.ob-media-field button,.ob-product-basics button'))setDirty(true)}} onKeyDown={e=>{if(quickSimple&&e.key==='Enter'&&!e.nativeEvent.isComposing&&e.target instanceof HTMLInputElement&&!['button','submit','checkbox','radio','file'].includes(e.target.type)){e.preventDefault();move(1)}}} onSubmit={submit} noValidate={wizard||editingProduct}>
 {wizard&&<nav className="ob-wizard-nav" aria-label="خطوات إضافة المنتج">
   {labels.map((label,i)=><Button key={label} type="button" variant={i===step?'secondary':'ghost'} disabled={i>step} onClick={()=>move(i)} aria-current={i===step?'step':undefined}><span className="ob-step-number">{i<step?<Check size={14}/>:i+1}</span><span>{label}</span></Button>)}
 </nav>}
 {editingProduct&&<nav aria-label="أقسام تعديل المنتج" className="ob-editor-tabs">{(['details','media'] as const).map(tab=><Button key={tab} type="button" variant="ghost" aria-current={editorTab===tab?'page':undefined} onClick={()=>setEditorTab(tab)}>{tab==='details'?'البيانات':'الصور'}</Button>)}{[{href:optionsHref,label:'الخيارات'},{href:pricesHref,label:'الأسعار'}].map(t=>t.href&&<Button key={t.label} asChild variant="ghost"><Link href={t.href} onClick={e=>{if(dirty&&!window.confirm('توجد تغييرات غير محفوظة. هل تريد الخروج؟'))e.preventDefault()}}>{t.label}</Link></Button>)}</nav>}
 {children}
 {onSettled&&<RecordActionStatus onPending={onPending} onSettled={onSettled}/>}
 {wizard&&step===2&&!form.current?.querySelector('[data-price-stage]')&&<p className="p-3 text-sm text-muted-foreground">يمكن تجهيز الأسعار بعد حفظ المسودة. لا يُنشر المنتج قبل اكتمال متطلباته.</p>}
 {wizard&&step===3&&<Card className="ob-wizard-review grid gap-3"><CardHeader><CardTitle className="text-base">مراجعة المنتج</CardTitle><CardDescription>لن يظهر المنتج للعملاء قبل النشر.</CardDescription></CardHeader><CardContent><dl className="grid gap-2 text-sm"><div className="flex justify-between gap-2"><dt className="shrink-0">اسم المنتج</dt><dd className="break-words min-w-0">{review?.name||'—'}</dd></div><div className="flex justify-between"><dt>نوع المنتج</dt><dd>{review?.mode==='simple'?'بسيط':review?.mode==='later'?'تجهيز لاحقاً':'متعدد الخيارات'}</dd></div><div className="flex justify-between"><dt>الخيارات المحددة</dt><dd>{review?.options??0}</dd></div><div className="flex justify-between"><dt>خانات التسعير المدخلة</dt><dd>{review?.prices??0}</dd></div></dl></CardContent><Notice>سيُحفظ المنتج كمسودة، ثم يمكنك مراجعة جاهزيته ونشره من صفحة إدارة المنتج.</Notice></Card>}
 {quickSimple&&<p className="px-3 py-2 text-sm text-muted-foreground">لمنتج بخيار واحد، احفظ المسودة مباشرة. للألوان أو المقاسات اختر «التالي».</p>}
 {error&&<p className="px-3 py-2 text-sm text-destructive" role="alert">{error}</p>}
 <div className="ob-form-footer">{wizard&&step>0?<Button type="button" variant="outline" onClick={()=>move(step-1)}><ChevronRight/>السابق</Button> :onCancel?<Button type="button" variant="outline" onClick={()=>{if(!dirty||window.confirm('توجد تغييرات غير محفوظة. هل تريد الخروج؟'))onCancel()}}>إلغاء</Button>:<Button asChild variant="outline"><Link href={closeHref} onClick={e=>{if(dirty&&!window.confirm('توجد تغييرات غير محفوظة. هل تريد الخروج؟'))e.preventDefault()}}>إلغاء</Link></Button>}{wizard&&step<3?<div className="flex flex-wrap justify-end gap-2">{quickSimple&&<SubmitButton name="wizard_intent" value="save-simple">حفظ مسودة بسيطة</SubmitButton>}<Button type="button" variant={quickSimple?'outline':'default'} onClick={()=>move(step+1)}>التالي<ChevronLeft/></Button></div>:<SubmitButton>{submitLabel}</SubmitButton>}</div>
 </form>
}
