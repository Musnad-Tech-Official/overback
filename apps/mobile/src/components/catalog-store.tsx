import {useEffect,useState,useMemo,useRef} from 'react';
import {ActivityIndicator,Image,Pressable,ScrollView,View} from 'react-native';
import {useRouter} from 'expo-router';
import {createPublicClient} from '../lib/supabase';
import {currencyLabels,stockLabel,formatCatalogPrice,normalizeCatalogSearch,PAGE_SIZE,type Category,type Region,type CurrencyOption,type Offer} from '../lib/catalog';
import {hydrateCatalog,useCatalogState,type Currency} from '../state/catalog-state';
import {hydrateCart,useCartState} from '../state/cart-state';
import {CartView} from './cart-view';
import {useAuthStore} from '../state/app-state';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {Brand} from './brand';
import {Icon} from './icons';
import {StoreLayout,SectionHeading,Surface,ProductGrid,IconAction} from './store-layout';
import {BottomNavigation,SearchField,ProductCard,EmptyState,type StoreTab} from './storefront';
import {Chip,ThemePicker} from './design-primitives';
import {Button} from './ui';
import {BottomSheet} from './overlays';
import {theme} from '@overback/theme';
export function CatalogStore(){
 const router=useRouter(),{colors}=useTheme(),session=useAuthStore(s=>s.session);
 const preferences=useCatalogState();
 const cart=useCartState();
 const {regionId,currency,favorites,hydrated,setRegion,setCurrency,toggleFavorite}=preferences;
 const [tab,setTab]=useState<StoreTab>('home'),[categories,setCategories]=useState<Category[]>([]),[regions,setRegions]=useState<Region[]>([]),[currencies,setCurrencies]=useState<CurrencyOption[]>([]);
 const [rateCodes,setRateCodes]=useState<Currency[]>([]),[rateError,setRateError]=useState(false),[metaLoading,setMetaLoading]=useState(true),[metaError,setMetaError]=useState(false),[retry,setRetry]=useState(0);
 const [category,setCategory]=useState<string|null>(null),[search,setSearch]=useState(''),[query,setQuery]=useState(''),[sort,setSort]=useState<'new'|'low'|'high'>('new');
 const [offers,setOffers]=useState<Offer[]>([]),[loading,setLoading]=useState(false),[error,setError]=useState(false),[more,setMore]=useState(false),[page,setPage]=useState(0);
 const [picker,setPicker]=useState<'region'|'currency'|null>(null),[selected,setSelected]=useState<Offer|null>(null);
 const latest=useRef(0);const client=useMemo(()=>{try{return createPublicClient()}catch{return null}},[]);
 const region=regions.find(r=>r.id===regionId),enabledCurrencies=currencies.filter(c=>c.code==='YER'||rateCodes.includes(c.code)),currencyAvailable=enabledCurrencies.some(c=>c.code===currency);
 const browse=tab==='home'||tab==='categories'||tab==='favorites',favKey=tab==='favorites'?favorites.join(','):'';
 useEffect(()=>{void hydrateCatalog();void hydrateCart()},[]);
 useEffect(()=>{
  let live=true;setMetaLoading(true);setMetaError(false);
  if(!client){setMetaLoading(false);setMetaError(true);return;}
  void (async()=>{try{
   const [r,c,u]=await Promise.all([client.from('pricing_regions').select('id,name_ar').eq('active',true).order('name_ar'),client.from('catalog_categories').select('id,name_ar,sort_order').eq('active',true).order('sort_order').order('id'),client.from('currencies').select('code,name_ar').eq('enabled',true).order('code')]);
   if(r.error||c.error||u.error)throw Error('catalog metadata');
   if(live){setRegions((r.data??[]) as Region[]);setCategories((c.data??[]) as Category[]);setCurrencies((u.data??[]) as CurrencyOption[]);}
  }catch{if(live)setMetaError(true);}finally{if(live)setMetaLoading(false);}})();
  return ()=>{live=false};
 },[client,retry]);
 useEffect(()=>{
  if(!hydrated||metaLoading||metaError)return;
  if(regionId&&!regions.some(r=>r.id===regionId))setRegion(null);
  else if(!regionId&&regions.length===1)setRegion(regions[0]!.id);
 },[hydrated,metaLoading,metaError,regionId,regions,setRegion]);
 useEffect(()=>{
  setRateCodes([]);setRateError(false);let live=true;
  if(!client||!regionId||!region)return;
  void (async()=>{try{const {data,error}=await client.from('current_exchange_rates').select('currency_code').eq('region_id',regionId);if(error)throw error;if(live)setRateCodes((data??[]).map(r=>r.currency_code).filter((v):v is Currency=>v==='SAR'||v==='USD'));}catch{if(live)setRateError(true)}})();
  return ()=>{live=false};
 },[client,regionId,region,retry]);
 const requestKey=JSON.stringify([regionId,currency,category,query,sort,tab==='favorites'?favKey:null,retry]);
 const lastKey=useRef('');
 useEffect(()=>{
  const request=++latest.current;let active=true;
  const fresh=lastKey.current!==requestKey;lastKey.current=requestKey;
  if(fresh){setPage(0);setOffers([]);}
  setError(false);setMore(false);
  if(!client||!hydrated||!region||!currencyAvailable||!browse||(tab==='favorites'&&!favorites.length)){setLoading(false);setOffers([]);return;}
  // A key change always starts page zero; the subsequent state render is ignored if superseded.
  const offset=(fresh?0:page)*PAGE_SIZE;
  setLoading(true);
  void (async()=>{try{
   let q=client.from('catalog_offers').select('variant_id,product_id,category_id,category_name,product_name,variant_name,description,image_url,region_id,currency_code,price_yer,display_price,rate_id,in_stock').eq('region_id',region.id).eq('currency_code',currency);
   if(tab==='favorites')q=q.in('variant_id',favorites);
   else {if(category)q=q.eq('category_id',category);if(query)q=q.ilike('search_text','%'+query+'%');}
   if(sort!=='new')q=q.order('price_sort',{ascending:sort==='low'});
   const {data,error}=await q.order('variant_id').range(offset,offset+PAGE_SIZE);
   if(error)throw error;if(!active||request!==latest.current)return;
   const rows=(data??[]) as Offer[];const next=rows.slice(0,PAGE_SIZE);
   setOffers(prev=>offset===0?next:[...prev,...next.filter(o=>!prev.some(p=>p.variant_id===o.variant_id))]);
   setMore(rows.length>PAGE_SIZE);
  }catch{if(active&&request===latest.current){setError(true);if(offset===0)setOffers([]);}}
  finally{if(active&&request===latest.current)setLoading(false);}})();
  return ()=>{active=false};
 // requestKey encodes all filter inputs, including favorites only when selected.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[client,hydrated,region,currencyAvailable,browse,requestKey,page]);
 function changeTab(next:StoreTab){setSelected(null);if(next==='home'){setCategory(null);setQuery('');setSearch('');}if(next==='favorites'){setCategory(null);setQuery('');}setTab(next);}
 function chooseCategory(id:string|null){setCategory(id);setSearch('');setQuery('');setTab('categories');}
 function submitSearch(){setCategory(null);setQuery(normalizeCatalogSearch(search));setTab('categories');}
 const label=(value:string)=> <AppText style={{color:colors.muted,textAlign:'right',fontSize:14,lineHeight:22}}>{value}</AppText>;
 const header=<View style={{paddingHorizontal:12,paddingVertical:6,gap:6,backgroundColor:colors.surface}}><View style={{flexDirection:'row-reverse',alignItems:'center',justifyContent:'space-between',gap:8}}><Brand compact style={{flex:1}}/><Pressable accessibilityRole="button" accessibilityLabel="اختيار منطقة التسعير" onPress={()=>setPicker('region')} style={{flexDirection:'row-reverse',alignItems:'center',gap:4,minHeight:44,flexShrink:1}}><Icon name="pin" color={colors.link} size={18}/><AppText style={{fontSize:13,color:colors.text,fontWeight:'700'}}>{region?.name_ar??'اختر المنطقة'} ▾</AppText></Pressable><IconAction icon="account" label="حسابي" onPress={()=>changeTab('account')}/></View>
 {(tab==='home'||tab==='categories')&&<SearchField value={search} onChange={setSearch} onSubmit={submitSearch}/>}</View>;
 const row=<ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{flexDirection:'row-reverse',gap:6}}><Chip label="الكل" selected={!category} onPress={()=>chooseCategory(null)}/>{categories.map(c=><Chip key={c.id} label={c.name_ar} selected={category===c.id} onPress={()=>chooseCategory(c.id)}/>)}</ScrollView>;
 const visibleOffers=loading&&page===0?[]:offers;
 return <StoreLayout header={header} footer={<BottomNavigation active={tab} onChange={changeTab} cartCount={cart.lines.reduce((n,l)=>n+l.quantity,0)}/>}>
 {browse?<><SectionHeading title={tab==='favorites'?'المفضلة':tab==='categories'?(query?'نتائج البحث':'الأقسام'):'أقسام التسوق'}/>
 {tab==='home'&&<View style={{backgroundColor:theme.brand.primary,borderRadius:14,padding:16,gap:6}}><AppText style={{fontSize:22,lineHeight:30,fontWeight:'700',textAlign:'right',color:'#FFFFFF'}}>كل ما تحتاجه، في مكان واحد</AppText><AppText style={{fontSize:13,color:'#FFFFFF',textAlign:'right'}}>تسوّق حسب منطقتك، واكتشف منتجات أوفر باك.</AppText></View>}
 {metaLoading?<ActivityIndicator color={colors.link}/>:metaError?<EmptyState title="تعذر تحميل الكتالوج" description="تحقق من الاتصال وأعد المحاولة." action={{label:'إعادة المحاولة',onPress:()=>setRetry(v=>v+1)}}/>:<>
 {tab!=='favorites'&&row}
 {!region?<EmptyState title={regions.length?'اختر منطقة التسعير':'المناطق قيد التجهيز'} description={regions.length?'تختلف الأسعار حسب المنطقة المحددة.':'ستظهر المنتجات عند تفعيل منطقة التسعير من الإدارة.'} icon="pin" action={regions.length?{label:'اختيار المنطقة',onPress:()=>setPicker('region')}:undefined}/>:<>
 <View style={{flexDirection:'row-reverse',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:8}}><SectionHeading title={tab==='favorites'?'منتجاتك المحفوظة':'المنتجات'}/><Chip label={currencyLabels[currency]+' ▾'} onPress={()=>setPicker('currency')}/></View>
 {!currencyAvailable?<EmptyState title="العملة غير متاحة في هذه المنطقة" description={rateError?'تعذر تحميل أسعار الصرف.':'لا يوجد سعر صرف مفعّل لهذه المنطقة والعملة.'} action={{label:'اختيار الريال اليمني',onPress:()=>setCurrency('YER')}}/>:<>
 <View style={{flexDirection:'row-reverse',flexWrap:'wrap',gap:6}}>{([['new','الافتراضي'],['low','الأقل سعراً'],['high','الأعلى سعراً']] as const).map(([value,name])=><Chip key={value} label={name} selected={sort===value} onPress={()=>setSort(value)}/>)}</View>
 {!!visibleOffers.length&&<ProductGrid>{visibleOffers.map(o=><ProductCard key={o.variant_id} name={o.product_name+(o.variant_name?' · '+o.variant_name:'')} priceLabel={formatCatalogPrice(o.display_price,currency)} image={o.image_url?{uri:o.image_url}:undefined} favorite={favorites.includes(o.variant_id)} onFavorite={()=>toggleFavorite(o.variant_id)} available={cart.hydrated&&o.in_stock===true} onAdd={()=>cart.add(o.variant_id)} offerLabel={o.in_stock===true?undefined:stockLabel(o.in_stock)} onOpen={()=>setSelected(o)}/>)}</ProductGrid>}
 {loading&&<ActivityIndicator color={colors.link}/>}
 {error?<EmptyState title="تعذر تحميل المنتجات" description="تحقق من الاتصال وأعد المحاولة." action={{label:'إعادة المحاولة',onPress:()=>setRetry(v=>v+1)}}/>:!loading&&!visibleOffers.length?<EmptyState title={tab==='favorites'?'لا توجد منتجات محفوظة متاحة':'لا توجد منتجات متاحة للعرض'} description="ستظهر المنتجات المنشورة والمُسعّرة في المنطقة المختارة هنا." icon={tab==='favorites'?'heart':'package'}/>:null}
 {more&&!loading&&<Button label="عرض المزيد" variant="secondary" onPress={()=>setPage(n=>n+1)}/>}
 </>}</>}
 </>}</>:tab==='cart'?<CartView client={client} regionId={region?.id??null} regionName={region?.name_ar} currency={currency} chooseRegion={()=>setPicker('region')} continueShopping={()=>changeTab('home')} signedIn={!!session} signIn={()=>router.push('/login')}/>:<>
 <SectionHeading title="حسابي"/><Surface>{label(session?'إدارة ملفك الشخصي':'تصفّح كضيف، وسجّل الدخول لإدارة حسابك.')}<Button label={session?'حسابي':'تسجيل الدخول'} onPress={()=>router.push(session?'/account':'/login')}/><Button label="منطقة التسعير" variant="secondary" onPress={()=>setPicker('region')}/><ThemePicker/></Surface></>}
 <BottomSheet open={!!picker} title={picker==='region'?'اختيار منطقة التسعير':'اختيار العملة'} onClose={()=>setPicker(null)}>
 {picker==='region'?regions.map(r=><Button key={r.id} label={r.name_ar} variant={r.id===regionId?'primary':'secondary'} onPress={()=>{setRegion(r.id);setPicker(null);setSelected(null)}}/>):enabledCurrencies.map(c=><Button key={c.code} label={c.name_ar} variant={c.code===currency?'primary':'secondary'} onPress={()=>{setCurrency(c.code);setPicker(null);setSelected(null)}}/>)}
 {picker==='region'&&!regions.length&&label('لا توجد مناطق مفعّلة حالياً.')}
 </BottomSheet>
 <BottomSheet open={!!selected} title="تفاصيل المنتج" onClose={()=>setSelected(null)}>{selected&&<>
 {selected.image_url?<Image source={{uri:selected.image_url}} resizeMode="contain" style={{width:'100%',height:220,backgroundColor:colors.background,borderRadius:12}}/>:null}
 <AppText style={{color:colors.text,fontSize:22,fontWeight:'700',textAlign:'right'}}>{selected.product_name}</AppText>{label(selected.variant_name)}<AppText style={{color:colors.link,fontSize:20,fontWeight:'700',textAlign:'right'}}>{formatCatalogPrice(selected.display_price,selected.currency_code)}</AppText>{label(selected.description||'لم يُضف وصف لهذا المنتج بعد.')}{label(stockLabel(selected.in_stock))}{label('إتمام الطلب غير متاح حتى تفعيل نظام الطلبات.') }
 <Button label="إضافة إلى السلة" disabled={!cart.hydrated||selected.in_stock!==true} onPress={()=>{cart.add(selected.variant_id);changeTab('cart')}}/>
 <Button label={favorites.includes(selected.variant_id)?'إزالة من المفضلة':'حفظ في المفضلة'} variant="secondary" onPress={()=>toggleFavorite(selected.variant_id)}/>
 </>}</BottomSheet>
 </StoreLayout>;
}
