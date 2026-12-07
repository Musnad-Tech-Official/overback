import {useEffect,useState,useMemo,useRef,type ComponentRef} from 'react';
import {useQuery,useInfiniteQuery,useQueryClient} from '@tanstack/react-query';
import {catalogKeys,loadCatalogMeta,loadRates,loadOffers,loadCatalogAttributeChoices,homeBannerKeys,loadHomeBanners,type HomeBanner} from '@overback/api';
import {ActivityIndicator,Pressable,ScrollView,View} from 'react-native';
import {useRouter,useLocalSearchParams} from 'expo-router';
import {browseParams,browseHref,priceBound,attributeBound,accountParam,shopPaths,type AccountPage,type BrowseSort} from '../lib/shop-routes';
import {createPublicClient} from '../lib/supabase';
import {currencyLabels,stockLabel,formatCatalogPrice,normalizeCatalogSearch,type Offer} from '../lib/catalog';
import {hydrateCatalog,useCatalogState,type Currency} from '../state/catalog-state';
import {hydrateCart,useCartState} from '../state/cart-state';
import {CartView} from './cart-view';
import {useAuthStore} from '../state/app-state';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {BrandMark} from './brand';
import {Icon} from './icons';
import {StoreLayout,SectionHeading,Surface,ProductGrid,HeroBanner} from './store-layout';
import {BottomNavigation,SearchField,ProductCard,EmptyState,type StoreTab} from './storefront';
import {Chip,ThemePicker,Skeleton} from './design-primitives';
import {Button,Notice,Field} from './ui';
import {ComparisonPanel,useComparison} from './product-comparison';
import {HomeCarousel} from './home-carousel';
import {BottomSheet,useToast} from './overlays';
import {theme} from '@overback/theme';
import {CustomerAddresses} from './customer-addresses';
import {CustomerSupport} from './customer-support';
import {CustomerNotifications} from './customer-notifications';
import {CustomerProfile} from './customer-profile';
import {CustomerOrders} from './customer-orders';
import {ActiveCheckout} from './active-checkout';
import {getAuthClient} from '../lib/auth-client';
import {AccountLink,CategoryTiles,RegionChooser} from './catalog-discovery';
export function CatalogStore({tab='home'}:{tab?:StoreTab}){
 const router=useRouter(),{colors}=useTheme(),session=useAuthStore(s=>s.session);
 const toast=useToast();
 const preferences=useCatalogState();
 const cart=useCartState();
 const {regionId,currency,favorites,hydrated,setRegion,setCurrency,toggleFavorite}=preferences;
 const params=useLocalSearchParams();
 const browseRoute=browseParams(tab==='categories'?params:{}),{category,query,sort,inStock,allProducts,min,max,color,size,capacity,material}=browseRoute;
 const accountPage=tab==='account'?accountParam(params.section):'menu';
 const scrollRef=useRef<ComponentRef<typeof ScrollView>>(null);
 const [signOutBusy,setSignOutBusy]=useState(false),[signOutError,setSignOutError]=useState(false);
 const [search,setSearch]=useState(query);
 useEffect(()=>setSearch(query),[query]);
 const setAccountPage=(section:AccountPage)=>router.push({pathname:'/my-shop',params:section==='menu'?{}:{section}});
 const updateBrowse=(changes:Partial<typeof browseRoute>)=>router.push(browseHref({...browseRoute,...changes}));
 const setSort=(sort:BrowseSort)=>updateBrowse({sort});
 const [sortOpen,setSortOpen]=useState(false),[draftSort,setDraftSort]=useState<'new'|'low'|'high'>('new');
 const attributesEnabled=process.env.EXPO_PUBLIC_OVERBACK_VARIANT_ATTRIBUTES_ENABLED==='true';
 const [attributeOpen,setAttributeOpen]=useState(false),[attributeDraft,setAttributeDraft]=useState({color:'',size:'',capacity:'',material:''});
 const attributeCount=[color,size,capacity,material].filter(Boolean).length;
 const [priceOpen,setPriceOpen]=useState(false),[draftMin,setDraftMin]=useState(''),[draftMax,setDraftMax]=useState('');
 const [compareOpen,setCompareOpen]=useState(false),comparison=useComparison(s=>s.items);
 const [picker,setPicker]=useState<'region'|'currency'|null>(null);
 const client=useMemo(()=>{try{return createPublicClient()}catch{return null}},[]),queryClient=useQueryClient();
 const meta=useQuery({queryKey:catalogKeys.meta,queryFn:({signal})=>{if(!client)throw Error('configuration');return loadCatalogMeta(client,signal)}});
 const regions=meta.data?.regions??[],categories=meta.data?.categories??[],currencies=meta.data?.currencies??[],metaLoading=meta.isPending,metaError=meta.isError;
 const region=regions.find(r=>r.id===regionId);
 const rates=useQuery({queryKey:catalogKeys.rates(regionId),enabled:!!region&&!!client,queryFn:({signal})=>loadRates(client!,regionId!,signal)});
 const enabledCurrencies=currencies.filter(c=>c.code==='YER'||rates.data?.includes(c.code)),currencyAvailable=enabledCurrencies.some(c=>c.code===currency),rateError=rates.isError;
 const browse=tab==='home'||tab==='categories'||tab==='favorites',categoryIndex=tab==='categories'&&!category&&!query&&!allProducts;
 useEffect(()=>{void hydrateCatalog();void hydrateCart()},[]);
 useEffect(()=>{if(!hydrated||metaLoading||metaError)return;if(regionId&&!regions.some(r=>r.id===regionId))setRegion(null);else if(!regionId&&regions.length===1)setRegion(regions[0]!.id);},[hydrated,metaLoading,metaError,regionId,regions,setRegion]);
 const options={regionId:regionId??'',currency,category,search:query,sort,inStock,min,max,color,size,capacity,material,favorites:tab==='favorites'?[...favorites].sort():null};
 const facetContext={regionId:regionId??'',currency,category,search:query,inStock,min,max};
 const facets=useQuery({queryKey:['catalog','attribute-choices',facetContext],enabled:attributesEnabled&&attributeOpen&&!!client&&!!region&&currencyAvailable,queryFn:({signal})=>loadCatalogAttributeChoices(client!,facetContext,signal),staleTime:30000});
 const products=useInfiniteQuery({queryKey:catalogKeys.offers(options),enabled:!!client&&hydrated&&!!region&&currencyAvailable&&browse&&!categoryIndex&&(tab!=='favorites'||favorites.length>0),initialPageParam:0,queryFn:({pageParam,signal})=>loadOffers(client!,options,pageParam,signal),getNextPageParam:last=>last.next});
 const banners=useQuery({queryKey:homeBannerKeys.list(regionId),enabled:!!client&&hydrated&&tab==='home',queryFn:({signal})=>loadHomeBanners(client!,regionId,signal),staleTime:30000,refetchInterval:60000});

 const offers=products.data?.pages.flatMap(p=>p.rows)??[],loading=products.isFetching,error=products.isError,more=products.hasNextPage;
 const refresh=()=>{void queryClient.invalidateQueries({queryKey:['catalog']})};
 function changeTab(next:StoreTab){scrollRef.current?.scrollTo({y:0,animated:false});setPicker(null);setSortOpen(false);if(next===tab){if(next==='categories'&&(category||query||allProducts||inStock||sort!=='new'))router.push('/browse');else if(next==='account'&&accountPage!=='menu')router.push('/my-shop');return;}router.navigate(shopPaths[next]);}
 function chooseCategory(id:string|null){router.push(browseHref({category:id,query:'',sort:'new',inStock:false,allProducts:id===null}));}
 function submitSearch(){router.push(browseHref({category:null,query:normalizeCatalogSearch(search),sort:'new',inStock:false,allProducts:true}));}
 function openProduct(o:Offer){router.push({pathname:'/product',params:{id:o.product_id,variant:o.variant_id}});}
 const label=(value:string)=> <AppText style={{color:colors.muted,textAlign:'right',fontSize:14,lineHeight:22}}>{value}</AppText>;
 const setSelectedRegion=(id:string)=>{setRegion(id);setPicker(null)};
 function openBanner(b:HomeBanner){if(b.target_kind==='catalog')chooseCategory(null);else if(b.target_kind==='category'&&b.category_id)chooseCategory(b.category_id);else if(b.target_kind==='product'&&b.product_id){if(!region){setPicker('region');return}router.push({pathname:'/product',params:{id:b.product_id}})}}
 const header=<View style={{paddingHorizontal:14,paddingVertical:6,gap:6,backgroundColor:colors.surface,borderBottomWidth:1,borderColor:colors.border}}>
 {tab==='home'?<View style={{flexDirection:'row-reverse',alignItems:'center',justifyContent:'space-between',gap:8,minHeight:44}}><View style={{flexDirection:'row-reverse',alignItems:'center',gap:5}}><BrandMark size={38} inverse={colors.text===theme.dark.text}/><AppText style={{color:colors.text,fontSize:21,fontWeight:'700'}}>overback</AppText></View><Pressable accessibilityRole="button" accessibilityLabel="اختيار منطقة التسعير" onPress={()=>setPicker('region')} style={{flexDirection:'row-reverse',alignItems:'center',gap:4,minHeight:44,flexShrink:1}}><Icon name="pin" color={colors.link} size={19}/><View><AppText style={{fontSize:10,color:colors.muted,textAlign:'right'}}>تسوّق في</AppText><AppText numberOfLines={1} style={{fontSize:14,color:colors.text,fontWeight:'700',textAlign:'right'}}>{region?.name_ar??'اختر المنطقة'} ▾</AppText></View></Pressable></View>:<View style={{minHeight:44,flexDirection:'row-reverse',alignItems:'center',justifyContent:'space-between',gap:8}}><AppText style={{color:colors.text,fontSize:20,fontWeight:'700',textAlign:'right'}}>{tab==='categories'?(categoryIndex?'الأقسام':query?'نتائج البحث':category?categories.find(c=>c.id===category)?.name_ar??'المنتجات':'كل المنتجات'):tab==='favorites'?'المفضلة':tab==='cart'?'سلة التسوق':'حسابي'}</AppText>{tab==='categories'&&!categoryIndex?<Pressable accessibilityRole="button" accessibilityLabel="كل الأقسام" onPress={()=>changeTab('categories')} style={{minHeight:44,justifyContent:'center'}}><AppText style={{color:colors.link,fontWeight:'700'}}>كل الأقسام</AppText></Pressable>:<Pressable accessibilityRole="button" accessibilityLabel="اختيار منطقة التسعير" onPress={()=>setPicker('region')} style={{minHeight:44,flexDirection:'row-reverse',alignItems:'center',gap:4}}><Icon name="pin" color={colors.link} size={17}/><AppText style={{color:colors.text,fontSize:13}}>{region?.name_ar??'اختر المنطقة'}</AppText></Pressable>}</View>}
 {(tab==='home'||tab==='categories')&&<SearchField value={search} onChange={setSearch} onSubmit={submitSearch} placeholder="ما الذي تبحث عنه؟"/>}</View>;
 // Product discovery is one card per product, not one card per variant. Favorites retain the exact variant saved.
 const seenProducts=new Set<string>();const uniqueOffers=tab==='favorites'?offers:offers.filter(o=>{if(seenProducts.has(o.product_id))return false;seenProducts.add(o.product_id);return true});
 const visibleOffers=tab==='home'?uniqueOffers.slice(0,4):uniqueOffers;
 const renderProduct=(o:Offer)=><ProductCard key={tab==='favorites'?o.variant_id:o.product_id} name={o.product_name+(tab==='favorites'&&o.variant_name?' · '+o.variant_name:'')} priceLabel={formatCatalogPrice(o.display_price,currency)} image={o.image_url?{uri:o.image_url}:undefined} favorite={favorites.includes(o.variant_id)} onFavorite={()=>{const saved=favorites.includes(o.variant_id);toggleFavorite(o.variant_id);toast({message:saved?'أزيل من المفضلة':'تم الحفظ في المفضلة',tone:'success'})}} available={o.in_stock===true} onAdd={()=>openProduct(o)} chooseOptions offerLabel={o.in_stock===true?undefined:stockLabel(o.in_stock)} onOpen={()=>openProduct(o)}/>;
 const regionControl=!region?(regions.length?<RegionChooser regions={regions} onSelect={setSelectedRegion}/>:<EmptyState title="المناطق قيد التجهيز" description="ستظهر المنتجات عند تفعيل منطقة التسعير." icon="pin"/>):null;
 const currencyControl=region&&!currencyAvailable&&rates.isPending&&currency!=='YER'?<Skeleton style={{height:56}}/>:region&&!currencyAvailable?<EmptyState title="العملة غير متاحة" description={rateError?'تعذر تحميل أسعار الصرف.':'اختر عملة متاحة لمنطقتك.'} action={{label:'اختيار الريال اليمني',onPress:()=>setCurrency('YER')}}/>:null;
 const productResults=<>{!!visibleOffers.length&&<ProductGrid>{visibleOffers.map(renderProduct)}</ProductGrid>}{loading&&(!visibleOffers.length?<ProductGrid>{Array.from({length:4},(_,i)=><View key={i} style={{backgroundColor:colors.surface,borderRadius:14,padding:8,gap:8}}><Skeleton style={{aspectRatio:1.12,height:undefined,width:'100%'}}/><Skeleton style={{width:'86%'}}/><Skeleton style={{width:'58%'}}/></View>)}</ProductGrid>:<ActivityIndicator color={colors.link}/>)}
 {error?<EmptyState title="تعذر تحميل المنتجات" description="تحقق من الاتصال وأعد المحاولة." action={{label:'إعادة المحاولة',onPress:refresh}}/>:!loading&&!visibleOffers.length?<EmptyState title={tab==='favorites'?'مفضلتك فارغة':'لا توجد منتجات مطابقة'} description={tab==='favorites'?'اضغط على القلب لحفظ ما يعجبك.':'جرّب البحث عن منتج آخر أو تغيير التصنيف.'} icon={tab==='favorites'?'heart':'package'} action={tab==='favorites'?{label:'تصفح المنتجات',onPress:()=>changeTab('home')}:undefined}/>:null}
 {tab!=='home'&&more&&!loading&&<Button label="عرض المزيد" variant="secondary" onPress={()=>void products.fetchNextPage()}/>}</>;
 return <StoreLayout scrollRef={scrollRef} key={tab+':'+(tab==='categories'?(category??'')+':'+query+':'+allProducts+':'+inStock +':'+sort+':'+(min??'')+':'+(max??'')+':'+JSON.stringify([color,size,capacity,material]):tab==='account'?accountPage:'')} header={header} footer={<BottomNavigation active={tab} onChange={changeTab} cartCount={cart.lines.reduce((n,l)=>n+l.quantity,0)}/>}>
 {tab==='cart'?<CartView client={client} regionId={region?.id??null} regionName={region?.name_ar} currency={currency} chooseRegion={()=>setPicker('region')} continueShopping={()=>changeTab('home')} signedIn={!!session} signIn={()=>router.push({pathname:'/login',params:{next:'cart'}})} onOpenProduct={openProduct}/>:tab==='account'?<>
 {accountPage==='menu'?<><View style={{backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border,borderRadius:18,padding:18,gap:12}}><View style={{flexDirection:'row-reverse',alignItems:'center',gap:12}}><View style={{width:52,height:52,borderRadius:18,backgroundColor:theme.brand.accent,alignItems:'center',justifyContent:'center'}}><Icon name="account" size={28} color={theme.brand.ink}/></View><View style={{flex:1,gap:4}}><AppText style={{color:colors.text,fontSize:20,fontWeight:'700',textAlign:'right'}}>{session?'أهلاً بعودتك':'أهلاً بك في أوفر باك'}</AppText><AppText numberOfLines={1} style={{color:colors.muted,fontSize:13,textAlign:'right'}}>{session?'حسابك الشخصي':'سجّل الدخول لإدارة طلباتك وعناوينك.'}</AppText></View></View>{!session&&<Button label="تسجيل الدخول" onPress={()=>router.push('/login')}/>}</View>
 <Surface><SectionHeading title="حسابي وطلباتي"/><AccountLink title="الملف الشخصي" icon="account" onPress={()=>session?setAccountPage('profile'):router.push('/login')}/><AccountLink title="طلباتي" icon="package" onPress={()=>session?setAccountPage('orders'):router.push('/login')}/><AccountLink title="عناوين التوصيل" icon="pin" onPress={()=>session?setAccountPage('addresses'):router.push('/login')}/><AccountLink title="المفضلة" subtitle={favorites.length?favorites.length+' منتج محفوظ':undefined} icon="heart" onPress={()=>changeTab('favorites')}/></Surface>
 {process.env.EXPO_PUBLIC_OVERBACK_NOTIFICATIONS_ENABLED==='true'&&<Surface><AccountLink title="الإشعارات" icon="bell" onPress={()=>session?setAccountPage('notifications'):router.push('/login')}/></Surface>}
 {process.env.EXPO_PUBLIC_OVERBACK_SUPPORT_ENABLED==='true'&&<Surface><AccountLink title="خدمة العملاء" icon="bell" onPress={()=>session?setAccountPage('support'):router.push('/login')}/></Surface>}
 <Surface><SectionHeading title="الإعدادات"/><AccountLink title="منطقة التسوق" subtitle={region?.name_ar??'اختر المنطقة'} icon="pin" onPress={()=>setPicker('region')}/><AccountLink title="العملة" subtitle={currencyLabels[currency]} icon="tag" onPress={()=>setPicker('currency')}/><AccountLink title="مظهر التطبيق" icon="settings" onPress={()=>setAccountPage('appearance')}/></Surface>
 {session&&<Button label="تسجيل الخروج" variant="secondary" busy={signOutBusy} onPress={async()=>{if(signOutBusy)return;setSignOutBusy(true);setSignOutError(false);try{const {error}=await getAuthClient().auth.signOut({scope:'local'});if(error)setSignOutError(true)}catch{setSignOutError(true)}finally{setSignOutBusy(false)}}}/>}
 {signOutError&&<Notice>تعذر تسجيل الخروج. أعد المحاولة.</Notice>}</>:<>
 <SectionHeading title={accountPage==='profile'?'الملف الشخصي':accountPage==='orders'?'طلباتي':accountPage==='addresses'?'عناوين التوصيل':accountPage==='support'?'خدمة العملاء':accountPage==='notifications'?'الإشعارات':'مظهر التطبيق'} action={{label:'رجوع',onPress:()=>setAccountPage('menu')}}/>
 {accountPage==='appearance'?<Surface><ThemePicker/></Surface>:!session?<EmptyState title="سجّل الدخول أولاً" description="يمكنك إدارة بيانات حسابك بعد تسجيل الدخول." icon="account" action={{label:'تسجيل الدخول',onPress:()=>router.push('/login')}}/>:accountPage==='notifications'?<CustomerNotifications key={session.user.id} userId={session.user.id} onOrders={()=>setAccountPage('orders')} onSupport={()=>setAccountPage(process.env.EXPO_PUBLIC_OVERBACK_SUPPORT_ENABLED==='true'?'support':'menu')}/>:accountPage==='support'?<CustomerSupport key={session.user.id} userId={session.user.id}/>:accountPage==='profile'?<Surface><CustomerProfile key={session.user.id} client={getAuthClient()} userId={session.user.id}/></Surface>:accountPage==='orders'?<><ActiveCheckout key={'hold-'+session.user.id} userId={session.user.id}/><CustomerOrders key={'orders-'+session.user.id} userId={session.user.id}/></>:<CustomerAddresses key={session.user.id+':'+regionId} userId={session.user.id} regionId={regionId} regionName={region?.name_ar} onChooseRegion={()=>setPicker('region')}/>}
 </>}
 </>:<>
 {tab==='home'&&<>{banners.isPending&&banners.fetchStatus==='fetching'?<Skeleton style={{height:180,borderRadius:20}}/>:banners.data?.length?<HomeCarousel slides={banners.data} onOpen={openBanner} busy={false}/>:<HeroBanner title="تسوّق بطريقتك" subtitle="اكتشف منتجات تناسب احتياجاتك في منطقتك." kicker="أوفر باك" action={<Pressable accessibilityRole="button" onPress={()=>chooseCategory(null)} style={{alignSelf:'flex-end',paddingHorizontal:14,paddingVertical:11,borderRadius:12,backgroundColor:theme.brand.accent}}><AppText style={{color:theme.brand.ink,fontWeight:'700'}}>تصفح المنتجات</AppText></Pressable>}/>} <SectionHeading title="أقسام التسوق" action={{label:'عرض الكل',onPress:()=>changeTab('categories')}}/></>}
 {tab==='categories'&&categoryIndex&&label('اختر القسم الذي تريد استكشافه.')}
 {metaLoading?<View style={{gap:12}}><View style={{flexDirection:'row-reverse',gap:12,overflow:'hidden'}}>{Array.from({length:5},(_,i)=><View key={i} style={{alignItems:'center',gap:8}}><Skeleton style={{width:64,height:64,borderRadius:20}}/><Skeleton style={{width:48,height:12}}/></View>)}</View></View>:metaError?<EmptyState title="تعذر تحميل الكتالوج" description="تحقق من الاتصال وأعد المحاولة." action={{label:'إعادة المحاولة',onPress:refresh}}/>:<>
 {(tab==='home'||categoryIndex)&&<><CategoryTiles categories={categories} offers={offers} compact={tab==='home'} onSelect={chooseCategory}/>{categoryIndex&&<Button label="عرض جميع المنتجات" variant="secondary" onPress={()=>chooseCategory(null)}/>}</>}
 {regionControl}
 {!categoryIndex&&region&&<>{currencyControl??<>
 {tab==='home'?<SectionHeading title="مختارات من المتجر" action={{label:'عرض الكل',onPress:()=>chooseCategory(null)}}/>:tab==='categories'?<View style={{flexDirection:'row-reverse',justifyContent:'space-between',alignItems:'center'}}>{label(visibleOffers.length+' منتج معروض')}<Chip label={currencyLabels[currency]+' ▾'} onPress={()=>setPicker('currency')}/></View>:null}
 {tab==='categories'&&<View style={{flexDirection:'row-reverse',alignItems:'center',gap:8,flexWrap:'wrap'}}><Chip label={'ترتيب: '+({new:'الافتراضي',low:'الأقل سعراً',high:'الأعلى سعراً'}[sort])+' ▾'} onPress={()=>{setDraftSort(sort);setSortOpen(true)}}/><Chip label="المتوفر فقط" selected={inStock} onPress={()=>updateBrowse({inStock:!inStock,allProducts:true})}/><Chip label={min||max?'السعر محدد':'نطاق السعر'} selected={!!(min||max)} onPress={()=>{setDraftMin(min??'');setDraftMax(max??'');setPriceOpen(true)}}/>{attributesEnabled&&<Chip label={'المواصفات'+(attributeCount?' ('+attributeCount+')':'')} selected={attributeCount>0} onPress={()=>{setAttributeDraft({color:color??'',size:size??'',capacity:capacity??'',material:material??''});setAttributeOpen(true)}}/>}{(sort!=='new'||inStock||min||max||attributeCount>0)&&<Pressable accessibilityRole="button" onPress={()=>updateBrowse({sort:'new',inStock:false,min:undefined,max:undefined,color:undefined,size:undefined,capacity:undefined,material:undefined})} style={{minHeight:44,justifyContent:'center'}}><AppText style={{color:colors.link}}>إعادة ضبط</AppText></Pressable>}</View>}
 {productResults}{tab==='home'&&visibleOffers.length>0&&<><Button label="عرض جميع المنتجات" variant="secondary" onPress={()=>chooseCategory(null)}/>{categories.filter(c=>uniqueOffers.slice(4).filter(o=>o.category_id===c.id).length>=2).slice(0,2).map(c=><View key={c.id} style={{gap:10}}><SectionHeading title={'من قسم '+c.name_ar} action={{label:'عرض القسم',onPress:()=>chooseCategory(c.id)}}/><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{flexDirection:'row-reverse',gap:10}}>{uniqueOffers.slice(4).filter(o=>o.category_id===c.id).slice(0,6).map(o=><View key={o.product_id} style={{width:150}}>{renderProduct(o)}</View>)}</ScrollView></View>)}</>}
 </>}</>}
 </>}
 </>}
 {browse&&comparison.length>0&&<Button label={'مقارنة المنتجات ('+comparison.length+')'} variant="secondary" onPress={()=>setCompareOpen(true)}/>}
 <BottomSheet open={compareOpen} title="مقارنة المنتجات" onClose={()=>setCompareOpen(false)}>{client&&region?<ComparisonPanel client={client} region={region.id} currency={currency}/>:<Notice>اختر منطقة التسوق أولاً.</Notice>}</BottomSheet>
 <BottomSheet open={attributeOpen} title="فلترة المواصفات" onClose={()=>setAttributeOpen(false)}><Notice>اختر من المواصفات المتاحة في منطقتك. يجب أن يطابق المتغير نفسه جميع القيم المحددة.</Notice>{!region||!currencyAvailable?<Notice>اختر منطقة وعملة متاحة أولاً.</Notice>:facets.isPending?<ActivityIndicator color={colors.link}/>:facets.isError?<><Notice>تعذر تحميل الخيارات. يمكنك إعادة المحاولة أو كتابة القيمة المسجلة.</Notice><Button label="إعادة المحاولة" variant="secondary" onPress={()=>void facets.refetch()}/></>:null}{facets.data?.truncated&&<Notice>تُعرض أول 50 قيمة لكل مواصفة. يمكنك كتابة قيمة أخرى مطابقة.</Notice>}{([['color','اللون'],['size','المقاس'],['capacity','السعة'],['material','الخامة']] as const).map(([key,label])=><View key={key} style={{gap:8}}><AppText style={{color:colors.text,fontWeight:'700',textAlign:'right'}}>{label}</AppText><View style={{flexDirection:'row-reverse',flexWrap:'wrap',gap:8}}><Chip label="الكل" selected={!attributeDraft[key]} onPress={()=>setAttributeDraft(d=>({...d,[key]:''}))}/>{(facets.data?.[key]??[]).map(value=><Chip key={value} label={value} selected={attributeDraft[key]===value} onPress={()=>setAttributeDraft(d=>({...d,[key]:value}))}/>)}</View>{(facets.isError||facets.data?.truncated||!!attributeDraft[key]&&!facets.data?.[key].includes(attributeDraft[key]))&&<Field label={'قيمة '+label} value={attributeDraft[key]} maxLength={80} onChangeText={v=>setAttributeDraft(d=>({...d,[key]:v}))}/>}</View>)}<Button label="تطبيق" disabled={Object.values(attributeDraft).some(v=>v.trim()&&!attributeBound(v))} onPress={()=>{updateBrowse({color:attributeBound(attributeDraft.color),size:attributeBound(attributeDraft.size),capacity:attributeBound(attributeDraft.capacity),material:attributeBound(attributeDraft.material),allProducts:true});setAttributeOpen(false)}}/><Button label="مسح المواصفات" variant="secondary" onPress={()=>{updateBrowse({color:undefined,size:undefined,capacity:undefined,material:undefined});setAttributeOpen(false)}}/></BottomSheet>
 <BottomSheet open={priceOpen} title="نطاق السعر" onClose={()=>setPriceOpen(false)}><Notice>النطاق بالريال اليمني الأساسي للمنطقة، حتى عند عرض الأسعار بعملة أخرى.</Notice><Field label="من — ريال يمني" value={draftMin} onChangeText={setDraftMin} keyboardType="decimal-pad" maxLength={15}/><Field label="إلى — ريال يمني" value={draftMax} onChangeText={setDraftMax} keyboardType="decimal-pad" maxLength={15}/><Button label="تطبيق" disabled={!!draftMin&&!priceBound(draftMin)||!!draftMax&&!priceBound(draftMax)||!!draftMin&&!!draftMax&&Number(draftMin)>Number(draftMax)} onPress={()=>{updateBrowse({min:priceBound(draftMin),max:priceBound(draftMax),allProducts:true});setPriceOpen(false)}}/></BottomSheet>
 <BottomSheet open={sortOpen} title="ترتيب المنتجات" onClose={()=>setSortOpen(false)}>{([['new','الافتراضي'],['low','الأقل سعراً'],['high','الأعلى سعراً']] as const).map(([value,name])=><Pressable key={value} accessibilityRole="radio" accessibilityState={{checked:draftSort===value}} onPress={()=>setDraftSort(value)} style={{flexDirection:'row-reverse',justifyContent:'space-between',alignItems:'center',minHeight:48,paddingHorizontal:12,borderBottomWidth:1,borderColor:colors.border}}><AppText style={{color:colors.text}}>{name}</AppText>{draftSort===value&&<Icon name="check" color={colors.link}/>}</Pressable>)}<Button label="تطبيق الترتيب" onPress={()=>{setSort(draftSort);setSortOpen(false)}}/></BottomSheet>
 <BottomSheet open={!!picker} title={picker==='region'?'اختيار منطقة التسعير':'اختيار العملة'} onClose={()=>setPicker(null)}>
 {picker==='region'?regions.map(r=><Button key={r.id} label={r.name_ar} variant={r.id===regionId?'primary':'secondary'} onPress={()=>{setSelectedRegion(r.id)}}/>):enabledCurrencies.map(c=><Button key={c.code} label={c.name_ar} variant={c.code===currency?'primary':'secondary'} onPress={()=>{setCurrency(c.code);if(tab==='categories')updateBrowse({min:undefined,max:undefined});setPicker(null)}}/>)}
 {picker==='region'&&!regions.length&&label('لا توجد مناطق مفعّلة حالياً.')}
 </BottomSheet>

 </StoreLayout>;
}
