import {useEffect,useMemo,useState} from 'react';
import {useLocalSearchParams,useRouter} from 'expo-router';
import {useQuery} from '@tanstack/react-query';
import {catalogKeys,loadCatalogMeta,loadProductDetail,productDetailKeys} from '@overback/api';
import {createPublicClient} from '../src/lib/supabase';
import {hydrateCatalog,useCatalogState} from '../src/state/catalog-state';
import {useAuthStore} from '../src/state/app-state';
import {useRecentlyViewed} from '../src/state/recently-viewed';
import {useShopping} from '../src/components/shopping-provider';
import {useToast,BottomSheet} from '../src/components/overlays';
import {shopId} from '../src/lib/shop-routes';
import {ProductDetail} from '../src/components/product-detail';
import {StoreLayout,AppBar} from '../src/components/store-layout';
import {EmptyState} from '../src/components/storefront';
import {Skeleton} from '../src/components/design-primitives';
import {Button,Notice} from '../src/components/ui';
import {ChoiceCard} from '../src/components/commerce-primitives';
export default function ProductRoute(){
 const router=useRouter(),params=useLocalSearchParams(),id=shopId(params.id),variant=shopId(params.variant);
 const {hydrated,regionId,currency,setRegion}=useCatalogState();
 const [regionOpen,setRegionOpen]=useState(false);
 const shopping=useShopping(),favorites=shopping.data.favorites,toast=useToast();
 const toggleFavorite=(id:string)=>{void shopping.toggleFavorite(id).catch(()=>toast({message:'لم يتم تأكيد تعديل المفضلة. راجع حالة المزامنة.',tone:'warning'}))};
 const client=useMemo(()=>{try{return createPublicClient()}catch{return null}},[]);
 useEffect(()=>{void hydrateCatalog()},[]);
 const meta=useQuery({queryKey:catalogKeys.meta,enabled:!!client,queryFn:({signal})=>loadCatalogMeta(client!,signal)});
 const region=meta.data?.regions.find(r=>r.id===regionId);
 const detail=useQuery({queryKey:productDetailKeys.detail(id??'',regionId??'',currency),enabled:!!id&&!!region&&hydrated&&!!client,queryFn:({signal})=>loadProductDetail(client!,id!,regionId!,currency,signal,process.env.EXPO_PUBLIC_OVERBACK_VARIANT_ATTRIBUTES_ENABLED==='true')});
 const back=()=>router.canGoBack()?router.back():router.replace('/');
 const requested=detail.data?.variants.find(v=>v.variant_id===variant);
 const initial=requested??detail.data?.variants.find(v=>v.in_stock)??detail.data?.variants[0];
 const actor=useAuthStore(s=>s.ready?s.session?.user.id??'guest':null),remember=useRecentlyViewed(s=>s.remember);
 useEffect(()=>{if(actor&&initial&&!detail.isError)remember(actor,{productId:initial.product_id,variantId:initial.variant_id})},[actor,initial?.product_id,initial?.variant_id,detail.isError,remember]);
 if(id&&region&&initial&&!detail.isError)return <ProductDetail key={id+':'+regionId+':'+currency+':'+(variant??'')} standalone initial={initial} client={client} regionName={region.name_ar} favorites={favorites} onFavorite={toggleFavorite} onClose={back} onCart={()=>router.navigate('/cart')} onCategory={id=>router.push({pathname:'/browse',params:{category:id}})} onRelated={o=>router.push({pathname:'/product',params:{id:o.product_id,variant:o.variant_id}})} onChooseRegion={()=>setRegionOpen(true)} requestedUnavailable={!!variant&&!requested} regionOverlay={<BottomSheet open={regionOpen} title="منطقة التسوق" onClose={()=>setRegionOpen(false)}>{meta.data?.regions.map(r=><ChoiceCard key={r.id} title={r.name_ar} selected={r.id===regionId} onPress={()=>{setRegion(r.id);setRegionOpen(false)}}/>)}</BottomSheet>}/>;
 return <StoreLayout header={<AppBar title="تفاصيل المنتج" back={{label:'رجوع',onPress:back}}/>}>
 {!id?<EmptyState title="رابط المنتج غير صالح" description="اختر منتجاً من المتجر." action={{label:'فتح المتجر',onPress:()=>router.replace('/')}}/>:
 !hydrated||!!client&&meta.isPending||!!region&&detail.isPending?<><Skeleton style={{height:230}}/><Skeleton style={{height:28}}/><Skeleton style={{height:52}}/></>:
 !client||meta.isError||detail.isError?<><EmptyState title="تعذر تحميل المنتج" description="تحقق من الاتصال وأعد المحاولة."/><Button label="إعادة المحاولة" onPress={()=>{void meta.refetch();if(region)void detail.refetch()}}/></>:
 !region?<EmptyState title="اختر منطقة التسوق" description="تحتاج الأسعار والتوفر إلى منطقة مفعّلة." action={{label:'اختيار المنطقة',onPress:()=>setRegionOpen(true)}}/>:
 <EmptyState title="المنتج غير متاح" description="لا توجد خيارات بيع لهذا المنتج بالمنطقة والعملة الحاليتين." action={{label:'تغيير المنطقة',onPress:()=>setRegionOpen(true)}}/>}
 <BottomSheet open={regionOpen} title="منطقة التسوق" onClose={()=>setRegionOpen(false)}>{meta.data?.regions.length?meta.data.regions.map(r=><ChoiceCard key={r.id} title={r.name_ar} selected={r.id===regionId} onPress={()=>{setRegion(r.id);setRegionOpen(false)}}/>):<Notice>لا توجد مناطق مفعّلة حالياً.</Notice>}</BottomSheet>
 </StoreLayout>;
}
