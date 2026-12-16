'use client';
import {useRef,useState} from 'react';
import {Plus} from 'lucide-react';
import {Button} from './ui/button';
import {Input} from './ui/input';
import {Dialog} from './ui/dialog';
import {MediaField} from './media-field';
import {BooleanField} from './catalog-field-select';
import {CatalogEditorForm} from './catalog-editor-form';
import {saveCatalog} from '../app/catalog/actions';
export type CategoryEditorData={id:string;name:string;image:string;order:string;active:boolean;comparison:boolean;comparisonEnabled:boolean};
export function QuickCategoryEditor({open,onClose,data}:{open:boolean;onClose:()=>void;data:CategoryEditorData}){
 const root=useRef<HTMLDivElement>(null),[saving,setSaving]=useState(false);
 const close=()=>{if(saving||root.current?.querySelector('[data-media-busy=true]'))return;if(root.current?.querySelector('[data-dirty=true]')&&!window.confirm('توجد تغييرات غير محفوظة. هل تريد الخروج؟'))return;onClose()};
 return <Dialog open={open} title={data.id?'تعديل تصنيف':'إضافة تصنيف'} onClose={close} dismissible={!saving}>{open&&<div ref={root}><CatalogEditorForm action={saveCatalog} wizard={false} closeHref="/catalog?section=categories" onCancel={()=>{if(!saving&&!root.current?.querySelector('[data-media-busy=true]'))onClose()}} onSettled={onClose} onPending={setSaving} submitLabel={data.id?'حفظ التغييرات':'إضافة التصنيف'}><input type="hidden" name="section" value="categories"/><input type="hidden" name="edit" value={String(!!data.id)}/>{data.id?<input type="hidden" name="id" value={data.id}/>:<input type="hidden" name="auto_sort" value="yes"/>}<input type="hidden" name="sort_order" value={data.order}/><div className="ob-form-fields"><label>اسم التصنيف<Input name="name_ar" maxLength={100} required defaultValue={data.name}/></label><MediaField name="image_url" label="صورة التصنيف" folder="categories" initial={data.image}/>{data.comparisonEnabled&&<BooleanField name="comparison_enabled" label="السماح بمقارنة المنتجات" description="للتصنيفات ذات المواصفات القابلة للمقارنة." initial={data.comparison}/>}<BooleanField name="active" label="إظهار التصنيف في المتجر" initial={data.active}/></div></CatalogEditorForm></div>}</Dialog>
}
export function AddCategoryButton({comparisonEnabled}:{comparisonEnabled:boolean}){
 const [open,setOpen]=useState(false);
 return <><Button type="button" size="sm" onClick={()=>setOpen(true)}><Plus size={16}/>إضافة تصنيف</Button>{open&&<QuickCategoryEditor open onClose={()=>setOpen(false)} data={{id:'',name:'',image:'',order:'0',active:false,comparison:false,comparisonEnabled}}/>}</>
}
