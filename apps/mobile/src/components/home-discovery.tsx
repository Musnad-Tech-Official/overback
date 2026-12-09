import {View,Pressable,ScrollView,useWindowDimensions} from 'react-native';
import type {ReactNode} from 'react';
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
export function ShoppingHeader({onSearch,onNotifications}:{onSearch:()=>void;onNotifications?:()=>void}){
 const {colors,mode}=useTheme();
 return <View testID="home-header" className="flex-row-reverse items-center justify-between px-3 py-1" style={{backgroundColor:colors.surface}}>
  <View className="flex-row-reverse items-center gap-1.5"><BrandMark size={29} inverse={mode==='dark'}/><AppText className="text-xl" style={{color:colors.text,fontWeight:'700'}}>overback</AppText></View>
  <View className="flex-row-reverse items-center"><IconButton icon="search" label="فتح البحث" onPress={onSearch}/>{onNotifications&&<IconButton icon="bell" label="الإشعارات" onPress={onNotifications}/>}</View>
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
 const {colors}=useTheme(),{width}=useWindowDimensions();
 const tileWidth=width>=760?106:Math.max(66,Math.min(86,(width-48)/4.2));
 return <View className="gap-1">
 <SectionHeading title="أقسام التسوق" action={{label:'عرض الكل',onPress:onAll}}/>
 <ScrollView horizontal showsHorizontalScrollIndicator={false} testID="home-category-grid" contentContainerStyle={{flexDirection:'row-reverse',gap:10,paddingBottom:4}} keyboardShouldPersistTaps="handled">
 {categories.slice(0,12).map(category=>{const uri=category.image_url??offers.find(o=>o.category_id===category.id&&o.image_url)?.image_url;return <Pressable key={category.id} accessibilityRole="button" accessibilityLabel={category.name_ar} onPress={()=>onSelect(category.id)} className="items-center gap-1.5" style={{width:tileWidth}}>
 <View className="w-full aspect-square rounded-2xl overflow-hidden items-center justify-center p-1" style={{backgroundColor:colors.surface}}><ProductImage source={uri?{uri}:undefined}/></View>
 <AppText numberOfLines={2} className="text-center text-xs leading-[17px]" style={{color:colors.text}}>{category.name_ar}</AppText>
 </Pressable>})}
 </ScrollView></View>;
}
export function HomeDiscovery({categories,offers,banners,bannersLoading,metaLoading,metaError,onRetry,onSelect,onAll,onAllCategories,onBanner,products,regionControl,currencyControl}:{categories:Category[];offers:Tile[];banners:HomeBanner[];bannersLoading:boolean;metaLoading:boolean;metaError:boolean;onRetry:()=>void;onSelect:(id:string)=>void;onAll:()=>void;onAllCategories:()=>void;onBanner:(b:HomeBanner)=>void;products:ReactNode;regionControl:ReactNode;currencyControl:ReactNode}){
 return <View className="gap-4" testID="home-discovery">
 {bannersLoading?<Skeleton style={{height:164,borderRadius:16}}/>:banners.length>0?<HomeCarousel slides={banners} onOpen={onBanner}/>:null}
 {metaLoading?<View className="gap-2"><SectionHeading title="أقسام التسوق"/><View className="flex-row-reverse gap-2">{[0,1,2,3].map(i=><View key={i} className="flex-1 gap-2"><Skeleton style={{aspectRatio:1,height:undefined}}/><Skeleton style={{height:12}}/></View>)}</View></View>:metaError?<><SectionHeading title="أقسام التسوق"/><EmptyState title="تعذر تحميل الكتالوج" description="تحقق من اتصالك وأعد المحاولة." action={{label:'إعادة المحاولة',onPress:onRetry}}/></>:<>
 {categories.length?<HomeCategoryGrid categories={categories} offers={offers} onSelect={onSelect} onAll={onAllCategories}/>:<><SectionHeading title="أقسام التسوق"/><EmptyState title="لا توجد أقسام متاحة" description="ستظهر أقسام المتجر عند توفرها."/></>}
 {regionControl??currencyControl??<View className="gap-2"><SectionHeading title="تصفح المنتجات" action={{label:'عرض الكل',onPress:onAll}}/>{products}<Button label="عرض جميع المنتجات" variant="outline" onPress={onAll}/></View>}
 </>}
 </View>;
}
