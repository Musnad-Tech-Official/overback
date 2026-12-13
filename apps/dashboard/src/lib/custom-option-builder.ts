export type CustomValue={name:string;value:string};
export type CustomAxis={name:string;values:string};
const clean=(s:string)=>s.trim();
const key=(s:string)=>clean(s).toLowerCase();
const safe=(s:string,max:number)=>s.length>0&&s.length<=max&&!/[\x00-\x1f\x7f]/.test(s);
export const customName=(row:CustomValue[])=>row.map(p=>p.name+': '+p.value).join(' / ');
export const customKey=(row:CustomValue[])=>JSON.stringify(row.map(p=>[key(p.name),key(p.value)]));
export function parseCustomOptions(raw:unknown):CustomValue[][]|null{
 if(!Array.isArray(raw)||raw.length<1||raw.length>50)return null;
 const rows:CustomValue[][]=[],seen=new Set<string>();let axes:string[]|undefined;
 for(const item of raw){
  if(!Array.isArray(item)||item.length<1||item.length>4)return null;
  const row:CustomValue[]=[];
  for(const p of item){
   if(!p||typeof p!=='object'||typeof p.name!=='string'||typeof p.value!=='string'||Object.keys(p).length!==2)return null;
   const name=clean(p.name),value=clean(p.value);
   if(!safe(name,40)||!safe(value,80)||row.some(x=>key(x.name)===key(name)))return null;
   row.push({name,value});
  }
  const names=row.map(x=>key(x.name));if(axes&&JSON.stringify(axes)!==JSON.stringify(names))return null;axes=names;
  const k=customKey(row);if(seen.has(k)||customName(row).length>120)return null;seen.add(k);rows.push(row);
 }
 return rows;
}
export function buildCustomOptions(axes:CustomAxis[]){
 if(axes.length<1||axes.length>4)return {rows:[] as CustomValue[][],error:'أضف من خاصية واحدة إلى أربع خصائص.'};
 const groups=axes.map(a=>({name:clean(a.name),values:[...new Map(a.values.split(/[,،\n]/).map(clean).filter(Boolean).map(v=>[key(v),v])).values()]}));
 if(groups.some(a=>!safe(a.name,40)||!a.values.length||a.values.some(v=>!safe(v,80)))||new Set(groups.map(a=>key(a.name))).size!==groups.length)return {rows:[] as CustomValue[][],error:'أدخل أسماء خصائص مختلفة وقيمًا صالحة لكل خاصية.'};
 if(groups.reduce((n,a)=>n*a.values.length,1)>50)return {rows:[] as CustomValue[][],error:'الحد الأقصى 50 خيارًا.'};
 let rows:CustomValue[][]=[[]];for(const a of groups)rows=rows.flatMap(row=>a.values.map(value=>[...row,{name:a.name,value}]));
 const valid=parseCustomOptions(rows);return valid?{rows:valid,error:''}:{rows:[] as CustomValue[][],error:'اختصر أسماء وقيم الخصائص لتناسب اسم الخيار.'};
}

export function parseInitialCustomOptions(form:FormData):CustomValue[][]|null|undefined{
 const raw=form.getAll('custom_option');
 if(form.get('mode')!=='custom')return raw.length?null:undefined;
 if(form.getAll('option').length||raw.length<1||raw.length>50||raw.some(v=>typeof v!=='string'||v.length>2000))return null;
 try{return parseCustomOptions(raw.map(v=>JSON.parse(String(v))))}catch{return null;}
}
