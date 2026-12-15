import {useEffect,useRef,useState,type ComponentRef} from 'react';
import {Modal,Pressable,ScrollView,View,useWindowDimensions,type GestureResponderEvent} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useReducedMotion} from 'react-native-reanimated';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {Icon} from './icons';
import {ProductImage} from './commerce-primitives';
import {IconAction} from './store-layout';

export function ProductGallery({images,name,favorite,disabled,onFavorite}:{images:string[];name:string;favorite:boolean;disabled:boolean;onFavorite:()=>void}){
 const {colors}=useTheme(),{width}=useWindowDimensions(),reduced=useReducedMotion();
 const [measured,setMeasured]=useState(Math.max(1,Math.min(width-32,540))),[index,setIndex]=useState(0),[preview,setPreview]=useState<number|null>(null);
 const ref=useRef<ComponentRef<typeof ScrollView>>(null),identity=JSON.stringify(images);
 const height=Math.min(440,Math.max(200,measured*.84)),current=Math.min(index,Math.max(0,images.length-1));
 useEffect(()=>{setIndex(0);setPreview(null);ref.current?.scrollTo({x:0,animated:false})},[identity,measured]);
 function go(i:number){const next=Math.max(0,Math.min(images.length-1,i));setIndex(next);ref.current?.scrollTo({x:next*measured,animated:!reduced})}
 return <View testID="product-gallery" className="w-full shrink-0 gap-1 rounded-2xl overflow-hidden" style={{backgroundColor:colors.surface}} onLayout={e=>{const w=Math.floor(e.nativeEvent.layout.width);if(w>0)setMeasured(w)}}>
 <View className="overflow-hidden" style={{height}}>
 {images.length?<ScrollView ref={ref} horizontal pagingEnabled snapToInterval={measured} decelerationRate="fast" showsHorizontalScrollIndicator={false} style={{direction:'ltr',flex:1}} contentContainerStyle={{direction:'ltr'}} scrollEventThrottle={32} onScroll={e=>setIndex(Math.max(0,Math.min(images.length-1,Math.round(e.nativeEvent.contentOffset.x/measured))))}>
 {images.map((url,i)=><Pressable key={url} accessibilityRole="button" accessibilityLabel={'عرض الصورة '+(i+1)+' بحجم أكبر'} onPress={()=>setPreview(i)} className="shrink-0 p-2" style={{width:measured,height}}><ProductImage source={{uri:url}} label={name+'، صورة '+(i+1)}/></Pressable>)}
 </ScrollView>:<View className="flex-1 items-center justify-center"><Icon name="package" size={64} color={colors.muted}/></View>}
 <Pressable accessibilityRole="button" accessibilityLabel={favorite?'إزالة من المفضلة':'حفظ في المفضلة'} accessibilityState={{disabled,selected:favorite}} disabled={disabled} onPress={onFavorite} className="absolute left-2 top-2 size-11 rounded-full items-center justify-center" style={{backgroundColor:colors.background}}><Icon name="heart" size={22} filled={favorite} color={favorite?colors.danger:colors.text}/></Pressable>
 {images.length>1&&<View className="absolute right-3 bottom-2 rounded-full px-2 py-1" style={{backgroundColor:colors.background}}><AppText className="text-xs" style={{color:colors.text}}>{(current+1)+' / '+images.length}</AppText></View>}
 </View>
 {images.length>1&&<View className="flex-row justify-center items-center">{images.map((url,i)=><Pressable key={url} accessibilityRole="button" accessibilityLabel={'صورة '+(i+1)} accessibilityState={{selected:i===current}} onPress={()=>go(i)} className="min-w-8 min-h-11 items-center justify-center"><View className={i===current?'h-1.5 w-5 rounded-full':'size-1.5 rounded-full'} style={{backgroundColor:i===current?colors.link:colors.border}}/></Pressable>)}</View>}
 {preview!==null&&images[preview]&&<ImageViewer images={images} index={preview} name={name} onIndex={setPreview} onClose={()=>setPreview(null)}/>}
 </View>;
}
function ImageViewer({images,index,name,onIndex,onClose}:{images:string[];index:number;name:string;onIndex:(i:number)=>void;onClose:()=>void}){
 const {colors}=useTheme(),[zoom,setZoom]=useState(1),pinch=useRef<{distance:number;scale:number}|null>(null),{width,height}=useWindowDimensions();
 const clamp=(n:number)=>Math.max(1,Math.min(4,n));
 const distance=(e:GestureResponderEvent)=>{const [a,b]=e.nativeEvent.touches;return a&&b?Math.hypot(a.pageX-b.pageX,a.pageY-b.pageY):0};
 useEffect(()=>{setZoom(1);pinch.current=null},[index]);
 const start=(e:GestureResponderEvent)=>{const d=distance(e);if(d>0)pinch.current={distance:d,scale:zoom}};
 const move=(e:GestureResponderEvent)=>{const d=distance(e);if(d&&pinch.current)setZoom(clamp(pinch.current.scale*d/pinch.current.distance));else if(d)start(e)};
 return <Modal visible animationType="fade" onRequestClose={onClose} presentationStyle="fullScreen">
 <SafeAreaView className="flex-1" style={{backgroundColor:colors.background}}>
 <View className="flex-row-reverse items-center justify-between px-3"><IconAction icon="close" label="إغلاق الصورة" onPress={onClose}/><AppText className="text-sm" style={{color:colors.text}}>{(index+1)+' / '+images.length}</AppText><View className="w-11"/></View>
 <View className="flex-1 overflow-hidden justify-center items-center" onStartShouldSetResponder={e=>e.nativeEvent.touches.length>1} onMoveShouldSetResponder={e=>e.nativeEvent.touches.length>1} onResponderGrant={start} onResponderMove={move} onResponderRelease={()=>{pinch.current=null}} onResponderTerminate={()=>{pinch.current=null}}>
 <View style={{width:Math.min(width,900),height:Math.max(120,Math.min(height-150,900)),transform:[{scale:zoom}]}} pointerEvents="none"><ProductImage source={{uri:images[index]!}} label={name}/></View>
 </View>
 <View className="flex-row items-center justify-center gap-2 pb-3">
 <Pressable accessibilityRole="button" accessibilityLabel="الصورة السابقة" disabled={index===0} onPress={()=>onIndex(index-1)} className="size-11 items-center justify-center"><AppText style={{color:index===0?colors.muted:colors.link,fontSize:23}}>‹</AppText></Pressable>
 <Pressable accessibilityRole="button" accessibilityLabel="تصغير الصورة" disabled={zoom<=1} onPress={()=>setZoom(v=>clamp(v-.5))} className="size-11 items-center justify-center"><AppText style={{color:colors.link,fontSize:24}}>−</AppText></Pressable>
 <Pressable accessibilityRole="button" accessibilityLabel="إعادة حجم الصورة" onPress={()=>setZoom(1)} className="min-h-11 px-3 justify-center"><AppText style={{color:colors.text}}>{Math.round(zoom*100)+'%'}</AppText></Pressable>
 <Pressable accessibilityRole="button" accessibilityLabel="تكبير الصورة" disabled={zoom>=4} onPress={()=>setZoom(v=>clamp(v+.5))} className="size-11 items-center justify-center"><AppText style={{color:colors.link,fontSize:24}}>+</AppText></Pressable>
 <Pressable accessibilityRole="button" accessibilityLabel="الصورة التالية" disabled={index===images.length-1} onPress={()=>onIndex(index+1)} className="size-11 items-center justify-center"><AppText style={{color:index===images.length-1?colors.muted:colors.link,fontSize:23}}>›</AppText></Pressable>
 </View></SafeAreaView></Modal>;
}
