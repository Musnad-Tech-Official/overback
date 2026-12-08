import {useEffect,useRef,useState,type ComponentRef,type ReactNode} from 'react';
import {ActivityIndicator,Modal,Pressable,ScrollView,View,useWindowDimensions} from 'react-native';
import {useQuery} from '@tanstack/react-query';
import type {SupabaseClient} from '@supabase/supabase-js';
import {loadProductDetail,productDetailKeys} from '@overback/api';
import {variantAttributeFields,variantAttributeLabels} from '@overback/validation';
import type {Offer} from '@overback/types';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {useShopping} from './shopping-provider';
import {MAX_LINES,MAX_QUANTITY,cartTotals} from '../lib/cart';
import {formatCatalogPrice,stockLabel} from '../lib/catalog';
import {Chip,QuantityStepper,StatusBadge} from './design-primitives';
import {Icon} from './icons';
import {StoreLayout,Surface,IconAction,AppBar} from './store-layout';
import {Button,Notice} from './ui';
import {Accordion} from './accordion';
import {ComparisonPanel,useComparison,useComparisonPolicy} from './product-comparison';
import {BottomSheet,ConfirmDialog,useToast} from './overlays';
import {ProductReviews} from './product-reviews';
import {ProductImage} from './commerce-primitives';
export function ProductDetail({initial,client,regionName,favorites,onFavorite,onClose,onCart,standalone=false,onChooseRegion,requestedUnavailable=false,regionOverlay}:{initial:Offer;client:SupabaseClient|null;regionName:string;favorites:string[];onFavorite:(id:string)=>void;onClose:()=>void;onCart:()=>void;standalone?:boolean;onChooseRegion?:()=>void;requestedUnavailable?:boolean;regionOverlay?:ReactNode}){
 const {colors}=useTheme(),{width}=useWindowDimensions();
 const shopping=useShopping(),cart={lines:shopping.data.cart,hydrated:shopping.canWrite},toast=useToast();
 const comparison=useComparison(),[compareOpen,setCompareOpen]=useState(false),[replaceComparison,setReplaceComparison]=useState(false);
 const compareAllowed=useComparisonPolicy(client,initial.category_id);
 const [variantId,setVariantId]=useState(initial.variant_id),[imageIndex,setImageIndex]=useState(0),[qty,setQty]=useState(1),[preview,setPreview]=useState<string|null>(null);
 const detail=useQuery({queryKey:productDetailKeys.detail(initial.product_id,initial.region_id,initial.currency_code),enabled:!!client,queryFn:({signal})=>loadProductDetail(client!,initial.product_id,initial.region_id,initial.currency_code,signal,process.env.EXPO_PUBLIC_OVERBACK_VARIANT_ATTRIBUTES_ENABLED==='true'),staleTime:30000});
 const variants=detail.data?.variants??[],selected=variants.find(v=>v.variant_id===variantId);
 const attrs=detail.data?.attributes.find(a=>a.id===variantId);
 const display=selected??initial,images=[...new Set([display.image_url,...(detail.data?.details?.gallery_urls??[])].filter((v):v is string=>!!v))];
 const gallery=useRef<ComponentRef<typeof ScrollView>>(null),[galleryWidth,setGalleryWidth]=useState(Math.min(width-24,540));
 const galleryIdentity=images.join('|');
 useEffect(()=>{setImageIndex(0);gallery.current?.scrollTo({x:0,animated:false})},[galleryIdentity,galleryWidth]);
 const [adding,setAdding]=useState(false),addLock=useRef(false);
 const [variantAcknowledged,setVariantAcknowledged]=useState(!requestedUnavailable);
 const existing=cart.lines.find(l=>l.variantId===variantId)?.quantity??0;
 const max=Math.max(1,MAX_QUANTITY-existing),quantity=Math.min(qty,max);
 const canAdd=variantAcknowledged&&!adding&&!!selected&&selected.in_stock&&cart.hydrated&&!detail.isError&&!detail.isFetching&&existing+quantity<=MAX_QUANTITY&&(existing>0||cart.lines.length<MAX_LINES);
 const subtotal=selected?cartTotals([{variantId:selected.variant_id,quantity}],[selected],selected.currency_code):null;
 const text=(s:string)=> <AppText style={{color:colors.muted,textAlign:'right',lineHeight:21}}>{s}</AppText>;
 async function add(){if(!canAdd||!selected||addLock.current)return;addLock.current=true;setAdding(true);try{await shopping.addQuantity(selected.variant_id,quantity);toast({message:'أضيفت الكمية إلى السلة',tone:'success'})}catch{toast({message:'لم يتم تأكيد الإضافة. راجع حالة السلة وأعد المحاولة.',tone:'warning'})}finally{addLock.current=false;setAdding(false)}}
 const header=<AppBar title="تفاصيل المنتج" back={{label:'إغلاق تفاصيل المنتج',onPress:onClose}} action={<IconAction icon="cart" label="فتح السلة" onPress={onCart}/>}/>;
 const footer=<View className="gap-2 px-4 py-2" style={{borderTopWidth:1,borderColor:colors.border,backgroundColor:colors.surface}}>
 <View className="flex-row-reverse items-center gap-3"><View className="min-w-24"><AppText style={{color:colors.muted,fontSize:12,textAlign:'right'}}>إجمالي الكمية</AppText><AppText style={{color:colors.link,fontWeight:'700',fontSize:19,textAlign:'right'}}>{subtotal?.complete?formatCatalogPrice(subtotal.display,display.currency_code):'—'}</AppText></View><View className="flex-1 min-w-0"><Button icon="bag" label="إضافة إلى السلة" busy={adding} disabled={!canAdd} onPress={add}/></View></View>
 </View>;
 const screen=<StoreLayout header={header} footer={footer}>
 <View style={{flexDirection:width>=850?'row-reverse':'column',gap:12}}>
 <View style={{flex:1,minWidth:0,gap:8}}>
 <View onLayout={e=>{const w=Math.floor(e.nativeEvent.layout.width);if(w>0)setGalleryWidth(w)}} style={{height:Math.min(Math.max(180,galleryWidth*.72),400),borderRadius:16,backgroundColor:colors.surface,overflow:'hidden'}}>
 {images.length?<ScrollView ref={gallery} horizontal pagingEnabled snapToInterval={galleryWidth} showsHorizontalScrollIndicator={false} style={{direction:'ltr'}} contentContainerStyle={{direction:'ltr'}} scrollEventThrottle={32} onScroll={e=>setImageIndex(Math.max(0,Math.min(images.length-1,Math.round(e.nativeEvent.contentOffset.x/Math.max(1,galleryWidth)))))}>{images.map((url,i)=><View key={url} style={{width:galleryWidth,height:'100%',padding:10}}><Pressable accessibilityRole="button" accessibilityLabel={'عرض الصورة '+(i+1)+' بحجم أكبر'} onPress={()=>setPreview(url)} style={{flex:1}}><ProductImage label={display.product_name+'، صورة '+(i+1)} source={{uri:url}}/></Pressable></View>)}</ScrollView>:<View style={{flex:1,alignItems:'center',justifyContent:'center'}}><Icon name="package" size={70} color={colors.muted}/></View>}
 <View style={{position:'absolute',left:10,top:10}}><Pressable accessibilityRole="button" accessibilityLabel={favorites.includes(variantId)?'إزالة من المفضلة':'حفظ في المفضلة'} disabled={!shopping.canWrite} onPress={()=>onFavorite(variantId)} style={{width:44,height:44,borderRadius:22,backgroundColor:colors.background,alignItems:'center',justifyContent:'center'}}><Icon name="heart" filled={favorites.includes(variantId)} color={favorites.includes(variantId)?colors.danger:colors.text}/></Pressable></View>
 {images.length>1&&<View style={{position:'absolute',bottom:9,left:0,right:0,flexDirection:'row',justifyContent:'center',gap:6}}>{images.map((url,i)=><Pressable key={url} accessibilityRole="button" accessibilityLabel={'صورة '+(i+1)} accessibilityState={{selected:i===imageIndex}} onPress={()=>{setImageIndex(i);gallery.current?.scrollTo({x:i*galleryWidth,animated:true})}} style={{height:44,minWidth:30,alignItems:'center',justifyContent:'center'}}><View style={{width:i===imageIndex?18:7,height:7,borderRadius:4,backgroundColor:i===imageIndex?colors.link:colors.border}}/></Pressable>)}</View>}
 </View></View>
 <View className="flex-1 min-w-0 gap-4"><View className="gap-3 rounded-2xl p-4" style={{backgroundColor:colors.surface}}>
 {text(display.category_name)}
 <AppText style={{fontSize:20,fontWeight:'700',color:colors.text,textAlign:'right'}}>{display.product_name}</AppText>
 <View className="flex-row-reverse flex-wrap items-center justify-between gap-2"><AppText style={{fontSize:26,fontWeight:'700',color:colors.link,textAlign:'right'}}>{formatCatalogPrice(display.display_price,display.currency_code)}</AppText><StatusBadge label={detail.isFetching?'جارٍ التحقق من التوفر':selected?stockLabel(selected.in_stock):'التوفر غير مؤكد'} tone={selected?.in_stock&&!detail.isFetching?'success':'neutral'}/></View>
 <View className="flex-row-reverse items-center justify-between gap-2"><View className="flex-1">{text('التوصيل إلى '+regionName)}</View>{onChooseRegion&&<Button label="تغيير المنطقة" variant="ghost" disabled={adding} onPress={onChooseRegion}/>}</View>
 {!variantAcknowledged&&<View className="gap-2"><Notice tone="warning">الخيار الذي فتحته غير متاح هنا. راجع الخيار المعروض وسعره قبل الإضافة.</Notice><Button label="اختيار الخيار المعروض" variant="secondary" disabled={!selected||detail.isFetching} onPress={()=>setVariantAcknowledged(true)}/></View>}
 {detail.isPending?<ActivityIndicator color={colors.link}/>:detail.isError?<><Notice>تعذر تحديث تفاصيل المنتج. لا يمكن إضافة الكميات الآن.</Notice><Button label="إعادة المحاولة" variant="secondary" onPress={()=>void detail.refetch()}/></>:!selected?<Notice>هذا المتغير غير متاح في المنطقة الحالية. اختر خياراً متاحاً.</Notice>:null}
 {variants.length>1&&<><AppText style={{color:colors.text,fontWeight:'700',textAlign:'right'}}>الخيارات المتاحة</AppText><View style={{flexDirection:'row-reverse',flexWrap:'wrap',gap:8}}>{variants.map(v=><Chip key={v.variant_id} label={v.variant_name+(v.in_stock?'':' — غير متوفر')} selected={v.variant_id===variantId} onPress={()=>{if(adding)return;setVariantId(v.variant_id);setImageIndex(0);setQty(1);setVariantAcknowledged(true)}}/>)}</View></>}
 {attrs&&variantAttributeFields.map(key=>attrs[key]?<View key={key} style={{flexDirection:'row-reverse',justifyContent:'space-between',gap:8}}>{text(variantAttributeLabels[key])}{text(attrs[key]!)}</View>:null)}
 <View style={{flexDirection:'row-reverse',alignItems:'center',justifyContent:'space-between'}}><AppText style={{color:colors.text,fontWeight:'700'}}>الكمية</AppText><QuantityStepper value={quantity} max={max} disabled={adding} onChange={setQty}/></View>
 {compareAllowed&&<View className="gap-1"><Button label={comparison.items.includes(variantId)?'إزالة من المقارنة':comparison.categoryId&&comparison.categoryId!==display.category_id?'بدء مقارنة جديدة':'إضافة إلى المقارنة'} variant="ghost" disabled={!selected||detail.isFetching||comparison.categoryId===display.category_id&&!comparison.items.includes(variantId)&&comparison.items.length>=3} onPress={()=>{if(comparison.categoryId&&comparison.categoryId!==display.category_id&&comparison.items.length)setReplaceComparison(true);else comparison.toggle(variantId,display.category_id)}}/>{comparison.categoryId===display.category_id&&comparison.items.length===1&&<AppText style={{color:colors.muted,textAlign:'right',fontSize:12}}>اختر منتجاً آخر من نفس التصنيف للمقارنة.</AppText>}{comparison.categoryId===display.category_id&&comparison.items.length>=2&&<Button label={'عرض المقارنة ('+comparison.items.length+')'} variant="outline" onPress={()=>setCompareOpen(true)}/>}</View>}
 {existing>=MAX_QUANTITY&&<Notice>بلغت الحد الأعلى لهذا المنتج في السلة.</Notice>}{existing>0&&<View className="gap-2"><Notice tone="info">{existing+' قطعة من هذا الخيار في السلة'}</Notice><Button label="عرض السلة" variant="outline" disabled={adding} onPress={onCart}/></View>}
 </View><Accordion title="التوصيل">
 {detail.data?.areas.length? <>{text('مناطق التوصيل المفعلة في '+regionName)}{detail.data.areas.map(a=><View key={a.id} style={{flexDirection:'row-reverse',justifyContent:'space-between',gap:8}}>{text(a.name_ar)}{text(formatCatalogPrice(a.fee_yer,'YER'))}</View>)}{text('تُحدد رسوم الطلب النهائية حسب العنوان والعملة عند إتمام الشراء.')}</>:text(detail.isFetching?'جارٍ التحقق من التوصيل…':'لا توجد مناطق توصيل مؤكدة للعرض حالياً.')}
 </Accordion></View></View>
 <Accordion title="وصف المنتج" initialOpen>{text(display.description||'لم يضف وصف بعد.')}</Accordion>
 <Accordion title="المواصفات">{detail.data?.details?.specifications.length?detail.data.details.specifications.map((s,i)=><View key={i} style={{borderBottomWidth:1,borderColor:colors.border,paddingVertical:8}}>{text(s)}</View>):text('لا توجد مواصفات إضافية منشورة.')}</Accordion>
 {process.env.EXPO_PUBLIC_OVERBACK_REVIEWS_ENABLED==='true'&&client&&<ProductReviews key={display.product_id} client={client} product={display.product_id}/>}
 <ConfirmDialog open={replaceComparison&&compareAllowed} title="بدء مقارنة جديدة" message="ستزال اختيارات المقارنة السابقة لأنها من تصنيف مختلف." confirmLabel="بدء مقارنة جديدة" onClose={()=>setReplaceComparison(false)} onConfirm={()=>{if(selected&&compareAllowed)comparison.toggle(variantId,display.category_id,true);setReplaceComparison(false)}}/>
 <BottomSheet open={compareOpen&&compareAllowed} title="مقارنة المنتجات" onClose={()=>setCompareOpen(false)}>{client&&<ComparisonPanel client={client} region={display.region_id} currency={display.currency_code}/>}</BottomSheet>
 <Modal visible={!!preview} animationType="fade" onRequestClose={()=>setPreview(null)}><StoreLayout header={<View style={{padding:12,flexDirection:'row-reverse',alignItems:'center',justifyContent:'space-between'}}><AppText style={{color:colors.text,fontWeight:'700'}}>صورة المنتج</AppText><IconAction icon="close" label="إغلاق الصورة" onPress={()=>setPreview(null)}/></View>}><View style={{height:Math.max(240,Math.min(width,700)),backgroundColor:colors.surface,borderRadius:16,overflow:'hidden'}}><ProductImage source={preview?{uri:preview}:undefined} label={display.product_name}/></View></StoreLayout></Modal>
 {regionOverlay}
 </StoreLayout>;
 return standalone?screen:<Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>{screen}</Modal>;
}
