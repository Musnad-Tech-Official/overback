import {variantAttributeFields,variantAttributeInputSchema} from '@overback/validation';
type Field=typeof variantAttributeFields[number];
export type OptionValues=Record<Field,string|null>;
export const blankAxes:Record<Field,string>={color_ar:'',size_ar:'',capacity_ar:'',material_ar:''};
export function buildOptions(axes:Record<Field,string>){
 const groups=variantAttributeFields.map(field=>[...new Map(axes[field].split(/[,،\n]/).map(v=>v.trim()).filter(Boolean).map(v=>[v.toLowerCase(),v])).values()]);
 if(groups.every(g=>!g.length))return {rows:[] as OptionValues[],error:''};
 if(groups.some(g=>g.some(v=>v.length>80)))return {rows:[] as OptionValues[],error:'كل قيمة يجب ألا تتجاوز 80 حرفاً.'};
 if(groups.reduce((n,g)=>n*Math.max(1,g.length),1)>50)return {rows:[] as OptionValues[],error:'الحد الأقصى 50 خياراً في الدفعة الواحدة.'};
 let rows:OptionValues[]=[{color_ar:null,size_ar:null,capacity_ar:null,material_ar:null}];
 for(const [i,field] of variantAttributeFields.entries()){const values=groups[i]!;if(values.length)rows=rows.flatMap(row=>values.map(value=>({...row,[field]:value})));}
 if(rows.some(row=>!variantAttributeInputSchema.safeParse(row).success||optionName(row).length>120))return {rows:[] as OptionValues[],error:'اختصر قيم الخيارات لتناسب اسم الخيار.'};
 return {rows,error:''};
}
export function optionName(row:OptionValues){return variantAttributeFields.map(k=>row[k]).filter(Boolean).join(' / ');}
export function optionKey(row:OptionValues){return JSON.stringify(variantAttributeFields.map(k=>row[k]?.trim().toLowerCase()||null));}
