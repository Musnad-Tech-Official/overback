import {useEffect,type ReactNode} from 'react';
import {Pressable,type PressableProps,type StyleProp,type ViewStyle} from 'react-native';
import Animated,{useSharedValue,useAnimatedStyle,withTiming,ReduceMotion,FadeIn,FadeInDown,FadeOut} from 'react-native-reanimated';
const AnimatedPressable=Animated.createAnimatedComponent(Pressable);
const timing={duration:140,reduceMotion:ReduceMotion.System};
export const enterScreen=FadeIn.duration(180).reduceMotion(ReduceMotion.System);
export const enterPanel=FadeInDown.duration(200).reduceMotion(ReduceMotion.System);
export const exitPanel=FadeOut.duration(120).reduceMotion(ReduceMotion.System);
export function MotionPressable({children,style,onPressIn,onPressOut,disabled,...props}:Omit<PressableProps,'style'|'children'>&{style?:StyleProp<ViewStyle>;className?:string;children:ReactNode}){
 const scale=useSharedValue(1);
 useEffect(()=>{if(disabled)scale.value=1},[disabled,scale]);
 const animation=useAnimatedStyle(()=>({transform:[{scale:scale.value}]}));
 return <AnimatedPressable {...props} disabled={disabled} style={[style,animation]} onPressIn={e=>{if(!disabled)scale.value=withTiming(.975,timing);onPressIn?.(e)}} onPressOut={e=>{scale.value=withTiming(1,timing);onPressOut?.(e)}}>{children}</AnimatedPressable>;
}
export function SelectionIndicator({selected,color}:{selected:boolean;color:string}){
 const progress=useSharedValue(selected?1:0);
 useEffect(()=>{progress.value=withTiming(selected?1:0,timing)},[selected,progress]);
 const style=useAnimatedStyle(()=>({opacity:progress.value,transform:[{scale:.7+.3*progress.value}]}));
 return <Animated.View pointerEvents="none" style={[{position:'absolute',top:0,bottom:0,left:0,right:0,borderRadius:20,backgroundColor:color},style]}/>;
}
export function AnimatedDot({selected,active,inactive}:{selected:boolean;active:string;inactive:string}){
 const width=useSharedValue(selected?20:6);
 useEffect(()=>{width.value=withTiming(selected?20:6,timing)},[selected,width]);
 const style=useAnimatedStyle(()=>({width:width.value}));
 return <Animated.View style={[{height:6,borderRadius:3,backgroundColor:selected?active:inactive},style]}/>;
}
