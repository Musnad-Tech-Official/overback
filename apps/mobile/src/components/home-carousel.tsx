import {useEffect,useRef,useState,type ComponentRef} from 'react';
import {ScrollView,View,useWindowDimensions,type NativeScrollEvent,type NativeSyntheticEvent} from 'react-native';
import type {HomeBanner} from '@overback/api';
import {theme} from '@overback/theme';
import {AppText} from '../theme/typography';
import {useTheme} from '../theme/theme-provider';
import {Icon} from './icons';
import {AnimatedDot,MotionPressable} from './motion';
import {ProductImage} from './commerce-primitives';
import {useReducedMotion} from 'react-native-reanimated';

export function HomeCarousel({slides,onOpen,busy=false}:{slides:HomeBanner[];onOpen:(slide:HomeBanner)=>void;busy?:boolean}){
 const {colors}=useTheme(),{width:windowWidth}=useWindowDimensions(),reduced=useReducedMotion();
 const [width,setWidth]=useState(Math.max(1,Math.min(1160,windowWidth-32))),[index,setIndex]=useState(0);
 const scroll=useRef<ComponentRef<typeof ScrollView>>(null),identity=slides.map(s=>s.id).join(':');
 // Button navigation owns the selected page until its scroll reaches the target.
 // Intermediate animation frames must not re-enable a boundary arrow.
 const requested=useRef<number|null>(null);
 useEffect(()=>{requested.current=null;setIndex(0);scroll.current?.scrollTo({x:0,animated:false})},[identity,width]);
 const go=(i:number)=>{
  const next=Math.max(0,Math.min(slides.length-1,i));
  requested.current=next;setIndex(next);
  scroll.current?.scrollTo({x:next*width,animated:!reduced});
 };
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
 <ScrollView ref={scroll} horizontal pagingEnabled snapToInterval={width} decelerationRate="fast" showsHorizontalScrollIndicator={false} onScroll={onScroll} onScrollBeginDrag={()=>{requested.current=null}} onMomentumScrollEnd={onScroll} scrollEventThrottle={32} style={{direction:'ltr'}} contentContainerStyle={{direction:'ltr'}} accessibilityLabel="شرائح عروض المتجر">
 {slides.map((slide,i)=><View key={slide.id} accessibilityElementsHidden={i!==index} importantForAccessibility={i===index?'auto':'no-hide-descendants'} className="flex-row-reverse items-center gap-3 overflow-hidden" style={{width,minHeight:wide?220:160,padding:wide?28:14,backgroundColor:theme.brand.ink}}>
 <View className="flex-1 min-w-0 items-end gap-2">
 <AppText numberOfLines={2} style={{fontSize:wide?30:21,lineHeight:wide?38:27,fontWeight:'700',color:theme.brand.onPrimary,textAlign:'right'}}>{slide.title}</AppText>
 {!!slide.subtitle&&<AppText numberOfLines={3} style={{fontSize:13,lineHeight:19,color:'#E7E0F5',textAlign:'right'}}>{slide.subtitle}</AppText>}
 {slide.target_kind!=='none'&&<MotionPressable accessibilityRole="button" accessibilityLabel={slide.cta} disabled={busy} onPress={()=>onOpen(slide)} style={{minHeight:44,paddingHorizontal:14,borderRadius:12,backgroundColor:theme.brand.accent,justifyContent:'center',opacity:busy?.6:1}}><AppText style={{fontSize:13,fontWeight:'700',textAlign:'center',color:theme.brand.ink}}>{slide.cta}</AppText></MotionPressable>}
 </View>
 <View className="overflow-hidden rounded-xl" style={{width:Math.min(width*.36,wide?260:132),aspectRatio:1}}><ProductImage source={{uri:wide?(slide.desktop_image_url??slide.image_url):slide.image_url}} label={slide.title}/></View>
 </View>)}
 </ScrollView>
 </View>
 {slides.length>1&&<View className="flex-row-reverse items-center justify-center gap-2">
 <MotionPressable accessibilityRole="button" accessibilityLabel="الشريحة السابقة" disabled={index===0} onPress={()=>go(index-1)} style={{height:44,width:44,justifyContent:'center',alignItems:'center',opacity:index===0?.4:1}}><View style={{transform:[{rotate:'180deg'}]}}><Icon name="chevron" size={20} color={colors.text}/></View></MotionPressable>
 <View className="flex-row items-center justify-center gap-1" accessibilityLabel={'الشريحة '+(index+1)+' من '+slides.length}>{slides.map((slide,i)=><AnimatedDot key={slide.id} selected={i===index} active={colors.link} inactive={colors.border}/>)}</View>
 <AppText style={{color:colors.muted,fontSize:12}} accessibilityLiveRegion="polite">{index+1} / {slides.length}</AppText>
 <MotionPressable accessibilityRole="button" accessibilityLabel="الشريحة التالية" disabled={index===slides.length-1} onPress={()=>go(index+1)} style={{height:44,width:44,justifyContent:'center',alignItems:'center',opacity:index===slides.length-1?.4:1}}><Icon name="chevron" size={20} color={colors.text}/></MotionPressable>
 </View>}
 </View>;
}
