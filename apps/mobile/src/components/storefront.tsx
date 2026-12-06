import type {ReactNode} from 'react';
import {View,Pressable,Image,StyleSheet,type ImageSourcePropType} from 'react-native';
import {theme} from '@overback/theme';
import {AppText,AppTextInput} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
import {Icon,type IconName} from './icons';
import {Button} from './ui';
export type StoreTab='home'|'categories'|'favorites'|'cart'|'account';
const tabs:{id:StoreTab;label:string;icon:IconName}[]=[{id:'home',label:'الرئيسية',icon:'home'},{id:'categories',label:'الأقسام',icon:'categories'},{id:'favorites',label:'المفضلة',icon:'heart'},{id:'cart',label:'السلة',icon:'cart'},{id:'account',label:'حسابي',icon:'account'}];
export function BottomNavigation({active,onChange,cartCount=0}:{active:StoreTab;onChange:(tab:StoreTab)=>void;cartCount?:number}){
 const {colors}=useTheme();
 return <View accessibilityRole="tablist" style={[styles.nav,{backgroundColor:colors.surface,borderColor:colors.border}]}>{tabs.map(tab=>{const selected=active===tab.id,color=selected?colors.link:colors.muted;return <Pressable key={tab.id} accessibilityRole="tab" accessibilityState={{selected}} accessibilityLabel={tab.id==='cart'&&cartCount>0?tab.label+'، '+cartCount:tab.label} onPress={()=>onChange(tab.id)} style={styles.tab}><View style={{width:48,height:29,borderRadius:18,alignItems:'center',justifyContent:'center',backgroundColor:selected?colors.border:'transparent'}}><Icon name={tab.icon} color={color} size={21}/>{tab.id==='cart'&&cartCount>0&&<View style={[styles.count,{backgroundColor:theme.brand.primary}]}><AppText style={{fontSize:10,color:theme.brand.onPrimary,fontWeight:'700'}}>{cartCount>99?'99+':cartCount}</AppText></View>}</View><AppText style={{fontSize:11,fontWeight:selected?'700':'400',color}}>{tab.label}</AppText></Pressable>;})}</View>;
}
export function SearchField({value,onChange,onSubmit,placeholder='ابحث عن منتج أو علامة تجارية…'}:{value:string;onChange:(s:string)=>void;onSubmit:()=>void;placeholder?:string}){
 const {colors}=useTheme();
 return <View style={[styles.search,{backgroundColor:colors.background,borderColor:colors.border}]}><Pressable accessibilityRole="button" accessibilityLabel="بحث" onPress={onSubmit} style={styles.iconButton}><Icon name="search" color={colors.muted}/></Pressable><AppTextInput accessibilityLabel="البحث" value={value} onChangeText={onChange} placeholder={placeholder} placeholderTextColor={colors.muted} onSubmitEditing={onSubmit} returnKeyType="search" style={{flex:1,minWidth:0,color:colors.text,textAlign:'right',fontSize:15}}/>{!!value&&<Pressable accessibilityRole="button" accessibilityLabel="مسح البحث" onPress={()=>onChange('')} style={styles.iconButton}><Icon name="close" color={colors.muted} size={20}/></Pressable>}</View>;
}
export type ProductCardProps={name:string;priceLabel:string;previousPriceLabel?:string;image?:ImageSourcePropType;art?:ReactNode;offerLabel?:string;favorite:boolean;available:boolean;onOpen:()=>void;onFavorite:()=>void;onAdd?:()=>void;chooseOptions?:boolean};
export function ProductCard({name,priceLabel,previousPriceLabel,image,art,offerLabel,favorite,available,onOpen,onFavorite,onAdd,chooseOptions=false}:ProductCardProps){
 const {colors}=useTheme();
 return <View style={[styles.product,{backgroundColor:colors.surface,borderColor:colors.border}]}>
 <View style={[styles.imageArea,{backgroundColor:colors.background}]}>
 <Pressable accessibilityRole="button" accessibilityLabel={name} onPress={onOpen} style={styles.imagePress}>{art??(image?<Image source={image} resizeMode="contain" style={{width:'100%',height:'100%'}}/>:<Icon name="package" size={40} color={colors.muted}/>)}</Pressable>
 <Pressable accessibilityRole="button" accessibilityLabel={favorite?'إزالة من المفضلة':'إضافة إلى المفضلة'} accessibilityState={{selected:favorite}} onPress={onFavorite} style={[styles.favorite,{backgroundColor:colors.surface}]}><Icon name="heart" color={favorite?colors.danger:colors.text}/></Pressable>
 {!!offerLabel&&<View style={[styles.offer,{backgroundColor:colors.surface}]}><AppText style={{color:colors.muted,fontSize:11,fontWeight:'700'}}>{offerLabel}</AppText></View>}
 </View>
 <Pressable onPress={onOpen} accessibilityRole="button" style={{gap:4,paddingHorizontal:3,paddingVertical:2}}><AppText numberOfLines={2} style={{fontSize:14,fontWeight:'400',color:colors.text,textAlign:'right',minHeight:38,lineHeight:19}}>{name}</AppText>{previousPriceLabel&&<AppText style={{color:colors.muted,fontSize:11,textDecorationLine:'line-through',textAlign:'right'}}>{previousPriceLabel}</AppText>}</Pressable>
 <View style={{flexDirection:'row-reverse',alignItems:'center',gap:4,justifyContent:'space-between'}}><AppText style={{flex:1,color:colors.text,fontSize:16,fontWeight:'700',textAlign:'right'}}>{priceLabel}</AppText>{onAdd&&<Pressable accessibilityRole="button" accessibilityLabel={chooseOptions?'عرض خيارات '+name:available?'إضافة '+name+' إلى السلة':'غير متوفر'} accessibilityState={{disabled:!available&&!chooseOptions}} disabled={!available&&!chooseOptions} onPress={onAdd} style={{width:40,height:40,borderRadius:20,borderWidth:1,borderColor:colors.border,backgroundColor:colors.surface,alignItems:'center',justifyContent:'center'}}><Icon name={chooseOptions?'cart':'package'} color={available||chooseOptions?colors.link:colors.muted} size={20}/></Pressable>}</View>
 </View>;
}
export function EmptyState({title,description,icon='package',action}:{title:string;description:string;icon?:IconName;action?:{label:string;onPress:()=>void}}){
 const {colors}=useTheme();
 return <View style={{alignItems:'center',gap:12,padding:24}}><View style={{backgroundColor:colors.background,borderRadius:32,padding:20}}><Icon name={icon} size={40} color={colors.link}/></View><AppText style={{fontSize:20,fontWeight:'700',color:colors.text,textAlign:'center'}}>{title}</AppText><AppText style={{color:colors.muted,textAlign:'center',lineHeight:24}}>{description}</AppText>{action&&<Button label={action.label} onPress={action.onPress}/>}</View>;
}
const styles=StyleSheet.create({nav:{flexDirection:'row-reverse',borderTopWidth:1,paddingVertical:7,paddingHorizontal:4},tab:{flex:1,minHeight:50,alignItems:'center',justifyContent:'center',gap:1},count:{position:'absolute',top:-5,right:-10,borderRadius:12,minWidth:17,minHeight:17,paddingHorizontal:3,alignItems:'center',justifyContent:'center'},search:{flexDirection:'row-reverse',minHeight:48,borderRadius:14,borderWidth:1,alignItems:'center',paddingHorizontal:4,gap:4},iconButton:{width:44,height:44,alignItems:'center',justifyContent:'center'},product:{borderRadius:14,borderWidth:1,padding:7,gap:5,minWidth:0},imageArea:{aspectRatio:1.12,borderRadius:10,overflow:'hidden'},imagePress:{flex:1,alignItems:'center',justifyContent:'center'},favorite:{position:'absolute',left:5,top:5,width:36,height:36,borderRadius:22,alignItems:'center',justifyContent:'center'},offer:{position:'absolute',right:4,top:6,borderRadius:999,paddingHorizontal:8,paddingVertical:5}});
