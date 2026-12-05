import {useRef,useState,type ComponentRef} from 'react';
import {View,Pressable,ScrollView} from 'react-native';
import {theme} from '@overback/theme';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
import {StoreLayout,SectionHeading,Surface,ProductGrid,IconAction} from './store-layout';
import {BottomNavigation,SearchField,ProductCard,EmptyState,type StoreTab} from './storefront';
import {Chip,ThemePicker,QuantityStepper} from './design-primitives';
import {Button} from './ui';
import {useToast,BottomSheet} from './overlays';
import {BrandMark} from './brand';
import {Icon,type IconName} from './icons';
import {PreviewProductArt} from './preview-product-art';
import {categories,samples,formatPreviewPrice,filterPreviewProducts,changePreviewQuantity,type PreviewCategory,type PreviewProduct} from './store-preview-data';
type Sort='default'|'low'|'high';
export function StorePreview({onExit}:{onExit:()=>void}){
 const {colors,mode}=useTheme(),toast=useToast();
 const [tab,setTab]=useState<StoreTab>('home'),[search,setSearch]=useState(''),[query,setQuery]=useState(''),[category,setCategory]=useState<PreviewCategory|'all'>('all'),[sort,setSort]=useState<Sort>('default'),[favorites,setFavorites]=useState<number[]>([]),[cart,setCart]=useState<Record<number,number>>({}),[selected,setSelected]=useState<PreviewProduct|null>(null),[qty,setQty]=useState(1),[panel,setPanel]=useState<'region'|'sort'|'settings'|'signin'|'checkout'|'orders'|'addresses'|'support'|null>(null),[region,setRegion]=useState('تعز');
 const scroll=useRef<ComponentRef<typeof ScrollView>>(null),positions=useRef<Partial<Record<StoreTab,number>>>({});
 const count=Object.values(cart).reduce((a,b)=>a+b,0),total=samples.reduce((sum,p)=>sum+p.price*(cart[p.id]??0),0);
 function navigate(next:StoreTab){if(next===tab)return;setTab(next);requestAnimationFrame(()=>scroll.current?.scrollTo({y:positions.current[next]??0,animated:false}));}
 function browse(next:PreviewCategory|'all',q=''){setCategory(next);setSearch(q);setQuery(q);positions.current.categories=0;if(tab==='categories')scroll.current?.scrollTo({y:0,animated:false});else navigate('categories');}
 function add(id:number,amount=1){setCart(old=>changePreviewQuantity(old,id,amount));toast({message:'أضيف إلى سلة المعاينة',tone:'success'});}
 function favorite(id:number){setFavorites(old=>old.includes(id)?old.filter(x=>x!==id):[...old,id]);}
 function open(p:PreviewProduct){setSelected(p);setQty(1);}
 const cards=(list:PreviewProduct[])=>list.map(p=><ProductCard key={p.id} name={p.name} priceLabel={formatPreviewPrice(p.price)} previousPriceLabel={p.previous?formatPreviewPrice(p.previous):undefined} offerLabel={p.previous?Math.round((1-p.price/p.previous)*100)+'% خصم':undefined} art={<PreviewProductArt kind={p.art}/>} favorite={favorites.includes(p.id)} available onOpen={()=>open(p)} onFavorite={()=>favorite(p.id)} onAdd={()=>add(p.id)}/>);
 const filtered=filterPreviewProducts(samples,category,query,sort);
 const label=(text:string)=> <AppText style={{fontSize:13,color:colors.muted,textAlign:'right'}}>{text}</AppText>;
 const menu=(icon:IconName,title:string,action:()=>void)=><Pressable key={title} accessibilityRole="button" onPress={action} style={{flexDirection:'row-reverse',alignItems:'center',gap:12,minHeight:54,paddingHorizontal:12,borderBottomWidth:1,borderColor:colors.border}}><Icon name={icon} size={21}/><AppText style={{color:colors.text,flex:1,textAlign:'right',fontSize:15}}>{title}</AppText><Icon name="chevron" color={colors.muted} size={17}/></Pressable>;
 const previewHeader=<View style={{backgroundColor:colors.surface,paddingHorizontal:14,paddingTop:4,paddingBottom:8,gap:6}}>
 <View style={{flexDirection:'row-reverse',alignItems:'center',justifyContent:'space-between',gap:8}}>
 <View style={{flexDirection:'row-reverse',alignItems:'center',gap:5}}><BrandMark size={34} inverse={mode==='dark'}/><AppText style={{fontSize:21,fontWeight:'700',color:colors.text}}>overback</AppText></View>
 <Pressable accessibilityRole="button" accessibilityLabel="تغيير منطقة التوصيل التجريبية" onPress={()=>setPanel('region')} style={{flexDirection:'row-reverse',alignItems:'center',gap:5,minHeight:44,flexShrink:1}}><Icon name="pin" size={18} color={colors.link}/><View><AppText style={{fontSize:11,color:colors.muted,textAlign:'right'}}>التوصيل إلى</AppText><AppText style={{fontSize:14,color:colors.text,fontWeight:'700',textAlign:'right'}}>{region} ▾</AppText></View></Pressable>
 <IconAction icon="close" label="الخروج من المعاينة" onPress={onExit}/>
 </View>
 <AppText style={{fontSize:11,color:colors.muted,textAlign:'center'}}>نسخة تصميم V2 · بيانات توضيحية فقط</AppText>
 {tab==='home'||tab==='categories'?<SearchField value={search} onChange={setSearch} onSubmit={()=>browse('all',search)}/>:null}
 </View>;
 const categoryRow=<View style={{flexDirection:'row-reverse',gap:8}}>{categories.map(c=><Pressable key={c.id} accessibilityRole="button" onPress={()=>browse(c.id)} style={{flex:1,minWidth:0,alignItems:'center',gap:6,paddingVertical:4}}><View style={{width:'100%',maxWidth:76,aspectRatio:1,borderRadius:22,backgroundColor:colors.surface,overflow:'hidden'}}><PreviewProductArt kind={c.art}/></View><AppText style={{fontSize:12,color:colors.text,textAlign:'center'}} numberOfLines={2}>{c.label}</AppText></Pressable>)}</View>;
 return <StoreLayout header={previewHeader} scrollRef={scroll} onScrollPosition={y=>{positions.current[tab]=y;}} footer={<BottomNavigation active={tab} onChange={navigate} cartCount={count}/>}>
 {tab==='home'?<>
 <View style={{backgroundColor:theme.brand.primary,borderRadius:16,overflow:'hidden',flexDirection:'row-reverse',alignItems:'center',minHeight:142,padding:14,gap:8}}>
 <View style={{flex:1,gap:5}}><AppText style={{color:theme.brand.accent,fontSize:12,fontWeight:'700',textAlign:'right'}}>اختيارات تستحق الاكتشاف</AppText><AppText style={{color:'#FFFFFF',fontWeight:'700',fontSize:22,lineHeight:28,textAlign:'right'}}>تسوّق بطريقتك</AppText><AppText style={{color:'#FFFFFF',fontSize:13,textAlign:'right'}}>كل ما تحتاجه، في مكان واحد</AppText><Pressable accessibilityRole="button" onPress={()=>browse('all')} style={{alignSelf:'flex-end',minHeight:44,justifyContent:'center',paddingHorizontal:12,borderRadius:10,backgroundColor:theme.brand.accent}}><AppText style={{color:theme.brand.ink,fontSize:13,fontWeight:'700'}}>تسوّق الآن</AppText></Pressable></View><View style={{width:'36%',maxWidth:160,aspectRatio:1,backgroundColor:'#FFFFFF19',borderRadius:80}}><PreviewProductArt kind="headphones"/></View>
 </View>
 <SectionHeading title="تسوّق حسب القسم" action={{label:'عرض الكل',onPress:()=>browse('all')}}/>{categoryRow}
 <SectionHeading title="منتجات مختارة" action={{label:'عرض الكل',onPress:()=>browse('all')}}/><ProductGrid>{cards(samples.slice(0,4))}</ProductGrid>
 <SectionHeading title="عروض مختارة"/><ProductGrid>{cards(samples.filter(p=>p.previous))}</ProductGrid>
 </>:tab==='categories'?<>
 <SectionHeading title={query?'نتائج البحث':'الأقسام'}/>{!query&&categoryRow}
 <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{flexDirection:'row-reverse',gap:6}}><Chip label="الكل" selected={category==='all'} onPress={()=>browse('all',query)}/>{categories.map(c=><Chip key={c.id} label={c.label} selected={category===c.id} onPress={()=>browse(c.id,query)}/>)}</ScrollView>
 <View style={{flexDirection:'row-reverse',alignItems:'center',justifyContent:'space-between'}}>{label(filtered.length+' منتجات')}<Pressable accessibilityRole="button" onPress={()=>setPanel('sort')} style={{minHeight:44,justifyContent:'center'}}><AppText style={{color:colors.link,fontSize:13,fontWeight:'700'}}>الترتيب ▾</AppText></Pressable></View>
 {filtered.length?<ProductGrid>{cards(filtered)}</ProductGrid>:<EmptyState title="لا توجد نتائج" description="جرّب عبارة بحث مختلفة أو اختر قسماً آخر." action={{label:'عرض كل المنتجات',onPress:()=>browse('all')}}/>}
 </>:tab==='favorites'?<><SectionHeading title="المفضلة"/>{favorites.length?<ProductGrid>{cards(samples.filter(p=>favorites.includes(p.id)))}</ProductGrid>:<EmptyState title="احتفظ بما يعجبك" description="ستجد هنا المنتجات التي تضيفها إلى المفضلة." icon="heart" action={{label:'استكشف المنتجات',onPress:()=>browse('all')}}/>}</>:tab==='cart'?<>
 <SectionHeading title={'السلة'+(count?' ('+count+')':'')}/>
 {count?<>
 {samples.filter(p=>cart[p.id]).map(p=><Surface key={p.id}><View style={{flexDirection:'row-reverse',gap:10,alignItems:'flex-start'}}><Pressable accessibilityRole="button" accessibilityLabel={p.name} onPress={()=>open(p)} style={{width:82,height:82,borderRadius:12,backgroundColor:colors.background}}><PreviewProductArt kind={p.art}/></Pressable><View style={{flex:1,gap:6,minWidth:0}}><AppText style={{color:colors.text,fontWeight:'700',textAlign:'right',fontSize:15}}>{p.name}</AppText><AppText style={{color:colors.text,textAlign:'right',fontWeight:'700'}}>{formatPreviewPrice(p.price*(cart[p.id]??0))}</AppText><QuantityStepper value={cart[p.id]??1} max={9} onChange={next=>setCart(old=>changePreviewQuantity(old,p.id,next-(old[p.id]??0)))}/></View><Pressable accessibilityRole="button" accessibilityLabel={'إزالة '+p.name} onPress={()=>setCart(old=>changePreviewQuantity(old,p.id,-9))} style={{minWidth:44,minHeight:44,alignItems:'center',justifyContent:'center'}}><Icon name="close" color={colors.muted} size={19}/></Pressable></View></Surface>)}
 <Surface><SectionHeading title="ملخص السلة"/>{label('المجموع الفرعي')}<AppText style={{fontSize:21,fontWeight:'700',color:colors.text,textAlign:'right'}}>{formatPreviewPrice(total)}</AppText>{label('تُحسب رسوم التوصيل بعد تحديد العنوان')}<Button label="متابعة الطلب" onPress={()=>setPanel('checkout')}/></Surface>
 </>:<EmptyState title="سلتك فارغة" description="تصفّح المنتجات وأضف ما يناسبك." icon="cart" action={{label:'متابعة التسوق',onPress:()=>browse('all')}}/>}
 </>:<>
 <SectionHeading title="حسابي"/><Surface><View style={{flexDirection:'row-reverse',alignItems:'center',gap:12}}><View style={{width:48,height:48,borderRadius:24,backgroundColor:colors.background,alignItems:'center',justifyContent:'center'}}><Icon name="account" color={colors.link}/></View><View style={{flex:1}}><AppText style={{fontSize:19,fontWeight:'700',color:colors.text,textAlign:'right'}}>مرحباً بك في أوفر باك</AppText>{label('سجّل الدخول لمتابعة طلباتك')}</View></View><Button label="تسجيل الدخول / إنشاء حساب" onPress={()=>setPanel('signin')}/></Surface>
 <Surface>{menu('package','طلباتي',()=>setPanel('orders'))}{menu('pin','عناويني',()=>setPanel('addresses'))}{menu('heart','المفضلة',()=>navigate('favorites'))}{menu('settings','الإعدادات والمظهر',()=>setPanel('settings'))}{menu('bell','المساعدة والدعم',()=>setPanel('support'))}</Surface>
 </>}
 <BottomSheet open={!!selected} title="تفاصيل المنتج" onClose={()=>setSelected(null)}>{selected&&<><View style={{height:210,backgroundColor:colors.background,borderRadius:14}}><PreviewProductArt kind={selected.art}/></View><AppText style={{fontSize:20,color:colors.text,fontWeight:'700',textAlign:'right'}}>{selected.name}</AppText><AppText style={{fontSize:21,color:colors.link,fontWeight:'700',textAlign:'right'}}>{formatPreviewPrice(selected.price)}</AppText>{label(selected.description)}{label('الكمية')}<QuantityStepper value={qty} max={9} onChange={setQty}/><Button label="إضافة إلى السلة" onPress={()=>{add(selected.id,qty);setSelected(null);}}/></>}</BottomSheet>
 <BottomSheet open={!!panel} title={panel==='region'?'منطقة التوصيل':panel==='sort'?'ترتيب النتائج':panel==='settings'?'الإعدادات':panel==='checkout'?'متابعة الطلب':panel==='signin'?'تسجيل الدخول':panel==='orders'?'طلباتي':panel==='addresses'?'عناويني':'المساعدة والدعم'} onClose={()=>setPanel(null)}>
 {panel==='region'?['تعز','صنعاء','عدن','إب'].map(city=><Button key={city} label={city} variant={region===city?'primary':'secondary'} onPress={()=>{setRegion(city);setPanel(null);}}/>):panel==='sort'?([['default','الافتراضي'],['low','السعر: الأقل أولاً'],['high','السعر: الأعلى أولاً']] as const).map(([value,text])=><Button key={value} label={text} variant={sort===value?'primary':'secondary'} onPress={()=>{setSort(value);setPanel(null);}}/>):panel==='settings'?<ThemePicker/>:<><AppText style={{color:colors.text,textAlign:'right',lineHeight:24}}>{panel==='checkout'?'إجمالي المعاينة '+formatPreviewPrice(total)+'؛ إتمام طلب حقيقي غير متاح في معرض التصميم.':'هذه واجهة معاينة؛ لا يتم تسجيل الدخول أو إرسال أي بيانات.'}</AppText><Button label="إغلاق" onPress={()=>setPanel(null)}/></>}
 </BottomSheet>
 </StoreLayout>;
}
