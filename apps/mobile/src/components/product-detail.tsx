import {previewActor,previewOf,rememberSavedPreviews} from '../lib/saved-product-preview';
import {useRef,useState,type ReactNode} from 'react';
import {ActivityIndicator,Modal,Platform,Pressable,Share,View,useWindowDimensions} from 'react-native';
import {useQuery} from '@tanstack/react-query';
import type {SupabaseClient} from '@supabase/supabase-js';
import {loadProductDetail,productDetailKeys,loadProductReviewSummary,loadHomePriceReductions,loadOffers,loadPublicProductInformation,loadVariantPresentation} from '@overback/api';
import {useAuthStore} from '../state/app-state';
import {useCatalogState} from '../state/catalog-state';
import type {Offer} from '@overback/types';
import {discountPercent} from '@overback/utils';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {useShopping} from './shopping-provider';
import {reviewedOfferStatus} from '../lib/reviewed-offer';
import {shoppingContext} from '../lib/shopping-stock';
import {MAX_LINES,MAX_QUANTITY,cartTotals} from '../lib/cart';
import {formatCatalogPrice} from '../lib/catalog';
import {Price} from './price';
import {QuantityStepper,StatusBadge} from './design-primitives';
import {Icon} from './icons';
import {StoreLayout,Surface,IconAction,SectionHeading,AppBar,StickyActionBar} from './store-layout';
import {Button,Notice} from './ui';
import {Accordion} from './accordion';
import {ComparisonPanel,useComparison,useComparisonPolicy} from './product-comparison';
import {BottomSheet,ConfirmDialog,useToast} from './overlays';
import {ProductReviews} from './product-reviews';
import {ProductGallery} from './product-gallery';
import {ProductVariants} from './product-variants';
import {ProductCard} from './storefront';
import {HomeProductRail} from './home-discovery';
export function ProductDetail({initial,client,regionName,favorites,onFavorite,onClose,onCart,standalone=false,onChooseRegion,requestedUnavailable=false,regionOverlay,onCategory,onRelated}:{initial:Offer;client:SupabaseClient|null;regionName:string;favorites:string[];onFavorite:(id:string)=>void;onClose:()=>void;onCart:()=>void;standalone?:boolean;onChooseRegion?:()=>void;requestedUnavailable?:boolean;regionOverlay?:ReactNode;onCategory?:(id:string)=>void;onRelated?:(o:Offer)=>void}){
 const {colors}=useTheme(),{width}=useWindowDimensions();
 const shopping=useShopping(),cart={lines:shopping.data.cart,hydrated:shopping.canWrite},toast=useToast();
 const comparison=useComparison(),[compareOpen,setCompareOpen]=useState(false),[replaceComparison,setReplaceComparison]=useState(false);
 const compareAllowed=useComparisonPolicy(client,initial.category_id);
 const [variantId,setVariantId]=useState(initial.variant_id),[qty,setQty]=useState(1),[deliveryOpen,setDeliveryOpen]=useState(false),[fullDescription,setFullDescription]=useState(false);
 const detail=useQuery({queryKey:productDetailKeys.detail(initial.product_id,initial.region_id,initial.currency_code),enabled:!!client,queryFn:({signal})=>loadProductDetail(client!,initial.product_id,initial.region_id,initial.currency_code,signal,process.env.EXPO_PUBLIC_OVERBACK_VARIANT_ATTRIBUTES_ENABLED==='true',process.env.EXPO_PUBLIC_OVERBACK_CUSTOM_OPTIONS_ENABLED==='true'),staleTime:30000});
 const variants=detail.data?.variants??[],selected=variants.find(v=>v.variant_id===variantId);
 const display=selected??initial;
 const presentationEnabled=process.env.EXPO_PUBLIC_OVERBACK_VARIANT_PRESENTATION_ENABLED==='true';
 const presentation=useQuery({queryKey:['catalog','variant-presentation',display.product_id,display.region_id,display.currency_code],enabled:!!client&&presentationEnabled,queryFn:({signal})=>loadVariantPresentation(client!,display.product_id,display.region_id,display.currency_code,signal),staleTime:0,refetchOnMount:'always',refetchOnWindowFocus:true});
 const media=presentation.data?.find(v=>v.id===variantId);
 const images=[...new Set([media?.image_url??display.image_url,...(detail.data?.details?.gallery_urls??[])].filter((v):v is string=>!!v))];
 const information=useQuery({queryKey:['catalog','public-product-information',display.product_id],enabled:!!client&&process.env.EXPO_PUBLIC_OVERBACK_PRODUCT_INFORMATION_ENABLED==='true',queryFn:({signal})=>loadPublicProductInformation(client!,display.product_id,signal),staleTime:60000});
 const summary=useQuery({queryKey:['product-reviews',display.product_id,'summary'],enabled:!!client&&process.env.EXPO_PUBLIC_OVERBACK_REVIEWS_ENABLED==='true',queryFn:({signal})=>loadProductReviewSummary(client!,display.product_id,signal)});
 const reductions=useQuery({queryKey:['catalog','price-reductions',display.region_id],enabled:!!client&&display.currency_code==='YER'&&process.env.EXPO_PUBLIC_OVERBACK_HOME_SIGNALS_ENABLED==='true',queryFn:({signal})=>loadHomePriceReductions(client!,display.region_id,signal),staleTime:30000});
 const previous=selected&&reductions.isSuccess&&!reductions.isError?reductions.data.find(r=>r.offer.variant_id===selected.variant_id&&r.offer.display_price===selected.display_price&&r.offer.region_id===selected.region_id)?.previousYER:undefined;
 const discount=previous&&selected?discountPercent(previous,selected.display_price):0;
 const related=useQuery({queryKey:['catalog','related',display.category_id,display.product_id,display.region_id,display.currency_code],enabled:!!client&&!!onRelated,queryFn:({signal})=>loadOffers(client!,{regionId:display.region_id,currency:display.currency_code,category:display.category_id,search:'',sort:'new',inStock:true,favorites:null},0,signal),staleTime:60000});
 const relatedOffers=[...new Map((related.data?.rows??[]).filter(o=>o.product_id!==display.product_id&&o.category_id===display.category_id&&o.region_id===display.region_id&&o.currency_code===display.currency_code&&o.in_stock).map(o=>[o.product_id,o])).values()].slice(0,6);
 const [adding,setAdding]=useState(false),addLock=useRef(false);
 const [variantAcknowledged,setVariantAcknowledged]=useState(!requestedUnavailable);
 const existing=cart.lines.find(l=>l.variantId===variantId)?.quantity??0;
 const available=presentationEnabled?(media?.max_quantity??0):MAX_QUANTITY;
 const remaining=Math.max(0,Math.min(MAX_QUANTITY,available)-existing),max=Math.max(1,remaining),quantity=Math.min(qty,max);
 const canAdd=remaining>0&&(!presentationEnabled||presentation.isSuccess&&!presentation.isFetching&&presentation.fetchStatus!=='paused'&&!!media)&&variantAcknowledged&&!adding&&!!selected&&selected.in_stock&&cart.hydrated&&!detail.isError&&!detail.isFetching&&detail.fetchStatus!=='paused'&&existing+quantity<=MAX_QUANTITY&&(existing>0||cart.lines.length<MAX_LINES);
 const subtotal=selected?cartTotals([{variantId:selected.variant_id,quantity}],[selected],selected.currency_code):null;
 const text=(s:string)=> <AppText style={{color:colors.muted,textAlign:'right',lineHeight:21}}>{s}</AppText>;
 async function add(){
  if(!canAdd||!selected||addLock.current)return;
  const actor=useAuthStore.getState().session?.user.id,context=useCatalogState.getState();
  if(context.regionId!==selected.region_id||context.currency!==selected.currency_code)return;
  const currentContext=shoppingContext(selected.region_id,selected.currency_code);
  addLock.current=true;setAdding(true);
  try{
   const [fresh,availability]=await Promise.all([detail.refetch(),presentationEnabled?presentation.refetch():Promise.resolve(null)]);
   if(!currentContext())return;
   const row=fresh.data?.variants.find(v=>v.variant_id===selected.variant_id);
   const status=fresh.isError||fresh.fetchStatus==='paused'?'unavailable':reviewedOfferStatus(selected,row);
   const limit=availability?.data?.find(v=>v.id===selected.variant_id)?.max_quantity??0;
   if(status!=='ready'||(presentationEnabled&&(!availability||availability.isError||availability.fetchStatus==='paused'||limit<existing+quantity))){
    toast({message:status==='changed'?'تغيّر سعر المنتج. راجع السعر المحدّث قبل الإضافة.':'تغيّر التوفر أو تعذر التحقق منه. راجع الخيار والكمية قبل الإضافة.',tone:'warning',placement:'top'});return;
   }
   if(!currentContext())return;
   await shopping.addQuantity(selected.variant_id,quantity,existing);
   if(currentContext())toast({message:'أضيفت الكمية إلى السلة',tone:'success',placement:'top'});
  }catch{if(useAuthStore.getState().session?.user.id===actor&&currentContext())toast({message:'لم يتم تأكيد الإضافة. راجع حالة السلة وأعد المحاولة.',tone:'warning',placement:'top'})}
  finally{addLock.current=false;setAdding(false)}
 }

 const count=cart.lines.reduce((n,l)=>n+l.quantity,0);
 const share=async()=>{const url='https://overback-web.vercel.app/product?id='+encodeURIComponent(display.product_id);try{if(Platform.OS==='web'&&typeof navigator!=='undefined'){if(typeof navigator.share==='function')await navigator.share({title:display.product_name,url});else if(navigator.clipboard){await navigator.clipboard.writeText(url);toast({message:'تم نسخ رابط المنتج',tone:'success',placement:'top'})}else throw Error('sharing unavailable')}else await Share.share({message:display.product_name+' — '+url})}catch(error){if(error instanceof Error&&error.name==='AbortError')return;toast({message:'تعذرت مشاركة الرابط.',tone:'warning',placement:'top'})}};
 const header=<AppBar testID="product-header" title="تفاصيل المنتج" back={{label:'إغلاق تفاصيل المنتج',onPress:onClose}} action={<View className="flex-row-reverse items-center"><IconAction icon="share" label="مشاركة المنتج" onPress={()=>void share()}/>
 <View className="relative"><IconAction icon="cart" label="فتح السلة" onPress={onCart}/>{count>0&&<View pointerEvents="none" className="absolute right-0 top-0 min-w-[17px] h-[17px] px-1 rounded-full items-center justify-center" style={{backgroundColor:colors.link}}><AppText className="text-[10px]" style={{color:'#FFFFFF'}}>{count>99?'99+':count}</AppText></View>}</View>
 </View>}/>;
 const footer=<StickyActionBar testID="product-purchase-footer">
 <View className="flex-row-reverse items-center gap-3"><View className="min-w-24"><AppText style={{color:colors.muted,fontSize:12,textAlign:'right'}}>الإجمالي</AppText><Price size={17} label={subtotal?.complete?formatCatalogPrice(subtotal.display,display.currency_code):'—'}/></View><View className="flex-1 min-w-0"><Button icon="bag" label="إضافة إلى السلة" busy={adding} disabled={!canAdd} onPress={add}/></View></View>
 </StickyActionBar>;
 const screen=<StoreLayout header={header} footer={footer}>
 <View className={width>=850?'flex-row-reverse items-start gap-4':'gap-2'}>
 <View className={width>=850?'flex-1 min-w-0':'w-full shrink-0'}><ProductGallery images={images} name={display.product_name} favorite={favorites.includes(variantId)} disabled={!shopping.canWrite||adding} onFavorite={()=>{if(display.variant_id===variantId&&!favorites.includes(variantId))void rememberSavedPreviews(previewActor(),[previewOf(display)]);onFavorite(variantId)}}/></View>
 <View testID="product-information" className={width>=850?'flex-1 min-w-0 gap-3':'w-full gap-2'}><View className="gap-2 rounded-2xl p-3" style={{backgroundColor:colors.surface}}>
 <Pressable accessibilityRole="button" accessibilityLabel={'تصفح '+display.category_name} disabled={!onCategory} onPress={()=>onCategory?.(display.category_id)} className="self-end min-h-8 justify-center"><AppText className="text-sm text-right" style={{color:colors.link}}>{display.category_name}</AppText></Pressable>
 <AppText style={{fontSize:20,fontWeight:'700',color:colors.text,textAlign:'right'}}>{display.product_name}</AppText>
 <View className="flex-row-reverse flex-wrap items-center justify-between gap-2"><Price size={24} label={formatCatalogPrice(display.display_price,display.currency_code)}/><StatusBadge label={detail.isFetching?'جارٍ التحقق من التوفر':selected?selected.in_stock?'متوفر':'غير متوفر':'التوفر غير مؤكد'} tone={selected?.in_stock&&!detail.isFetching?'success':'neutral'}/></View>
 {previous&&discount>0&&<View className="flex-row-reverse items-center gap-2"><Price size={14} previous label={formatCatalogPrice(previous,'YER')}/><StatusBadge label={'انخفاض '+discount+'%'} tone="success"/></View>}
 {summary.isSuccess&&summary.data.count!=='0'&&<AppText className="text-sm text-right" style={{color:colors.link}}>{'★ '+summary.data.average+' / 5 · '+summary.data.count+' تقييم'}</AppText>}
 <View className="flex-row-reverse items-center justify-between gap-2"><View className="flex-1 flex-row-reverse items-center gap-1"><Icon name="pin" size={16} color={colors.link}/>{text('التوصيل إلى '+regionName)}</View>{onChooseRegion&&<Button label="تغيير المنطقة" variant="ghost" disabled={adding} onPress={onChooseRegion}/>}</View>
 {!variantAcknowledged&&<View className="gap-2"><Notice tone="warning">الخيار الذي فتحته غير متاح هنا. راجع الخيار المعروض وسعره قبل الإضافة.</Notice><Button label="اختيار الخيار المعروض" variant="secondary" disabled={!selected||detail.isFetching} onPress={()=>setVariantAcknowledged(true)}/></View>}
 {detail.fetchStatus==='paused'&&<Notice tone="warning">الاتصال غير متاح. يجب التحقق من السعر والتوفر قبل الإضافة.</Notice>}
 {detail.isPending?<ActivityIndicator color={colors.link}/>:detail.isError?<><Notice>تعذر تحديث تفاصيل المنتج. لا يمكن إضافة الكميات الآن.</Notice><Button label="إعادة المحاولة" variant="secondary" onPress={()=>void detail.refetch()}/></>:!selected?<Notice>هذا الخيار غير متاح في المنطقة الحالية. اختر خياراً متاحاً.</Notice>:null}
 <ProductVariants variants={variants} attributes={detail.data?.attributes??[]} customAttributes={detail.data?.customAttributes??[]} presentation={presentation.data??[]} selectedId={variantId} disabled={adding||detail.isFetching} onSelect={v=>{setVariantId(v);setQty(1);setVariantAcknowledged(true)}}/>
 <View className="flex-row-reverse items-center justify-between"><AppText style={{color:colors.text,fontWeight:'700'}}>الكمية</AppText><QuantityStepper compact value={quantity} max={max} disabled={adding||!selected||!selected.in_stock||remaining===0} onChange={setQty}/></View>
 {compareAllowed&&<View className="gap-1"><Button label={comparison.items.includes(variantId)?'إزالة من المقارنة':comparison.categoryId&&comparison.categoryId!==display.category_id?'بدء مقارنة جديدة':'إضافة إلى المقارنة'} variant="ghost" disabled={!selected||detail.isFetching||comparison.categoryId===display.category_id&&!comparison.items.includes(variantId)&&comparison.items.length>=3} onPress={()=>{if(comparison.categoryId&&comparison.categoryId!==display.category_id&&comparison.items.length)setReplaceComparison(true);else comparison.toggle(variantId,display.category_id)}}/>{comparison.categoryId===display.category_id&&comparison.items.length===1&&<AppText style={{color:colors.muted,textAlign:'right',fontSize:12}}>اختر منتجاً آخر من نفس التصنيف للمقارنة.</AppText>}{comparison.categoryId===display.category_id&&comparison.items.length>=2&&<Button label={'عرض المقارنة ('+comparison.items.length+')'} variant="outline" onPress={()=>setCompareOpen(true)}/>}</View>}
 {presentationEnabled&&presentation.isError&&<><Notice>تعذر التحقق من الكمية المتاحة.</Notice><Button label="إعادة التحقق" variant="ghost" onPress={()=>void presentation.refetch()}/></>}
 {presentationEnabled&&presentation.isSuccess&&remaining===0&&<AppText className="text-xs text-right" style={{color:colors.warning}}>لا تتوفر كمية إضافية لهذا الخيار حالياً.</AppText>}
 {existing>=MAX_QUANTITY&&<Notice>بلغت الحد الأعلى لهذا المنتج في السلة.</Notice>}{existing>0&&<AppText className="text-xs text-right" style={{color:colors.success}}>{existing+' قطعة من هذا الخيار في السلة'}</AppText>}
 </View>
 <Surface><View className="flex-row-reverse items-center gap-2"><Icon name="truck" size={22} color={colors.link}/><View className="flex-1"><AppText className="text-sm text-right" style={{color:colors.text,fontWeight:'700'}}>التوصيل إلى {regionName}</AppText><AppText className="text-xs text-right" style={{color:colors.muted}}>{detail.data?.areas.length?detail.data.areas.length+' مناطق توصيل متاحة':'الرسوم حسب العنوان'}</AppText></View><Pressable accessibilityRole="button" onPress={()=>setDeliveryOpen(true)} className="min-h-11 justify-center px-1"><AppText className="text-sm" style={{color:colors.link}}>عرض الرسوم</AppText></Pressable></View></Surface>
 </View></View>
 {!!display.description&&<Surface><SectionHeading title="وصف المنتج"/><AppText numberOfLines={fullDescription?undefined:4} className="text-sm leading-[24px] text-right" style={{color:colors.text}}>{display.description}</AppText>{display.description.length>140&&<Button label={fullDescription?'عرض أقل':'عرض المزيد'} variant="ghost" onPress={()=>setFullDescription(v=>!v)}/>}</Surface>}
 {!!detail.data?.details?.specifications.length&&<Accordion title="المواصفات" initialOpen>{detail.data.details.specifications.map((s,i)=>{const split=s.indexOf(':');return <View key={i} className="flex-row-reverse items-start gap-3 border-b py-2" style={{borderColor:colors.border}}><AppText className="flex-1 text-sm text-right" style={{color:colors.muted}}>{split>=0?s.slice(0,split).trim():s}</AppText>{split>=0&&<AppText className="flex-1 text-sm text-right" style={{color:colors.text,fontWeight:'700'}}>{s.slice(split+1).trim()}</AppText>}</View>})}</Accordion>}
 <BottomSheet open={deliveryOpen} title="مناطق ورسوم التوصيل" onClose={()=>setDeliveryOpen(false)}>
 {detail.data?.areas.length?<>{text('مناطق التوصيل المفعلة في '+regionName)}{detail.data.areas.map(a=><View key={a.id} className="flex-row-reverse items-center justify-between gap-2 py-2 border-b" style={{borderColor:colors.border}}>{text(a.name_ar)}{text(formatCatalogPrice(a.fee_yer,'YER'))}</View>)}{text('تحدد الرسوم النهائية حسب العنوان والعملة عند إتمام الشراء.')}</>:text(detail.isFetching?'جارٍ التحقق من التوصيل…':'لا توجد مناطق توصيل مؤكدة حالياً.')}
 </BottomSheet>
 {information.isSuccess&&information.data?.return_policy&&<Accordion title="سياسة الإرجاع"><AppText className="text-sm leading-[23px] text-right" style={{color:colors.text}}>{information.data.return_policy.allowed?'يمكن طلب الإرجاع خلال '+information.data.return_policy.days+' يوم من الاستلام، وفق شروط المتجر وأهلية الطلب.':'الإرجاع غير متاح وفق السياسة الحالية لهذا المنتج.'}</AppText>{information.data.return_policy.allowed&&text(information.data.return_policy.refund_delivery?'تشمل السياسة رسوم التوصيل عند انطباق الشروط.':'رسوم التوصيل غير مشمولة في سياسة الإرجاع الحالية.')}{text('يتم التحقق من أهلية الطلب الفعلية عند طلب الإرجاع.')}</Accordion>}
 {process.env.EXPO_PUBLIC_OVERBACK_REVIEWS_ENABLED==='true'&&client&&<ProductReviews key={display.product_id} client={client} product={display.product_id} buckets={information.isSuccess?information.data?.ratings:undefined}/>}
 {related.isError&&<Surface><SectionHeading title="قد يعجبك أيضاً"/><Button label="إعادة تحميل المنتجات المرتبطة" variant="ghost" onPress={()=>void related.refetch()}/></Surface>}
 {!!relatedOffers.length&&<View className="gap-2"><SectionHeading title="قد يعجبك أيضاً"/><HomeProductRail>{relatedOffers.map(o=><ProductCard key={o.product_id} compact name={o.product_name} priceLabel={formatCatalogPrice(o.display_price,o.currency_code)} image={o.image_url?{uri:o.image_url}:undefined} available={o.in_stock} favorite={favorites.includes(o.variant_id)} favoriteDisabled={!shopping.canWrite} onFavorite={()=>{if(!favorites.includes(o.variant_id))void rememberSavedPreviews(previewActor(),[previewOf(o)]);onFavorite(o.variant_id)}} onOpen={()=>onRelated?.(o)}/>)}</HomeProductRail></View>}
 <ConfirmDialog open={replaceComparison&&compareAllowed} title="بدء مقارنة جديدة" message="ستزال اختيارات المقارنة السابقة لأنها من تصنيف مختلف." confirmLabel="بدء مقارنة جديدة" onClose={()=>setReplaceComparison(false)} onConfirm={()=>{if(selected&&compareAllowed)comparison.toggle(variantId,display.category_id,true);setReplaceComparison(false)}}/>
 <BottomSheet open={compareOpen&&compareAllowed} title="مقارنة المنتجات" onClose={()=>setCompareOpen(false)}>{client&&<ComparisonPanel client={client} region={display.region_id} currency={display.currency_code}/>}</BottomSheet>
 {regionOverlay}
 </StoreLayout>;
 return standalone?screen:<Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>{screen}</Modal>;
}
