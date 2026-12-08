import {useState} from 'react';
import {useAuthStore} from '../state/app-state';
import {useQuery} from '@tanstack/react-query';
import {catalogKeys,loadCartOffers,loadActiveCheckout,orderKeys} from '@overback/api';
import {ActivityIndicator,View,Pressable,useWindowDimensions} from 'react-native';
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
import {Button,Notice} from './ui';
import {ConfirmDialog,useToast} from './overlays';
import {getAuthClient} from '../lib/auth-client';
import {useRouter} from 'expo-router';
import {AmountRow,ProductImage} from './commerce-primitives';
import {Skeleton} from './design-primitives';
export function CartView({client,regionId,currency,regionName,chooseRegion,continueShopping,signIn,signedIn,onOpenProduct}:{client:SupabaseClient|null;regionId:string|null;currency:Currency;regionName?:string;chooseRegion:()=>void;continueShopping:()=>void;signIn:()=>void;signedIn:boolean;onOpenProduct?:(offer:Offer)=>void}){
 const router=useRouter(),[removeId,setRemoveId]=useState<string|null>(null);const toast=useToast();const {colors}=useTheme(),{width}=useWindowDimensions();const userId=useAuthStore(s=>s.session?.user.id);const {lines,hydrated,setQuantity}=useCartState();
 const hold=useQuery({queryKey:orderKeys.hold(userId??''),enabled:!!userId,queryFn:({signal})=>loadActiveCheckout(getAuthClient(),signal),staleTime:0,gcTime:0});
 const resume=()=>router.push('/checkout');
 const resumePanel=userId&&hold.data?<Surface><Notice>لديك طلب قيد الإتمام.</Notice><Button label="متابعة الدفع" onPress={resume}/></Surface>:userId&&hold.isError?<Surface><Notice>تعذر التحقق من عملية الشراء السابقة.</Notice><Button label="إعادة المحاولة" variant="secondary" onPress={()=>void hold.refetch()}/></Surface>:null;
 const ids=lines.map(l=>l.variantId).sort();
 const quote=useQuery({queryKey:catalogKeys.cart(regionId,currency,ids),enabled:hydrated&&!!regionId&&!!ids.length,staleTime:0,queryFn:({signal})=>{if(!client)throw Error('configuration');return loadCartOffers(client,regionId!,currency,ids,signal)}});
 const current=quote.data?{offers:quote.data,error:quote.isError}:quote.isFetching?null:{offers:[],error:quote.isError};
 const label=(value:string)=> <AppText style={{color:colors.muted,textAlign:'right',lineHeight:22}}>{value}</AppText>;
 if(!hydrated)return <ActivityIndicator color={colors.link}/>;
 if(!lines.length)return <>{resumePanel}<EmptyState title="سلتك فارغة" description="أضف المنتجات التي ترغب في شرائها." icon="cart" action={{label:'متابعة التسوق',onPress:continueShopping}}/></>;
 const totals=cartTotals(lines,current&&!current.error?current.offers:[],currency);
 const canContinue=!!regionId&&totals.complete&&quote.isSuccess&&!quote.isFetching;
 return <><SectionHeading title={lines.reduce((n,l)=>n+l.quantity,0)+' قطعة في السلة'} action={{label:'متابعة التسوق',onPress:continueShopping}}/>{resumePanel}
 <Pressable accessibilityRole="button" onPress={chooseRegion} style={{flexDirection:'row-reverse',gap:8,alignItems:'center',minHeight:44}}><Icon name="pin" size={19} color={colors.link}/><AppText style={{color:colors.text,fontSize:13,fontWeight:'700'}}>{regionName??'اختر المنطقة'}</AppText><AppText style={{color:colors.link,fontSize:13}}>تغيير</AppText></Pressable>
 {!regionId?<Button label="اختيار المنطقة" onPress={chooseRegion}/>:!current?<Skeleton style={{height:60}}/>:current.error?<EmptyState title="تعذر تحديث الأسعار" description="لا يمكن تأكيد الأسعار حالياً." action={{label:'إعادة المحاولة',onPress:()=>void quote.refetch()}}/>:null}
 {quote.isFetching&&current&&<Notice>جارٍ تحديث الأسعار والتوفر…</Notice>}
 <View style={{flexDirection:width>=850?'row-reverse':'column',alignItems:'stretch',gap:10}}><View style={{flex:width>=850?1:undefined,minWidth:0,borderWidth:1,borderColor:colors.border,borderRadius:12,backgroundColor:colors.surface,overflow:'hidden'}}>
 {totals.rows.map(({line,offer,subtotal},index)=><View key={line.variantId} style={{padding:10,gap:8,borderTopWidth:index?1:0,borderColor:colors.border}}>
 <View style={{flexDirection:'row-reverse',alignItems:'flex-start',gap:12}}>
 <Pressable accessibilityRole="button" accessibilityLabel={offer?'عرض '+offer.product_name:'منتج محفوظ'} disabled={!offer||!onOpenProduct} onPress={()=>offer&&onOpenProduct?.(offer)} style={{width:68,height:68,borderRadius:10,overflow:'hidden',backgroundColor:colors.background,justifyContent:'center',alignItems:'center'}}><ProductImage source={offer?.image_url?{uri:offer.image_url}:undefined} label={offer?.product_name}/></Pressable>
 <View style={{flex:1,minWidth:0,gap:4}}><AppText numberOfLines={2} style={{fontSize:14,fontWeight:'700',color:colors.text,textAlign:'right'}}>{offer?.product_name??(current&&!current.error?'منتج غير متاح في المنطقة':'منتج محفوظ في السلة')}</AppText>{offer&&<><AppText style={{color:colors.muted,fontSize:13,textAlign:'right'}}>{offer.variant_name}</AppText><AppText style={{color:colors.text,fontWeight:'700',textAlign:'right'}}>{formatCatalogPrice(offer.display_price,currency)}</AppText></>}</View>
 <Pressable accessibilityRole="button" accessibilityLabel="إزالة المنتج" onPress={()=>setRemoveId(line.variantId)} style={{width:44,minHeight:44,alignItems:'center',justifyContent:'center'}}><Icon name="close" size={20} color={colors.danger}/></Pressable></View>
 <View style={{flexDirection:'row-reverse',alignItems:'center',justifyContent:'space-between',gap:8}}><QuantityStepper value={line.quantity} max={MAX_QUANTITY} onChange={q=>setQuantity(line.variantId,q)}/><AppText style={{fontWeight:'700',color:colors.text,textAlign:'left'}}>{subtotal!==null?formatCatalogPrice(subtotal,currency):'—'}</AppText></View>
 {current&&!current.error&&subtotal===null&&label('غير متاح للشراء حالياً')}
 </View>)}</View>
 <View style={{width:width>=850?340:undefined,minWidth:0,gap:10}}><Surface><SectionHeading title="ملخص الطلب"/><AmountRow label="التوصيل" value="يُحسب حسب العنوان"/><AmountRow label="المجموع قبل التوصيل" value={totals.complete?formatCatalogPrice(totals.display,currency):'—'} total/>
 {!totals.complete&&label('حدّث الأسعار وتحقق من توفر المنتجات.')}{!totals.complete&&<Button label="تحديث الأسعار" variant="secondary" disabled={!regionId||!current} onPress={()=>void quote.refetch()}/>}
 <Button label={signedIn?'متابعة إتمام الطلب':'تسجيل الدخول ومتابعة الطلب'} disabled={!canContinue||!!userId&&(hold.isPending||hold.isError||!!hold.data)} onPress={()=>signedIn?resume():signIn()}/></Surface></View></View>
 <ConfirmDialog open={!!removeId} title="إزالة المنتج" message="هل تريد إزالة هذا المنتج من السلة؟" danger confirmLabel="إزالة" onClose={()=>setRemoveId(null)} onConfirm={()=>{if(removeId){setQuantity(removeId,0);setRemoveId(null);toast({message:'تمت إزالة المنتج من السلة',tone:'success'})}}}/>
 </>;
}
