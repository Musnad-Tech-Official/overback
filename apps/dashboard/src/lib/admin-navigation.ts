export type Destination={label:string;href:string;group:string};
export type NavArea='home'|'staff'|'catalog'|'inventory'|'orders'|'content'|'payments'|'courier';
type Permissions={owner:boolean;catalog:boolean;inventory:boolean;orders:boolean;payments:boolean;courier:boolean};
export const catalogLinks=[['products','المنتجات'],['categories','التصنيفات'],['variants','المتغيرات'],['prices','أسعار البيع'],['regions','مناطق التسعير'],['currencies','العملات'],['rates','أسعار الصرف'],['delivery','رسوم التوصيل']] as const;
export const inventoryLinks=[['balances','أرصدة المخزون'],['suppliers','الموردون'],['receipts','المشتريات'],['lots','الدفعات والجرد'],['movements','حركات المخزون']] as const;
export type NavItem={area:NavArea;label:string;href:string;children?:Destination[]};
export function navigationGroups(p:Permissions):{label:string;items:NavItem[]}[]{
 const group=(label:string,items:NavItem[])=>({label,items});
 const child=(label:string,href:string,group:string):Destination=>({label,href,group});
 return [
 group('مساحة العمل',[{area:'home',label:'نظرة عامة',href:'/'},...(p.courier?[{area:'courier' as const,label:'مهام التوصيل',href:'/courier'}]:[])]),
 group('المتجر والعمليات',[...(p.catalog||p.owner?[{area:'catalog' as const,label:'الكتالوج والتسعير',href:'/catalog',children:catalogLinks.map(([id,label])=>child(label,'/catalog?section='+id,'الكتالوج والتسعير'))}]:[]),...(p.inventory||p.owner?[{area:'inventory' as const,label:'المخزون والمشتريات',href:'/inventory',children:[...inventoryLinks.map(([id,label])=>child(label,'/inventory?tab='+id,'المخزون والمشتريات')),child('تسليم واستلام الطلبات','/inventory/dispatch','المخزون والمشتريات')]}]:[]),...(p.orders||p.owner?[{area:'orders' as const,label:'الطلبات والمبيعات',href:'/orders',children:[child('نقاط البيع','/orders/pos','المبيعات')]}]:[])]),
 group('المالية والتسويق',[...(p.payments||p.catalog||p.owner?[{area:'payments' as const,label:'المدفوعات والمالية',href:'/payments',children:[child('مراجعة التحويلات','/payments?tab=review','المدفوعات'),child('الحسابات المالية','/payments/accounts','المالية'),child('ميزان المراجعة','/payments/trial-balance','المالية'),child('تحصيل المندوبين','/payments/collections','المالية'),child('التسويات الافتتاحية','/payments/opening','المالية'),child('الأرصدة وربط الدفع','/payments/accounts/details','المالية')]}]:[]),...(p.catalog||p.owner?[{area:'content' as const,label:'المحتوى التسويقي',href:'/content'}]:[])]),
 group('الإعدادات',p.owner?[{area:'staff',label:'إدارة الموظفين',href:'/staff'}]:[])
 ].filter(g=>g.items.length>0);
}
export function mobileDestinations(groups:ReturnType<typeof navigationGroups>,active:NavArea):NavItem[]{
 const all=groups.flatMap(g=>g.items),home=all.find(i=>i.area==='home'),current=all.find(i=>i.area===active&&active!=='home');
 const priority:NavArea[]=['orders','inventory','payments','catalog','content','staff','courier'];
 const chosen:NavItem[]=[];if(home)chosen.push(home);if(current)chosen.push(current);
 for(const area of priority){const item=all.find(i=>i.area===area);if(item&&!chosen.some(i=>i.area===area)&&chosen.length<3)chosen.push(item)}
 return chosen;
}
export function commandDestinations(groups:ReturnType<typeof navigationGroups>):Destination[]{
 return groups.flatMap(g=>g.items.flatMap(i=>[{label:i.label,href:i.href,group:g.label},...(i.children??[])]));
}
export function normalizeAdminSearch(value:string){return value.normalize('NFKC').replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').trim().toLowerCase();}
export function filterDestinations(items:Destination[],query:string){const terms=normalizeAdminSearch(query).split(/\s+/).filter(Boolean);return items.filter(d=>terms.every(term=>normalizeAdminSearch(d.label+' '+d.group).includes(term)));}
