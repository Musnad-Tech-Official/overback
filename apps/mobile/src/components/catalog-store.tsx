import {useEffect,useState,useMemo} from 'react';
import {useQuery,useInfiniteQuery,useQueryClient,useMutation} from '@tanstack/react-query';
import {catalogKeys,loadCatalogMeta,loadRates,loadOffers,homeBannerKeys,loadHomeBanners,loadBannerProduct,type HomeBanner} from '@overback/api';
import {ActivityIndicator,Pressable,ScrollView,View} from 'react-native';
import {useRouter} from 'expo-router';
import {createPublicClient} from '../lib/supabase';
import {currencyLabels,stockLabel,formatCatalogPrice,normalizeCatalogSearch,type Offer} from '../lib/catalog';
import {hydrateCatalog,useCatalogState,type Currency} from '../state/catalog-state';
import {hydrateCart,useCartState} from '../state/cart-state';
import {CartView} from './cart-view';
import {ProductDetail} from './product-detail';
import {useAuthStore} from '../state/app-state';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {Brand} from './brand';
import {Icon} from './icons';
import {StoreLayout,SectionHeading,Surface,ProductGrid,HeroBanner} from './store-layout';
import {BottomNavigation,SearchField,ProductCard,EmptyState,type StoreTab} from './storefront';
import {Chip,ThemePicker} from './design-primitives';
import {Button,Notice} from './ui';
import {HomeCarousel} from './home-carousel';
import {BottomSheet} from './overlays';
import {theme} from '@overback/theme';
import {CustomerAddresses} from './customer-addresses';
import {CustomerProfile} from './customer-profile';
import {CustomerOrders} from './customer-orders';
import {ActiveCheckout} from './active-checkout';
import {getAuthClient} from '../lib/auth-client';
import {AccountLink,CategoryTiles,RegionChooser} from './catalog-discovery';
export function CatalogStore(){
 const router=useRouter(),{colors}=useTheme(),session=useAuthStore(s=>s.session);
 const preferences=useCatalogState();
 const cart=useCartState();
 const {regionId,currency,favorites,hydrated,setRegion,setCurrency,toggleFavorite}=preferences;
 const [tab,setTab]=useState<StoreTab>('home');
 const [allProducts,setAllProducts]=useState(false);
 const [accountPage,setAccountPage]=useState<'menu'|'profile'|'orders'|'addresses'|'appearance'>('menu');
 const [signOutBusy,setSignOutBusy]=useState(false),[signOutError,setSignOutError]=useState(false);
 const [category,setCategory]=useState<string|null>(null),[search,setSearch]=useState(''),[query,setQuery]=useState(''),[sort,setSort]=useState<'new'|'low'|'high'>('new');
 const [picker,setPicker]=useState<'region'|'currency'|null>(null),[selected,setSelected]=useState<Offer|null>(null);
 const client=useMemo(()=>{try{return createPublicClient()}catch{return null}},[]),queryClient=useQueryClient();
 const meta=useQuery({queryKey:catalogKeys.meta,queryFn:({signal})=>{if(!client)throw Error('configuration');return loadCatalogMeta(client,signal)}});
 const regions=meta.data?.regions??[],categories=meta.data?.categories??[],currencies=meta.data?.currencies??[],metaLoading=meta.isPending,metaError=meta.isError;
 const region=regions.find(r=>r.id===regionId);
 const rates=useQuery({queryKey:catalogKeys.rates(regionId),enabled:!!region&&!!client,queryFn:({signal})=>loadRates(client!,regionId!,signal)});
 const enabledCurrencies=currencies.filter(c=>c.code==='YER'||rates.data?.includes(c.code)),currencyAvailable=enabledCurrencies.some(c=>c.code===currency),rateError=rates.isError;
 const browse=tab==='home'||tab==='categories'||tab==='favorites',categoryIndex=tab==='categories'&&!category&&!query&&!allProducts;
 useEffect(()=>{void hydrateCatalog();void hydrateCart()},[]);
 useEffect(()=>{if(!hydrated||metaLoading||metaError)return;if(regionId&&!regions.some(r=>r.id===regionId))setRegion(null);else if(!regionId&&regions.length===1)setRegion(regions[0]!.id);},[hydrated,metaLoading,metaError,regionId,regions,setRegion]);
 const options={regionId:regionId??'',currency,category,search:query,sort,favorites:tab==='favorites'?[...favorites].sort():null};
 const products=useInfiniteQuery({queryKey:catalogKeys.offers(options),enabled:!!client&&hydrated&&!!region&&currencyAvailable&&browse&&!categoryIndex&&(tab!=='favorites'||favorites.length>0),initialPageParam:0,queryFn:({pageParam,signal})=>loadOffers(client!,options,pageParam,signal),getNextPageParam:last=>last.next});
 const banners=useQuery({queryKey:homeBannerKeys.list(regionId),enabled:!!client&&hydrated&&tab==='home',queryFn:({signal})=>loadHomeBanners(client!,regionId,signal),staleTime:30000,refetchInterval:60000});
 const bannerProduct=useMutation({mutationFn:async(id:string)=>{if(!client||!regionId||!currencyAvailable)throw Error('region required');return {regionId,currency,offer:await loadBannerProduct(client,id,regionId,currency,new AbortController().signal)}},onSuccess:result=>{if(result.regionId===useCatalogState.getState().regionId&&result.currency===useCatalogState.getState().currency&&result.offer)setSelected(result.offer)}});
 const offers=products.data?.pages.flatMap(p=>p.rows)??[],loading=products.isFetching,error=products.isError,more=products.hasNextPage;
 const refresh=()=>{void queryClient.invalidateQueries({queryKey:['catalog']})};
 function changeTab(next:StoreTab){setAccountPage('menu');setSelected(null);setCategory(null);setQuery('');setSearch('');setAllProducts(false);setSort('new');setTab(next);}
 function chooseCategory(id:string|null){setCategory(id);setSearch('');setQuery('');setAllProducts(id===null);setTab('categories');}
 function submitSearch(){setCategory(null);setQuery(normalizeCatalogSearch(search));setAllProducts(true);setTab('categories');}
 const label=(value:string)=> <AppText style={{color:colors.muted,textAlign:'right',fontSize:14,lineHeight:22}}>{value}</AppText>;
 const setSelectedRegion=(id:string)=>{setRegion(id);setPicker(null);setSelected(null)};
 function openBanner(b:HomeBanner){bannerProduct.reset();if(b.target_kind==='catalog')chooseCategory(null);else if(b.target_kind==='category'&&b.category_id)chooseCategory(b.category_id);else if(b.target_kind==='product'&&b.product_id){if(!region){setPicker('region');return}bannerProduct.mutate(b.product_id)}}
 const header=<View style={{paddingHorizontal:12,paddingVertical:8,gap:8,backgroundColor:colors.surface,borderBottomWidth:1,borderColor:colors.border}}><View style={{flexDirection:'row-reverse',alignItems:'center',justifyContent:'space-between',gap:10}}><Brand compact style={{flex:1}}/><Pressable accessibilityRole="button" accessibilityLabel="اختيار منطقة التسعير" onPress={()=>setPicker('region')} style={{flexDirection:'row-reverse',alignItems:'center',gap:5,minHeight:44,flexShrink:1}}><Icon name="pin" color={colors.link} size={20}/><View><AppText style={{fontSize:11,color:colors.muted,textAlign:'right'}}>منطقة التسوق</AppText><AppText numberOfLines={1} style={{fontSize:14,color:colors.text,fontWeight:'700',textAlign:'right'}}>{region?.name_ar??'اختر المنطقة'} ▾</AppText></View></Pressable></View>
 {(tab==='home'||tab==='categories')&&<SearchField value={search} onChange={setSearch} onSubmit={submitSearch}/>}</View>;
 // Product discovery is one card per product, not one card per variant. Favorites retain the exact variant saved.
 const uniqueOffers=tab==='favorites'?offers:offers.filter((offer,index)=>offers.findIndex(o=>o.product_id===offer.product_id)===index);
 const visibleOffers=tab==='home'?uniqueOffers.slice(0,8):uniqueOffers;
 const renderProduct=(o:Offer)=><ProductCard key={tab==='favorites'?o.variant_id:o.product_id} name={o.product_name+(tab==='favorites'&&o.variant_name?' · '+o.variant_name:'')} priceLabel={formatCatalogPrice(o.display_price,currency)} image={o.image_url?{uri:o.image_url}:undefined} favorite={favorites.includes(o.variant_id)} onFavorite={()=>toggleFavorite(o.variant_id)} available={o.in_stock===true} onAdd={()=>setSelected(o)} chooseOptions offerLabel={o.in_stock===true?undefined:stockLabel(o.in_stock)} onOpen={()=>setSelected(o)}/>;
 const regionControl=!region?(regions.length?<RegionChooser regions={regions} onSelect={setSelectedRegion}/>:<EmptyState title="المناطق قيد التجهيز" description="ستظهر المنتجات عند تفعيل منطقة التسعير." icon="pin"/>):null;
 const currencyControl=region&&!currencyAvailable?<EmptyState title="العملة غير متاحة" description={rateError?'تعذر تحميل أسعار الصرف.':'اختر عملة متاحة لمنطقتك.'} action={{label:'اختيار الريال اليمني',onPress:()=>setCurrency('YER')}}/>:null;
 const productResults=<>{!!visibleOffers.length&&<ProductGrid>{visibleOffers.map(renderProduct)}</ProductGrid>}{loading&&<ActivityIndicator color={colors.link}/>}
 {error?<EmptyState title="تعذر تحميل المنتجات" description="تحقق من الاتصال وأعد المحاولة." action={{label:'إعادة المحاولة',onPress:refresh}}/>:!loading&&!visibleOffers.length?<EmptyState title={tab==='favorites'?'مفضلتك فارغة':'لا توجد منتجات مطابقة'} description={tab==='favorites'?'اضغط على القلب لحفظ ما يعجبك.':'جرّب البحث عن منتج آخر أو تغيير التصنيف.'} icon={tab==='favorites'?'heart':'package'} action={tab==='favorites'?{label:'تصفح المنتجات',onPress:()=>changeTab('home')}:undefined}/>:null}
 {tab!=='home'&&more&&!loading&&<Button label="عرض المزيد" variant="secondary" onPress={()=>void products.fetchNextPage()}/>}</>;
 return <StoreLayout key={tab} header={header} footer={<BottomNavigation active={tab} onChange={changeTab} cartCount={cart.lines.reduce((n,l)=>n+l.quantity,0)}/>}>
 {tab==='cart'?<CartView client={client} regionId={region?.id??null} regionName={region?.name_ar} currency={currency} chooseRegion={()=>setPicker('region')} continueShopping={()=>changeTab('home')} signedIn={!!session} signIn={()=>router.push('/login')} onOpenProduct={setSelected}/>:tab==='account'?<>
 {accountPage==='menu'?<><SectionHeading title="حسابي"/><View style={{backgroundColor:theme.brand.primary,borderRadius:18,padding:18,gap:12}}><View style={{flexDirection:'row-reverse',alignItems:'center',gap:12}}><View style={{width:52,height:52,borderRadius:18,backgroundColor:theme.brand.accent,alignItems:'center',justifyContent:'center'}}><Icon name="account" size={28} color={theme.brand.ink}/></View><View style={{flex:1,gap:4}}><AppText style={{color:'#FFFFFF',fontSize:20,fontWeight:'700',textAlign:'right'}}>{session?'أهلاً بعودتك':'أهلاً بك في أوفر باك'}</AppText><AppText numberOfLines={1} style={{color:'#FFFFFF',fontSize:13,textAlign:'right'}}>{session?'حسابك الشخصي':'سجّل الدخول لإدارة طلباتك وعناوينك.'}</AppText></View></View>{!session&&<Button label="تسجيل الدخول" variant="accent" onPress={()=>router.push('/login')}/>}</View>
 <Surface><SectionHeading title="حسابي وطلباتي"/><AccountLink title="الملف الشخصي" icon="account" onPress={()=>session?setAccountPage('profile'):router.push('/login')}/><AccountLink title="طلباتي" icon="package" onPress={()=>session?setAccountPage('orders'):router.push('/login')}/><AccountLink title="عناوين التوصيل" icon="pin" onPress={()=>session?setAccountPage('addresses'):router.push('/login')}/><AccountLink title="المفضلة" subtitle={favorites.length?favorites.length+' منتج محفوظ':undefined} icon="heart" onPress={()=>changeTab('favorites')}/></Surface>
 <Surface><SectionHeading title="الإعدادات"/><AccountLink title="منطقة التسوق" subtitle={region?.name_ar??'اختر المنطقة'} icon="pin" onPress={()=>setPicker('region')}/><AccountLink title="العملة" subtitle={currencyLabels[currency]} icon="tag" onPress={()=>setPicker('currency')}/><AccountLink title="مظهر التطبيق" icon="settings" onPress={()=>setAccountPage('appearance')}/></Surface>
 {session&&<Button label="تسجيل الخروج" variant="secondary" busy={signOutBusy} onPress={async()=>{if(signOutBusy)return;setSignOutBusy(true);setSignOutError(false);try{const {error}=await getAuthClient().auth.signOut({scope:'local'});if(error)setSignOutError(true)}catch{setSignOutError(true)}finally{setSignOutBusy(false)}}}/>}
 {signOutError&&<Notice>تعذر تسجيل الخروج. أعد المحاولة.</Notice>}</>:<>
 <SectionHeading title={accountPage==='profile'?'الملف الشخصي':accountPage==='orders'?'طلباتي':accountPage==='addresses'?'عناوين التوصيل':'مظهر التطبيق'} action={{label:'رجوع',onPress:()=>setAccountPage('menu')}}/>
 {accountPage==='appearance'?<Surface><ThemePicker/></Surface>:!session?<EmptyState title="سجّل الدخول أولاً" description="يمكنك إدارة بيانات حسابك بعد تسجيل الدخول." icon="account" action={{label:'تسجيل الدخول',onPress:()=>router.push('/login')}}/>:accountPage==='profile'?<Surface><CustomerProfile key={session.user.id} client={getAuthClient()} userId={session.user.id}/></Surface>:accountPage==='orders'?<><ActiveCheckout key={'hold-'+session.user.id} userId={session.user.id}/><CustomerOrders key={'orders-'+session.user.id} userId={session.user.id}/></>:<CustomerAddresses key={session.user.id+':'+regionId} userId={session.user.id} regionId={regionId} regionName={region?.name_ar} onChooseRegion={()=>setPicker('region')}/>}
 </>}
 </>:<>
 {tab==='home'&&<>{banners.data?.length?<HomeCarousel slides={banners.data} onOpen={openBanner} busy={bannerProduct.isPending}/>:<HeroBanner title="تسوّق بطريقتك" subtitle="اكتشف منتجات تناسب احتياجاتك في منطقتك." kicker="أوفر باك" action={<Pressable accessibilityRole="button" onPress={()=>chooseCategory(null)} style={{alignSelf:'flex-end',paddingHorizontal:14,paddingVertical:11,borderRadius:12,backgroundColor:theme.brand.accent}}><AppText style={{color:theme.brand.ink,fontWeight:'700'}}>تصفح المنتجات</AppText></Pressable>}/>} {(bannerProduct.isError||bannerProduct.isSuccess&&!bannerProduct.data.offer)&&<Notice>هذا المنتج غير متاح في منطقتك أو العملة الحالية.</Notice>}<SectionHeading title="أقسام التسوق" action={{label:'عرض الكل',onPress:()=>changeTab('categories')}}/></>}
 {tab==='categories'&&<SectionHeading title={query?'نتائج البحث':category?categories.find(c=>c.id===category)?.name_ar??'المنتجات':allProducts?'جميع المنتجات':'الأقسام'} action={!categoryIndex?{label:'كل الأقسام',onPress:()=>changeTab('categories')}:undefined}/>}
 {tab==='favorites'&&<SectionHeading title="المفضلة"/>}
 {metaLoading?<ActivityIndicator color={colors.link}/>:metaError?<EmptyState title="تعذر تحميل الكتالوج" description="تحقق من الاتصال وأعد المحاولة." action={{label:'إعادة المحاولة',onPress:refresh}}/>:<>
 {(tab==='home'||categoryIndex)&&<><CategoryTiles categories={categories} offers={offers} compact={tab==='home'} onSelect={chooseCategory}/>{categoryIndex&&<Button label="عرض جميع المنتجات" variant="secondary" onPress={()=>chooseCategory(null)}/>}</>}
 {regionControl}
 {!categoryIndex&&region&&<>{currencyControl??<>
 {tab!=='favorites'&&<View style={{flexDirection:'row-reverse',alignItems:'center',justifyContent:'space-between',gap:8}}><SectionHeading title={tab==='home'?'اكتشف المنتجات':query?'نتائج المنتجات':'المنتجات'} action={tab==='home'?{label:'عرض الكل',onPress:()=>chooseCategory(null)}:undefined}/>{tab==='categories'&&<Chip label={currencyLabels[currency]+' ▾'} onPress={()=>setPicker('currency')}/>}</View>}
 {tab==='categories'&&<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{flexDirection:'row-reverse',gap:6}}>{([['new','الافتراضي'],['low','الأقل سعراً'],['high','الأعلى سعراً']] as const).map(([value,name])=><Chip key={value} label={name} selected={sort===value} onPress={()=>setSort(value)}/>)}</ScrollView>}
 {productResults}{tab==='home'&&visibleOffers.length>0&&<Button label="عرض جميع المنتجات" variant="secondary" onPress={()=>chooseCategory(null)}/>}
 </>}</>}
 </>}
 </>}
 <BottomSheet open={!!picker} title={picker==='region'?'اختيار منطقة التسعير':'اختيار العملة'} onClose={()=>setPicker(null)}>
 {picker==='region'?regions.map(r=><Button key={r.id} label={r.name_ar} variant={r.id===regionId?'primary':'secondary'} onPress={()=>{setSelectedRegion(r.id)}}/>):enabledCurrencies.map(c=><Button key={c.code} label={c.name_ar} variant={c.code===currency?'primary':'secondary'} onPress={()=>{setCurrency(c.code);setPicker(null);setSelected(null)}}/>)}
 {picker==='region'&&!regions.length&&label('لا توجد مناطق مفعّلة حالياً.')}
 </BottomSheet>
 {selected&&<ProductDetail key={selected.product_id+':'+selected.variant_id+':'+selected.region_id+':'+selected.currency_code} initial={selected} client={client} regionName={region?.name_ar??''} favorites={favorites} onFavorite={toggleFavorite} onClose={()=>setSelected(null)} onCart={()=>changeTab('cart')}/>}
 </StoreLayout>;
}
