import {useRef,useState} from 'react';
import {View} from 'react-native';
import {useQuery} from '@tanstack/react-query';
import type {SupabaseClient} from '@supabase/supabase-js';
import {loadProductDetail,productDetailKeys,loadVariantPresentation} from '@overback/api';
import type {Offer} from '@overback/types';
import {useAuthStore} from '../state/app-state';
import {useCatalogState} from '../state/catalog-state';
import {MAX_LINES,MAX_QUANTITY} from '../lib/cart';
import {formatCatalogPrice} from '../lib/catalog';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {useShopping} from './shopping-provider';
import {BottomSheet,useToast} from './overlays';
import {Button,Notice} from './ui';
import {ChoiceCard,ProductImage} from './commerce-primitives';
import {Skeleton,QuantityStepper} from './design-primitives';

export function HomeQuickShop({offer,client,onClose,onDetails}:{offer:Offer;client:SupabaseClient;onClose:()=>void;onDetails:(offer:Offer)=>void}){
 const {colors}=useTheme(),shopping=useShopping(),toast=useToast();
 const actor=useAuthStore(s=>s.session?.user.id??null);
 const [chosen,setChosen]=useState<string|null>(null),[qty,setQty]=useState(1),[busy,setBusy]=useState(false);
 const lock=useRef(false);
 const detail=useQuery({queryKey:productDetailKeys.detail(offer.product_id,offer.region_id,offer.currency_code),queryFn:({signal})=>loadProductDetail(client,offer.product_id,offer.region_id,offer.currency_code,signal,process.env.EXPO_PUBLIC_OVERBACK_VARIANT_ATTRIBUTES_ENABLED==='true'),staleTime:0,refetchOnMount:'always'});
 const variants=detail.data?.variants??[];
 // The only option may be selected automatically. Never silently choose among several.
 const selected=variants.length===1?variants[0]:variants.find(v=>v.variant_id===chosen);
 const existing=selected?shopping.data.cart.find(l=>l.variantId===selected.variant_id)?.quantity??0:0;
 const enabled=process.env.EXPO_PUBLIC_OVERBACK_VARIANT_PRESENTATION_ENABLED==='true';
 const presentation=useQuery({queryKey:['catalog','variant-presentation',offer.product_id,offer.region_id,offer.currency_code],enabled,queryFn:({signal})=>loadVariantPresentation(client,offer.product_id,offer.region_id,offer.currency_code,signal),staleTime:0,refetchOnMount:'always'});
 const media=presentation.data?.find(v=>v.id===selected?.variant_id);
 const remaining=Math.max(0,Math.min(MAX_QUANTITY,enabled?media?.max_quantity??0:MAX_QUANTITY)-existing),max=Math.max(1,remaining),quantity=Math.min(qty,max);
 const image=media?.image_url??(selected??offer).image_url;
 const allowed=remaining>0&&(!enabled||presentation.isSuccess&&!presentation.isFetching&&presentation.fetchStatus!=='paused'&&!!media)&&!!selected&&selected.in_stock===true&&!detail.isFetching&&!detail.isError&&shopping.canWrite&&!busy&&existing+quantity<=MAX_QUANTITY&&(existing>0||shopping.data.cart.length<MAX_LINES);
 async function add(){
  if(!allowed||!selected||lock.current)return;
  const current=useCatalogState.getState();
  if(current.regionId!==offer.region_id||current.currency!==offer.currency_code||useAuthStore.getState().session?.user.id!==(actor??undefined))return;
  lock.current=true;setBusy(true);
  try{if(enabled){const fresh=await presentation.refetch();if(fresh.isError||(fresh.data?.find(v=>v.id===selected.variant_id)?.max_quantity??0)<existing+quantity||useAuthStore.getState().session?.user.id!==(actor??undefined)||useCatalogState.getState().regionId!==offer.region_id||useCatalogState.getState().currency!==offer.currency_code){toast({message:'تغيّر التوفر. راجع الكمية.',tone:'warning'});return}}await shopping.addQuantity(selected.variant_id,quantity);toast({message:'أضيف المنتج إلى السلة',tone:'success',placement:'top'});onClose()}
  catch{toast({message:'لم يتم تأكيد الإضافة. راجع حالة السلة.',tone:'warning'})}
  finally{lock.current=false;setBusy(false)}
 }
 return <BottomSheet open title="إضافة إلى السلة" dismissible={!busy} onClose={onClose}>
 <View className="flex-row-reverse items-center gap-3"><View className="size-20 rounded-xl overflow-hidden p-1" style={{backgroundColor:colors.background}}><ProductImage source={image?{uri:image}:undefined}/></View><View className="flex-1 min-w-0 gap-1"><AppText className="text-base text-right" style={{color:colors.text,fontWeight:'700'}}>{offer.product_name}</AppText>{selected&&<AppText className="text-right" style={{color:colors.link,fontWeight:'700'}}>{formatCatalogPrice(selected.display_price,offer.currency_code)}</AppText>}</View></View>
 {detail.isFetching?<Skeleton style={{height:90}}/>:detail.isError?<><Notice>تعذر التحقق من السعر والتوفر.</Notice><Button label="إعادة المحاولة" onPress={()=>void detail.refetch()}/></>:!variants.length?<Notice>لا توجد خيارات متاحة في المنطقة الحالية.</Notice>:<>
 {variants.length>1&&<><AppText className="text-sm text-right" style={{color:colors.text,fontWeight:'700'}}>اختر الخيار المناسب</AppText>{variants.map(v=><ChoiceCard key={v.variant_id} title={v.variant_name||'قياسي'} description={formatCatalogPrice(v.display_price,v.currency_code)+(v.in_stock?'':' · غير متوفر')} selected={selected?.variant_id===v.variant_id} disabled={busy} onPress={()=>{setChosen(v.variant_id);setQty(1)}}/>)}</>}
 {selected&&!selected.in_stock&&<Notice>هذا الخيار غير متوفر حالياً.</Notice>}
 {selected&&<View className="flex-row-reverse items-center justify-between"><AppText style={{color:colors.text}}>الكمية</AppText><QuantityStepper value={quantity} max={max} disabled={busy||remaining===0} onChange={setQty}/></View>}
 {enabled&&presentation.isError&&<><Notice>تعذر التحقق من الكمية.</Notice><Button label="إعادة التحقق" onPress={()=>void presentation.refetch()}/></>}
 {enabled&&selected&&presentation.isSuccess&&remaining===0&&<Notice>لا توجد كمية إضافية متاحة.</Notice>}
 {!shopping.canWrite&&<Notice>تحقق من مزامنة السلة أولاً.</Notice>}
 {existing>=MAX_QUANTITY&&<Notice>بلغت الحد الأعلى لهذا الخيار في السلة.</Notice>}
 </>}
 <Button label="إضافة إلى السلة" icon="bag" disabled={!allowed} busy={busy} onPress={()=>void add()}/>
 <Button label="تفاصيل المنتج" variant="ghost" disabled={busy} onPress={()=>{onClose();onDetails(selected??offer)}}/>
 </BottomSheet>;
}
