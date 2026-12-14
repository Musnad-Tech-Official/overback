import {orderKeys} from '@overback/api';
import {previewActor,previewOf,rememberSavedPreviews} from '../lib/saved-product-preview';
import {useCallback,useEffect,useState,useMemo,useRef,type ComponentRef,type ReactNode} from 'react';
import {useQuery,useInfiniteQuery,useQueryClient,useQueries} from '@tanstack/react-query';
import {catalogKeys,loadCatalogMeta,loadRates,loadOffers,loadProductDetail,productDetailKeys,loadVariantPresentation,loadNewArrivalOffers,loadHomeBestsellers,loadHomePriceReductions,loadNotificationInbox,loadCartOffers,loadProductReviewSummary,loadCatalogAttributeChoices,homeBannerKeys,loadHomeBanners,type HomeBanner} from '@overback/api';
import {ActivityIndicator,Pressable,ScrollView,FlatList,View,Platform} from 'react-native';
import {useRouter,useLocalSearchParams,useFocusEffect,useNavigation} from 'expo-router';
import {storeInformationSlug,accountReturnParams,shopId,browseParams,browseHref,priceBound,attributeBound,brandBound,accountParam,shopPaths,type AccountPage,type BrowseSort} from '../lib/shop-routes';
import {createPublicClient} from '../lib/supabase';
import {currencyLabels,stockLabel,formatCatalogPrice,normalizeCatalogSearch,type Offer} from '../lib/catalog';
import {hydrateCatalog,useCatalogState,type Currency} from '../state/catalog-state';
import {useShopping} from './shopping-provider';
import {MAX_LINES,MAX_QUANTITY} from '../lib/cart';
import {hydrateRecentlyViewed,useRecentlyViewed} from '../state/recently-viewed';
import {HomeQuickShop} from './home-quick-shop';
import {useCatalogImagePrefetch} from '../lib/catalog-image-prefetch';
import {CartView} from './cart-view';
import {FavoritesView} from './favorites-view';
import {useAuthStore} from '../state/app-state';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {ShoppingHeader,HomeShoppingContext,HomeDiscovery,HomeProductRail} from './home-discovery';
import {ManagedHomeSections} from './managed-home-sections';
import {Icon} from './icons';
import {StoreLayout,SectionHeading,Surface,ProductGrid,AppBar,Toolbar} from './store-layout';
import {ProductCard,EmptyState,type StoreTab} from './storefront';
import {ChoiceCard} from './commerce-primitives';
import {SearchModal} from './search-discovery';
import {CatalogPriceRange} from './catalog-price-range';
import {representativeOffers} from '../lib/discovery';
import {Chip,ThemePicker,Skeleton} from './design-primitives';
import {Button,Notice,Field,IconButton} from './ui';
import {ComparisonPanel,useComparison,useComparisonPolicy} from './product-comparison';
import {BottomSheet,ConfirmDialog,useToast} from './overlays';
import {theme} from '@overback/theme';
import {CustomerAddresses} from './customer-addresses';
import {CustomerSupport} from './customer-support';
import {disablePushBeforeSignOut} from './push-controls';
import {CustomerNotifications} from './customer-notifications';
import {CustomerProfile} from './customer-profile';
import {ProfileAvatar} from './profile-avatar';
import {AccountSecurity} from './account-security';
import {AccountContacts} from './account-contacts';
import {CustomerReferrals} from './customer-referrals';
import {AccountDeletion} from './account-deletion';
import {readOwnProfile} from '../lib/customer-profile';
import {codOrderStatusSchema} from '@overback/validation';
import {StoreInformation} from './store-information';
import {CustomerOrders,type OrderListState} from './customer-orders';
import {getAuthClient} from '../lib/auth-client';
import {AccountLink,BrowseAllCategories,CategoryTiles,RegionChooser} from './catalog-discovery';
// JS tabs retain mounted scenes. On web, explicitly hide blurred scenes from layout,
 // keyboard and accessibility without discarding their local state.
export function CatalogStore({tab='home'}:{tab?:StoreTab}){
 const navigation=useNavigation(),[focused,setFocused]=useState(()=>navigation.isFocused());
 useFocusEffect(useCallback(()=>{setFocused(true);return()=>setFocused(false)},[]));
 const content=<CatalogStoreContent tab={tab} focused={focused}/>;
 if(Platform.OS!=='web')return content;
 return <View style={{flex:1,display:focused?'flex':'none'}} accessibilityElementsHidden={!focused} importantForAccessibility={focused?'auto':'no-hide-descendants'} aria-hidden={!focused}>{content}</View>;
}
function CatalogStoreContent({tab='home',focused}:{tab?:StoreTab;focused:boolean}){
 const router=useRouter(),{colors,preference}=useTheme(),session=useAuthStore(s=>s.session);
 const toast=useToast();
 const preferences=useCatalogState();
 const {regionId,currency,hydrated,setRegion,setCurrency}=preferences;
 const shopping=useShopping(),favorites=shopping.data.favorites;
 const toggleFavorite=async(id:string,offer?:Offer)=>{if(!shopping.canWrite){toast({message:'تحقق من مزامنة المفضلة أولاً.',tone:'warning'});return;}try{const actor=previewActor();await shopping.toggleFavorite(id);if(offer&&!favorites.includes(id))void rememberSavedPreviews(actor,[previewOf(offer)]);toast({message:favorites.includes(id)?'أزيل من المفضلة':'تم الحفظ في المفضلة',tone:'success',placement:'top'})}catch{toast({message:'لم يتم تأكيد تعديل المفضلة. راجع حالة المزامنة.',tone:'warning'})}};
 const params=useLocalSearchParams();
 const browseRoute=browseParams(tab==='categories'?params:{}),{category,query,sort,inStock,allProducts,min,max,brand,color,size,capacity,material}=browseRoute;
 const accountPage=tab==='account'?accountParam(params.section):'menu';
 const policySlug=storeInformationSlug(params.policy);
 const openPolicy=(slug?:ReturnType<typeof storeInformationSlug>)=>router.push({pathname:'/my-shop',params:{section:'information',...(slug?{policy:slug}:{})}});
 const statusParam=codOrderStatusSchema.safeParse(params.status),orderStatus=statusParam.success?statusParam.data:undefined;
 const profile=useQuery({queryKey:['customer-profile',session?.user.id],enabled:tab==='account'&&accountPage==='menu'&&!!session,queryFn:async({signal})=>{const id=session!.user.id;if(useAuthStore.getState().session?.user.id!==id)throw Error('session changed');const name=await readOwnProfile(getAuthClient(),id,signal);if(useAuthStore.getState().session?.user.id!==id)throw Error('session changed');return name},gcTime:0,staleTime:0});
 const scrollRef=useRef<ComponentRef<typeof ScrollView>>(null),virtualRef=useRef<FlatList<ReactNode[]>>(null);
 const scrollTo=(y:number)=>{if(virtualRef.current)virtualRef.current.scrollToOffset({offset:y,animated:false});else scrollRef.current?.scrollTo({y,animated:false})};
 const [signOutBusy,setSignOutBusy]=useState(false),[signOutError,setSignOutError]=useState(false),[signOutConfirm,setSignOutConfirm]=useState(false);const signOutLock=useRef(false);
 const [search,setSearch]=useState(query),[searchOpen,setSearchOpen]=useState(false);
 const [quickOffer,setQuickOffer]=useState<Offer|null>(null),[refreshing,setRefreshing]=useState(false),[orderActionsFor,setOrderActionsFor]=useState<string|null>(null);
 const quickLock=useRef(false),homeScrollY=useRef(0),returnScrollY=useRef<number|null>(null);
 const automaticFeed=tab==='home'||tab==='categories';
 const [quickPending,setQuickPending]=useState<string|null>(null);
 useFocusEffect(useCallback(()=>{if(!automaticFeed||returnScrollY.current===null)return;const y=returnScrollY.current;returnScrollY.current=null;const frame=requestAnimationFrame(()=>scrollTo(y));return()=>cancelAnimationFrame(frame)},[automaticFeed]));
 useEffect(()=>{setQuickOffer(null);returnScrollY.current=null},[session?.user.id,regionId,currency]);
 useEffect(()=>setSearch(query),[query]);
 const ordersScrollY=useRef(0),orderScrollRestore=useRef<{key:string;y:number}|null>(null),orderScrollMetrics=useRef({height:0,viewport:0}),orderListReady=useRef(false);
 const orderListMemory=useRef<{key:string;state:OrderListState}|null>(null);
 const target=shopId(params.target)??undefined,supportOrder=accountPage==='support'?shopId(params.order)??undefined:undefined;
 const loginFor=(section:AccountPage,status?:string)=>router.push({pathname:'/login',params:accountReturnParams(section,status)});
 const setAccountPage=(section:AccountPage,targetId?:string)=>router.push({pathname:'/my-shop',params:section==='menu'?{}:{section,...(targetId?{target:targetId}:{})}});
 const updateBrowse=(changes:Partial<typeof browseRoute>)=>router.replace(browseHref({...browseRoute,...changes}));
 const setSort=(sort:BrowseSort)=>updateBrowse({sort});
 const [sortOpen,setSortOpen]=useState(false),[draftBrand,setDraftBrand]=useState('');
 const browseV3=process.env.EXPO_PUBLIC_OVERBACK_BROWSE_V3_ENABLED==='true';
 const attributesEnabled=process.env.EXPO_PUBLIC_OVERBACK_VARIANT_ATTRIBUTES_ENABLED==='true';
 const [attributeOpen,setAttributeOpen]=useState(false),[attributeDraft,setAttributeDraft]=useState({color:'',size:'',capacity:'',material:''});
 const attributeCount=[color,size,capacity,material].filter(Boolean).length;
 const [draftMin,setDraftMin]=useState(''),[draftMax,setDraftMax]=useState(''),[draftStock,setDraftStock]=useState(false);
 const filterCount=Number(inStock)+Number(!!(min||max))+Number(!!brand)+attributeCount;
 const resetFilters=()=>updateBrowse({inStock:false,min:undefined,max:undefined,brand:undefined,color:undefined,size:undefined,capacity:undefined,material:undefined,allProducts:true});
 const openFilters=()=>{setDraftBrand(brand??'');setDraftMin(min??'');setDraftMax(max??'');setDraftStock(inStock);setAttributeDraft({color:color??'',size:size??'',capacity:capacity??'',material:material??''});setAttributeOpen(true)};
 const [compareOpen,setCompareOpen]=useState(false),comparison=useComparison(s=>s.items),comparisonCategory=useComparison(s=>s.categoryId);
 const [picker,setPicker]=useState<'region'|'currency'|'appearance'|null>(null);
 const autoRegionShown=useRef(false);
 const client=useMemo(()=>{try{return createPublicClient()}catch{return null}},[]),queryClient=useQueryClient();
 const compareAllowed=useComparisonPolicy(client,tab==='categories'&&category===comparisonCategory?comparisonCategory:null);
 const meta=useQuery({queryKey:catalogKeys.meta,queryFn:({signal})=>{if(!client)throw Error('configuration');return loadCatalogMeta(client,signal)}});
 const regions=meta.data?.regions??[],categories=meta.data?.categories??[],currencies=meta.data?.currencies??[],metaLoading=meta.isPending,metaError=meta.isError;
 const region=regions.find(r=>r.id===regionId);
 const rates=useQuery({queryKey:catalogKeys.rates(regionId),enabled:!!region&&!!client,queryFn:({signal})=>loadRates(client!,regionId!,signal)});
 const enabledCurrencies=currencies.filter(c=>c.code==='YER'||rates.data?.includes(c.code)),currencyAvailable=enabledCurrencies.some(c=>c.code===currency),rateError=rates.isError;
 const browse=tab==='home'||tab==='categories'||tab==='favorites',categoryIndex=tab==='categories'&&!category&&!query&&!allProducts;
 useEffect(()=>{void hydrateCatalog()},[]);
 useEffect(()=>{if(!hydrated||metaLoading||metaError)return;if(regionId&&!regions.some(r=>r.id===regionId))setRegion(null);},[hydrated,metaLoading,metaError,regionId,regions,setRegion]);
 useEffect(()=>{if(region)autoRegionShown.current=false},[region]);
 useFocusEffect(useCallback(()=>{
  if(tab!=='home'||!hydrated||metaLoading||metaError||regionId||region||!regions.length||picker||searchOpen||autoRegionShown.current)return;
  autoRegionShown.current=true;setPicker('region');
 },[tab,hydrated,metaLoading,metaError,regionId,region,regions.length,picker,searchOpen]));
 const enhancedSearch=process.env.EXPO_PUBLIC_OVERBACK_SEARCH_V2_ENABLED==='true';
 const options={regionId:regionId??'',currency,category,search:query,sort,inStock,min,max,color,size,capacity,material,brand,enhancedSearch,browseV3:tab==='categories'&&browseV3,signals:process.env.EXPO_PUBLIC_OVERBACK_HOME_SIGNALS_ENABLED==='true',reviews:process.env.EXPO_PUBLIC_OVERBACK_REVIEWS_ENABLED==='true',favorites:tab==='favorites'?[...favorites].sort():null};
 const facetContext={regionId:regionId??'',currency,category,search:query,inStock,min,max,enhancedSearch};
 const facets=useQuery({queryKey:['catalog','attribute-choices',facetContext],enabled:!browseV3&&attributesEnabled&&attributeOpen&&!!client&&!!region&&currencyAvailable,queryFn:({signal})=>loadCatalogAttributeChoices(client!,facetContext,signal),staleTime:30000});
 const products=useInfiniteQuery({queryKey:catalogKeys.offers(options),enabled:!!client&&hydrated&&!!region&&currencyAvailable&&browse&&!categoryIndex&&tab!=='favorites',initialPageParam:0,queryFn:({pageParam,signal})=>loadOffers(client!,options,pageParam,signal),getNextPageParam:last=>last.next});
 const banners=useQuery({queryKey:homeBannerKeys.list(regionId),enabled:!!client&&hydrated&&tab==='home',queryFn:({signal})=>loadHomeBanners(client!,regionId,signal),staleTime:30000,refetchInterval:60000});

 const firstPage=products.data?.pages[0],browseMeta=firstPage&&'total' in firstPage&&typeof firstPage.total==='number'?firstPage:undefined;
 const facetData=browseMeta?.facets??facets.data;
 const offers=products.data?.pages.flatMap(p=>p.rows)??[],loading=products.isFetching,error=products.isError,more=products.hasNextPage;
 const refresh=()=>{void queryClient.invalidateQueries({queryKey:['catalog']})};
 const refreshHome=async()=>{if(refreshing)return;setRefreshing(true);try{await Promise.all([queryClient.invalidateQueries({queryKey:['catalog']}),queryClient.invalidateQueries({queryKey:['product-reviews']}),session?queryClient.invalidateQueries({queryKey:['notifications',session.user.id]}):Promise.resolve()])}finally{setRefreshing(false)}};
 const fetchMore=()=>{if(!more||loading||products.isFetchNextPageError||!automaticFeed||categoryIndex)return;void products.fetchNextPage({cancelRefetch:false})};
 const actor=useAuthStore(s=>s.ready?s.session?.user.id??'guest':null);
 const viewed=useRecentlyViewed();
 useEffect(()=>{void hydrateRecentlyViewed()},[]);
 const recentIds=actor&&viewed.hydrated&&viewed.actor===actor?viewed.items.map(i=>i.variantId):[];
 const recent=useQuery({queryKey:['catalog','recently-viewed',actor,regionId,currency,recentIds],enabled:tab==='home'&&!!client&&!!region&&currencyAvailable&&recentIds.length>0,queryFn:({signal})=>loadCartOffers(client!,regionId!,currency,recentIds,signal),staleTime:30000});
 const arrivals=useQuery({queryKey:['catalog','new-arrivals',regionId,currency],enabled:tab==='home'&&!!client&&!!region&&currencyAvailable,queryFn:({signal})=>loadNewArrivalOffers(client!,regionId!,currency,signal),staleTime:60000});
 const homeSignalsEnabled=process.env.EXPO_PUBLIC_OVERBACK_HOME_SIGNALS_ENABLED==='true';
 const managedSectionsV2=process.env.EXPO_PUBLIC_OVERBACK_HOME_SECTIONS_ENABLED==='true'&&process.env.EXPO_PUBLIC_OVERBACK_HOME_SECTIONS_V2_ENABLED==='true';
 const bestsellers=useQuery({queryKey:['catalog','bestsellers',regionId,currency],enabled:homeSignalsEnabled&&tab==='home'&&!!client&&!!region&&currencyAvailable,queryFn:({signal})=>loadHomeBestsellers(client!,regionId!,currency,signal),staleTime:300000});
 const reductions=useQuery({queryKey:['catalog','price-reductions',regionId],enabled:homeSignalsEnabled&&tab==='home'&&!!client&&!!region&&currencyAvailable&&currency==='YER',queryFn:({signal})=>loadHomePriceReductions(client!,regionId!,signal),staleTime:30000});
 const previousPrice=(o:Offer)=>currency==='YER'&&reductions.isSuccess&&!reductions.isError?reductions.data.find(row=>row.offer.variant_id===o.variant_id&&row.offer.region_id===o.region_id&&row.offer.display_price===o.display_price)?.previousYER:undefined;
 const discountedOffers=currency==='YER'&&!reductions.isError?representativeOffers(reductions.data?.map(row=>row.offer)??[]).slice(0,6):[];
 const recentOffers=recentIds.flatMap(id=>{const item=recent.data?.find(o=>o.variant_id===id);return item?[item]:[]});
 const notifications=useQuery({queryKey:['notifications',session?.user.id,'badge'],enabled:(tab==='home'||tab==='account'&&accountPage==='menu')&&!!session&&process.env.EXPO_PUBLIC_OVERBACK_NOTIFICATIONS_ENABLED==='true',queryFn:async({signal})=>{
  const id=session!.user.id,seen=new Set<string>();let count=0,more=false;
  if(process.env.EXPO_PUBLIC_OVERBACK_NOTIFICATION_FILTERS_ENABLED==='true'){if(useAuthStore.getState().session?.user.id!==id)throw Error('session changed');const result=await loadNotificationInbox(getAuthClient(),0,signal,process.env.EXPO_PUBLIC_OVERBACK_PAYMENT_NOTIFICATIONS_ENABLED==='true','all');if(useAuthStore.getState().session?.user.id!==id||result.unreadCount===undefined)throw Error('notification count unavailable');return {count:result.unreadCount,more:false};}
  for(let page=0;page<5;page++){if(useAuthStore.getState().session?.user.id!==id)throw Error('session changed');const result=await loadNotificationInbox(getAuthClient(),page,signal,process.env.EXPO_PUBLIC_OVERBACK_PAYMENT_NOTIFICATIONS_ENABLED==='true');if(useAuthStore.getState().session?.user.id!==id)throw Error('session changed');for(const row of result.rows)if(!seen.has(row.event_key)){seen.add(row.event_key);if(!row.is_read)count++}more=result.more;if(!more)break}
  return {count,more}
 },staleTime:30000,refetchInterval:60000,gcTime:0});
 const unread=notifications.isSuccess&&!notifications.isError&&notifications.data.count>0?notifications.data.count+(notifications.data.more?'+':''):notifications.isSuccess&&notifications.data.more?'…':undefined;
 function changeTab(next:StoreTab){scrollTo(0);setPicker(null);setSortOpen(false);setSearchOpen(false);if(next===tab){if(next==='categories'&&(category||query||allProducts||inStock||sort!=='new'))router.push('/browse');else if(next==='account'&&accountPage!=='menu')router.push('/my-shop');return;}router.navigate(shopPaths[next]);}
 function chooseCategory(id:string|null){router.push(browseHref({category:id,query:'',sort:'new',inStock:false,allProducts:id===null}));}
 function submitSearch(value:string,scope:string|null=null){const q=normalizeCatalogSearch(value);if(q)preferences.rememberSearch(q);setSearch(q);const href=browseHref({category:scope,query:q,sort:'new',inStock:false,allProducts:true});if(tab==='categories')router.replace(href);else router.navigate(href);}
 function openProduct(o:Offer){if(automaticFeed)returnScrollY.current=homeScrollY.current;router.push({pathname:'/product',params:{id:o.product_id,variant:o.variant_id}});}
 async function quickShop(o:Offer){
  if(!automaticFeed||!client){openProduct(o);return}
  if(quickLock.current||!shopping.canWrite){if(!shopping.canWrite)toast({message:'تحقق من مزامنة السلة أولاً.',tone:'warning'});return}
  const identity=useAuthStore.getState().session?.user.id,context=()=>{const current=useCatalogState.getState();return useAuthStore.getState().session?.user.id===identity&&current.regionId===o.region_id&&current.currency===o.currency_code};
  if(!context())return;
  quickLock.current=true;setQuickPending(o.product_id);
  try{
   const detail=await queryClient.fetchQuery({queryKey:productDetailKeys.detail(o.product_id,o.region_id,o.currency_code),queryFn:({signal})=>loadProductDetail(client,o.product_id,o.region_id,o.currency_code,signal,attributesEnabled),staleTime:0});
   if(!context())return;
   const selected=detail.variants.length===1?detail.variants[0]:undefined;
   // A direct add is permitted only when the current sole variant still matches the card price and stock.
   if(selected&&selected.variant_id===o.variant_id&&selected.in_stock===true&&selected.display_price===o.display_price){
    const existing=shopping.data.cart.find(l=>l.variantId===selected.variant_id)?.quantity??0;
    if(existing>=MAX_QUANTITY||(!existing&&shopping.data.cart.length>=MAX_LINES)){toast({message:'بلغت الحد المسموح للسلة.',tone:'warning'});return}
    if(process.env.EXPO_PUBLIC_OVERBACK_VARIANT_PRESENTATION_ENABLED==='true'){
     const current=await queryClient.fetchQuery({queryKey:['catalog','variant-presentation',o.product_id,o.region_id,o.currency_code],queryFn:({signal})=>loadVariantPresentation(client,o.product_id,o.region_id,o.currency_code,signal),staleTime:0});
     if(!context())return;
     if((current.find(v=>v.id===selected.variant_id)?.max_quantity??0)<=existing){toast({message:'لا توجد كمية إضافية متاحة.',tone:'warning'});return}
    }
    await shopping.addQuantity(selected.variant_id,1);if(context())toast({message:'أضيف المنتج إلى السلة',tone:'success',placement:'top'});
   }else setQuickOffer(o);
  }catch{if(context())toast({message:'تعذر تأكيد الإضافة. راجع السعر والسلة ثم أعد المحاولة.',tone:'warning'})}
  finally{quickLock.current=false;setQuickPending(null)}
 }
 const label=(value:string)=> <AppText style={{color:colors.muted,textAlign:'right',fontSize:14,lineHeight:22}}>{value}</AppText>;
 const setSelectedRegion=(id:string)=>{if(!regions.some(r=>r.id===id))return;setRegion(id);setPicker(null)};
 function openBanner(b:HomeBanner){if(b.target_kind==='catalog')chooseCategory(null);else if(b.target_kind==='category'&&b.category_id)chooseCategory(b.category_id);else if(b.target_kind==='product'&&b.product_id){if(!region){setPicker('region');return}returnScrollY.current=homeScrollY.current;router.push({pathname:'/product',params:{id:b.product_id}})}}
 const orderListKey=(session?.user.id??'guest')+':'+(orderStatus??'all');
 const saveOrderList=useCallback((state:OrderListState)=>{orderListMemory.current={key:orderListKey,state}},[orderListKey]);
 useEffect(()=>{if(!session){orderListMemory.current=null;orderScrollRestore.current=null;ordersScrollY.current=0}},[session?.user.id]);
 const returnToOrders=()=>{if(params.fromOrders==='1'&&router.canGoBack())router.back();else setAccountPage('orders')};
 const restoreOrderScroll=(height:number,viewport:number)=>{orderScrollMetrics.current={height,viewport};const saved=orderScrollRestore.current;if(!focused||tab!=='account'||accountPage!=='orders'||target||!saved||saved.key!==orderListKey||viewport<=0||height<=0)return;const max=Math.max(0,height-viewport);if(max+1<saved.y&&!orderListReady.current)return;orderScrollRestore.current=null;const y=Math.min(saved.y,max);ordersScrollY.current=y;scrollTo(y)};
 const markOrderListReady=useCallback(()=>{orderListReady.current=true;const {height,viewport}=orderScrollMetrics.current;restoreOrderScroll(height,viewport)},[focused,tab,accountPage,target,orderListKey]);
 useFocusEffect(useCallback(()=>{if(tab!=='account'||accountPage!=='orders'||target)return;const frame=requestAnimationFrame(()=>{const {height,viewport}=orderScrollMetrics.current;restoreOrderScroll(height,viewport)});return()=>cancelAnimationFrame(frame)},[tab,accountPage,target,orderListKey,focused]));
 const accountTitles:Record<AccountPage,string>={menu:'حسابي',profile:'الملف الشخصي',orders:target?'تفاصيل الطلب':'طلباتي',addresses:'عناوين التوصيل',support:target?'محادثة الدعم':'خدمة العملاء',notifications:'الإشعارات',appearance:'مظهر التطبيق',information:'معلومات المتجر',security:'الأمان والخصوصية',sessions:'الأجهزة والجلسات',contacts:'بيانات الاتصال',referrals:'دعوة الأصدقاء',privacy:'حذف الحساب والبيانات'};
 const policyTitles={about:'عن أوفر باك',privacy:'سياسة الخصوصية',terms:'الشروط والأحكام',returns:'سياسة الاستبدال والاسترجاع',delivery:'سياسة التوصيل'} as const;
 const heading=tab==='categories'?(categoryIndex?'الأقسام':query?'نتائج البحث':category?categories.find(c=>c.id===category)?.name_ar??'المنتجات':'كل المنتجات'):tab==='favorites'?'المفضلة':tab==='cart'?'سلة التسوق':accountPage==='information'&&policySlug?policyTitles[policySlug]:accountTitles[accountPage];
 const regionAction=<Pressable accessibilityRole="button" accessibilityLabel="اختيار منطقة التسعير" onPress={()=>setPicker('region')} style={{flexDirection:'row-reverse',alignItems:'center',gap:4,minHeight:44,maxWidth:140}}><Icon name="pin" color={colors.link} size={18}/><AppText numberOfLines={1} style={{color:colors.text,fontSize:13,flexShrink:1}}>{region?.name_ar??'اختر المنطقة'}</AppText></Pressable>;
 const accountBack=tab==='account'&&accountPage!=='menu'?{label:target&&accountPage==='orders'?'العودة إلى الطلبات':target&&accountPage==='support'?'العودة إلى المحادثات':accountPage==='sessions'||accountPage==='privacy'?'العودة إلى الأمان':'العودة إلى حسابي',onPress:()=>{if(target&&accountPage==='orders'){returnToOrders();return}if(accountPage==='orders'){orderScrollRestore.current=null;ordersScrollY.current=0;}setAccountPage(target&&accountPage==='support'?'support':accountPage==='sessions'||accountPage==='privacy'?'security':'menu')}}:undefined;
 const openSearch=()=>{if(tab==='home')setSearch('');setSearchOpen(true)};
 const sortLabels:Record<BrowseSort,string>={new:query&&enhancedSearch?'الأكثر تطابقاً':'الترتيب الافتراضي',latest:'الأحدث وصولاً',low:'الأقل سعراً',high:'الأعلى سعراً',popular:'الأكثر مبيعاً',rating:'الأعلى تقييماً',discount:'أكبر التخفيضات'};
 const sortChoices:BrowseSort[]=['new',...(browseV3?['latest'] as const:[]),'low','high',...(['popular','rating','discount'] as const).filter(v=>browseMeta?.available_sorts?.[v]||sort===v&&browseV3)];
 const browseToolbar=tab==='categories'&&!categoryIndex&&region&&currencyAvailable?<Toolbar testID="browse-toolbar" inset below={<>{(query||browseMeta||loading||error)&&<AppText className="text-right text-xs" style={{color:colors.muted}}>{(query?'«'+query+'» · ':'')+(browseMeta?browseMeta.total+' منتج مطابق':loading?'جارٍ تحميل المنتجات…':error?'تعذر تحميل النتائج':'')}</AppText>}{filterCount>0&&<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="flex-row-reverse gap-1"><Chip label="مسح الكل" onPress={resetFilters}/>{inStock&&<Chip label="متوفر ×" selected onPress={()=>updateBrowse({inStock:false})}/>} {!!(min||max)&&<Chip label={(min??'0')+' – '+(max??'∞')+' ×'} selected onPress={()=>updateBrowse({min:undefined,max:undefined})}/>} {([['brand',brand],['color',color],['size',size],['capacity',capacity],['material',material]] as const).map(([key,value])=>value?<Chip key={key} label={value+' ×'} selected onPress={()=>updateBrowse({[key]:undefined})}/>:null)}</ScrollView>}</>}><Button label={'تصفية'+(filterCount?' ('+filterCount+')':'')} icon="filter" size="small" variant="secondary" onPress={openFilters}/><Button label={sort==='new'?'الترتيب':sortLabels[sort]} icon="sort" size="small" variant="secondary" onPress={()=>setSortOpen(true)}/><View className="flex-1"/><Chip label={currencyLabels[currency]} icon="chevron-down" onPress={()=>setPicker('currency')}/></Toolbar>:null;
 const header=tab==='home'?<ShoppingHeader unread={unread} onSearch={openSearch} onNotifications={process.env.EXPO_PUBLIC_OVERBACK_NOTIFICATIONS_ENABLED==='true'?()=>session?router.navigate({pathname:'/my-shop',params:{section:'notifications'}}):router.push('/login'):undefined}/>:<View style={{backgroundColor:colors.surface}}>
 <AppBar title={heading} back={accountBack??(tab==='categories'&&!categoryIndex?{label:'كل الأقسام',onPress:()=>router.replace('/browse')}:undefined)} action={tab==='account'&&accountPage==='orders'&&session?target?<IconButton icon="more" label="إجراءات الطلب" onPress={()=>setOrderActionsFor(target)}/>:<IconButton icon="refresh" label="تحديث الطلبات" onPress={()=>{void queryClient.invalidateQueries({queryKey:orderKeys.own(session.user.id)})}}/>:tab==='categories'?<View className="flex-row-reverse items-center"><IconButton icon="search" label="فتح البحث" onPress={openSearch}/>{!categoryIndex&&!region&&regionAction}</View>:tab!=='account'&&!accountBack&&(!(tab==='cart'||tab==='favorites')||!region)?regionAction:undefined}/>
 {browseToolbar}</View>;
 // Product discovery is one card per product, not one card per variant. Favorites retain the exact variant saved.
 const uniqueOffers=tab==='favorites'?offers:representativeOffers(offers);
 const visibleOffers=uniqueOffers;
 useCatalogImagePrefetch([...(banners.data??[]).slice(0,2).map(b=>b.image_url),...visibleOffers.slice(0,6).map(o=>o.image_url)],automaticFeed&&hydrated&&!!region);
 const ratingIds=tab==='home'&&process.env.EXPO_PUBLIC_OVERBACK_REVIEWS_ENABLED==='true'?[...new Set([...(arrivals.data??[]),...(bestsellers.data??[]),...discountedOffers,...recentOffers,...visibleOffers].map(o=>o.product_id))].slice(0,12):[];
 const ratingQueries=useQueries({queries:ratingIds.map(id=>({queryKey:['product-reviews',id,'summary'],enabled:!!client,queryFn:({signal}:{signal:AbortSignal})=>loadProductReviewSummary(client!,id,signal),staleTime:300000}))});
 const ratingFor=(id:string)=>{const q=ratingQueries[ratingIds.indexOf(id)];return q?.isSuccess&&q.data.count!=='0'?q.data.average+' · '+q.data.count:undefined};
 const renderProduct=(o:Offer)=><ProductCard key={tab==='favorites'?o.variant_id:o.product_id} name={o.product_name+(tab==='favorites'&&o.variant_name?' · '+o.variant_name:'')} priceLabel={formatCatalogPrice(o.display_price,currency)} previousPriceLabel={currency==='YER'&&(o.previous_yer||tab==='home'&&previousPrice(o))?formatCatalogPrice((o.previous_yer??previousPrice(o))!,'YER'):undefined} image={o.image_url?{uri:o.image_url}:undefined} favorite={favorites.includes(o.variant_id)} favoriteDisabled={!shopping.canWrite} onFavorite={()=>void toggleFavorite(o.variant_id,o)} available={o.in_stock===true} onAdd={()=>void quickShop(o)} addDisabled={automaticFeed&&(!shopping.canWrite||!!quickPending)} addBusy={quickPending===o.product_id} compact={automaticFeed} ratingLabel={o.review_count&&o.review_count!=='0'&&o.review_average?o.review_average+' · '+o.review_count:ratingFor(o.product_id)} chooseOptions={o.variant_count===undefined||o.variant_count>1} optionCount={o.variant_count} offerLabel={o.in_stock===true?(currency==='YER'&&(o.previous_yer||tab==='home'&&previousPrice(o))?'انخفاض السعر':tab==='home'&&arrivals.data?.some(v=>v.product_id===o.product_id)?'جديد':undefined):stockLabel(o.in_stock)} onOpen={()=>openProduct(o)}/>;
 const regionControl=!region?(regions.length?tab==='home'?<AppText className="text-center text-sm leading-[22px] py-3" style={{color:colors.muted}}>حدد منطقتك لعرض المنتجات والأسعار المتاحة.</AppText>:<><RegionChooser regions={regions} onSelect={setSelectedRegion}/>{tab==='favorites'&&favorites.length>0&&<Notice>خياراتك محفوظة. اختر منطقة لعرض المنتجات وأسعارها، ولن تُحذف المفضلة عند تغيير المنطقة.</Notice>}{tab==='categories'&&query&&<Notice>{'بحثك عن «'+query+'» محفوظ في هذه الصفحة. اختر منطقة لعرض النتائج والأسعار المتاحة.'}</Notice>}</>:<EmptyState title="المناطق قيد التجهيز" description="ستظهر المنتجات عند تفعيل منطقة التسعير." icon="pin"/>):null;
 const currencyControl=region&&!currencyAvailable&&rates.isPending&&currency!=='YER'?<Skeleton style={{height:56}}/>:region&&!currencyAvailable?<EmptyState title="العملة غير متاحة" description={rateError?'تعذر تحميل أسعار الصرف.':'اختر عملة متاحة لمنطقتك.'} action={{label:'اختيار الريال اليمني',onPress:()=>setCurrency('YER')}}/>:null;
 const virtualFeed=automaticFeed&&!categoryIndex&&!!region&&currencyAvailable&&hydrated&&!metaLoading&&!metaError;
 const productResults=<>{!virtualFeed&&!!visibleOffers.length&&<ProductGrid testID="product-grid">{visibleOffers.map(renderProduct)}</ProductGrid>}{loading&&(!visibleOffers.length?<ProductGrid>{Array.from({length:4},(_,i)=><View key={i} style={{backgroundColor:colors.surface,borderRadius:14,padding:8,gap:8}}><Skeleton style={{aspectRatio:1.12,height:undefined,width:'100%'}}/><Skeleton style={{width:'86%'}}/><Skeleton style={{width:'58%'}}/></View>)}</ProductGrid>:<ActivityIndicator color={colors.link}/>)}
 {error&&!(automaticFeed&&products.isFetchNextPageError&&visibleOffers.length)?<EmptyState title="تعذر تحميل المنتجات" description="تحقق من الاتصال وأعد المحاولة." action={{label:'إعادة المحاولة',onPress:refresh}}/>:!loading&&!visibleOffers.length&&(tab!=='favorites'||shopping.status==='ready')?<EmptyState title={tab==='favorites'?(favorites.length?'لا تتوفر الخيارات المحفوظة هنا':'مفضلتك فارغة'):'لا توجد منتجات مطابقة'} description={tab==='favorites'?(favorites.length?'قد تختلف المنتجات والأسعار المتاحة حسب المنطقة والعملة. لم تُحذف خياراتك المحفوظة.':'اضغط على القلب لحفظ ما يعجبك.'):'جرّب البحث عن منتج آخر أو تغيير التصنيف.'} icon={tab==='favorites'?'heart':'package'} action={tab==='favorites'?(favorites.length?{label:'تغيير المنطقة',onPress:()=>setPicker('region')}:{label:'تصفح المنتجات',onPress:()=>changeTab('home')}):filterCount?{label:'إعادة ضبط الفلاتر',onPress:resetFilters}:undefined}/>:null}
 {automaticFeed&&products.isFetchNextPageError&&visibleOffers.length>0?<Button label="إعادة تحميل المزيد" variant="secondary" onPress={()=>void products.fetchNextPage()}/>:automaticFeed&&!more&&!loading&&!error&&visibleOffers.length>0?<AppText className="text-center text-xs py-3" style={{color:colors.muted}}>وصلت إلى آخر المنتجات</AppText>:!automaticFeed&&more&&!loading?<Button label="عرض المزيد" variant="secondary" onPress={()=>void products.fetchNextPage()}/>:null}</>;
 const shoppingPickers=<BottomSheet open={picker==='region'||picker==='currency'} title={picker==='region'?'منطقة التسوق':'اختيار العملة'} onClose={()=>setPicker(null)}>{picker==='region'?<>{regions.map(r=><ChoiceCard key={r.id} title={r.name_ar} selected={r.id===regionId} onPress={()=>setSelectedRegion(r.id)}/>)}{!regions.length&&label('لا توجد مناطق مفعّلة حالياً.')}</>:enabledCurrencies.map(c=><ChoiceCard key={c.code} title={c.name_ar} selected={c.code===currency} onPress={()=>{setCurrency(c.code);setPicker(null)}}/>)}</BottomSheet>;
 if(tab==='cart')return <CartView key={session?.user.id??'guest'} client={client} regionId={region?.id??null} regionName={region?.name_ar} currency={currency} chooseRegion={()=>setPicker('region')} chooseCurrency={()=>setPicker('currency')} continueShopping={()=>changeTab('home')} signedIn={!!session} signIn={()=>router.push({pathname:'/login',params:{next:'cart'}})} onOpenProduct={openProduct} header={header} overlays={shoppingPickers}/>;
 if(tab==='favorites')return <FavoritesView key={session?.user.id??'guest'} client={client} region={region?.id??null} currency={currency} header={header} overlays={shoppingPickers} chooseRegion={()=>setPicker('region')} chooseCurrency={()=>setPicker('currency')} onOpen={openProduct} continueShopping={()=>changeTab('home')}/>;
 return <StoreLayout scrollRef={scrollRef} virtualRef={virtualRef} virtualItems={virtualFeed?visibleOffers.map(renderProduct):undefined} virtualFooter={virtualFeed?productResults:undefined} onScrollPosition={automaticFeed?y=>{homeScrollY.current=y}:tab==='account'&&accountPage==='orders'&&!target?y=>{if(!orderScrollRestore.current)ordersScrollY.current=y}:undefined} onScrollMetrics={tab==='account'&&accountPage==='orders'&&!target?restoreOrderScroll:undefined} onRefresh={automaticFeed?()=>void refreshHome():tab==='account'&&session&&['sessions','orders','notifications','support','addresses'].includes(accountPage)?()=>{if(refreshing)return;setRefreshing(true);const id=session.user.id;const keys=accountPage==='sessions'?[['account-sessions',id]]:accountPage==='orders'?[orderKeys.own(id),['order-timeline',id],['order-courier',id],['own-returns',id],['own-failed-refunds',id]]:accountPage==='notifications'?[['notifications',id]]:accountPage==='support'?[['support',id]]:[['checkout','addresses',id],['address-default',id]];void Promise.all(keys.map(queryKey=>queryClient.invalidateQueries({queryKey}))).finally(()=>setRefreshing(false))}:undefined} refreshing={refreshing} onNearEnd={automaticFeed&&!categoryIndex?fetchMore:undefined} key={tab+':'+(tab==='categories'?(category??'')+':'+query+':'+allProducts+':'+inStock +':'+sort+':'+(min??'')+':'+(max??'')+':'+JSON.stringify([brand,color,size,capacity,material]):tab==='account'?accountPage+':'+(accountPage==='orders'?(target??'list'):''):'')} header={header} tabbed={!(tab==='account'&&(accountPage==='support'||accountPage==='orders')&&!!target)}>
 
 {tab==='account'?<>
 {accountPage==='menu'?<>
 <Surface>{session?<Pressable accessibilityRole="button" accessibilityLabel="عرض الملف الشخصي" className="flex-row-reverse items-center gap-3" onPress={()=>setAccountPage('profile')}><ProfileAvatar key={session.user.id} client={getAuthClient()} userId={session.user.id} name={profile.data} small/><View className="flex-1 min-w-0 gap-1"><AppText className="text-right text-lg" numberOfLines={2} style={{color:colors.text,fontWeight:'700'}}>{profile.data?'أهلاً، '+profile.data:'أهلاً بعودتك'}</AppText><AppText className="text-right text-sm" style={{color:colors.muted}}>عرض وتعديل الملف الشخصي</AppText></View><Icon name="chevron" color={colors.muted} size={18}/></Pressable>:<><AppText className="text-right text-xl" style={{color:colors.text,fontWeight:'700'}}>أهلاً بك في أوفر باك</AppText><AppText className="text-right" style={{color:colors.muted}}>سجّل الدخول لإدارة طلباتك وعناوينك.</AppText><Button label="تسجيل الدخول" onPress={()=>router.push('/login')}/><Button label="إنشاء حساب" variant="outline" onPress={()=>router.push('/account-access')}/></>}{session&&profile.isError&&<Button label="إعادة تحميل الاسم" variant="ghost" size="compact" onPress={()=>void profile.refetch()}/>}</Surface>
 <Surface><SectionHeading title="طلباتي" action={{label:'عرض كل الطلبات',onPress:()=>session?setAccountPage('orders'):loginFor('orders')}}/><View className="flex-row-reverse flex-wrap gap-2">{([['بانتظار التأكيد','pending_confirmation','receipt'],['قيد التجهيز','preparing','package'],['في الطريق','out_for_delivery','truck'],['تم التسليم','delivered','check']] as const).map(([label,status,icon])=><Pressable key={status} accessibilityRole="button" accessibilityLabel={'طلباتي: '+label} className="flex-1 min-w-[54px] items-center gap-1 py-1" onPress={()=>session?router.push({pathname:'/my-shop',params:{section:'orders',status}}):loginFor('orders',status)}><View className="size-9 rounded-xl items-center justify-center" style={{backgroundColor:colors.background}}><Icon name={icon} size={20} color={colors.link}/></View><AppText className="text-center text-xs" style={{color:colors.text}}>{label}</AppText></Pressable>)}</View></Surface>
 {session&&<Surface><SectionHeading title="حسابي"/><AccountLink title="عناوين التوصيل" icon="pin" onPress={()=>setAccountPage('addresses')}/>{process.env.EXPO_PUBLIC_OVERBACK_REFERRALS_ENABLED==='true'&&<AccountLink title="دعوة الأصدقاء" icon="gift" onPress={()=>setAccountPage('referrals')}/>}<AccountLink title="الأمان والخصوصية" icon="shield" onPress={()=>setAccountPage('security')}/></Surface>}
 <Surface><SectionHeading title="التفضيلات"/><AccountLink title="منطقة التسوق" subtitle={region?.name_ar??'اختر المنطقة'} icon="pin" onPress={()=>setPicker('region')}/><AccountLink title="العملة" subtitle={currencyLabels[currency]} icon="wallet" onPress={()=>setPicker('currency')}/><AccountLink title="مظهر التطبيق" subtitle={{system:'حسب النظام',light:'فاتح',dark:'داكن'}[preference]} icon="sun" onPress={()=>setPicker('appearance')}/>{process.env.EXPO_PUBLIC_OVERBACK_NOTIFICATIONS_ENABLED==='true'&&<AccountLink title="الإشعارات" subtitle={unread==='…'?'توجد إشعارات أقدم':unread?unread+' غير مقروء':undefined} icon="bell" onPress={()=>session?setAccountPage('notifications'):loginFor('notifications')}/>}</Surface>
 {(process.env.EXPO_PUBLIC_OVERBACK_SUPPORT_ENABLED==='true'||process.env.EXPO_PUBLIC_OVERBACK_STORE_INFORMATION_ENABLED==='true')&&<Surface><SectionHeading title="المساعدة"/>{process.env.EXPO_PUBLIC_OVERBACK_SUPPORT_ENABLED==='true'&&<AccountLink title="خدمة العملاء" icon="support" onPress={()=>session?setAccountPage('support'):loginFor('support')}/>} {process.env.EXPO_PUBLIC_OVERBACK_STORE_INFORMATION_ENABLED==='true'&&<><AccountLink title="عن أوفر باك" icon="info" onPress={()=>openPolicy('about')}/><AccountLink title="الشروط والسياسات" icon="receipt" onPress={()=>openPolicy()}/></>}</Surface>}
 {session&&<><Button label="تسجيل الخروج" variant="danger" busy={signOutBusy} onPress={()=>setSignOutConfirm(true)}/><ConfirmDialog open={signOutConfirm} title="تسجيل الخروج" message="هل تريد تسجيل الخروج من هذا الجهاز؟" confirmLabel="تسجيل الخروج" danger busy={signOutBusy} onClose={()=>{if(!signOutBusy)setSignOutConfirm(false)}} onConfirm={async()=>{if(signOutLock.current||useAuthStore.getState().session?.user.id!==session.user.id)return;signOutLock.current=true;setSignOutBusy(true);setSignOutError(false);try{await disablePushBeforeSignOut(session.user.id);if(useAuthStore.getState().session?.user.id!==session.user.id)return;const {error}=await getAuthClient().auth.signOut({scope:'local'});if(error)setSignOutError(true);else setSignOutConfirm(false)}catch{setSignOutError(true)}finally{signOutLock.current=false;setSignOutBusy(false)}}}/></>}
 {signOutError&&<Notice>تعذر تسجيل الخروج. أعد المحاولة.</Notice>}</>:<>

 {accountPage==='information'?<StoreInformation client={client} selected={policySlug} onSelect={openPolicy}/>:accountPage==='appearance'?<Surface><ThemePicker showTitle={false}/></Surface>:!session?<EmptyState title="سجّل الدخول أولاً" description="يمكنك إدارة بيانات حسابك بعد تسجيل الدخول." icon="account" action={{label:'تسجيل الدخول',onPress:()=>loginFor(accountPage,orderStatus)}}/>:accountPage==='notifications'?<CustomerNotifications key={session.user.id} userId={session.user.id} onOrders={id=>setAccountPage('orders',id)} onSupport={id=>setAccountPage(process.env.EXPO_PUBLIC_OVERBACK_SUPPORT_ENABLED==='true'?'support':'menu',id)}/>:accountPage==='support'?<CustomerSupport key={session.user.id+':'+(target??'')+':'+(supportOrder??'')} userId={session.user.id} ticketId={target} orderId={supportOrder} onOrder={id=>setAccountPage('orders',id)} onOpenThread={id=>setAccountPage('support',id)} onBack={()=>setAccountPage('support')}/>:accountPage==='profile'?<CustomerProfile key={session.user.id} client={getAuthClient()} userId={session.user.id} onContacts={()=>setAccountPage('contacts')} onSecurity={()=>setAccountPage('security')}/>:accountPage==='contacts'?<Surface><AccountContacts key={session.user.id} client={getAuthClient()} userId={session.user.id}/></Surface>:accountPage==='referrals'?<Surface><CustomerReferrals key={session.user.id} client={getAuthClient()} userId={session.user.id}/></Surface>:accountPage==='privacy'?<Surface><AccountDeletion key={session.user.id} client={getAuthClient()} userId={session.user.id}/></Surface>:accountPage==='security'?<Surface><AccountSecurity key={session.user.id} client={getAuthClient()} userId={session.user.id} mode="password"/><AccountLink title="بيانات الاتصال" icon="mail" onPress={()=>setAccountPage('contacts')}/>{process.env.EXPO_PUBLIC_OVERBACK_SESSION_LIST_ENABLED==='true'&&<AccountLink title="الأجهزة والجلسات" icon="smartphone" onPress={()=>setAccountPage('sessions')}/>} {process.env.EXPO_PUBLIC_OVERBACK_STORE_INFORMATION_ENABLED==='true'&&<AccountLink title="سياسة الخصوصية" icon="shield" onPress={()=>openPolicy('privacy')}/>} {process.env.EXPO_PUBLIC_OVERBACK_ACCOUNT_DELETION_REQUESTS_ENABLED==='true'&&<AccountLink title="حذف الحساب والبيانات" icon="trash" onPress={()=>setAccountPage('privacy')}/>}</Surface>:accountPage==='sessions'?<Surface><AccountSecurity key={session.user.id} client={getAuthClient()} userId={session.user.id} mode="sessions"/></Surface>:accountPage==='orders'?<><CustomerOrders key={'orders-'+session.user.id+':'+(target??'')+':'+(orderStatus??'')} userId={session.user.id} orderId={target} initialStatus={orderStatus} initialList={!target&&orderListMemory.current?.key===orderListKey?orderListMemory.current.state:undefined} onListChange={saveOrderList} onListReady={markOrderListReady} onOpenOrder={id=>{if(target){setAccountPage('orders',id);return}orderScrollRestore.current={key:orderListKey,y:ordersScrollY.current};router.push({pathname:'/my-shop',params:{section:'orders',target:id,fromOrders:'1'}})}} actionsOpen={!!target&&orderActionsFor===target} onCloseActions={()=>setOrderActionsFor(null)} onCart={()=>changeTab('cart')} onChooseRegion={()=>setPicker('region')} onSupport={process.env.EXPO_PUBLIC_OVERBACK_SUPPORT_ENABLED==='true'?id=>router.push({pathname:'/my-shop',params:{section:'support',order:id}}):undefined}/></>:<CustomerAddresses key={session.user.id+':'+regionId} userId={session.user.id} regionId={region?.id??null} regionName={region?.name_ar} onChooseRegion={()=>setPicker('region')}/>}
 </>}
 </>:<>
 
 {tab==='home'?<><HomeShoppingContext region={region?.name_ar} currency={currency} onRegion={()=>setPicker('region')} onCurrency={()=>setPicker('currency')}/>{(meta.fetchStatus==='paused'||products.fetchStatus==='paused')&&<Notice tone="warning">الاتصال غير متاح. ستُعرض البيانات المحفوظة إن وجدت، ويمكنك إعادة المحاولة عند عودة الاتصال.</Notice>}<HomeDiscovery categories={categories} offers={offers} banners={banners.data??[]} bannersLoading={banners.isPending&&banners.fetchStatus==='fetching'} metaLoading={metaLoading} metaError={metaError} onRetry={refresh} onSelect={chooseCategory} onAllCategories={()=>changeTab('categories')} onBanner={openBanner} shelves={<>{process.env.EXPO_PUBLIC_OVERBACK_HOME_SECTIONS_ENABLED==='true'&&client&&region&&currencyAvailable&&<ManagedHomeSections client={client} region={region.id} currency={currency} render={renderProduct} extended={managedSectionsV2} signalsEnabled={homeSignalsEnabled} onBrowse={s=>router.push(browseHref({category:s.category_id,query:'',sort:'new',inStock:s.in_stock_only,allProducts:false}))}/>} {!managedSectionsV2&&arrivals.isFetching&&!arrivals.data&&<View className="gap-2"><SectionHeading title="وصل حديثاً"/><Skeleton style={{height:120}}/></View>}{!managedSectionsV2&&arrivals.isError&&<View className="gap-2"><SectionHeading title="وصل حديثاً"/><Button label="إعادة تحميل القسم" variant="ghost" onPress={()=>void arrivals.refetch()}/></View>}{!managedSectionsV2&&!!arrivals.data?.length&&<View className="gap-2"><SectionHeading title="وصل حديثاً"/><HomeProductRail>{arrivals.data.map(renderProduct)}</HomeProductRail></View>}{!managedSectionsV2&&!!discountedOffers.length&&<View className="gap-2"><SectionHeading title="أسعار انخفضت"/><HomeProductRail>{discountedOffers.map(renderProduct)}</HomeProductRail></View>}{!managedSectionsV2&&!!bestsellers.data?.length&&!bestsellers.isError&&<View className="gap-2"><SectionHeading title="الأكثر مبيعاً"/><HomeProductRail>{bestsellers.data.map(renderProduct)}</HomeProductRail></View>}{recentOffers.length>0&&<View className="gap-2"><SectionHeading title="شاهدتها مؤخراً" action={{label:'مسح',onPress:()=>{if(actor)viewed.clear(actor)}}}/><HomeProductRail>{recentOffers.slice(0,6).map(renderProduct)}</HomeProductRail></View>}</>} products={virtualFeed?null:productResults} regionControl={regionControl} currencyControl={currencyControl}/></>:<>
 
 {metaLoading?<View style={{gap:12}}><View style={{flexDirection:'row-reverse',gap:12,overflow:'hidden'}}>{Array.from({length:5},(_,i)=><View key={i} style={{alignItems:'center',gap:8}}><Skeleton style={{width:64,height:64,borderRadius:20}}/><Skeleton style={{width:48,height:12}}/></View>)}</View></View>:metaError?<EmptyState title="تعذر تحميل الكتالوج" description="تحقق من الاتصال وأعد المحاولة." action={{label:'إعادة المحاولة',onPress:refresh}}/>:<>
 {categoryIndex&&<><BrowseAllCategories onPress={()=>chooseCategory(null)}/>{categories.length?<CategoryTiles categories={categories} offers={offers} onSelect={chooseCategory}/>:<EmptyState title="لا توجد أقسام متاحة" description="ستظهر الأقسام عند توفرها."/>}</>}
 {!categoryIndex&&regionControl}
 {!categoryIndex&&region&&<>{currencyControl??<>
 {!virtualFeed&&productResults}
 </>}</>}
 </>}
 </>}
 </>}

 {quickOffer&&client&&<HomeQuickShop key={quickOffer.product_id+':'+quickOffer.region_id+':'+quickOffer.currency_code} offer={quickOffer} client={client} onClose={()=>setQuickOffer(null)} onDetails={openProduct}/>}{automaticFeed&&<SearchModal open={searchOpen} onClose={()=>setSearchOpen(false)} value={search} onChange={setSearch} onSubmit={submitSearch} client={client} region={region?.id??null} currency={currency} categories={categories} category={tab==='categories'?category:null} onCategory={chooseCategory} onOpen={o=>{if(search.trim())preferences.rememberSearch(search);openProduct(o)}}/>}
 {compareAllowed&&comparison.length>0&&<Button label={(comparison.length===1?'اختيارات المقارنة (':'مقارنة المنتجات (')+comparison.length+')'} variant="secondary" onPress={()=>setCompareOpen(true)}/>}
 <BottomSheet open={compareOpen&&compareAllowed} title="مقارنة المنتجات" onClose={()=>setCompareOpen(false)}>{client&&region?<ComparisonPanel client={client} region={region.id} currency={currency}/>:<Notice>اختر منطقة التسوق أولاً.</Notice>}</BottomSheet>
 <BottomSheet open={attributeOpen} title="تصفية المنتجات" onClose={()=>setAttributeOpen(false)}>
 <ChoiceCard title="المنتجات المتوفرة فقط" selected={draftStock} onPress={()=>setDraftStock(v=>!v)}/>
 <CatalogPriceRange min={draftMin} max={draftMax} onMin={setDraftMin} onMax={setDraftMax} bounds={browseMeta?.facets} currency={browseV3?currency:'YER'}/>
 {!browseV3&&currency!=='YER'&&<AppText className="text-right text-xs" style={{color:colors.muted}}>التصفية بالسعر الأساسي بالريال اليمني.</AppText>}
 {browseV3&&!!(browseMeta?.facets?.brand.length||draftBrand)&&<View className="gap-2"><SectionHeading title="العلامة التجارية"/><View className="flex-row-reverse flex-wrap gap-2"><Chip label="الكل" selected={!draftBrand} onPress={()=>setDraftBrand('')}/>{browseMeta?.facets?.brand.map(value=><Chip key={value} label={value} selected={draftBrand===value} onPress={()=>setDraftBrand(value)}/>)}</View>{browseMeta?.facets?.truncated&&<Field label="اسم العلامة التجارية" value={draftBrand} maxLength={100} onChangeText={setDraftBrand}/>}</View>}
 {attributesEnabled&&<>{!browseV3&&facets.isPending?<ActivityIndicator color={colors.link}/>:!browseV3&&facets.isError?<Button label="إعادة تحميل المواصفات" variant="ghost" onPress={()=>void facets.refetch()}/>:null}{([['color','اللون'],['size','المقاس'],['capacity','السعة'],['material','الخامة']] as const).map(([key,label])=>(facetData?.[key]?.length||attributeDraft[key]||facetData?.truncated||facets.isError)?<View key={key} style={{gap:6}}><AppText style={{color:colors.text,fontWeight:'700',textAlign:'right'}}>{label}</AppText><View style={{flexDirection:'row-reverse',flexWrap:'wrap',gap:6}}><Chip label="الكل" selected={!attributeDraft[key]} onPress={()=>setAttributeDraft(d=>({...d,[key]:''}))}/>{(facetData?.[key]??[]).map(value=><Chip key={value} label={value} selected={attributeDraft[key]===value} onPress={()=>setAttributeDraft(d=>({...d,[key]:value}))}/>)}</View>{(facetData?.truncated||facets.isError||!!attributeDraft[key]&&!facetData?.[key]?.includes(attributeDraft[key]))&&<Field label={'قيمة '+label} value={attributeDraft[key]} maxLength={80} onChangeText={v=>setAttributeDraft(d=>({...d,[key]:v}))}/>}</View>:null)}</>}
 {(draftMin&&!priceBound(draftMin)||draftMax&&!priceBound(draftMax))?
 <AppText accessibilityLiveRegion="polite" style={{color:colors.danger}}>أدخل السعر بالأرقام دون فواصل الآلاف، وبمنزلتين عشريتين كحد أقصى.</AppText>:
 draftMin&&draftMax&&Number(draftMin)>Number(draftMax)?<AppText accessibilityLiveRegion="polite" style={{color:colors.danger}}>يجب ألا يتجاوز سعر البداية سعر النهاية.</AppText>:null}
 <Button label="عرض النتائج" disabled={!!draftMin&&!priceBound(draftMin)||!!draftMax&&!priceBound(draftMax)||!!draftMin&&!!draftMax&&Number(draftMin)>Number(draftMax)||!!draftBrand&&!brandBound(draftBrand)||Object.values(attributeDraft).some(v=>v.trim()&&!attributeBound(v))} onPress={()=>{updateBrowse({inStock:draftStock,min:priceBound(draftMin),max:priceBound(draftMax),brand:brandBound(draftBrand),color:attributeBound(attributeDraft.color),size:attributeBound(attributeDraft.size),capacity:attributeBound(attributeDraft.capacity),material:attributeBound(attributeDraft.material),allProducts:true});setAttributeOpen(false)}}/>
 <Button label="مسح الفلاتر" variant="ghost" onPress={()=>{setDraftStock(false);setDraftBrand('');setDraftMin('');setDraftMax('');setAttributeDraft({color:'',size:'',capacity:'',material:''})}}/>
 </BottomSheet>
 <BottomSheet open={sortOpen} title="ترتيب المنتجات" onClose={()=>setSortOpen(false)}>{sortChoices.map(value=><ChoiceCard key={value} title={sortLabels[value]} selected={sort===value} onPress={()=>{setSort(value);setSortOpen(false)}}/>)}</BottomSheet>
 <BottomSheet open={!!picker} title={picker==='region'?'اختر منطقة التسوق':picker==='appearance'?'مظهر التطبيق':'اختيار العملة'} onClose={()=>setPicker(null)}>
 {picker==='appearance'?<ThemePicker showTitle={false} onSelect={()=>setPicker(null)}/>:picker==='region'?<View testID="region-selection-sheet" className="gap-3">
 <View className="items-center gap-2 py-3"><View className="size-[72px] rounded-full items-center justify-center" style={{backgroundColor:theme.brand.accent}}><Icon name="pin" size={34} color={theme.brand.ink}/></View>
 <AppText className="text-base text-center leading-[24px]" style={{color:colors.text,fontWeight:'700'}}>أين ترغب بالتسوق؟</AppText>
 <AppText className="text-sm text-center leading-[22px]" style={{color:colors.muted}}>اختر المنطقة المناسبة لعرض الأسعار والمنتجات وخيارات التوصيل. يمكنك تغييرها لاحقاً.</AppText></View>
 {regions.map(r=><ChoiceCard key={r.id} title={r.name_ar} selected={r.id===regionId} onPress={()=>setSelectedRegion(r.id)} leading={<Icon name="pin" size={18} color={colors.link}/>}/>)}
 {!region&&regions.length>0&&<Button label="لاحقاً" variant="ghost" onPress={()=>setPicker(null)}/>}
 </View>:enabledCurrencies.map(c=><ChoiceCard key={c.code} title={c.name_ar} selected={c.code===currency} onPress={()=>{setCurrency(c.code);if(tab==='categories')updateBrowse({min:undefined,max:undefined});setPicker(null)}}/>)}
 {picker==='region'&&!regions.length&&label('لا توجد مناطق مفعّلة حالياً.')}
 </BottomSheet>

 </StoreLayout>;
}
