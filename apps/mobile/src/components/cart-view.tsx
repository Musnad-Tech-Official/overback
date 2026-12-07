import {useState} from 'react';
import {useAuthStore} from '../state/app-state';
import {useQuery} from '@tanstack/react-query';
import {catalogKeys,loadCartOffers} from '@overback/api';
import {ActivityIndicator,View,Pressable} from 'react-native';
import type {SupabaseClient} from '@supabase/supabase-js';
import {useCartState} from '../state/cart-state';
import {cartTotals,MAX_QUANTITY} from '../lib/cart';
import {formatCatalogPrice} from '../lib/catalog';
import type {Currency} from '../state/catalog-state';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {Surface,SectionHeading} from './store-layout';
import {EmptyState} from './storefront';
import {QuantityStepper} from './design-primitives';
import {Icon} from './icons';
import type {Offer} from '@overback/types';
import {Button} from './ui';
import {ConfirmDialog,useToast} from './overlays';
import {CheckoutQuote} from './checkout-quote';
import {ActiveCheckout} from './active-checkout';
import {CheckoutSteps,ProductImage} from './commerce-ui';
export function CartView({client,regionId,currency,regionName,chooseRegion,continueShopping,signIn,signedIn,onOpenProduct}:{client:SupabaseClient|null;regionId:string|null;currency:Currency;regionName?:string;chooseRegion:()=>void;continueShopping:()=>void;signIn:()=>void;signedIn:boolean;onOpenProduct?:(offer:Offer)=>void}){
 const [checkout,setCheckout]=useState(false),[removeId,setRemoveId]=useState<string|null>(null);const toast=useToast();const {colors}=useTheme();const userId=useAuthStore(s=>s.session?.user.id);const {lines,hydrated,setQuantity}=useCartState();
 const ids=lines.map(l=>l.variantId).sort();
 const quote=useQuery({queryKey:catalogKeys.cart(regionId,currency,ids),enabled:hydrated&&!!regionId&&!!ids.length,staleTime:0,queryFn:({signal})=>{if(!client)throw Error('configuration');return loadCartOffers(client,regionId!,currency,ids,signal)}});
 const current=quote.isFetching?null:{offers:quote.data??[],error:quote.isError};
 const label=(value:string)=> <AppText style={{color:colors.muted,textAlign:'right',lineHeight:22}}>{value}</AppText>;
 if(!hydrated)return <ActivityIndicator color={colors.link}/>;
 if(!lines.length)return <>{userId&&<ActiveCheckout key={userId} userId={userId}/>}<EmptyState title="سلتك فارغة" description="أضف المنتجات التي ترغب في شرائها." icon="cart" action={{label:'متابعة التسوق',onPress:continueShopping}}/></>;
 const totals=cartTotals(lines,current&&!current.error?current.offers:[],currency);
 if(checkout&&signedIn&&regionId)return <><CheckoutSteps step={1}/><SectionHeading title="إتمام الطلب" action={{label:'العودة للسلة',onPress:()=>setCheckout(false)}}/>{userId&&<ActiveCheckout key={userId} userId={userId}/>}<CheckoutQuote key={userId+':'+regionId+':'+currency} regionId={regionId} currency={currency} lines={lines}/></>;
 return <><CheckoutSteps step={0}/><SectionHeading title={lines.reduce((n,l)=>n+l.quantity,0)+' قطعة في السلة'} action={{label:'متابعة التسوق',onPress:continueShopping}}/>{userId&&<ActiveCheckout key={userId} userId={userId}/>}
 <Pressable accessibilityRole="button" onPress={chooseRegion} style={{flexDirection:'row-reverse',gap:8,alignItems:'center',minHeight:44}}><Icon name="pin" size={19} color={colors.link}/><AppText style={{color:colors.text,fontWeight:'700'}}>{regionName??'اختر المنطقة'}</AppText><AppText style={{color:colors.link,fontSize:13}}>تغيير</AppText></Pressable>
 {!regionId?<Button label="اختيار المنطقة" onPress={chooseRegion}/>:!current?<ActivityIndicator color={colors.link}/>:current.error?<EmptyState title="تعذر تحديث الأسعار" description="لا يمكن تأكيد الأسعار حالياً." action={{label:'إعادة المحاولة',onPress:()=>void quote.refetch()}}/>:null}
 <View style={{borderWidth:1,borderColor:colors.border,borderRadius:16,backgroundColor:colors.surface,overflow:'hidden'}}>
 {totals.rows.map(({line,offer,subtotal},index)=><View key={line.variantId} style={{padding:12,gap:10,borderTopWidth:index?1:0,borderColor:colors.border}}>
 <View style={{flexDirection:'row-reverse',alignItems:'flex-start',gap:12}}>
 <Pressable accessibilityRole="button" accessibilityLabel={offer?'عرض '+offer.product_name:'منتج محفوظ'} disabled={!offer||!onOpenProduct} onPress={()=>offer&&onOpenProduct?.(offer)} style={{width:80,height:80,borderRadius:12,overflow:'hidden',backgroundColor:colors.background,justifyContent:'center',alignItems:'center'}}><ProductImage uri={offer?.image_url} label={offer?.product_name??'منتج محفوظ'}/></Pressable>
 <View style={{flex:1,minWidth:0,gap:4}}><AppText numberOfLines={2} style={{fontSize:15,fontWeight:'700',color:colors.text,textAlign:'right'}}>{offer?.product_name??(current&&!current.error?'منتج غير متاح في المنطقة':'منتج محفوظ في السلة')}</AppText>{offer&&<><AppText style={{color:colors.muted,fontSize:13,textAlign:'right'}}>{offer.variant_name}</AppText><AppText style={{color:colors.text,fontWeight:'700',textAlign:'right'}}>{formatCatalogPrice(offer.display_price,currency)}</AppText></>}</View>
 <Pressable accessibilityRole="button" accessibilityLabel="إزالة المنتج" onPress={()=>setRemoveId(line.variantId)} style={{width:44,minHeight:44,alignItems:'center',justifyContent:'center'}}><Icon name="close" size={20} color={colors.danger}/></Pressable></View>
 <View style={{flexDirection:'row-reverse',alignItems:'center',justifyContent:'space-between',gap:8}}><QuantityStepper value={line.quantity} max={MAX_QUANTITY} onChange={q=>setQuantity(line.variantId,q)}/><AppText style={{fontWeight:'700',color:colors.text,textAlign:'left'}}>{subtotal!==null?formatCatalogPrice(subtotal,currency):'—'}</AppText></View>
 {current&&!current.error&&subtotal===null&&label('غير متاح للشراء حالياً')}
 </View>)}</View>
 <Surface><SectionHeading title="ملخص الطلب"/><View style={{flexDirection:'row-reverse',justifyContent:'space-between',gap:8}}>{label('إجمالي المنتجات')}<AppText style={{color:colors.text,fontWeight:'700'}}>{totals.complete?formatCatalogPrice(totals.display,currency):'—'}</AppText></View><View style={{flexDirection:'row-reverse',justifyContent:'space-between',gap:8}}>{label('التوصيل')}{label('يُحسب حسب العنوان')}</View><View style={{borderTopWidth:1,borderColor:colors.border,paddingTop:12,flexDirection:'row-reverse',justifyContent:'space-between',gap:8}}><AppText style={{color:colors.text,fontWeight:'700'}}>المجموع قبل التوصيل</AppText><AppText style={{color:colors.link,fontWeight:'700',fontSize:19}}>{totals.complete?formatCatalogPrice(totals.display,currency):'—'}</AppText></View>
 {!totals.complete&&label('حدّث الأسعار وتحقق من توفر المنتجات.')}{!totals.complete&&<Button label="تحديث الأسعار" variant="secondary" disabled={!regionId||!current} onPress={()=>void quote.refetch()}/>}
 <Button label={signedIn?'متابعة إتمام الطلب':'تسجيل الدخول لمتابعة الشراء'} disabled={!regionId||!totals.complete} onPress={()=>signedIn?setCheckout(true):signIn()}/></Surface>
 <ConfirmDialog open={!!removeId} title="إزالة المنتج" message="هل تريد إزالة هذا المنتج من السلة؟" danger confirmLabel="إزالة" onClose={()=>setRemoveId(null)} onConfirm={()=>{if(removeId){setQuantity(removeId,0);setRemoveId(null);toast({message:'تمت إزالة المنتج من السلة',tone:'success'})}}}/>
 </>;
}
