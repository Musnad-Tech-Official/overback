import type {StaffRole} from './staff-access';
export type Destination={label:string;href:string;group:string};
export type NavArea='home'|'staff'|'catalog'|'inventory'|'orders'|'content'|'payments'|'courier'|'account'|'settings';
type Permissions={owner:boolean;catalog:boolean;inventory:boolean;orders:boolean;payments:boolean;courier:boolean;support?:boolean;content?:boolean};
export type NavigationFeatures={specialists?:boolean;returns?:boolean;reports?:boolean;support?:boolean;reviews?:boolean;promotions?:boolean;alerts?:boolean;plans?:boolean;reconciliation?:boolean;supplierSettlements?:boolean;manualOrders?:boolean;failedRefunds?:boolean;bulkPrices?:boolean;catalogTransfer?:boolean;homeSections?:boolean;storeInformation?:boolean;staffApplications?:boolean;accountRequests?:boolean};
export const catalogLinks=[['products','المنتجات'],['categories','التصنيفات'],['variants','خيارات المنتجات'],['prices','أسعار البيع'],['regions','مناطق التسعير'],['currencies','العملات'],['rates','أسعار الصرف'],['delivery','رسوم التوصيل']] as const;
export const storeSettingLinks=catalogLinks.filter(([id])=>['regions','currencies','rates','delivery'].includes(id));
export const inventoryLinks=[['balances','أرصدة المخزون'],['suppliers','الموردون'],['receipts','المشتريات'],['lots','الدفعات والجرد'],['movements','حركات المخزون']] as const;
export type WorkspaceDestination=Destination&{key:string;feature?:keyof NavigationFeatures;workspaceHref?:string;related?:boolean;root?:boolean};
type WorkspaceArea='inventory'|'payments'|'content';
const workspaceRegistry:Record<WorkspaceArea,readonly WorkspaceDestination[]>={
 inventory:[
  {key:'balances',label:'أرصدة المخزون',href:'/inventory?tab=balances',group:'المخزون'},
  {key:'lots',label:'الدفعات والجرد',href:'/inventory?tab=lots',group:'المخزون'},
  {key:'movements',label:'سجل الحركات',href:'/inventory?tab=movements',group:'المخزون'},
  {key:'dispatch',label:'تسليم واستلام الطلبات',href:'/inventory/dispatch',group:'المخزون'},
  {key:'alerts',label:'تنبيهات المخزون',href:'/inventory/alerts',group:'المخزون',feature:'alerts'},
  {key:'reconciliation',label:'مطابقة المخزون',href:'/inventory/reconciliation',group:'المخزون',feature:'reconciliation'},
  {key:'suppliers',label:'الموردون',href:'/inventory?tab=suppliers',group:'المشتريات'},
  {key:'receipts',label:'استلام المشتريات',href:'/inventory?tab=receipts',group:'المشتريات'},
  {key:'plans',label:'خطط الشراء',href:'/inventory/purchase-plans',group:'المشتريات',feature:'plans'},
  {key:'returns',label:'المرتجعات',href:'/returns',group:'عمليات مرتبطة',feature:'returns',related:true},
 ],
 payments:[
  {key:'review',label:'مراجعة التحويلات',href:'/payments?tab=review',workspaceHref:'/payments?tab=review&status=submitted',group:'المدفوعات'},
  {key:'destinations',label:'البنوك والمحافظ',href:'/payments',group:'المدفوعات',root:true},
  {key:'collections',label:'تحصيل المندوبين',href:'/payments/collections',group:'المدفوعات'},
  {key:'accounts',label:'الحسابات المالية',href:'/payments/accounts',group:'المحاسبة'},
  {key:'details',label:'الأرصدة وربط الدفع',href:'/payments/accounts/details',group:'المحاسبة'},
  {key:'trial',label:'ميزان المراجعة',href:'/payments/trial-balance',group:'المحاسبة'},
  {key:'opening',label:'التسويات الافتتاحية',href:'/payments/opening',group:'المحاسبة'},
  {key:'suppliers',label:'حسابات الموردين',href:'/payments/suppliers',group:'المحاسبة',feature:'supplierSettlements'},
  {key:'refunds',label:'استرداد الحوالات',href:'/payments/failed-refunds',group:'عمليات مرتبطة',feature:'failedRefunds'},
  {key:'returns',label:'المرتجعات',href:'/returns',group:'عمليات مرتبطة',feature:'returns',related:true},
 ],
 content:[
  {key:'banners',label:'بنرات الرئيسية',href:'/content',group:'المحتوى',root:true},
  {key:'sections',label:'أقسام الرئيسية',href:'/content/sections',group:'المحتوى',feature:'homeSections'},
  {key:'information',label:'صفحات المتجر والسياسات',href:'/content/information',group:'المحتوى',feature:'storeInformation'},
  {key:'promotions',label:'العروض والكوبونات',href:'/promotions',group:'التسويق',feature:'promotions'},
  {key:'reviews',label:'تقييمات المنتجات',href:'/reviews',group:'العملاء',feature:'reviews'},
  {key:'support',label:'خدمة العملاء',href:'/support',group:'العملاء',feature:'support'},
 ],
};
export function workspaceDestinations(area:WorkspaceArea,features:NavigationFeatures={},admin=true):WorkspaceDestination[]{
 return workspaceRegistry[area].filter(item=>(area!=='content'||admin||item.root)&&(!item.feature||features[item.feature])).map(item=>({...item}));
}
function workspaceChildren(area:WorkspaceArea,features:NavigationFeatures,includeRelated:boolean):Destination[]{
 return workspaceDestinations(area,features).filter(item=>!item.root&&(!item.related||includeRelated)).map(({label,href,group})=>({label,href,group}));
}
export type NavItem={area:NavArea;label:string;href:string;children?:Destination[]};
export function navigationGroups(p:Permissions,f:NavigationFeatures={}):{label:string;items:NavItem[]}[]{
 const group=(label:string,items:NavItem[])=>({label,items});
 const child=(label:string,href:string,group:string):Destination=>({label,href,group});
 return [
 group('مساحة العمل',[{area:'home',label:'نظرة عامة',href:'/',children:f.reports&&(p.owner||p.payments)?[child('التقارير','/reports','مساحة العمل')]:undefined},...(p.courier?[{area:'courier' as const,label:'مهام التوصيل',href:'/courier'}]:[])]),
 group('إدارة المتجر',[...(p.catalog||p.owner?[{area:'catalog' as const,label:'الكتالوج',href:'/catalog',children:[...catalogLinks.filter(([id])=>!storeSettingLinks.some(([setting])=>setting===id)).map(([id,label])=>child(label,'/catalog?section='+id,'الكتالوج')),...(f.bulkPrices?[child('تعديل الأسعار بالجملة','/catalog/bulk-prices','الكتالوج')]:[]),...(f.catalogTransfer?[child('استيراد وتصدير المنتجات','/catalog/transfer','الكتالوج')]:[])]}]:[]),...(p.inventory||p.owner?[{area:'inventory' as const,label:'المخزون والمشتريات',href:'/inventory',children:workspaceChildren('inventory',f,!p.orders&&!p.owner)}]:[]),...(p.orders||p.owner?[{area:'orders' as const,label:'الطلبات والمبيعات',href:'/orders',children:[child('نقاط البيع','/orders/pos','المبيعات'),...(f.manualOrders?[child('طلب يدوي جديد','/orders/manual/new','المبيعات')]:[]),...(f.returns?[child('المرتجعات','/returns','المبيعات')]:[])]}]:[])]),
 group('الإدارة والمالية',[...(p.payments||p.catalog||p.owner?[{area:'payments' as const,label:'المدفوعات والمحاسبة',href:'/payments',children:workspaceChildren('payments',f,!p.orders&&!p.inventory&&!p.owner)}]:[]),...(p.support&&f.support?[{area:'content' as const,label:'خدمة العملاء',href:'/support'}]:p.content?[{area:'content' as const,label:'المحتوى التسويقي',href:'/content'}]:p.catalog||p.owner?[{area:'content' as const,label:'المحتوى التسويقي',href:'/content',children:workspaceChildren('content',f,false)}]:[])]),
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

type SearchState=Pick<URLSearchParams,'get'|'has'>;
/** Navigation identity excludes list filters, page number and form state. */
export function matchesDestination(href:string,pathname:string,params:SearchState,activeSection?:string):boolean{
 const [path,query]=href.split('?');
 if(path!==pathname)return false;
 const target=new URLSearchParams(query);
 if(query)return [...target].every(([key,value])=>{
  // The route has already normalized the default/invalid section on the server.
  if(activeSection&&(key==='section'||key==='tab'))return activeSection===value;
  return params.get(key)===value;
 });
 return !params.has('section')&&!params.has('tab')&&!activeSection;
}
export function selectedNavigationChild(item:NavItem|undefined,pathname:string,params:SearchState,activeSection?:string):Destination|undefined{
 return item?.children?.find(child=>matchesDestination(child.href,pathname,params,activeSection));
}
export function selectedMobileDestination(items:NavItem[],active:NavArea,pathname:string,params:SearchState,activeSection?:string):NavItem|undefined{
 const scoped=items.filter(item=>item.area===active);
 const exact=scoped.find(item=>matchesDestination(item.href,pathname,params,activeSection));
 if(exact)return exact;
 // Select the most specific base route for nested detail pages, e.g. POS receipts.
 const ancestors=scoped.filter(item=>!item.href.includes('?')&&(pathname===item.href||(item.href!=='/'&&pathname.startsWith(item.href+'/'))));
 return ancestors.sort((a,b)=>b.href.length-a.href.length)[0]??scoped.find(item=>!item.href.includes('?'));
}

/** UI visibility only; verified server role is the input, never a translated label. */
export function navigationPermissions(role:StaffRole,features:NavigationFeatures={}):Permissions{
 const full=role==='owner'||role==='admin';
 return {
  owner:role==='owner',
  catalog:full,
  inventory:full||role==='inventory',
  orders:full||role==='sales',
  payments:full||role==='accountant',
  courier:role==='courier',
  support:features.specialists===true&&role==='support',
  content:features.specialists===true&&role==='content',
 };
}
