import {View,Pressable,ScrollView} from 'react-native';
import {isValidElement,type ReactNode} from 'react';
import type {HomeBanner} from '@overback/api';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {BrandMark} from './brand';
import {Icon} from './icons';
import {IconButton,Button} from './ui';
import {HomeCarousel} from './home-carousel';
import {ProductImage} from './commerce-primitives';
import {Skeleton} from './design-primitives';
import {SectionHeading} from './store-layout';
import {EmptyState} from './storefront';
type Category={id:string;name_ar:string;image_url?:string|null};
type Tile={category_id:string;image_url?:string|null};
export function ShoppingHeader({onSearch,onNotifications,unread}:{onSearch:()=>void;onNotifications?:()=>void;unread?:string}){
 const {colors,mode}=useTheme();
 return <View testID="home-header" className="flex-row-reverse items-center justify-between px-3 py-1" style={{backgroundColor:colors.surface}}>
  <View className="flex-row-reverse items-center gap-1.5"><BrandMark size={29} inverse={mode==='dark'}/><AppText className="text-xl" style={{color:colors.text,fontWeight:'700'}}>overback</AppText></View>
  <View className="flex-row-reverse items-center"><IconButton icon="search" label="فتح البحث" onPress={onSearch}/>{onNotifications&&<View className="relative"><IconButton icon="bell" label={unread?"الإشعارات، "+unread+" غير مقروءة":"الإشعارات"} onPress={onNotifications}/>{!!unread&&<View pointerEvents="none" className="absolute top-0 right-0 min-w-[17px] h-[17px] px-1 rounded-full items-center justify-center" style={{backgroundColor:colors.link}}><AppText className="text-[10px]" style={{color:colors.surface,fontWeight:"700"}}>{unread}</AppText></View>}</View>}</View>
 </View>;
}
export function HomeShoppingContext({region,currency,onRegion,onCurrency}:{region?:string;currency:string;onRegion:()=>void;onCurrency:()=>void}){
 const {colors}=useTheme();
 return <View className="flex-row-reverse items-center gap-2">
 <Pressable accessibilityRole="button" accessibilityLabel="اختيار منطقة التسعير" onPress={onRegion} className="flex-1 min-w-0 flex-row-reverse items-center gap-1.5 min-h-11 rounded-xl px-2" style={{backgroundColor:colors.surface}}>
  <Icon name="pin" color={colors.link} size={18}/><AppText numberOfLines={1} className="flex-1 text-right text-sm" style={{color:colors.text,fontWeight:'700'}}>{region??'حدد منطقتك'}</AppText><Icon name="chevron-down" size={15} color={colors.muted}/>
 </Pressable>
 <Pressable accessibilityRole="button" accessibilityLabel="اختيار العملة" onPress={onCurrency} className="min-h-11 flex-row-reverse items-center gap-1.5 rounded-xl px-3" style={{backgroundColor:colors.surface}}><AppText numberOfLines={1} className="text-sm" style={{color:colors.text}}>{currency}</AppText><Icon name="chevron-down" size={15} color={colors.muted}/></Pressable>
 </View>;
}
export function HomeCategoryGrid({categories,offers,onSelect,onAll}:{categories:Category[];offers:Tile[];onSelect:(id:string)=>void;onAll:()=>void}){
 const {colors}=useTheme();
 return <View className="gap-1">
 <SectionHeading title="أقسام التسوق" action={{label:'عرض الكل',onPress:onAll}}/>
 <ScrollView horizontal showsHorizontalScrollIndicator={false} testID="home-category-grid" contentContainerClassName="flex-row-reverse gap-3 pb-1" keyboardShouldPersistTaps="handled">
 {categories.slice(0,12).map(category=>{const uri=category.image_url??offers.find(o=>o.category_id===category.id&&o.image_url)?.image_url;return <Pressable key={category.id} accessibilityRole="button" accessibilityLabel={category.name_ar} onPress={()=>onSelect(category.id)} className="w-[68px] shrink-0 items-center gap-1.5">
 <View testID="home-category-image" className="size-[60px] rounded-full overflow-hidden items-center justify-center p-1" style={{backgroundColor:colors.surface}}><ProductImage source={uri?{uri}:undefined}/></View>
 <AppText numberOfLines={2} className="w-full text-center text-xs leading-[16px]" style={{color:colors.text}}>{category.name_ar}</AppText>
 </Pressable>})}
 </ScrollView></View>;
}
export function HomeProductRail({children}:{children:ReactNode[]}){
 return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerClassName="flex-row-reverse gap-3 pb-1" keyboardShouldPersistTaps="handled">
 {children.map((child,i)=><View key={isValidElement(child)?child.key??i:i} className="w-[148px] shrink-0">{child}</View>)}
 </ScrollView>;
}
export function HomeDiscovery({categories,offers,banners,bannersLoading,metaLoading,metaError,onRetry,onSelect,onAll,onAllCategories,onBanner,shelves,products,regionControl,currencyControl}:{categories:Category[];offers:Tile[];banners:HomeBanner[];bannersLoading:boolean;metaLoading:boolean;metaError:boolean;onRetry:()=>void;onSelect:(id:string)=>void;onAll:()=>void;onAllCategories:()=>void;onBanner:(b:HomeBanner)=>void;shelves?:ReactNode;products:ReactNode;regionControl:ReactNode;currencyControl:ReactNode}){
 return <View className="gap-4" testID="home-discovery">
 {bannersLoading?<Skeleton style={{height:164,borderRadius:16}}/>:banners.length>0?<HomeCarousel slides={banners} onOpen={onBanner}/>:null}
 {metaLoading?<View className="gap-2"><SectionHeading title="أقسام التسوق"/><View className="flex-row-reverse gap-3 overflow-hidden">{[0,1,2,3,4].map(i=><View key={i} className="w-[68px] shrink-0 items-center gap-1.5"><Skeleton style={{width:60,height:60,borderRadius:30}}/><Skeleton style={{width:48,height:12}}/></View>)}</View></View>:metaError?<><SectionHeading title="أقسام التسوق"/><EmptyState title="تعذر تحميل الكتالوج" description="تحقق من اتصالك وأعد المحاولة." action={{label:'إعادة المحاولة',onPress:onRetry}}/></>:<>
 {categories.length?<HomeCategoryGrid categories={categories} offers={offers} onSelect={onSelect} onAll={onAllCategories}/>:<><SectionHeading title="أقسام التسوق"/><EmptyState title="لا توجد أقسام متاحة" description="ستظهر أقسام المتجر عند توفرها."/></>}
 {regionControl??currencyControl??<>{shelves}<View className="gap-2"><SectionHeading title="تصفح المنتجات" action={{label:'عرض الكل',onPress:onAll}}/>{products}<Button label="عرض جميع المنتجات" variant="outline" onPress={onAll}/></View></>}
 </>}
 </View>;
}
