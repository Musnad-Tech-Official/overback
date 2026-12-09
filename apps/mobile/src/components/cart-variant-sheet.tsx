import {useState,useRef} from 'react';
import {View} from 'react-native';
import {useQuery,useQueryClient} from '@tanstack/react-query';
import {loadProductDetail,loadVariantPresentation} from '@overback/api';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {Offer} from '@overback/types';
import {MAX_QUANTITY,type CartLine} from '../lib/cart';
import {quantityContractEnabled,shoppingContext} from '../lib/shopping-stock';
import {formatCatalogPrice} from '../lib/catalog';
import {useShopping} from './shopping-provider';
import {BottomSheet,useToast} from './overlays';
import {Button,Notice} from './ui';
import {ChoiceCard,ProductImage} from './commerce-primitives';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
import {Skeleton} from './design-primitives';
export function CartVariantSheet({client,offer,line,onClose}:{client:SupabaseClient;offer:Offer;line:CartLine;onClose:()=>void}){
 const shopping=useShopping(),qc=useQueryClient(),toast=useToast(),{colors}=useTheme(),[id,setId]=useState(line.variantId),[busy,setBusy]=useState(false),lock=useRef(false);
 const key=['catalog','cart-edit-variant',offer.product_id,offer.region_id,offer.currency_code];
 const query=useQuery({queryKey:key,queryFn:async({signal})=>{
  const detail=await loadProductDetail(client,offer.product_id,offer.region_id,offer.currency_code,signal);
  const presentation=quantityContractEnabled?await loadVariantPresentation(client,offer.product_id,offer.region_id,offer.currency_code,signal):null;
  return {variants:detail.variants,presentation};
 },staleTime:0});
 const selected=query.data?.variants.find(v=>v.variant_id===id),existing=shopping.data.cart.find(r=>r.variantId===id)?.quantity??0,needed=id===line.variantId?line.quantity:existing+line.quantity;
 const limit=selected?.in_stock===true?(quantityContractEnabled?query.data?.presentation?.find(v=>v.id===id)?.max_quantity??0:MAX_QUANTITY):0;
 const canSave=!!selected&&id!==line.variantId&&needed<=Math.min(limit,MAX_QUANTITY)&&shopping.canWrite&&!busy&&query.isSuccess&&!query.isFetching&&query.fetchStatus!=='paused';
 async function save(){
  if(!canSave||!selected||lock.current)return;
  lock.current=true;setBusy(true);const current=shoppingContext(offer.region_id,offer.currency_code);
  try{const fresh=await qc.fetchQuery({queryKey:key,queryFn:async({signal})=>{const detail=await loadProductDetail(client,offer.product_id,offer.region_id,offer.currency_code,signal);const presentation=quantityContractEnabled?await loadVariantPresentation(client,offer.product_id,offer.region_id,offer.currency_code,signal):null;return {variants:detail.variants,presentation}},staleTime:0});
   const row=fresh.variants.find(v=>v.variant_id===id);const max=quantityContractEnabled?fresh.presentation?.find(v=>v.id===id)?.max_quantity??0:MAX_QUANTITY;
   if(!current()||!row?.in_stock||row.display_price!==selected.display_price||needed>max){toast({message:'تغيّر السعر أو التوفر. راجع الخيار الجديد.',tone:'warning',placement:'top'});return}
   await shopping.replaceCartOption(line,id,max);toast({message:'تم تعديل الخيار',tone:'success',placement:'top'});onClose();
  }catch{toast({message:'تعذر تعديل الخيار. لم يُؤكد التغيير.',tone:'warning',placement:'top'})}finally{lock.current=false;setBusy(false)}
 }
 return <BottomSheet open title="تعديل الخيار" dismissible={!busy} onClose={onClose}><View className="flex-row-reverse items-center gap-2"><View className="size-20 rounded-xl overflow-hidden" style={{backgroundColor:colors.background}}><ProductImage source={(selected??offer).image_url?{uri:(selected??offer).image_url!}:undefined}/></View><View className="flex-1 min-w-0 gap-1"><AppText className="text-right" style={{color:colors.text,fontWeight:'700'}}>{offer.product_name}</AppText><AppText className="text-right" style={{color:colors.link}}>{formatCatalogPrice((selected??offer).display_price,offer.currency_code)}</AppText><AppText className="text-right text-xs" style={{color:colors.muted}}>{'الكمية: '+line.quantity}</AppText></View></View>
 {query.isPending?<Skeleton style={{height:80}}/>:query.isError?<><Notice>تعذر تحميل الخيارات.</Notice><Button label="إعادة المحاولة" onPress={()=>void query.refetch()}/></>:query.data.variants.map(v=><ChoiceCard key={v.variant_id} title={v.variant_name||'قياسي'} description={formatCatalogPrice(v.display_price,v.currency_code)+(v.in_stock?'':' · غير متوفر')} selected={id===v.variant_id} disabled={busy||!v.in_stock} onPress={()=>setId(v.variant_id)}/>)}
 {selected&&id!==line.variantId&&needed>Math.min(limit,MAX_QUANTITY)&&<Notice tone="warning">الكمية المطلوبة غير متاحة لهذا الخيار.</Notice>}{existing>0&&id!==line.variantId&&<Notice>هذا الخيار موجود في السلة، وستُدمج الكميتان عند الحفظ.</Notice>}
 <Button label="حفظ التعديل" disabled={!canSave} busy={busy} onPress={()=>void save()}/></BottomSheet>
}
