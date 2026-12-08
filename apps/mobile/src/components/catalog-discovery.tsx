import {Image,Pressable,ScrollView,View,useWindowDimensions} from 'react-native';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
import {Icon} from './icons';
import {MotionPressable} from './motion';
import {theme} from '@overback/theme';
type Category={id:string;name_ar:string;image_url?:string|null};
type Tile={category_id:string;image_url?:string|null};
/** Category tiles use real catalog imagery; no manufactured categories or sales claims. */
export function CategoryTiles({categories,offers,onSelect,compact=false}:{categories:Category[];offers:Tile[];onSelect:(id:string)=>void;compact?:boolean}){
 const {colors}=useTheme(),{width}=useWindowDimensions();
 const columns=width>=760?3:2;
 const container=Math.min(1160,Math.max(0,width-24)),gap=10,size=Math.floor((container-gap*(columns-1))/columns);
 const list=compact?categories.slice(0,12):categories;
 const imageFor=(c:Category)=>c.image_url??offers.find(o=>o.category_id===c.id&&o.image_url)?.image_url;
 if(compact)return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{flexDirection:'row-reverse',gap:12,paddingVertical:4}}>{list.map(c=><Pressable key={c.id} accessibilityRole="button" accessibilityLabel={c.name_ar} onPress={()=>onSelect(c.id)} style={{width:72,alignItems:'center',gap:6}}><View style={{width:62,height:62,borderRadius:16,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border,overflow:'hidden',alignItems:'center',justifyContent:'center'}}>{imageFor(c)?<Image source={{uri:imageFor(c)!}} resizeMode="contain" style={{width:'88%',height:'88%'}}/>:<Icon name="categories" size={26} color={colors.link}/>}</View><AppText numberOfLines={2} style={{color:colors.text,textAlign:'center',fontSize:12,lineHeight:17,fontWeight:'700'}}>{c.name_ar}</AppText></Pressable>)}</ScrollView>;
 return <View style={{flexDirection:'row-reverse',flexWrap:'wrap',gap}}>{list.map((c,index)=><Pressable key={c.id} accessibilityRole="button" accessibilityLabel={c.name_ar} onPress={()=>onSelect(c.id)} style={({pressed})=>({width:size,backgroundColor:colors.surface,borderColor:colors.border,borderWidth:1,borderRadius:12,overflow:'hidden',opacity:pressed?.75:1})}><View style={{height:width>=760?140:94,backgroundColor:colors.background,alignItems:'center',justifyContent:'center',overflow:'hidden'}}><View style={{position:'absolute',width:100,height:100,borderRadius:50,backgroundColor:index%2===0?theme.brand.primary+'15':theme.brand.accent+'55',left:16,bottom:-12}}/>{imageFor(c)?<Image source={{uri:imageFor(c)!}} resizeMode="contain" style={{width:'86%',height:'92%'}}/>:<Icon name="categories" size={38} color={colors.link}/>}</View><View style={{flexDirection:'row-reverse',alignItems:'center',justifyContent:'space-between',gap:6,padding:10,minHeight:48}}><AppText numberOfLines={2} style={{flex:1,color:colors.text,fontWeight:'700',fontSize:14,textAlign:'right'}}>{c.name_ar}</AppText><Icon name="chevron" size={18} color={colors.link}/></View></Pressable>)}</View>;
}
export function RegionChooser({regions,onSelect}:{regions:Category[];onSelect:(id:string)=>void}){
 const {colors}=useTheme();
 return <View style={{backgroundColor:colors.surface,borderColor:colors.border,borderWidth:1,borderRadius:16,padding:16,gap:10}}><View style={{flexDirection:'row-reverse',alignItems:'center',gap:10}}><View style={{backgroundColor:theme.brand.accent,width:42,height:42,borderRadius:14,alignItems:'center',justifyContent:'center'}}><Icon name="pin" size={24} color={theme.brand.ink}/></View><View style={{flex:1}}><AppText style={{textAlign:'right',fontSize:17,fontWeight:'700',color:colors.text}}>أين تريد التسوق؟</AppText><AppText style={{textAlign:'right',color:colors.muted,fontSize:13}}>اختر منطقتك لعرض الأسعار والتوصيل.</AppText></View></View><View style={{flexDirection:'row-reverse',flexWrap:'wrap',gap:8}}>{regions.map(r=><Pressable key={r.id} accessibilityRole="button" onPress={()=>onSelect(r.id)} style={{minHeight:44,justifyContent:'center',paddingHorizontal:16,borderRadius:10,borderWidth:1,borderColor:colors.border}}><AppText style={{color:colors.link,fontWeight:'700'}}>{r.name_ar}</AppText></Pressable>)}</View></View>;
}
export function AccountLink({title,subtitle,icon,onPress}:{title:string;subtitle?:string;icon:Parameters<typeof Icon>[0]['name'];onPress:()=>void}){
 const {colors}=useTheme();
 return <MotionPressable accessibilityRole="button" accessibilityLabel={title+(subtitle?'، '+subtitle:'')} onPress={onPress} style={{flexDirection:'row-reverse',alignItems:'center',gap:12,minHeight:52,paddingHorizontal:4,paddingVertical:6,borderBottomWidth:1,borderColor:colors.border}}><Icon name={icon} color={colors.text} size={21}/><View style={{flex:1,minWidth:0}}><AppText style={{color:colors.text,textAlign:'right',fontSize:14}}>{title}</AppText>{!!subtitle&&<AppText style={{color:colors.muted,textAlign:'right',fontSize:12}}>{subtitle}</AppText>}</View><Icon name="chevron" size={18} color={colors.muted}/></MotionPressable>;
}
