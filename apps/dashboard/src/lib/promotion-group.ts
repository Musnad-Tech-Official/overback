import {idSchema} from '@overback/validation';
export type GroupRequirement={variant_id:string;quantity:number};
export type GroupOption={id:string;name:string};
export function parseGroupRequirements(raw:unknown):GroupRequirement[]|null{
 if(typeof raw!=='string'||raw.length>2000)return null;
 let value:unknown;try{value=JSON.parse(raw)}catch{return null}
 if(!Array.isArray(value)||value.length===1||value.length>10)return null;
 const seen=new Set<string>(),out:GroupRequirement[]=[];
 for(const row of value){
  if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).length!==2||!idSchema.safeParse(row.variant_id).success||typeof row.variant_id!=='string'||!Number.isInteger(row.quantity)||row.quantity<1||row.quantity>99||seen.has(row.variant_id))return null;
  seen.add(row.variant_id);out.push({variant_id:row.variant_id,quantity:row.quantity});
 }
 return out.sort((a,b)=>a.variant_id.localeCompare(b.variant_id));
}
