import {useState,type ReactNode} from 'react';
import {useAuthStore} from '../state/app-state';
import {useQuery} from '@tanstack/react-query';
import {catalogKeys,loadCartOffers,loadActiveCheckout,orderKeys} from '@overback/api';
import {ActivityIndicator,View,Pressable,useWindowDimensions} from 'react-native';
import type {SupabaseClient} from '@supabase/supabase-js';
import {useShopping} from './shopping-provider';
import {ShoppingStatusPanel} from './shopping-status-panel';
import {cartTotals,MAX_QUANTITY,type CartLine} from '../lib/cart';
import {formatCatalogPrice} from '../lib/catalog';
import type {Currency} from '../state/catalog-state';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {Surface,SectionHeading,StoreLayout} from './store-layout';
import {EmptyState} from './storefront';
import {QuantityStepper} from './design-primitives';
import {Icon} from './icons';
import type {Offer} from '@overback/types';
import {Button,Notice} from './ui';
import {useToast,ConfirmDialog} from './overlays';
import {getAuthClient} from '../lib/auth-client';
import {useRouter} from 'expo-router';
import {AmountRow,ProductImage} from './commerce-primitives';
import {Skeleton} from './design-primitives';
export function CartView({client,regionId,currency,regionName,chooseRegion,continueShopping,signIn,signedIn,onOpenProduct,header,overlays}:{header?:ReactNode;overlays?:ReactNode;client:SupabaseClient|null;regionId:string|null;currency:Currency;regionName?:string;chooseRegion:()=>void;continueShopping:()=>void;signIn:()=>void;signedIn:boolean;onOpenProduct?:(offer:Offer)=>void}){
 const router=useRouter(),[removed,setRemoved]=useState<CartLine[]>([]),[clearOpen,setClearOpen]=useState(false);const toast=useToast();const {colors}=useTheme(),{width}=useWindowDimensions();const userId=useAuthStore(s=>s.session?.user.id);const shopping=useShopping(),lines=shopping.data.cart,hydrated=shopping.status!=='loading';
 const fail=()=>toast({message:'لم يتم تأكيد تعديل السلة. راجع حالة المزامنة وأعد المحاولة.',tone:'warning'});
 const setQuantity=(id:string,n:number)=>{void shopping.setQuantity(id,n).catch(fail)};
 const hold=useQuery({queryKey:orderKeys.hold(userId??''),enabled:!!userId,queryFn:({signal})=>loadActiveCheckout(getAuthClient(),signal),staleTime:0,gcTime:0});
 const resume=()=>router.push('/checkout');
 const resumePanel=userId&&hold.data?<Surface><SectionHeading title="أكمل عملية الشراء"/><Notice>لديك حجز شراء قائم. تابع الدفع أو ألغ الحجز من صفحة إتمام الطلب قبل إنشاء طلب جديد.</Notice><Button label="متابعة الدفع" onPress={resume}/></Surface>:userId&&hold.isError?<Surface><Notice>تعذر التحقق من عملية الشراء السابقة.</Notice><Button label="إعادة المحاولة" variant="secondary" onPress={()=>void hold.refetch()}/></Surface>:null;
 const ids=lines.map(l=>l.variantId).sort();
 const quote=useQuery({queryKey:catalogKeys.cart(regionId,currency,ids),enabled:hydrated&&!!regionId&&!!ids.length,staleTime:0,queryFn:({signal})=>{if(!client)throw Error('configuration');return loadCartOffers(client,regionId!,currency,ids,signal)}});
 const current=!regionId?null:quote.data?{offers:quote.data,error:quote.isError}:quote.isPending&&!quote.isError?null:{offers:[],error:quote.isError};
 const label=(value:string)=> <AppText style={{color:colors.muted,textAlign:'right',lineHeight:22}}>{value}</AppText>;
 const totals=cartTotals(lines,current&&!current.error?current.offers:[],currency);
 const canContinue=shopping.canWrite&&!!regionId&&totals.complete&&quote.isSuccess&&!quote.isFetching;
 const undo=async()=>{if(!removed.length||!shopping.canWrite)return;try{await shopping.restoreMissing(removed);setRemoved([])}catch{fail()}};
 const remove=async(line:CartLine)=>{if(!shopping.canWrite)return;try{await shopping.setQuantity(line.variantId,0);setRemoved([{...line}])}catch{fail()}};
 const clear=async()=>{if(!shopping.canWrite)return;try{await shopping.clearCart();setRemoved(lines.map(l=>({...l})));setClearOpen(false)}catch{fail()}};
 const undoPanel=removed.length>0?<View className="flex-row-reverse items-center gap-2 rounded-xl px-3 py-1" style={{backgroundColor:colors.infoSurface}}><AppText style={{flex:1,color:colors.info,fontSize:13,textAlign:'right'}} accessibilityLiveRegion="polite">{removed.length===1?'تمت إزالة المنتج':'تمت إزالة المنتجات'}</AppText><Button label="تراجع" variant="ghost" size="compact" disabled={!shopping.canWrite} onPress={()=>void undo()}/><Pressable accessibilityRole="button" accessibilityLabel="إخفاء التراجع" onPress={()=>setRemoved([])} style={{width:44,height:44,alignItems:'center',justifyContent:'center'}}><Icon name="close" size={18} color={colors.info}/></Pressable></View>:null;
 const pendingHold=!!userId&&(hold.isPending||hold.isFetching||hold.isError||!!hold.data);
 const footer=hydrated&&lines.length>0&&!hold.data?<View testID="cart-checkout-footer" className="gap-2 px-4 py-3" style={{backgroundColor:colors.surface,borderTopWidth:1,borderColor:colors.border}}>
 <View className="flex-row-reverse items-center justify-between gap-3"><View className="min-w-0 flex-1"><AppText style={{fontSize:12,color:colors.muted,textAlign:'right'}}>المجموع قبل التوصيل</AppText><AppText style={{fontSize:21,fontWeight:'700',color:colors.link,textAlign:'right'}}>{totals.complete?formatCatalogPrice(totals.display,currency):'—'}</AppText></View><View className="flex-1 min-w-0"><Button label={!regionId?'اختيار المنطقة':pendingHold?(hold.isError?'تعذر التحقق من الحجز':'جارٍ التحقق من الحجز'):signedIn?'متابعة إتمام الطلب':'تسجيل الدخول ومتابعة الطلب'} disabled={!!regionId&&(!canContinue||pendingHold)} onPress={()=>!regionId?chooseRegion():signedIn?resume():signIn()}/></View></View>
 </View>:undefined;
 return <StoreLayout header={header} footer={footer} tabbed>
 <ShoppingStatusPanel allowGuestImport/>
 {!hydrated?<ActivityIndicator color={colors.link}/>:<>
 {undoPanel}{resumePanel}
 {!lines.length?shopping.status==='ready'?<EmptyState title="سلتك فارغة" description="أضف المنتجات التي ترغب في شرائها." icon="cart" action={{label:'متابعة التسوق',onPress:continueShopping}}/>:null:<>
 <View className="flex-row-reverse items-center justify-between gap-2"><AppText accessibilityRole="header" style={{fontSize:18,fontWeight:'700',color:colors.text,textAlign:'right'}}>{lines.reduce((n,l)=>n+l.quantity,0)+' قطعة في السلة'}</AppText><Button label="إفراغ السلة" variant="ghost" size="compact" icon="trash" disabled={!shopping.canWrite} onPress={()=>setClearOpen(true)}/></View>
 {!regionId?<Surface><Notice>منتجاتك محفوظة. اختر منطقة التسوق لحساب الأسعار والتوصيل قبل إتمام الطلب.</Notice></Surface>:!current?<Skeleton style={{height:60}}/>:current.error?<EmptyState title="تعذر تحديث الأسعار" description="لا يمكن تأكيد الأسعار حالياً." action={{label:'إعادة المحاولة',onPress:()=>void quote.refetch()}}/>:null}
 {quote.isFetching&&current&&<Notice>جارٍ تحديث الأسعار والتوفر…</Notice>}
 <View style={{flexDirection:width>=850?'row-reverse':'column',alignItems:'flex-start',gap:16}}>
 <View className="gap-3 min-w-0" style={{width:width>=850?undefined:'100%',flex:width>=850?1:undefined}}>
 {totals.rows.map(({line,offer,subtotal})=><View key={line.variantId} className="rounded-2xl p-3 gap-3" style={{backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border}}>
 <View className="flex-row-reverse items-start gap-3">
 <Pressable accessibilityRole="button" accessibilityLabel={offer?'عرض '+offer.product_name:'منتج محفوظ'} disabled={!offer||!onOpenProduct} onPress={()=>offer&&onOpenProduct?.(offer)} className="w-24 h-24 rounded-xl overflow-hidden items-center justify-center" style={{backgroundColor:colors.background}}><ProductImage source={offer?.image_url?{uri:offer.image_url}:undefined} label={offer?.product_name}/></Pressable>
 <View className="flex-1 min-w-0 gap-1"><AppText numberOfLines={2} style={{fontSize:15,fontWeight:'700',color:colors.text,textAlign:'right'}}>{offer?.product_name??(regionId&&current&&!current.error?'منتج غير متاح في المنطقة':'منتج محفوظ في السلة')}</AppText>{offer&&<><AppText style={{fontSize:12,color:colors.muted,textAlign:'right'}}>{offer.variant_name}</AppText><AppText style={{fontSize:14,color:colors.muted,textAlign:'right'}}>{formatCatalogPrice(offer.display_price,currency)}</AppText></>}</View>
 <Pressable accessibilityRole="button" accessibilityLabel="إزالة المنتج" disabled={!shopping.canWrite} onPress={()=>void remove(line)} style={{width:44,height:44,alignItems:'center',justifyContent:'center'}}><Icon name="trash" size={20} color={colors.danger}/></Pressable>
 </View>
 <View className="flex-row-reverse items-center justify-between gap-2"><QuantityStepper value={line.quantity} max={MAX_QUANTITY} disabled={!shopping.canWrite} onChange={q=>{if(shopping.canWrite)setQuantity(line.variantId,q)}}/><AppText style={{fontWeight:'700',fontSize:17,color:colors.link,textAlign:'left'}}>{subtotal!==null?formatCatalogPrice(subtotal,currency):'—'}</AppText></View>
 {current&&!current.error&&subtotal===null&&<Notice tone="warning">غير متاح للشراء حالياً</Notice>}
 </View>)}
 </View>
 <View className="gap-2 min-w-0" style={{width:width>=850?340:'100%'}}><Surface><SectionHeading title="ملخص الطلب"/><AmountRow label="عدد القطع" value={String(lines.reduce((n,l)=>n+l.quantity,0))}/><AmountRow label="التوصيل" value="يُحسب حسب العنوان"/><AmountRow label="المجموع قبل التوصيل" value={totals.complete?formatCatalogPrice(totals.display,currency):'—'} total/>
 {!regionId?label('اختر المنطقة لحساب إجمالي السلة.'):!totals.complete?label('حدّث الأسعار وتحقق من توفر المنتجات.'):null}{!!regionId&&!totals.complete&&<Button label="تحديث الأسعار" variant="outline" disabled={quote.isFetching} onPress={()=>void quote.refetch()}/>}
 </Surface></View></View>
 </>}
 </>}
 <ConfirmDialog open={clearOpen} title="إفراغ السلة" message="ستزال جميع المنتجات من السلة. لن يؤدي هذا إلى إلغاء أي طلب أو حجز سابق." danger confirmLabel="إفراغ السلة" onClose={()=>setClearOpen(false)} busy={shopping.status==='saving'} onConfirm={()=>void clear()}/>
 {overlays}
 </StoreLayout>;

}
