export type Destination={label:string;href:string;group:string};
export type NavArea='home'|'staff'|'catalog'|'inventory'|'orders'|'content'|'payments'|'courier'|'account'|'settings';
type Permissions={owner:boolean;catalog:boolean;inventory:boolean;orders:boolean;payments:boolean;courier:boolean;support?:boolean;content?:boolean};
export type NavigationFeatures={specialists?:boolean;returns?:boolean;reports?:boolean;support?:boolean;reviews?:boolean;promotions?:boolean;alerts?:boolean;plans?:boolean;reconciliation?:boolean;supplierSettlements?:boolean;manualOrders?:boolean;failedRefunds?:boolean;bulkPrices?:boolean;catalogTransfer?:boolean;homeSections?:boolean;storeInformation?:boolean;staffApplications?:boolean;accountRequests?:boolean};
export const catalogLinks=[['products','المنتجات'],['categories','التصنيفات'],['variants','خيارات المنتجات'],['prices','أسعار البيع'],['regions','مناطق التسعير'],['currencies','العملات'],['rates','أسعار الصرف'],['delivery','رسوم التوصيل']] as const;
export const storeSettingLinks=catalogLinks.filter(([id])=>['regions','currencies','rates','delivery'].includes(id));
export const inventoryLinks=[['balances','أرصدة المخزون'],['suppliers','الموردون'],['receipts','المشتريات'],['lots','الدفعات والجرد'],['movements','حركات المخزون']] as const;
export type NavItem={area:NavArea;label:string;href:string;children?:Destination[]};
export function navigationGroups(p:Permissions,f:NavigationFeatures={}):{label:string;items:NavItem[]}[]{
 const group=(label:string,items:NavItem[])=>({label,items});
 const child=(label:string,href:string,group:string):Destination=>({label,href,group});
 return [
 group('مساحة العمل',[{area:'home',label:'نظرة عامة',href:'/',children:f.reports&&(p.owner||p.payments)?[child('التقارير','/reports','مساحة العمل')]:undefined},...(p.courier?[{area:'courier' as const,label:'مهام التوصيل',href:'/courier'}]:[])]),
 group('إدارة المتجر',[...(p.catalog||p.owner?[{area:'catalog' as const,label:'الكتالوج',href:'/catalog',children:[...catalogLinks.filter(([id])=>!storeSettingLinks.some(([setting])=>setting===id)).map(([id,label])=>child(label,'/catalog?section='+id,'الكتالوج')),...(f.bulkPrices?[child('تعديل الأسعار بالجملة','/catalog/bulk-prices','الكتالوج')]:[]),...(f.catalogTransfer?[child('استيراد وتصدير المنتجات','/catalog/transfer','الكتالوج')]:[])]}]:[]),...(p.inventory||p.owner?[{area:'inventory' as const,label:'المخزون والمشتريات',href:'/inventory',children:[...inventoryLinks.map(([id,label])=>child(label,'/inventory?tab='+id,'المخزون والمشتريات')),child('تسليم واستلام الطلبات','/inventory/dispatch','المخزون والمشتريات'),...(f.alerts?[child('تنبيهات المخزون','/inventory/alerts','المخزون')]:[]),...(f.plans?[child('خطط الشراء','/inventory/purchase-plans','المخزون')]:[]),...(f.reconciliation?[child('مطابقة المخزون','/inventory/reconciliation','المخزون')]:[]),...(f.returns&&!p.orders?[child('المرتجعات','/returns','المخزون')]:[])]}]:[]),...(p.orders||p.owner?[{area:'orders' as const,label:'الطلبات والمبيعات',href:'/orders',children:[child('نقاط البيع','/orders/pos','المبيعات'),...(f.manualOrders?[child('طلب يدوي جديد','/orders/manual/new','المبيعات')]:[]),...(f.returns?[child('المرتجعات','/returns','المبيعات')]:[])]}]:[])]),
 group('الإدارة والمالية',[...(p.payments||p.catalog||p.owner?[{area:'payments' as const,label:'المدفوعات والمحاسبة',href:'/payments',children:[child('مراجعة التحويلات','/payments?tab=review','المدفوعات'),child('الحسابات المالية','/payments/accounts','المالية'),child('ميزان المراجعة','/payments/trial-balance','المالية'),child('تحصيل المندوبين','/payments/collections','المالية'),child('التسويات الافتتاحية','/payments/opening','المالية'),child('الأرصدة وربط الدفع','/payments/accounts/details','المالية'),...(f.supplierSettlements?[child('حسابات الموردين','/payments/suppliers','المالية')]:[]),...(f.failedRefunds?[child('استرداد الحوالات','/payments/failed-refunds','المالية')]:[]),...(f.returns&&!p.orders&&!p.inventory?[child('المرتجعات','/returns','المالية')]:[])]}]:[]),...(p.support&&f.support?[{area:'content' as const,label:'خدمة العملاء',href:'/support'}]:p.content?[{area:'content' as const,label:'المحتوى التسويقي',href:'/content'}]:p.catalog||p.owner?[{area:'content' as const,label:'المحتوى التسويقي',href:'/content',children:[...(f.homeSections?[child('أقسام الرئيسية','/content/sections','المحتوى')]:[]),...(f.storeInformation?[child('صفحات المتجر والسياسات','/content/information','المحتوى')]:[]),...(f.promotions?[child('العروض والكوبونات','/promotions','التسويق')]:[]),...(f.reviews?[child('تقييمات المنتجات','/reviews','العملاء')]:[]),...(f.support?[child('خدمة العملاء','/support','العملاء')]:[])]}]:[])]),
 group('الإعدادات',[...(p.catalog||p.owner?[{area:'settings' as const,label:'إعدادات المتجر',href:'/catalog?section=regions',children:[...storeSettingLinks.map(([id,label])=>child(label,'/catalog?section='+id,'إعدادات المتجر')),...(p.owner&&f.accountRequests?[child('طلبات حذف الحسابات','/account-requests','خصوصية العملاء')]:[])]}]:[]),...(p.owner?[{area:'staff' as const,label:'إدارة الموظفين',href:'/staff',children:f.staffApplications?[child('طلبات الانضمام','/staff/applications','الموظفون')]:undefined}]:[]),{area:'account',label:'حسابي',href:'/account'}])
 ].filter(g=>g.items.length>0);
}
export function mobileDestinations(groups:ReturnType<typeof navigationGroups>,_active:NavArea):NavItem[]{
 const all=groups.flatMap(g=>g.items),has=(a:NavArea)=>all.some(i=>i.area===a);
 const item=(area:NavArea,label:string,href:string):NavItem=>({area,label,href});
 const home=item('home','الرئيسية','/'),account=item('account','حسابي','/account');
 if(has('staff'))return [home,item('orders','الطلبات','/orders'),item('catalog','الكتالوج','/catalog'),item('inventory','المخزون','/inventory')];
 if(has('catalog')&&has('inventory')&&has('orders'))return [home,item('orders','الطلبات','/orders'),item('catalog','الكتالوج','/catalog'),item('inventory','المخزون','/inventory')];
 if(has('inventory'))return [home,item('inventory','المخزون','/inventory'),item('inventory','الموردون','/inventory?tab=suppliers'),item('inventory','المشتريات','/inventory?tab=receipts')];
 if(has('orders'))return [home,item('orders','الطلبات','/orders'),item('orders','نقاط البيع','/orders/pos'),account];
 if(has('payments'))return [home,item('payments','المالية','/payments'),item('payments','الحسابات','/payments/accounts'),item('payments','التحصيل','/payments/collections')];
 const specialist=all.find(i=>i.area==='content');if(specialist)return [home,specialist,account];
 return [home,account];
}

export function commandDestinations(groups:ReturnType<typeof navigationGroups>):Destination[]{
 const items=groups.flatMap(g=>g.items.flatMap(i=>[{label:i.label,href:i.href,group:g.label},...(i.children??[])]));
 return [...new Map(items.map(i=>[i.href,i])).values()];
}
export function normalizeAdminSearch(value:string){return value.normalize('NFKC').replace(/[\u064B-\u065F\u0670\u0640]/g,'').replace(/[أإآ]/g,'ا').replace(/ى/g,'ي').trim().toLowerCase();}
export function filterDestinations(items:Destination[],query:string){const terms=normalizeAdminSearch(query).split(/\s+/).filter(Boolean);return items.filter(d=>terms.every(term=>normalizeAdminSearch(d.label+' '+d.group).includes(term)));}
