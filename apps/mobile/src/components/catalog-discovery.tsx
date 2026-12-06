import {Image,Pressable,View,useWindowDimensions} from 'react-native';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
import {Icon} from './icons';
import {theme} from '@overback/theme';
type Category={id:string;name_ar:string;image_url?:string|null};
type Tile={category_id:string;image_url?:string|null};
/** Category tiles use real catalog imagery; no manufactured categories or sales claims. */
export function CategoryTiles({categories,offers,onSelect,compact=false}:{categories:Category[];offers:Tile[];onSelect:(id:string)=>void;compact?:boolean}){
 const {colors}=useTheme(),{width}=useWindowDimensions();
 const columns=width>=760?6:width>=440?4:3;
 const container=Math.min(1160,Math.max(0,width-24)),gap=8,size=Math.floor((container-gap*(columns-1))/columns);
 return <View style={{flexDirection:'row-reverse',flexWrap:'wrap',gap}}>{categories.slice(0,compact?6:categories.length).map(c=>{
  const image=c.image_url??offers.find(o=>o.category_id===c.id&&o.image_url)?.image_url;
  return <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={c.name_ar} onPress={()=>onSelect(c.id)} style={({pressed})=>({width:size,alignItems:'center',gap:7,padding:8,opacity:pressed?.7:1,minHeight:compact?100:126,borderRadius:16,backgroundColor:colors.surface,borderWidth:1,borderColor:colors.border})}>
   <View style={{width:compact?52:70,height:compact?52:70,borderRadius:18,backgroundColor:colors.background,alignItems:'center',justifyContent:'center',overflow:'hidden'}}>{image?<Image source={{uri:image}} resizeMode="contain" style={{width:'90%',height:'90%'}}/>:<Icon name="categories" size={30} color={colors.link}/>}</View>
   <AppText numberOfLines={2} style={{color:colors.text,textAlign:'center',fontSize:13,lineHeight:19,fontWeight:'700'}}>{c.name_ar}</AppText>
  </Pressable>;
 })}</View>;
}
export function RegionChooser({regions,onSelect}:{regions:Category[];onSelect:(id:string)=>void}){
 const {colors}=useTheme();
 return <View style={{backgroundColor:colors.surface,borderColor:colors.border,borderWidth:1,borderRadius:16,padding:16,gap:10}}><View style={{flexDirection:'row-reverse',alignItems:'center',gap:10}}><View style={{backgroundColor:theme.brand.accent,width:42,height:42,borderRadius:14,alignItems:'center',justifyContent:'center'}}><Icon name="pin" size={24} color={theme.brand.ink}/></View><View style={{flex:1}}><AppText style={{textAlign:'right',fontSize:17,fontWeight:'700',color:colors.text}}>أين تريد التسوق؟</AppText><AppText style={{textAlign:'right',color:colors.muted,fontSize:13}}>اختر منطقتك لعرض الأسعار والتوصيل.</AppText></View></View><View style={{flexDirection:'row-reverse',flexWrap:'wrap',gap:8}}>{regions.map(r=><Pressable key={r.id} accessibilityRole="button" onPress={()=>onSelect(r.id)} style={{minHeight:44,justifyContent:'center',paddingHorizontal:16,borderRadius:10,borderWidth:1,borderColor:colors.border}}><AppText style={{color:colors.link,fontWeight:'700'}}>{r.name_ar}</AppText></Pressable>)}</View></View>;
}
export function AccountLink({title,subtitle,icon,onPress}:{title:string;subtitle?:string;icon:Parameters<typeof Icon>[0]['name'];onPress:()=>void}){
 const {colors}=useTheme();
 return <Pressable accessibilityRole="button" onPress={onPress} style={({pressed})=>({flexDirection:'row-reverse',alignItems:'center',gap:12,minHeight:58,opacity:pressed?.7:1,paddingVertical:7})}><View style={{width:42,height:42,borderRadius:12,backgroundColor:colors.background,alignItems:'center',justifyContent:'center'}}><Icon name={icon} color={colors.link} size={23}/></View><View style={{flex:1}}><AppText style={{color:colors.text,textAlign:'right',fontWeight:'700',fontSize:16}}>{title}</AppText>{!!subtitle&&<AppText style={{color:colors.muted,textAlign:'right',fontSize:12}}>{subtitle}</AppText>}</View><Icon name="chevron" size={18} color={colors.muted}/></Pressable>;
}
