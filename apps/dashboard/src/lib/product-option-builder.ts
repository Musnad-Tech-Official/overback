import {idSchema,wholeYER,variantAttributeFields,variantAttributeInputSchema} from '@overback/validation';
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

/** Validate the initial option request before creating the draft. */
export function parseInitialOptions(form:FormData):{simple:boolean;rows:OptionValues[]}|null|undefined{
 const mode=form.get('mode'),raw=form.getAll('option');
 if(mode===null||mode==='later')return raw.length?null:undefined;
 if((mode!=='simple'&&mode!=='multiple')||raw.length>50||(mode==='simple'?raw.length!==0:raw.length===0))return null;
 const rows:OptionValues[]=[];
 for(const value of raw){
  if(typeof value!=='string'||value.length>1000)return null;
  let json:unknown;try{json=JSON.parse(value)}catch{return null;}
  const parsed=variantAttributeInputSchema.safeParse(json);
  if(!parsed.success||!optionName(parsed.data)||optionName(parsed.data).length>120)return null;
  rows.push(parsed.data);
 }
 if(new Set(rows.map(optionKey)).size!==rows.length)return null;
 return {simple:mode==='simple',rows};
}

/** Optional uniform initial prices, bounded by the existing matrix RPC. */
export function parseInitialPrices(form:FormData,count:number):{region_id:string;price:string}[]|null{
 const entries=form.getAll('initial_price_region');
 if(entries.length>200||new Set(entries).size!==entries.length)return null;
 const rows:{region_id:string;price:string}[]=[];
 for(const id of entries){
  if(typeof id!=='string'||!idSchema.safeParse(id).success)return null;
  const values=form.getAll('initial_price_'+id);
  if(values.length!==1||typeof values[0]!=='string')return null;
  const price=values[0].trim();if(!price)continue;
  if(!wholeYER.safeParse(price).success)return null;
  rows.push({region_id:id,price});
 }
 return rows.length&&(!count||count*rows.length>200)?null:rows;
}

/** Resolve initial prices by validated combination identity, never UI position. */
export function parseInitialPricePlan(form:FormData,optionKeys:string[]):{option_key:string;region_id:string;price:string}[]|null{
 const entries=form.getAll('initial_price_cell');
 if(new Set(optionKeys).size!==optionKeys.length||optionKeys.length>50)return null;
 if(!entries.length){
  const uniform=parseInitialPrices(form,optionKeys.length);
  return uniform===null?null:optionKeys.flatMap(option_key=>uniform.map(r=>({...r,option_key})));
 }
 if(form.getAll('initial_price_region').length||entries.length>200||new Set(entries).size!==entries.length)return null;
 const keys=new Set(optionKeys),rows:{option_key:string;region_id:string;price:string}[]=[];
 for(const [index,entry] of entries.entries()){
  if(typeof entry!=='string'||entry.length>1500)return null;
  let cell:unknown;try{cell=JSON.parse(entry)}catch{return null;}
  if(!Array.isArray(cell)||cell.length!==2||typeof cell[0]!=='string'||typeof cell[1]!=='string'||!keys.has(cell[0])||!idSchema.safeParse(cell[1]).success||JSON.stringify(cell)!==entry)return null;
  const values=form.getAll('initial_cell_'+index);
  if(values.length!==1||typeof values[0]!=='string')return null;
  const price=values[0].trim();if(!price)continue;
  if(!wholeYER.safeParse(price).success)return null;
  rows.push({option_key:cell[0],region_id:cell[1],price});
 }
 return rows;
}
