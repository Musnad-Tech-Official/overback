import type {PreviewArt} from './preview-product-art';
export type PreviewCategory='phones'|'electronics'|'home'|'care';
export type PreviewProduct={id:number;name:string;category:PreviewCategory;art:PreviewArt;price:number;previous?:number;description:string};
export const categories:{id:PreviewCategory;label:string;art:PreviewArt}[]=[
 {id:'phones',label:'الهواتف',art:'phone'},{id:'electronics',label:'الإلكترونيات',art:'headphones'},{id:'home',label:'المنزل',art:'kettle'},{id:'care',label:'العناية',art:'bottle'}
];
// Fictional demonstration catalog. Never imported by authenticated or live shopping flows.
export const samples:PreviewProduct[]=[
 {id:1,name:'هاتف ذكي · 128 جيجا',category:'phones',art:'phone',price:85000,previous:99000,description:'نموذج هاتف بذاكرة 128 جيجا وشاشة كبيرة. المواصفات للتصميم فقط.'},
 {id:2,name:'سماعات لاسلكية',category:'electronics',art:'headphones',price:14500,previous:18000,description:'نموذج سماعات فوق الأذن بتصميم مريح.'},
 {id:3,name:'غلاية كهربائية · 1.7 لتر',category:'home',art:'kettle',price:12500,description:'نموذج غلاية كهربائية من الفولاذ.'},
 {id:4,name:'غسول للعناية اليومية',category:'care',art:'bottle',price:3500,previous:4500,description:'نموذج عبوة عناية شخصية للاستخدام اليومي.'},
 {id:5,name:'هاتف ذكي · 256 جيجا',category:'phones',art:'phone',price:115000,description:'نموذج هاتف بسعة تخزين أكبر.'},
 {id:6,name:'سماعات رأس مريحة',category:'electronics',art:'headphones',price:22000,description:'نموذج سماعات للاستماع اليومي.'}
];
export function formatPreviewPrice(value:number){return new Intl.NumberFormat('en-US').format(value)+' ر.ي';}
export function filterPreviewProducts(list:PreviewProduct[],category:PreviewCategory|'all',query:string,sort:'default'|'low'|'high'){
 const q=query.trim().toLocaleLowerCase('ar');const result=list.filter(p=>(category==='all'||p.category===category)&&(!q||p.name.toLocaleLowerCase('ar').includes(q)));
 return sort==='default'?result:result.sort((a,b)=>sort==='low'?a.price-b.price:b.price-a.price);
}
export function changePreviewQuantity(cart:Record<number,number>,id:number,delta:number){
 const next={...cart};const amount=Math.max(0,Math.min(9,(next[id]??0)+delta));if(amount)next[id]=amount;else delete next[id];return next;
}
