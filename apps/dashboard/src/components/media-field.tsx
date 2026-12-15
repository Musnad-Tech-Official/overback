'use client';
import {ImagePlus, X, ChevronDown, EllipsisVertical, Star, ArrowUp, ArrowDown, ZoomIn, Trash2} from 'lucide-react';
import {DropdownMenu,DropdownMenuTrigger,DropdownMenuContent,DropdownMenuItem} from './ui/dropdown-menu';
import {Dialog,DialogContent,DialogTitle} from './ui/dialog-primitives';
import {Textarea} from './ui/textarea';
import {useRef,useState,type ChangeEvent} from 'react';
import {createBrowserClient} from '@supabase/ssr';
import {catalogImageUrlSchema,paymentLogoPathSchema} from '@overback/validation';
import {Input} from './ui/input';
import {Button} from './ui/button';
type Folder='products'|'categories'|'banners'|'payment-logos';
const MAX=1048576;
async function compress(file:File,maxDimension=1280){
 if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size===0||file.size>15*MAX)throw Error('format');
 const source=await createImageBitmap(file);
 try{
  const canvas=document.createElement('canvas'),context=canvas.getContext('2d');if(!context)throw Error('canvas');
  if(source.width*source.height>40000000)throw Error('dimensions');
  for(const dimension of [maxDimension,Math.round(maxDimension*.8),Math.round(maxDimension*.6)]){
   const ratio=Math.min(1,dimension/Math.max(source.width,source.height));canvas.width=Math.max(1,Math.round(source.width*ratio));canvas.height=Math.max(1,Math.round(source.height*ratio));
   context.drawImage(source,0,0,canvas.width,canvas.height);
   for(const quality of [.86,.74,.58,.42]){
    const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/webp',quality));
    if(blob&&blob.size>0&&blob.size<=MAX&&['image/webp','image/png','image/jpeg'].includes(blob.type))return blob;
   }
  }
  throw Error('size');
 }finally{source.close()}
}
export function MediaField({name,label,folder,initial='',multiple=false,required=false,primaryInitial}:{name:string;label:string;folder:Folder;initial?:string;multiple?:boolean;required?:boolean;primaryInitial?:string}){
 const productGallery=primaryInitial!==undefined,limit=productGallery?9:8;
 const [value,setValue]=useState(productGallery?[primaryInitial,initial].join('\n'):initial),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[error,setError]=useState(false);
 const picker=useRef<HTMLInputElement>(null),root=useRef<HTMLDivElement>(null),locked=useRef(false);
 const logo=folder==='payment-logos',visual=folder==='products'||folder==='categories';
 const [advanced,setAdvanced]=useState(false),[preview,setPreview]=useState<string|null>(null);
 const logoPath=logo&&paymentLogoPathSchema.safeParse(value).success?value:null;
 const publicLogo=logoPath&&process.env.NEXT_PUBLIC_SUPABASE_URL?process.env.NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/,'')+'/storage/v1/object/public/catalog-media/'+logoPath:null;
 const images=logo?(publicLogo?[publicLogo]:[]):value.split(/\r?\n/).map(s=>s.trim()).filter(s=>catalogImageUrlSchema.safeParse(s).success);
 const primary=productGallery?(value.split(/\r?\n/)[0]??'').trim():'';
 const occupied=value.split(/\r?\n/).filter(v=>v.trim()).length;
 const full=multiple&&occupied>=limit;
 async function choose(e:ChangeEvent<HTMLInputElement>){const selected=Array.from(e.target.files??[]);e.target.value='';await upload(selected);}
 async function upload(selected:File[]){
  if(!selected.length||locked.current)return;
  if(!multiple&&selected.length!==1){setError(true);setMessage('اختر صورة واحدة فقط.');return;}
  if(multiple&&occupied+selected.length>limit){setError(true);setMessage(productGallery?'الحد الأقصى صورة رئيسية وثماني صور إضافية.':'الحد الأقصى ثماني صور.');return}
  locked.current=true;setBusy(true);setError(false);setMessage('جارٍ تجهيز الصور ورفعها…');
  const form=root.current?.closest('form');const guard=(event:SubmitEvent)=>{event.preventDefault();event.stopImmediatePropagation()};form?.addEventListener('submit',guard,true);
  try{
   const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;if(!url||!key)throw Error('configuration');
   const client=createBrowserClient(url,key),bucket=client.storage.from('catalog-media');
   const uploaded:string[]=[];
   for(const file of selected){
    setMessage('جارٍ رفع الصورة '+(uploaded.length+1)+' من '+selected.length+'…');
    const blob=await compress(file,logo?384:1280),ext=blob.type==='image/webp'?'webp':blob.type==='image/jpeg'?'jpg':'png',path=folder+'/'+crypto.randomUUID()+'.'+ext;
    const {error}=await bucket.upload(path,blob,{contentType:blob.type,cacheControl:'31536000',upsert:false});if(error)throw error;
    uploaded.push(logo?path:bucket.getPublicUrl(path).data.publicUrl);
    setValue(previous=>{const next=uploaded.at(-1)!;if(productGallery){const lines=previous.split(/\r?\n/);if(!lines[0]?.trim())lines[0]=next;else lines.push(next);return lines.join('\n');}return multiple?[...previous.split(/\r?\n/).map(v=>v.trim()).filter(Boolean),next].join('\n'):next;});
   }
   setMessage('تم رفع الصور. احفظ النموذج لربطها بالسجل.');
  }catch{setError(true);setMessage('تعذر رفع إحدى الصور. تحقق من الاتصال والصلاحيات ونوع الملف وحجمه. احتفظنا بالصور التي نجح رفعها.')}
  finally{form?.removeEventListener('submit',guard,true);locked.current=false;setBusy(false)}
 }
 const remove=(index:number)=>{if(busy)return;setValue(previous=>{if(logo)return '';const lines=previous.split(/\r?\n/);const valid=lines.map((line,i)=>({line,i})).filter(({line})=>catalogImageUrlSchema.safeParse(line.trim()).success);const target=valid[index]?.i;if(productGallery&&target===0){lines[0]='';return lines.join('\n');}return lines.filter((_,i)=>i!==target).join('\n');});};
 const makePrimary=(index:number)=>{if(busy)return;setValue(previous=>{const lines=previous.split(/\r?\n/);const position=lines.map((line,i)=>({line,i})).filter(({line})=>catalogImageUrlSchema.safeParse(line.trim()).success)[index]?.i;if(position===undefined||position===0)return previous;const old=lines[0]??'';lines[0]=lines[position]!;if(old.trim())lines[position]=old;else lines.splice(position,1);return lines.join('\n');});};
 const move=(index:number,delta:number)=>{const target=index+delta;if(target<0||target>=images.length||busy)return;setValue(previous=>{const lines=previous.split(/\r?\n/);const positions=lines.map((line,i)=>({line,i})).filter(({line})=>catalogImageUrlSchema.safeParse(line.trim()).success).map(({i})=>i);const from=positions[index],to=positions[target];if(from===undefined||to===undefined)return previous;[lines[from],lines[to]]=[lines[to]!,lines[from]!];return lines.join('\n');});};
 return <div ref={root} data-media-busy={busy?'true':'false'} className="ob-media-field grid gap-2 sm:col-span-2"><label>{label}{productGallery?<><input type="hidden" name="image_url" value={primary}/><input type="hidden" name={name} value={value.split(/\r?\n/).slice(1).join('\n')}/>{advanced&&<><span className="text-xs">السطر الأول للصورة الرئيسية؛ اتركه فارغاً إن لم تحدد صورة رئيسية.</span><Textarea aria-label="روابط صور المنتج" value={value} readOnly={busy} onChange={e=>setValue(e.target.value)} dir="ltr" maxLength={18441} className="min-h-20 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3"/></>}</>:visual&&!advanced?<input name={name} type="hidden" value={value}/>:logo?<input name={name} type="hidden" value={value}/>:multiple?<Textarea name={name} value={value} readOnly={busy} onChange={e=>setValue(e.target.value)} dir="ltr" maxLength={16400} className="min-h-20 rounded-lg border border-[var(--border)] bg-[var(--bg)] p-3"/>:<Input name={name} type="url" value={value} readOnly={busy} onChange={e=>setValue(e.target.value)} dir="ltr" maxLength={2048} required={required}/>}</label>
 {productGallery&&<p className="text-xs text-[var(--muted)]">{images.length} / 9 صور{!primary&&images.length>0?' · حدد الصورة الرئيسية':''}</p>}
 {visual?<div className={'ob-media-grid'+(multiple?' ob-media-multiple':' ob-media-single')} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();void upload(Array.from(e.dataTransfer.files))}}>{images.map((url,i)=>{const isPrimary=productGallery&&i===0&&catalogImageUrlSchema.safeParse(primary).success;return <div key={url+i} className="ob-media-tile"><button type="button" data-slot="media-preview" aria-label={'معاينة الصورة '+(i+1)} onClick={()=>setPreview(url)} className="ob-media-preview"><img src={url} alt="" referrerPolicy="no-referrer" loading="lazy" className="size-full object-contain"/></button>{isPrimary&&<span className="ob-media-primary">الرئيسية</span>}<DropdownMenu dir="rtl"><DropdownMenuTrigger asChild><Button type="button" size="icon-sm" variant="secondary" className="ob-media-menu" disabled={busy} aria-label={'إجراءات الصورة '+(i+1)}><EllipsisVertical size={16}/></Button></DropdownMenuTrigger><DropdownMenuContent align="end"><DropdownMenuItem onSelect={()=>setPreview(url)}><ZoomIn/>معاينة</DropdownMenuItem>{productGallery&&!isPrimary&&<DropdownMenuItem aria-label={'تعيين الصورة '+(i+1)+' كرئيسية'} onSelect={()=>makePrimary(i)}><Star/>جعلها الرئيسية</DropdownMenuItem>}{multiple&&<><DropdownMenuItem disabled={i===0} aria-label={'تقديم الصورة '+(i+1)} onSelect={()=>move(i,-1)}><ArrowUp/>تقديم</DropdownMenuItem><DropdownMenuItem disabled={i===images.length-1} aria-label={'تأخير الصورة '+(i+1)} onSelect={()=>move(i,1)}><ArrowDown/>تأخير</DropdownMenuItem></>}<DropdownMenuItem aria-label={'إزالة الصورة '+(i+1)} className="text-destructive" onSelect={()=>remove(i)}><Trash2/>إزالة الصورة</DropdownMenuItem></DropdownMenuContent></DropdownMenu></div>})}{!full&&<button type="button" data-slot="media-add" className="ob-media-add" disabled={busy} onClick={()=>picker.current?.click()}><ImagePlus size={24}/><span>{busy?'جارٍ الرفع…':multiple?'إضافة صور':images.length?'استبدال الصورة':'اختيار صورة'}</span></button>}</div>:<><div className="flex flex-wrap gap-2">{images.map((url,i)=><div key={url+i} className="grid gap-1 min-w-0 w-28"><div className="relative aspect-square rounded-xl border border-[var(--border)] overflow-hidden bg-[var(--bg)]"><img src={url} alt={'صورة '+(i+1)} referrerPolicy="no-referrer" className="size-full object-contain"/><Button variant="outline" type="button" disabled={busy} aria-label={'إزالة الصورة '+(i+1)} className="absolute top-1 end-1 !min-h-8 size-8 !p-0" onClick={()=>remove(i)}><X size={14}/></Button></div>{visual&&<span className="text-xs text-center text-[var(--muted)]">{productGallery&&i===0&&catalogImageUrlSchema.safeParse(primary).success?'الصورة الرئيسية':multiple?'الصورة '+(i+1):'الصورة الحالية'}</span>}{productGallery&&!(i===0&&catalogImageUrlSchema.safeParse(primary).success)&&<Button type="button" variant="outline" disabled={busy} aria-label={'تعيين الصورة '+(i+1)+' كرئيسية'} onClick={()=>makePrimary(i)}>جعلها الرئيسية</Button>}{visual&&multiple&&<div className="flex gap-1 justify-center"><Button type="button" variant="ghost" disabled={busy||i===0} aria-label={'تقديم الصورة '+(i+1)} onClick={()=>move(i,-1)}>↑</Button><Button type="button" variant="ghost" disabled={busy||i===images.length-1} aria-label={'تأخير الصورة '+(i+1)} onClick={()=>move(i,1)}>↓</Button></div>}</div>)}</div></>}
 {visual&&<Dialog open={!!preview} onOpenChange={open=>{if(!open)setPreview(null)}}><DialogContent className="max-w-xl"><DialogTitle>معاينة الصورة</DialogTitle>{preview&&<img src={preview} alt="معاينة الصورة" referrerPolicy="no-referrer" className="max-h-[65dvh] w-full object-contain"/>}</DialogContent></Dialog>}
 <input ref={picker} type="file" accept="image/jpeg,image/png,image/webp" multiple={multiple} hidden onChange={choose}/>
 {visual&&<p className="text-xs text-muted-foreground">JPEG / PNG / WebP · ضغط تلقائي</p>}
 {visual?<Button type="button" variant="ghost" size="sm" disabled={busy} aria-expanded={advanced} onClick={()=>setAdvanced(v=>!v)}><ChevronDown aria-hidden="true" size={14}/>{advanced?'إخفاء الروابط':'خيارات متقدمة: رابط الصورة'}</Button>:<div className="flex items-center gap-3 flex-wrap"><Button type="button" variant="outline" disabled={busy||full} onClick={()=>picker.current?.click()}>{busy?'جارٍ الرفع…':multiple?'رفع صور':logo?'رفع الشعار':'رفع صورة'}</Button><span className="text-xs text-[var(--muted)]">صور عامة فقط • JPEG / PNG / WebP • ضغط تلقائي</span></div>}
 {message&&<p role={error?'alert':'status'} className="text-sm" style={{color:error?'var(--danger)':'var(--muted)'}}>{message}</p>}</div>;
}
