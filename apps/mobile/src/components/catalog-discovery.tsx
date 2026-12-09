import {Image,Pressable,ScrollView,View,useWindowDimensions} from 'react-native';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
import {Icon} from './icons';
import {MotionPressable} from './motion';
import {ProductImage} from './commerce-primitives';
import {SectionHeading} from './store-layout';
import {theme} from '@overback/theme';
type Category={id:string;name_ar:string;image_url?:string|null};
type Tile={category_id:string;image_url?:string|null};
/** Category tiles use real catalog imagery; no manufactured categories or sales claims. */
export function CategoryTiles({categories,offers,onSelect,compact=false}:{categories:Category[];offers:Tile[];onSelect:(id:string)=>void;compact?:boolean}){
 const {colors}=useTheme(),{width}=useWindowDimensions();
 const list=compact?categories.slice(0,12):categories;
 const imageFor=(c:Category)=>c.image_url??offers.find(o=>o.category_id===c.id&&o.image_url)?.image_url;
 if(compact)return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{flexDirection:'row-reverse',gap:12,paddingVertical:4}}>{list.map(c=><Pressable key={c.id} accessibilityRole="button" accessibilityLabel={c.name_ar} onPress={()=>onSelect(c.id)} style={{width:72,alignItems:'center',gap:6}}><View style={{width:62,height:62,borderRadius:16,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border,overflow:'hidden',alignItems:'center',justifyContent:'center'}}>{imageFor(c)?<Image source={{uri:imageFor(c)!}} resizeMode="contain" style={{width:'88%',height:'88%'}}/>:<Icon name="categories" size={26} color={colors.link}/>}</View><AppText numberOfLines={2} style={{color:colors.text,textAlign:'center',fontSize:12,lineHeight:17,fontWeight:'700'}}>{c.name_ar}</AppText></Pressable>)}</ScrollView>;
 const columns=width<340?2:width<600?3:width<900?4:6;
 const rows=Array.from({length:Math.ceil(list.length/columns)},(_,i)=>list.slice(i*columns,(i+1)*columns));
 return <View testID="category-grid" className="gap-2">{rows.map((row,i)=><View key={i} className="flex-row-reverse gap-2">{Array.from({length:columns},(_,j)=>{const c=row[j];return <View key={c?.id??j} className="flex-1 min-w-0">{c&&<Pressable accessibilityRole="button" accessibilityLabel={c.name_ar} onPress={()=>onSelect(c.id)} className="items-center gap-2 rounded-2xl px-1.5 py-3" style={({pressed})=>({backgroundColor:colors.surface,opacity:pressed?.75:1})}>
 <View testID="category-tile-image" className="size-[64px] rounded-full overflow-hidden items-center justify-center p-1.5" style={{backgroundColor:colors.background}}>{imageFor(c)?<ProductImage source={{uri:imageFor(c)!}}/>:<Icon name="categories" size={30} color={colors.link}/>}</View>
 <AppText numberOfLines={2} className="w-full min-h-[36px] text-center text-xs leading-[18px]" style={{color:colors.text,fontWeight:'500'}}>{c.name_ar}</AppText>
 </Pressable>}</View>})}</View>)}</View>;
}
export function BrowseAllCategories({onPress}:{onPress:()=>void}){
 const {colors}=useTheme();
 return <View className="gap-3"><Pressable accessibilityRole="button" accessibilityLabel="جميع المنتجات" onPress={onPress} className="flex-row-reverse items-center gap-3 rounded-2xl p-3 min-h-[68px]" style={{backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border}}><View className="size-11 rounded-xl items-center justify-center" style={{backgroundColor:colors.background}}><Icon name="categories" color={colors.link} size={25}/></View><View className="flex-1 min-w-0 gap-0.5"><AppText className="text-right text-base" style={{color:colors.link,fontWeight:'700'}}>جميع المنتجات</AppText><AppText className="text-right text-xs" style={{color:colors.muted}}>تصفح كل منتجات المتجر</AppText></View><Icon name="chevron" color={colors.link} size={18}/></Pressable><SectionHeading title="تسوق حسب القسم"/></View>;
}
export function RegionChooser({regions,onSelect}:{regions:Category[];onSelect:(id:string)=>void}){
 const {colors}=useTheme();
 return <View style={{backgroundColor:colors.surface,borderColor:colors.border,borderWidth:1,borderRadius:16,padding:16,gap:10}}><View style={{flexDirection:'row-reverse',alignItems:'center',gap:10}}><View style={{backgroundColor:theme.brand.accent,width:42,height:42,borderRadius:14,alignItems:'center',justifyContent:'center'}}><Icon name="pin" size={24} color={theme.brand.ink}/></View><View style={{flex:1}}><AppText style={{textAlign:'right',fontSize:17,fontWeight:'700',color:colors.text}}>أين تريد التسوق؟</AppText><AppText style={{textAlign:'right',color:colors.muted,fontSize:13}}>اختر منطقتك لعرض الأسعار والتوصيل.</AppText></View></View><View style={{flexDirection:'row-reverse',flexWrap:'wrap',gap:8}}>{regions.map(r=><Pressable key={r.id} accessibilityRole="button" onPress={()=>onSelect(r.id)} style={{minHeight:44,justifyContent:'center',paddingHorizontal:16,borderRadius:10,borderWidth:1,borderColor:colors.border}}><AppText style={{color:colors.link,fontWeight:'700'}}>{r.name_ar}</AppText></Pressable>)}</View></View>;
}
export function AccountLink({title,subtitle,icon,onPress}:{title:string;subtitle?:string;icon:Parameters<typeof Icon>[0]['name'];onPress:()=>void}){
 const {colors}=useTheme();
 return <MotionPressable accessibilityRole="button" accessibilityLabel={title+(subtitle?'، '+subtitle:'')} onPress={onPress} className="flex-row-reverse items-center gap-3 min-h-12 py-1.5 border-b" style={{borderColor:colors.border}}><View className="size-9 rounded-lg items-center justify-center" style={{backgroundColor:colors.background}}><Icon name={icon} color={colors.link} size={19}/></View><View style={{flex:1,minWidth:0}}><AppText style={{color:colors.text,textAlign:'right',fontSize:14}}>{title}</AppText>{!!subtitle&&<AppText style={{color:colors.muted,textAlign:'right',fontSize:12}}>{subtitle}</AppText>}</View><Icon name="chevron" size={18} color={colors.muted}/></MotionPressable>;
}
