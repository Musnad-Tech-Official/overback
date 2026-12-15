import {useCallback,useEffect,useRef,useState,type ComponentRef} from 'react';
import {AppState,ScrollView,View,useWindowDimensions,type NativeScrollEvent,type NativeSyntheticEvent} from 'react-native';
import type {HomeBanner} from '@overback/api';
import {theme} from '@overback/theme';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
import {AnimatedDot,MotionPressable} from './motion';
import {ProductImage} from './commerce-primitives';
// Distinct treatments are selected by the existing campaign target; no artificial banner content.
const treatments={product:{background:theme.brand.ink,text:theme.brand.onPrimary,muted:'#E7E0F5',action:theme.brand.accent,actionText:theme.brand.ink},category:{background:theme.brand.primary,text:theme.brand.onPrimary,muted:'#F0E9FF',action:'#FFFFFF',actionText:theme.brand.ink},catalog:{background:theme.brand.accent,text:theme.brand.ink,muted:theme.brand.ink,action:theme.brand.ink,actionText:theme.brand.onPrimary},none:{background:theme.brand.ink,text:theme.brand.onPrimary,muted:'#E7E0F5',action:theme.brand.accent,actionText:theme.brand.ink}} as const;
import {useReducedMotion} from 'react-native-reanimated';
import {useFocusEffect} from 'expo-router';

export function HomeCarousel({slides,onOpen,busy=false}:{slides:HomeBanner[];onOpen:(slide:HomeBanner)=>void;busy?:boolean}){
 const {colors}=useTheme(),{width:windowWidth}=useWindowDimensions(),reduced=useReducedMotion();
 const [width,setWidth]=useState(Math.max(1,Math.min(1160,windowWidth-32))),[index,setIndex]=useState(0);
 const scroll=useRef<ComponentRef<typeof ScrollView>>(null),identity=slides.map(s=>s.id).join(':');
 const [interacting,setInteracting]=useState(false),[appActive,setAppActive]=useState(AppState.currentState==='active'),[screenActive,setScreenActive]=useState(true);
 useFocusEffect(useCallback(()=>{setScreenActive(true);return()=>setScreenActive(false)},[]));
 useEffect(()=>{const sub=AppState.addEventListener('change',s=>setAppActive(s==='active'));return()=>sub.remove()},[]);
 // Button navigation owns the selected page until its scroll reaches the target.
 // Intermediate animation frames must not re-enable a boundary arrow.
 const requested=useRef<number|null>(null);
 useEffect(()=>{requested.current=null;setIndex(0);scroll.current?.scrollTo({x:0,animated:false})},[identity,width]);
 const go=(i:number)=>{
  const next=Math.max(0,Math.min(slides.length-1,i));
  requested.current=next;setIndex(next);
  scroll.current?.scrollTo({x:next*width,animated:!reduced});
 };
 useEffect(()=>{if(reduced||interacting||!appActive||!screenActive||busy||slides.length<2)return;const timer=setTimeout(()=>{const next=(index+1)%slides.length;requested.current=next;setIndex(next);scroll.current?.scrollTo({x:next*width,animated:true})},6500);return()=>clearTimeout(timer)},[index,width,identity,interacting,appActive,screenActive,busy,reduced,slides.length]);
 const onScroll=(e:NativeSyntheticEvent<NativeScrollEvent>)=>{
  const x=e.nativeEvent.contentOffset.x,w=Math.max(width,1);
  if(requested.current!==null){
   if(Math.abs(x-requested.current*w)>2)return;
   requested.current=null;
  }
  setIndex(Math.max(0,Math.min(slides.length-1,Math.round(x/w))));
 };
 if(!slides.length)return null;
 const wide=width>=700;
 return <View className="gap-1" testID="campaign-carousel" onLayout={e=>{const w=Math.floor(e.nativeEvent.layout.width);if(w>0)setWidth(w)}}>
 <View className="overflow-hidden rounded-2xl" style={{backgroundColor:theme.brand.ink}}>
 <ScrollView testID="campaign-scroll" ref={scroll} horizontal pagingEnabled snapToInterval={width} decelerationRate="fast" showsHorizontalScrollIndicator={false} onScroll={onScroll} onScrollBeginDrag={()=>{requested.current=null;setInteracting(true)}} onScrollEndDrag={()=>setInteracting(false)} onMomentumScrollEnd={onScroll} scrollEventThrottle={32} style={{direction:'ltr'}} contentContainerStyle={{direction:'ltr'}} accessibilityLabel="شرائح عروض المتجر">
 {slides.map((slide,i)=>{const palette=treatments[slide.target_kind];return <View key={slide.id} testID={'campaign-'+slide.target_kind} accessibilityElementsHidden={i!==index} importantForAccessibility={i===index?'auto':'no-hide-descendants'} className="flex-row-reverse items-center gap-3 overflow-hidden" style={{width,minHeight:wide?220:148,padding:wide?24:12,backgroundColor:palette.background}}>
 <View className="flex-1 min-w-0 items-end gap-2">
 <AppText numberOfLines={2} style={{fontSize:wide?28:19,lineHeight:wide?36:25,fontWeight:'700',color:palette.text,textAlign:'right'}}>{slide.title}</AppText>
 {!!slide.subtitle&&<AppText numberOfLines={2} style={{fontSize:12,lineHeight:18,color:palette.muted,textAlign:'right'}}>{slide.subtitle}</AppText>}
 {slide.target_kind!=='none'&&<MotionPressable accessibilityRole="button" accessibilityLabel={slide.cta} disabled={busy} onPress={()=>onOpen(slide)} style={{minHeight:44,paddingHorizontal:12,borderRadius:10,backgroundColor:palette.action,justifyContent:'center',opacity:busy?.6:1}}><AppText style={{fontSize:13,fontWeight:'700',textAlign:'center',color:palette.actionText}}>{slide.cta}</AppText></MotionPressable>}
 </View>
 <View className="overflow-hidden rounded-xl" style={{width:Math.min(width*.42,wide?270:150),aspectRatio:1}}><ProductImage source={{uri:wide?(slide.desktop_image_url??slide.image_url):slide.image_url}} label={slide.title}/></View>
 </View>})}
 </ScrollView>
 </View>
 {slides.length>1&&<View className="flex-row items-center justify-center" accessibilityLabel={'الشريحة '+(index+1)+' من '+slides.length}>
 {slides.map((slide,i)=><MotionPressable key={slide.id} accessibilityRole="button" testID={'campaign-page-'+(i+1)} accessibilityLabel={'الشريحة '+(i+1)+(i===index?'، الحالية':'')} accessibilityState={{selected:i===index}} onPress={()=>go(i)} className="min-w-11 min-h-11 items-center justify-center"><AnimatedDot selected={i===index} active={colors.link} inactive={colors.border}/></MotionPressable>)}
 </View>}
 </View>;
}
