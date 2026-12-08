import {useEffect,useRef,useState,type ComponentRef} from 'react';
import {Image,Pressable,ScrollView,View,useWindowDimensions,type NativeScrollEvent,type NativeSyntheticEvent} from 'react-native';
import type {HomeBanner} from '@overback/api';
import {theme} from '@overback/theme';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
import {Icon} from './icons';
import {AnimatedDot} from './motion';
export function HomeCarousel({slides,onOpen,busy=false}:{slides:HomeBanner[];onOpen:(slide:HomeBanner)=>void;busy?:boolean}){
 const {colors}=useTheme(),{width:windowWidth}=useWindowDimensions();
 const [width,setWidth]=useState(Math.min(1160,Math.max(1,windowWidth-24))),[index,setIndex]=useState(0);
 const scroll=useRef<ComponentRef<typeof ScrollView>>(null);
 const identity=slides.map(s=>s.id).join(':');
 useEffect(()=>{setIndex(0);scroll.current?.scrollTo({x:0,animated:false})},[identity,width]);
 const go=(i:number)=>{const n=Math.max(0,Math.min(slides.length-1,i));setIndex(n);scroll.current?.scrollTo({x:n*width,animated:true})};
 const onScroll=(e:NativeSyntheticEvent<NativeScrollEvent>)=>{setIndex(Math.max(0,Math.min(slides.length-1,Math.round(e.nativeEvent.contentOffset.x/Math.max(width,1)))))};
 if(!slides.length)return null;
 return <View onLayout={e=>{const w=Math.floor(e.nativeEvent.layout.width);if(w>0)setWidth(w)}} style={{gap:9}}>
 <View style={{overflow:'hidden',borderRadius:18,backgroundColor:colors.surface}}>
 <ScrollView ref={scroll} horizontal pagingEnabled snapToInterval={width} decelerationRate="fast" showsHorizontalScrollIndicator={false} onScroll={onScroll} scrollEventThrottle={32} style={{direction:'ltr'}} contentContainerStyle={{direction:'ltr'}} accessibilityLabel="شرائح عروض المتجر">
 {slides.map((slide,i)=><View key={slide.id} style={{width,minHeight:width>=700?244:164,flexDirection:'row-reverse',alignItems:'center',padding:width>=700?28:16,gap:8,backgroundColor:i%3===0?'#EAE3FF':i%3===1?'#E9F5CE':'#F1E6D9',overflow:'hidden'}}><View style={{position:'absolute',left:-30,bottom:-68,width:240,height:240,borderRadius:120,backgroundColor:i%3===0?'#D4C5FF':i%3===1?'#D6E9A9':'#E8D0B8'}}/>
 <View style={{flex:1,minWidth:0,gap:8,alignItems:'flex-end'}}><AppText numberOfLines={2} style={{fontSize:width>=700?34:22,lineHeight:width>=700?41:28,color:theme.brand.ink,fontWeight:'700',textAlign:'right'}}>{slide.title}</AppText>{!!slide.subtitle&&<AppText numberOfLines={3} style={{color:'#51475F',textAlign:'right',fontSize:13,lineHeight:19}}>{slide.subtitle}</AppText>}{slide.target_kind!=='none'&&<Pressable accessibilityRole="button" disabled={busy} onPress={()=>onOpen(slide)} style={{backgroundColor:theme.brand.ink,borderRadius:24,paddingHorizontal:14,minHeight:44,justifyContent:'center',opacity:busy?.6:1}}><AppText style={{fontWeight:'700',color:'#FFFFFF',textAlign:'center'}}>{slide.cta}</AppText></Pressable>}</View>
 <View style={{width:Math.min(width*.39,width>=700?220:150),aspectRatio:1,justifyContent:'center',alignItems:'center',borderRadius:18,backgroundColor:'transparent',overflow:'hidden'}}><Image source={{uri:width>=700?(slide.desktop_image_url??slide.image_url):slide.image_url}} resizeMode="contain" accessibilityLabel={slide.title} style={{width:'100%',height:'100%'}}/></View>
 </View>)}
 </ScrollView></View>
 {slides.length>1&&<View style={{flexDirection:'row-reverse',alignItems:'center',justifyContent:'center',gap:8}}><Pressable accessibilityRole="button" accessibilityLabel="الشريحة السابقة" onPress={()=>go(index-1)} disabled={index===0} style={{width:44,height:44,alignItems:'center',justifyContent:'center',opacity:index===0?.35:1}}><View style={{transform:[{rotate:'180deg'}]}}><Icon name="chevron" color={colors.text} size={18}/></View></Pressable><View style={{flexDirection:'row',flexWrap:'wrap',justifyContent:'center',gap:5}}>{slides.map((slide,i)=><Pressable key={slide.id} accessibilityRole="button" accessibilityLabel={'الشريحة '+(i+1)+' من '+slides.length} accessibilityState={{selected:i===index}} onPress={()=>go(i)} style={{minWidth:24,minHeight:44,alignItems:'center',justifyContent:'center'}}><AnimatedDot selected={i===index} active={colors.link} inactive={colors.border}/></Pressable>)}</View><Pressable accessibilityRole="button" accessibilityLabel="الشريحة التالية" onPress={()=>go(index+1)} disabled={index===slides.length-1} style={{width:44,height:44,alignItems:'center',justifyContent:'center',opacity:index===slides.length-1?.35:1}}><Icon name="chevron" color={colors.text} size={18}/></Pressable></View>}
 </View>;
}
