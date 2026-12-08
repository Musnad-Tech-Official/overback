import {View,Pressable,useWindowDimensions} from 'react-native';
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
export function ShoppingHeader({region,onRegion,onNotifications,search}:{region?:string;onRegion:()=>void;onNotifications?:()=>void;search:ReactNode}){
 const {colors,mode}=useTheme();
 return <View className="gap-1 px-4 pb-3 pt-1" style={{backgroundColor:colors.surface}}>
 <View className="flex-row-reverse items-center justify-between gap-3">
 <View className="flex-row-reverse items-center gap-1"><BrandMark size={32} inverse={mode==='dark'}/><AppText style={{color:colors.text,fontSize:22,fontWeight:'700'}}>overback</AppText></View>
 {onNotifications&&<IconButton icon="bell" label="الإشعارات" onPress={onNotifications}/>}
 </View>
 <Pressable accessibilityRole="button" accessibilityLabel="اختيار منطقة التسعير" onPress={onRegion} className="flex-row-reverse items-center gap-2 min-h-11">
 <Icon name="pin" color={colors.link} size={20}/>
 <View className="flex-1 min-w-0"><AppText style={{fontSize:11,color:colors.muted,textAlign:'right'}}>التوصيل إلى</AppText><AppText numberOfLines={1} style={{fontSize:15,fontWeight:'700',color:colors.text,textAlign:'right'}}>{region??'حدد منطقتك'}</AppText></View><Icon name="chevron-down" size={18} color={colors.muted}/>
 </Pressable>
 {search}
 </View>;
}
export function HomeCategoryGrid({categories,offers,onSelect,onAll}:{categories:Category[];offers:Tile[];onSelect:(id:string)=>void;onAll:()=>void}){
 const {colors}=useTheme(),{width}=useWindowDimensions(),cols=width>=760?6:width<350?3:4;
 const visible=categories.slice(0,cols*2);
 const rows=Array.from({length:Math.ceil(visible.length/cols)},(_,i)=>visible.slice(i*cols,(i+1)*cols));
 return <View className="gap-2">
 <SectionHeading title="أقسام التسوق" action={{label:'عرض الكل',onPress:onAll}}/>
 <View className="gap-3" testID="home-category-grid">{rows.map((row,i)=><View key={i} className="flex-row-reverse gap-2">{Array.from({length:cols},(_,j)=>{const category=row[j];if(!category)return <View key={'empty'+j} className="flex-1"/>;const uri=category.image_url??offers.find(o=>o.category_id===category.id&&o.image_url)?.image_url;return <Pressable key={category.id} accessibilityRole="button" accessibilityLabel={category.name_ar} onPress={()=>onSelect(category.id)} className="flex-1 min-w-0 items-center gap-1">
 <View className="w-full aspect-square rounded-2xl overflow-hidden items-center justify-center" style={{backgroundColor:colors.surface,padding:8}}><ProductImage source={uri?{uri}:undefined}/></View>
 <AppText numberOfLines={2} style={{fontSize:12,lineHeight:17,fontWeight:'700',textAlign:'center',color:colors.text}}>{category.name_ar}</AppText>
 </Pressable>})}</View>)}</View>
 </View>;
}
export function HomeDiscovery({categories,offers,banners,bannersLoading,metaLoading,metaError,onRetry,onSelect,onAll,onAllCategories,onBanner,products,regionControl,currencyControl}:{categories:Category[];offers:Tile[];banners:HomeBanner[];bannersLoading:boolean;metaLoading:boolean;metaError:boolean;onRetry:()=>void;onSelect:(id:string)=>void;onAll:()=>void;onAllCategories:()=>void;onBanner:(b:HomeBanner)=>void;products:ReactNode;regionControl:ReactNode;currencyControl:ReactNode}){
 return <View className="gap-5" testID="home-discovery">
 {bannersLoading?<Skeleton style={{height:164,borderRadius:16}}/>:banners.length>0?<HomeCarousel slides={banners} onOpen={onBanner}/>:null}
 {metaLoading?<View className="gap-2"><SectionHeading title="أقسام التسوق"/><View className="flex-row-reverse gap-2">{[0,1,2,3].map(i=><View key={i} className="flex-1 gap-2"><Skeleton style={{aspectRatio:1,height:undefined}}/><Skeleton style={{height:12}}/></View>)}</View></View>:metaError?<><SectionHeading title="أقسام التسوق"/><EmptyState title="تعذر تحميل الكتالوج" description="تحقق من اتصالك وأعد المحاولة." action={{label:'إعادة المحاولة',onPress:onRetry}}/></>:<>
 {categories.length?<HomeCategoryGrid categories={categories} offers={offers} onSelect={onSelect} onAll={onAllCategories}/>:<><SectionHeading title="أقسام التسوق"/><EmptyState title="لا توجد أقسام متاحة" description="ستظهر أقسام المتجر عند توفرها."/></>}
 {regionControl??currencyControl??<View className="gap-3"><SectionHeading title="تصفح المنتجات" action={{label:'عرض الكل',onPress:onAll}}/>{products}<Button label="عرض جميع المنتجات" variant="outline" onPress={onAll}/></View>}
 </>}
 </View>;
}
