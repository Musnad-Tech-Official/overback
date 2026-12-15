import {createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode} from 'react';
import {AccessibilityInfo,Modal,Pressable,ScrollView,StyleSheet,View} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {Icon} from './icons';
import {Button} from './ui';
import Animated,{useReducedMotion} from 'react-native-reanimated';
import {enterPanel,enterScreen,exitPanel} from './motion';

type Tone='success'|'danger'|'warning'|'info';
type ToastInput={message:string;tone?:Tone;duration?:number;placement?:'top'|'bottom'};
type Toast=ToastInput&{id:number};
const Context=createContext<((value:ToastInput)=>void)|null>(null);
export function ToastProvider({children}:{children:ReactNode}){
 const {colors}=useTheme();const seq=useRef(0);const [toast,setToast]=useState<Toast|null>(null);
 const show=useCallback((value:ToastInput)=>setToast({...value,id:++seq.current}),[]);
 useEffect(()=>{if(!toast)return;AccessibilityInfo.announceForAccessibility(toast.message);const ms=toast.duration??(toast.tone==='danger'?7000:4000);const t=setTimeout(()=>setToast(current=>current?.id===toast.id?null:current),Math.max(2000,Math.min(ms,12000)));return ()=>clearTimeout(t);},[toast]);
 const tone=toast?.tone??'info';
 const fg=tone==='success'?colors.success:tone==='danger'?colors.danger:tone==='warning'?colors.warning:colors.info;
 const bg=tone==='success'?colors.successSurface:tone==='danger'?colors.dangerSurface:tone==='warning'?colors.warningSurface:colors.infoSurface;
 return <Context.Provider value={show}>{children}{toast&&<SafeAreaView edges={toast.placement==='top'?['top']:['bottom']} pointerEvents="box-none" style={[styles.toastHost,toast.placement==='top'?{top:8,bottom:undefined}:null]}><Animated.View key={toast.id} entering={enterPanel} exiting={exitPanel} accessibilityRole="alert" style={[styles.toast,{backgroundColor:bg,borderColor:fg}]}><Icon name={tone==='success'?'check':'alert'} color={fg}/><AppText style={{flexShrink:1,color:fg,textAlign:'right',lineHeight:24,fontWeight:'700'}}>{toast.message}</AppText><Pressable accessibilityRole="button" accessibilityLabel="إغلاق الإشعار" onPress={()=>setToast(null)} style={styles.close}><Icon name="close" size={20} color={fg}/></Pressable></Animated.View></SafeAreaView>}</Context.Provider>;
}
export function useToast(){const value=useContext(Context);if(!value)throw Error('ToastProvider required');return value;}

export function Dialog({open,title,children,onClose,placement='center',dismissible=true}:{open:boolean;title:string;children:ReactNode;onClose:()=>void;placement?:'center'|'bottom';dismissible?:boolean}){
 const {colors}=useTheme(),reduced=useReducedMotion();
 return <Modal visible={open} transparent animationType={reduced?'none':'fade'} onRequestClose={()=>{if(dismissible)onClose();}}>
 <View style={[styles.overlay,{justifyContent:placement==='bottom'?'flex-end':'center',padding:placement==='bottom'?0:16}]}>
 <Pressable accessible={false} disabled={!dismissible} onPress={onClose} style={StyleSheet.absoluteFill}/>
 {open&&<Animated.View entering={placement==='bottom'?enterPanel:enterScreen} style={[styles.dialog,{backgroundColor:colors.surface,borderColor:colors.border},placement==='bottom'?styles.bottom:null]} accessibilityViewIsModal><SafeAreaView edges={placement==='bottom'?['bottom']:[]} style={{gap:8,flexShrink:1}}>{placement==='bottom'&&<View style={{width:36,height:4,borderRadius:2,backgroundColor:colors.border,alignSelf:'center'}}/>}
 <View style={styles.dialogHeader}><AppText accessibilityRole="header" style={{fontSize:18,fontWeight:'700',color:colors.text,flexShrink:1,textAlign:'right'}}>{title}</AppText>{dismissible&&<Pressable accessibilityRole="button" accessibilityLabel="إغلاق النافذة" onPress={onClose} style={styles.close}><Icon name="close" color={colors.text}/></Pressable>}</View>
 <ScrollView keyboardShouldPersistTaps="handled" bounces={false} style={{flexGrow:0}} contentContainerStyle={{gap:8,paddingBottom:4}}>{children}</ScrollView>
 </SafeAreaView></Animated.View>}</View></Modal>;
}
export function BottomSheet(props:Omit<Parameters<typeof Dialog>[0],'placement'>){return <Dialog {...props} placement="bottom"/>;}
export function ConfirmDialog({open,title,message,confirmLabel='تأكيد',cancelLabel='إلغاء',danger=false,busy=false,onClose,onConfirm}:{open:boolean;title:string;message:string;confirmLabel?:string;cancelLabel?:string;danger?:boolean;busy?:boolean;onClose:()=>void;onConfirm:()=>void}){
 const {colors}=useTheme();return <Dialog open={open} title={title} onClose={onClose} dismissible={!busy}><AppText style={{color:colors.muted,textAlign:'right',lineHeight:24}}>{message}</AppText><View className="flex-row-reverse gap-2"><View className="flex-1"><Button label={confirmLabel} variant={danger?'danger':'primary'} busy={busy} onPress={onConfirm}/></View><View className="flex-1"><Button label={cancelLabel} variant="secondary" disabled={busy} onPress={onClose}/></View></View></Dialog>;
}
const styles=StyleSheet.create({toastHost:{position:'absolute',left:12,right:12,bottom:12,alignItems:'center',zIndex:100},toast:{flexDirection:'row-reverse',alignItems:'center',gap:8,borderRadius:18,borderWidth:1,paddingHorizontal:12,paddingVertical:6,maxWidth:480},close:{width:44,height:44,alignItems:'center',justifyContent:'center',flexShrink:0},overlay:{flex:1,backgroundColor:'#100C2088',padding:16,alignItems:'center'},dialog:{width:'100%',maxWidth:520,maxHeight:'90%',borderRadius:16,borderWidth:1,padding:12,gap:8},bottom:{maxWidth:640,borderBottomLeftRadius:0,borderBottomRightRadius:0,borderTopLeftRadius:20,borderTopRightRadius:20},dialogHeader:{flexDirection:'row-reverse',alignItems:'center',justifyContent:'space-between',gap:12}});
