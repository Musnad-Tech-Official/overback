import {useEffect,useState,type ReactNode} from 'react';
import {View,Pressable,Image,StyleSheet,type ImageSourcePropType} from 'react-native';
import {theme} from '@overback/theme';
import {AppText,AppTextInput} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
import {Icon,type IconName} from './icons';
import {Button} from './ui';
import {MotionPressable,SelectionIndicator} from './motion';
export type StoreTab='home'|'categories'|'favorites'|'cart'|'account';
const tabs:{id:StoreTab;label:string;icon:IconName}[]=[{id:'home',label:'الرئيسية',icon:'home'},{id:'categories',label:'الأقسام',icon:'categories'},{id:'favorites',label:'المفضلة',icon:'heart'},{id:'cart',label:'السلة',icon:'cart'},{id:'account',label:'حسابي',icon:'account'}];
export function BottomNavigation({active,onChange,cartCount=0}:{active:StoreTab;onChange:(tab:StoreTab)=>void;cartCount?:number}){
 const {colors}=useTheme();
 return <View accessibilityRole="tablist" style={[styles.nav,{backgroundColor:colors.surface,borderColor:colors.border}]}>{tabs.map(tab=>{const selected=active===tab.id,color=selected?colors.link:colors.muted;return <MotionPressable key={tab.id} accessibilityRole="tab" accessibilityState={{selected}} accessibilityLabel={tab.id==='cart'&&cartCount>0?tab.label+'، '+cartCount:tab.label} onPress={()=>onChange(tab.id)} style={styles.tab}><View style={{width:52,height:30,alignItems:'center',justifyContent:'center'}}><SelectionIndicator selected={selected} color={theme.brand.primary+'18'}/><Icon name={tab.icon} color={color} size={22}/>{tab.id==='cart'&&cartCount>0&&<View style={[styles.count,{backgroundColor:theme.brand.primary}]}><AppText style={{fontSize:10,color:theme.brand.onPrimary,fontWeight:'700'}}>{cartCount>99?'99+':cartCount}</AppText></View>}</View><AppText style={{fontSize:11,fontWeight:selected?'700':'400',color}}>{tab.label}</AppText></MotionPressable>;})}</View>;
}
export function SearchField({value,onChange,onSubmit,onFocus,placeholder='ابحث عن منتج أو علامة تجارية…'}:{value:string;onChange:(s:string)=>void;onSubmit:()=>void;onFocus?:()=>void;placeholder?:string}){
 const {colors}=useTheme();const [focused,setFocused]=useState(false);
 return <View style={[styles.search,{backgroundColor:colors.background,borderColor:focused?colors.link:colors.border}]}><Pressable accessibilityRole="button" accessibilityLabel="بحث" onPress={onSubmit} style={styles.iconButton}><Icon name="search" color={colors.muted}/></Pressable><AppTextInput accessibilityLabel="البحث" value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={colors.muted} onSubmitEditing={onSubmit} returnKeyType="search" onFocus={()=>{setFocused(true);onFocus?.()}} onBlur={()=>setFocused(false)} style={{flex:1,minWidth:0,minHeight:44,paddingVertical:10,color:colors.text,textAlign:'right',fontSize:16}}/>{!!value&&<Pressable accessibilityRole="button" accessibilityLabel="مسح البحث" onPress={()=>onChange('')} style={styles.iconButton}><Icon name="close" color={colors.muted} size={20}/></Pressable>}</View>;
}
export type ProductCardProps={name:string;priceLabel:string;previousPriceLabel?:string;image?:ImageSourcePropType;art?:ReactNode;offerLabel?:string;favorite:boolean;favoriteDisabled?:boolean;available:boolean;onOpen:()=>void;onFavorite:()=>void;onAdd?:()=>void;chooseOptions?:boolean};
export function ProductCard({name,priceLabel,previousPriceLabel,image,art,offerLabel,favorite,favoriteDisabled=false,available,onOpen,onFavorite,onAdd,chooseOptions=false}:ProductCardProps){
 const {colors}=useTheme(),[imageError,setImageError]=useState(false);
 const imageIdentity=typeof image==='object'&&image!==null&&!Array.isArray(image)&&'uri' in image?image.uri:image;
 useEffect(()=>setImageError(false),[imageIdentity]);
 return <View className="w-full min-w-0 overflow-hidden rounded-2xl" style={{backgroundColor:colors.surface,borderWidth:StyleSheet.hairlineWidth,borderColor:colors.border}}>
 <View className="aspect-square overflow-hidden" style={{backgroundColor:colors.background}}>
  <MotionPressable accessibilityRole="button" accessibilityLabel={name} onPress={onOpen} style={{flex:1,padding:12,alignItems:'center',justifyContent:'center'}}>{art??(image&&!imageError?<Image source={image} resizeMode="contain" onError={()=>setImageError(true)} style={{width:'100%',height:'100%'}}/>:<Icon name="package" size={38} color={colors.muted}/>)}</MotionPressable>
  <MotionPressable accessibilityRole="button" accessibilityLabel={favorite?'إزالة من المفضلة':'إضافة إلى المفضلة'} accessibilityState={{selected:favorite,disabled:favoriteDisabled}} disabled={favoriteDisabled} onPress={onFavorite} style={{position:'absolute',left:3,top:3,width:44,height:44,alignItems:'center',justifyContent:'center'}}><View className="w-9 h-9 rounded-full items-center justify-center" style={{backgroundColor:colors.surface}}><Icon name="heart" size={19} color={favorite?colors.danger:colors.text} filled={favorite}/></View></MotionPressable>
  {!!offerLabel&&<View className="absolute bottom-2 right-2 rounded-md px-2 py-1" style={{backgroundColor:colors.surface,maxWidth:'90%'}}><AppText style={{color:colors.muted,fontSize:11}}>{offerLabel}</AppText></View>}
 </View>
 <View className="gap-1 px-2.5 pt-2 pb-1">
  <Pressable onPress={onOpen} accessibilityRole="button" style={{minHeight:44,justifyContent:'center'}}><AppText numberOfLines={2} style={{fontSize:14,lineHeight:20,color:colors.text,textAlign:'right',fontWeight:'700'}}>{name}</AppText></Pressable>
  <AppText numberOfLines={2} style={{color:colors.link,fontSize:16,fontWeight:'700',textAlign:'right'}}>{priceLabel}</AppText>
  {!!previousPriceLabel&&<AppText style={{color:colors.muted,fontSize:12,textDecorationLine:'line-through',textAlign:'right'}}>{previousPriceLabel}</AppText>}
  {onAdd&&<MotionPressable accessibilityRole="button" accessibilityLabel={chooseOptions?'عرض خيارات '+name:available?'إضافة '+name+' إلى السلة':'غير متوفر'} accessibilityState={{disabled:!available&&!chooseOptions}} disabled={!available&&!chooseOptions} onPress={onAdd} style={{minHeight:44,flexDirection:'row-reverse',alignItems:'center',justifyContent:'center',gap:5,borderTopWidth:StyleSheet.hairlineWidth,borderColor:colors.border}}><Icon name={chooseOptions?'bag':'plus'} color={available||chooseOptions?colors.link:colors.muted} size={17}/><AppText style={{fontSize:12,fontWeight:'700',color:available||chooseOptions?colors.link:colors.muted,textAlign:'center'}}>{chooseOptions?'عرض الخيارات':available?'أضف للسلة':'غير متوفر'}</AppText></MotionPressable>}
 </View>
 </View>;
}
export function EmptyState({title,description,icon='package',action}:{title:string;description:string;icon?:IconName;action?:{label:string;onPress:()=>void}}){
 const {colors}=useTheme();
 return <View style={{alignItems:'center',gap:12,padding:24}}><View style={{backgroundColor:colors.background,borderRadius:32,padding:20}}><Icon name={icon} size={40} color={colors.link}/></View><AppText style={{fontSize:20,fontWeight:'700',color:colors.text,textAlign:'center'}}>{title}</AppText><AppText style={{color:colors.muted,textAlign:'center',lineHeight:24}}>{description}</AppText>{action&&<Button label={action.label} onPress={action.onPress}/>}</View>;
}
const styles=StyleSheet.create({nav:{flexDirection:'row-reverse',borderTopWidth:1,paddingVertical:4,paddingHorizontal:4},tab:{flex:1,minHeight:50,alignItems:'center',justifyContent:'center',gap:1},count:{position:'absolute',top:-5,right:-10,borderRadius:12,minWidth:17,minHeight:17,paddingHorizontal:3,alignItems:'center',justifyContent:'center'},search:{flexDirection:'row-reverse',minHeight:46,borderRadius:10,borderWidth:1,alignItems:'center',paddingHorizontal:4,gap:4},iconButton:{width:44,height:44,alignItems:'center',justifyContent:'center'},product:{borderRadius:12,borderWidth:1,padding:6,gap:5,minWidth:0},imageArea:{aspectRatio:1.16,borderRadius:8,overflow:'hidden'},imagePress:{flex:1,alignItems:'center',justifyContent:'center'},favorite:{position:'absolute',left:5,top:5,width:44,height:44,borderRadius:22,alignItems:'center',justifyContent:'center'},offer:{position:'absolute',right:4,top:6,borderRadius:999,paddingHorizontal:8,paddingVertical:5}});
