export type CourierView='all'|'tasks'|'history'|'cash';
export function courierView(v:unknown):CourierView{return v==='tasks'||v==='history'||v==='cash'?v:'all';}
type QueueRow={status:string;collected_amount:string|null;settled_at:string|null;currency_code:string};
export function courierRows<T extends QueueRow>(rows:T[],view:CourierView){
 return rows.filter(r=>view==='all'||view==='tasks'&&r.status==='out_for_delivery'||view==='history'&&r.status!=='out_for_delivery'||view==='cash'&&r.collected_amount!==null&&!r.settled_at).sort((a,b)=>Number(b.status==='out_for_delivery')-Number(a.status==='out_for_delivery'));
}
export function courierPhone(value:string|null){if(!value)return null;const v=value.trim().replace(/[ ()-]/g,'');return /^\+?[0-9]{7,15}$/.test(v)?'tel:'+v:null;}
export function courierCustody(rows:QueueRow[]){
 const totals=new Map<string,bigint>();
 for(const row of rows){if(row.collected_amount===null||row.settled_at)continue;
 const m=/^(\d{1,24})(?:\.(\d{1,2}))?$/.exec(row.collected_amount);if(!m)return null;
 const amount=BigInt(m[1])*BigInt(100)+BigInt((m[2]??'').padEnd(2,'0'));
 totals.set(row.currency_code,(totals.get(row.currency_code)??BigInt(0))+amount);
 }
 return [...totals].sort(([a],[b])=>a.localeCompare(b)).map(([currency,v])=>({currency,amount:String(v/BigInt(100))+'.'+String(v%BigInt(100)).padStart(2,'0')}));
}
