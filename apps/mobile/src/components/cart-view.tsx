import {useEffect,useState} from 'react';
import {ActivityIndicator,View} from 'react-native';
import type {SupabaseClient} from '@supabase/supabase-js';
import {useCartState} from '../state/cart-state';
import {cartTotals,MAX_QUANTITY} from '../lib/cart';
import {formatCatalogPrice,type Offer} from '../lib/catalog';
import type {Currency} from '../state/catalog-state';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {Surface,SectionHeading} from './store-layout';
import {EmptyState} from './storefront';
import {Button} from './ui';
import {CheckoutQuote} from './checkout-quote';
export function CartView({client,regionId,currency,regionName,chooseRegion,continueShopping,signIn,signedIn}:{client:SupabaseClient|null;regionId:string|null;currency:Currency;regionName?:string;chooseRegion:()=>void;continueShopping:()=>void;signIn:()=>void;signedIn:boolean}){
 const {colors}=useTheme();const {lines,hydrated,setQuantity}=useCartState();
 const [retry,setRetry]=useState(0),[result,setResult]=useState<{key:string;offers:Offer[];error:boolean}|null>(null);
 const ids=lines.map(l=>l.variantId).join(',');const key=JSON.stringify([regionId,currency,ids,retry]);
 useEffect(()=>{let live=true;if(!hydrated||!regionId||!ids)return;
 if(!client){setResult({key,offers:[],error:true});return;}
 void (async()=>{try{const {data,error}=await client.from('catalog_offers').select('variant_id,product_id,category_id,category_name,product_name,variant_name,description,image_url,region_id,currency_code,price_yer,display_price,rate_id,in_stock').eq('region_id',regionId).eq('currency_code',currency).in('variant_id',ids.split(','));
 if(error)throw error;if(live)setResult({key,offers:(data??[]) as Offer[],error:false});}catch{if(live)setResult({key,offers:[],error:true});}})();
 return()=>{live=false};},[client,hydrated,regionId,currency,ids,key]);
 const label=(value:string)=> <AppText style={{color:colors.muted,textAlign:'right',lineHeight:22}}>{value}</AppText>;
 if(!hydrated)return <ActivityIndicator color={colors.link}/>;
 if(!lines.length)return <EmptyState title="سلتك فارغة" description="أضف المنتجات التي ترغب في شرائها." icon="cart" action={{label:'متابعة التسوق',onPress:continueShopping}}/>;
 const current=result?.key===key?result:null;
 const totals=cartTotals(lines,current&&!current.error?current.offers:[],currency);
 return <><SectionHeading title="سلة التسوق"/>{label(regionName?'التسعير: '+regionName:'اختر منطقة التسعير')}
 {!regionId?<Button label="اختيار المنطقة" onPress={chooseRegion}/>:!current?<ActivityIndicator color={colors.link}/>:current.error?<EmptyState title="تعذر تحديث الأسعار" description="لا يمكن تأكيد الأسعار حالياً." action={{label:'إعادة المحاولة',onPress:()=>setRetry(n=>n+1)}}/>:null}
 {totals.rows.map(({line,offer,subtotal})=><Surface key={line.variantId}>
 <AppText style={{fontWeight:'700',color:colors.text,textAlign:'right'}}>{offer?offer.product_name+' · '+offer.variant_name:current&&!current.error?'منتج غير متاح في هذه المنطقة':'منتج محفوظ في السلة'}</AppText>
 {offer&&label(formatCatalogPrice(offer.display_price,currency))}
 {current&&!current.error&&subtotal===null&&label('غير متاح للشراء حالياً')}
 <View style={{flexDirection:'row-reverse',alignItems:'center',gap:8,flexWrap:'wrap'}}>
 <Button label="+" accessibilityLabel="زيادة الكمية" variant="secondary" disabled={line.quantity>=MAX_QUANTITY} onPress={()=>setQuantity(line.variantId,line.quantity+1)}/>
 <AppText style={{color:colors.text,fontWeight:'700'}}>{line.quantity}</AppText>
 <Button label="−" accessibilityLabel="تقليل الكمية" variant="secondary" disabled={line.quantity<=1} onPress={()=>setQuantity(line.variantId,line.quantity-1)}/>
 <Button label="إزالة" variant="danger" onPress={()=>setQuantity(line.variantId,0)}/>
 </View>{subtotal!==null&&label('المجموع: '+formatCatalogPrice(subtotal,currency))}
 </Surface>)}
 <Surface><SectionHeading title="ملخص السلة"/>{totals.complete?label('إجمالي المنتجات: '+formatCatalogPrice(totals.display,currency)):label('لا يمكن حساب الإجمالي حتى تصبح كل المنتجات متاحة وتُحدّث الأسعار.')}
 {label('الإجمالي لا يشمل التوصيل. الكميات غير محجوزة بعد؛ يتم تأكيدها عند تفعيل الطلب.')}
 <Button label="تحديث الأسعار" variant="secondary" disabled={!regionId||!current} onPress={()=>setRetry(n=>n+1)}/>
 {!signedIn?<Button label="تسجيل الدخول" onPress={signIn}/>:null}</Surface>
 {signedIn&&regionId&&totals.complete&&<CheckoutQuote key={regionId} regionId={regionId} currency={currency} lines={lines}/>}
 </>;
}
