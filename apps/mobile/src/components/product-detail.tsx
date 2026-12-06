import {useState} from 'react';
import {ActivityIndicator,Image,Modal,Pressable,ScrollView,View,useWindowDimensions} from 'react-native';
import {useQuery} from '@tanstack/react-query';
import type {SupabaseClient} from '@supabase/supabase-js';
import {loadProductDetail,productDetailKeys} from '@overback/api';
import type {Offer} from '@overback/types';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {useCartState} from '../state/cart-state';
import {MAX_LINES,MAX_QUANTITY,cartTotals} from '../lib/cart';
import {formatCatalogPrice,stockLabel} from '../lib/catalog';
import {Chip,QuantityStepper,StatusBadge} from './design-primitives';
import {Icon} from './icons';
import {StoreLayout,Surface,SectionHeading,IconAction} from './store-layout';
import {Button,Notice} from './ui';
export function ProductDetail({initial,client,regionName,favorites,onFavorite,onClose,onCart}:{initial:Offer;client:SupabaseClient|null;regionName:string;favorites:string[];onFavorite:(id:string)=>void;onClose:()=>void;onCart:()=>void}){
 const {colors}=useTheme(),{width}=useWindowDimensions();
 const cart=useCartState();
 const [variantId,setVariantId]=useState(initial.variant_id),[imageIndex,setImageIndex]=useState(0),[qty,setQty]=useState(1),[added,setAdded]=useState(false);
 const detail=useQuery({queryKey:productDetailKeys.detail(initial.product_id,initial.region_id,initial.currency_code),enabled:!!client,queryFn:({signal})=>loadProductDetail(client!,initial.product_id,initial.region_id,initial.currency_code,signal),staleTime:0});
 const variants=detail.data?.variants??[],selected=variants.find(v=>v.variant_id===variantId);
 const display=selected??initial,images=[...new Set([display.image_url,...(detail.data?.details?.gallery_urls??[])].filter((v):v is string=>!!v))];
 const image=images[Math.min(imageIndex,Math.max(0,images.length-1))];
 const existing=cart.lines.find(l=>l.variantId===variantId)?.quantity??0;
 const max=Math.max(1,MAX_QUANTITY-existing),quantity=Math.min(qty,max);
 const canAdd=!!selected&&selected.in_stock&&cart.hydrated&&!detail.isError&&!detail.isFetching&&existing+quantity<=MAX_QUANTITY&&(existing>0||cart.lines.length<MAX_LINES);
 const subtotal=selected?cartTotals([{variantId:selected.variant_id,quantity}],[selected],selected.currency_code):null;
 const text=(s:string)=> <AppText style={{color:colors.muted,textAlign:'right',lineHeight:24}}>{s}</AppText>;
 function add(openCart=false){if(!canAdd||!selected)return;cart.setQuantity(selected.variant_id,existing+quantity);setAdded(true);if(openCart)onCart();}
 const header=<View style={{flexDirection:'row-reverse',alignItems:'center',justifyContent:'space-between',padding:12,gap:12,backgroundColor:colors.surface}}><IconAction icon="close" label="إغلاق تفاصيل المنتج" onPress={onClose}/><AppText style={{color:colors.text,fontWeight:'700',fontSize:18,flex:1,textAlign:'right'}}>تفاصيل المنتج</AppText><IconAction icon="cart" label="فتح السلة" onPress={onCart}/></View>;
 const footer=<View style={{padding:12,borderTopWidth:1,borderColor:colors.border,gap:8,backgroundColor:colors.surface}}>
 <View style={{flexDirection:'row-reverse',justifyContent:'space-between',alignItems:'center'}}><AppText style={{color:colors.text,fontWeight:'700',fontSize:18}}>{subtotal?.complete?formatCatalogPrice(subtotal.display,display.currency_code):'—'}</AppText>{text('الإجمالي للكمية المختارة')}</View>
 <View style={{flexDirection:'row-reverse',gap:8}}><View style={{flex:1}}><Button label="إضافة إلى السلة" disabled={!canAdd} onPress={()=>add()}/></View><View style={{flex:1}}><Button label="أضف وتابع" variant="secondary" disabled={!canAdd} onPress={()=>add(true)}/></View></View>
 </View>;
 return <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}><StoreLayout header={header} footer={footer}>
 <View style={{flexDirection:width>=850?'row-reverse':'column',gap:12}}>
 <View style={{flex:1,minWidth:0,gap:8}}><Surface>
 <View style={{height:Math.min((width-56)*.72,320),minHeight:160,backgroundColor:colors.background,borderRadius:12,alignItems:'center',justifyContent:'center',overflow:'hidden'}}>
 {image?<Image accessibilityLabel={display.product_name} source={{uri:image}} resizeMode="contain" style={{width:'100%',height:'100%'}}/>:<Icon name="package" size={80} color={colors.muted}/>}
 <View style={{position:'absolute',left:8,top:8}}><Pressable accessibilityRole="button" accessibilityLabel={favorites.includes(variantId)?'إزالة من المفضلة':'حفظ في المفضلة'} onPress={()=>onFavorite(variantId)} style={{width:44,height:44,borderRadius:22,backgroundColor:colors.surface,alignItems:'center',justifyContent:'center'}}><Icon name="heart" color={favorites.includes(variantId)?colors.danger:colors.text}/></Pressable></View>
 </View>
 {images.length>1&&<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{flexDirection:'row-reverse',gap:8}}>{images.map((url,i)=><Pressable key={url} accessibilityRole="button" accessibilityLabel={'صورة '+(i+1)} accessibilityState={{selected:i===imageIndex}} onPress={()=>setImageIndex(i)} style={{width:64,height:64,borderRadius:8,borderWidth:i===imageIndex?2:1,borderColor:i===imageIndex?colors.link:colors.border,overflow:'hidden'}}><Image source={{uri:url}} resizeMode="contain" style={{width:'100%',height:'100%'}}/></Pressable>)}</ScrollView>}
 </Surface></View>
 <View style={{flex:1,minWidth:0,gap:12}}><Surface>
 {text(display.category_name)}
 <AppText style={{fontSize:24,fontWeight:'700',color:colors.text,textAlign:'right'}}>{display.product_name}</AppText>
 <AppText style={{fontSize:26,fontWeight:'700',color:colors.link,textAlign:'right'}}>{formatCatalogPrice(display.display_price,display.currency_code)}</AppText>
 <View style={{alignItems:'flex-end'}}><StatusBadge label={detail.isFetching?'جارٍ التحقق من التوفر':selected?stockLabel(selected.in_stock):'التوفر غير مؤكد'} tone={selected?.in_stock&&!detail.isFetching?'success':'neutral'}/></View>
 {text('منطقة التسعير: '+regionName)}
 {detail.isPending?<ActivityIndicator color={colors.link}/>:detail.isError?<><Notice>تعذر تحديث تفاصيل المنتج. لا يمكن إضافة الكميات الآن.</Notice><Button label="إعادة المحاولة" variant="secondary" onPress={()=>void detail.refetch()}/></>:!selected?<Notice>هذا المتغير غير متاح في المنطقة الحالية. اختر خياراً متاحاً.</Notice>:null}
 {variants.length>0&&<><AppText style={{color:colors.text,fontWeight:'700',textAlign:'right'}}>الخيارات المتاحة</AppText><View style={{flexDirection:'row-reverse',flexWrap:'wrap',gap:8}}>{variants.map(v=><Chip key={v.variant_id} label={v.variant_name+(v.in_stock?'':' — غير متوفر')} selected={v.variant_id===variantId} onPress={()=>{setVariantId(v.variant_id);setImageIndex(0);setQty(1);setAdded(false)}}/>)}</View></>}
 <View style={{flexDirection:'row-reverse',alignItems:'center',justifyContent:'space-between'}}><AppText style={{color:colors.text,fontWeight:'700'}}>الكمية</AppText><QuantityStepper value={quantity} max={max} onChange={q=>{setQty(q);setAdded(false)}}/></View>
 {added&&<Notice>أضيفت الكمية إلى السلة.</Notice>}
 </Surface><Surface><SectionHeading title="التوصيل"/>
 {detail.data?.areas.length? <>{text('مناطق التوصيل المفعلة في '+regionName)}{detail.data.areas.map(a=><View key={a.id} style={{flexDirection:'row-reverse',justifyContent:'space-between',gap:8}}>{text(a.name_ar)}{text(formatCatalogPrice(a.fee_yer,'YER'))}</View>)}{text('تُحدد رسوم الطلب النهائية حسب العنوان والعملة عند إتمام الشراء.')}</>:text(detail.isFetching?'جارٍ التحقق من التوصيل…':'لا توجد مناطق توصيل مؤكدة للعرض حالياً.')}
 </Surface></View></View>
 <Surface><SectionHeading title="وصف المنتج"/>{text(display.description||'لم يضف وصف بعد.')}</Surface>
 <Surface><SectionHeading title="المواصفات"/>{detail.data?.details?.specifications.length?detail.data.details.specifications.map((s,i)=><View key={i} style={{borderBottomWidth:1,borderColor:colors.border,paddingVertical:8}}>{text(s)}</View>):text('لا توجد مواصفات إضافية منشورة.')}</Surface>
 </StoreLayout></Modal>;
}
