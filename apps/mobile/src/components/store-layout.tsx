import {Children,isValidElement,useState,useRef,useEffect,useContext,createContext,type ReactNode,type Ref,type ComponentRef} from 'react';
import {View,ScrollView,FlatList,Pressable,useWindowDimensions,StyleSheet,RefreshControl,Platform,type ViewStyle} from 'react-native';
import {SafeAreaView} from 'react-native-safe-area-context';
import {theme,productGridLayout} from '@overback/theme';
import {useTheme} from '../theme/theme-provider';
import {AppText} from '../theme/typography';
import {Brand,BrandMark} from './brand';
import {type IconName} from './icons';
import {IconButton} from './ui';
const FooterContext=createContext<((node:ReactNode)=>void)|null>(null);
export function useStoreFooter(node:ReactNode){const set=useContext(FooterContext);useEffect(()=>{if(!set)return;set(node);return()=>set(null)},[set,node]);}
const NearEndContext=createContext<{current:(()=>void)|null}|null>(null);
export function useListNearEnd(callback:()=>void,enabled=true){const target=useContext(NearEndContext),latest=useRef(callback);latest.current=callback;useEffect(()=>{if(!target||!enabled)return;const run=()=>latest.current();target.current=run;return()=>{if(target.current===run)target.current=null}},[target,enabled]);}
export function StoreLayout({children,footer,header,scrollRef,onScrollPosition,onScrollMetrics,onRefresh,refreshing=false,onNearEnd,virtualItems,virtualFooter,virtualRef,tabbed=false}:{children:ReactNode;footer?:ReactNode;header?:ReactNode;scrollRef?:Ref<ComponentRef<typeof ScrollView>>;onScrollPosition?:(y:number)=>void;onScrollMetrics?:(height:number,viewport:number)=>void;onRefresh?:()=>void;refreshing?:boolean;onNearEnd?:()=>void;virtualItems?:ReactNode[];virtualFooter?:ReactNode;virtualRef?:Ref<FlatList<ReactNode[]>>;tabbed?:boolean}){
 const {colors}=useTheme(),{width}=useWindowDimensions();
 const virtualLayout=productGridLayout(Math.max(0,Math.min(width-32,1160)));
 const virtualRows=virtualItems?Array.from({length:Math.ceil(virtualItems.length/virtualLayout.columns)},(_,i)=>virtualItems.slice(i*virtualLayout.columns,(i+1)*virtualLayout.columns)):[];
 const [childFooter,setChildFooter]=useState<ReactNode>(null);
 const childNearEnd=useRef<(()=>void)|null>(null);
 const scrollMetrics=useRef({height:0,viewport:0,y:0});
 const checkNearEnd=()=>{const {height,viewport,y}=scrollMetrics.current;onScrollMetrics?.(height,viewport);if(viewport>0&&height>0&&height-viewport-y<240){onNearEnd?.();childNearEnd.current?.()}};
 useEffect(()=>{checkNearEnd()},[onNearEnd]);
 return <FooterContext.Provider value={setChildFooter}><NearEndContext.Provider value={childNearEnd}><SafeAreaView edges={tabbed?['top','left','right']:['top','bottom','left','right']} style={{flex:1,direction:'ltr',backgroundColor:colors.background}}>
 {header&&<View style={{width:'100%',maxWidth:1160,alignSelf:'center'}}>{header}</View>}
 {virtualItems!==undefined?<FlatList testID="product-grid" ref={virtualRef} data={virtualRows} keyExtractor={(row,i)=>virtualLayout.columns+':'+String(isValidElement(row[0])?row[0].key??i:i)} initialNumToRender={6} maxToRenderPerBatch={6} windowSize={5} removeClippedSubviews={false} keyboardShouldPersistTaps="handled" onEndReachedThreshold={0.5} onEndReached={onNearEnd} refreshControl={Platform.OS!=='web'&&onRefresh?<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.link} colors={[colors.link]}/>:undefined} onScroll={e=>{const {contentOffset,layoutMeasurement,contentSize}=e.nativeEvent;scrollMetrics.current={height:contentSize.height,viewport:layoutMeasurement.height,y:contentOffset.y};onScrollPosition?.(contentOffset.y);checkNearEnd()}} onLayout={e=>{scrollMetrics.current.viewport=e.nativeEvent.layout.height;checkNearEnd()}} onContentSizeChange={(_,height)=>{scrollMetrics.current.height=height;checkNearEnd()}} scrollEventThrottle={32} contentContainerStyle={styles.scroll} ListHeaderComponent={<View style={[styles.content,{paddingBottom:virtualRows.length?12:0}]}>{children}</View>} ListFooterComponent={<View style={[styles.content,{paddingTop:12}]}>{virtualFooter}</View>} renderItem={({item})=><View testID="product-grid-row" style={[styles.content,{flexDirection:'row-reverse',alignItems:'stretch',gap:virtualLayout.gap,marginBottom:virtualLayout.gap}]}>{Array.from({length:virtualLayout.columns},(_,i)=><View key={i} className="flex-1 min-w-0" style={{flexBasis:0}}>{item[i]}</View>)}</View>}/>:<ScrollView ref={scrollRef} refreshControl={Platform.OS!=='web'&&onRefresh?<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.link} colors={[colors.link]}/>:undefined} onLayout={e=>{scrollMetrics.current.viewport=e.nativeEvent.layout.height;checkNearEnd()}} onContentSizeChange={(_,height)=>{scrollMetrics.current.height=height;checkNearEnd()}} onScroll={e=>{const {contentOffset,layoutMeasurement,contentSize}=e.nativeEvent;scrollMetrics.current={height:contentSize.height,viewport:layoutMeasurement.height,y:contentOffset.y};onScrollPosition?.(contentOffset.y);checkNearEnd()}} scrollEventThrottle={32} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}><View style={styles.content}>{children}</View></ScrollView>}
 {(footer||childFooter)&&<View style={{backgroundColor:colors.surface}}><View style={{width:'100%',maxWidth:1160,alignSelf:'center'}}>{footer||childFooter}</View></View>}
 </SafeAreaView></NearEndContext.Provider></FooterContext.Provider>;
}
export function IconAction(props:{icon:IconName;label:string;onPress:()=>void}){return <IconButton {...props}/>;}
export function AppBar({title,subtitle,back,action,leading,content,testID,plain=false}:{title?:string;subtitle?:string;back?:{label:string;onPress:()=>void};action?:ReactNode;leading?:ReactNode;content?:ReactNode;testID?:string;plain?:boolean}){
 const {colors}=useTheme();
 return <View testID={testID} className={"flex-row-reverse items-center gap-1 "+(plain?"":"px-3 py-1")} style={{minHeight:plain?44:50,backgroundColor:plain?colors.background:colors.surface,borderBottomWidth:plain?0:StyleSheet.hairlineWidth,borderColor:colors.border}}>
 {back&&<IconButton icon="arrow-right" label={back.label} onPress={back.onPress}/>}
 {leading}<View className="flex-1 min-w-0">{content}{!!title&&<AppText accessibilityRole="header" numberOfLines={1} style={{fontSize:18,lineHeight:25,fontWeight:'700',color:colors.text,textAlign:'right'}}>{title}</AppText>}{!!subtitle&&<AppText numberOfLines={1} style={{fontSize:12,lineHeight:18,color:colors.muted,textAlign:'right'}}>{subtitle}</AppText>}</View>
 {action}
 </View>;
}
export function StickyActionBar({children,testID}:{children:ReactNode;testID?:string}){
 const {colors}=useTheme();return <View testID={testID} className="gap-1.5 px-4 py-2 border-t" style={{backgroundColor:colors.surface,borderColor:colors.border}}>{children}</View>;
}
export function Toolbar({children,testID,below,inset=false}:{children:ReactNode;testID?:string;below?:ReactNode;inset?:boolean}){
 const {colors}=useTheme();return <View testID={testID} className={"gap-2 "+(inset?"px-4 pt-3 pb-1":"py-1")} style={{backgroundColor:colors.background}}><View className="flex-row-reverse flex-wrap items-center gap-2">{children}</View>{below}</View>;
}
export function StoreHeader({onAccount,extra}:{onAccount:()=>void;extra?:ReactNode}){
 const {width}=useWindowDimensions();
 return <View style={styles.header}><Brand compact={width<460} style={{flex:1,minWidth:0}}/><View style={{flexDirection:'row-reverse',alignItems:'center',gap:8,flexShrink:0}}>{extra}<IconAction icon="account" label="حسابي" onPress={onAccount}/></View></View>;
}
export function HeroBanner({title,subtitle,kicker='أوفر باك',action}:{title:string;subtitle:string;kicker?:string;action?:ReactNode}){
 const {width}=useWindowDimensions(),compact=width<460,tight=width<380;
 return <View style={[styles.hero,{padding:compact?20:32,minHeight:compact?190:240}]}><View style={{position:'absolute',left:-40,bottom:-65,width:220,height:220,borderRadius:110,backgroundColor:'#FFFFFF12'}}/><View style={{position:'absolute',left:compact?2:24,bottom:compact?0:12,opacity:.9}}><BrandMark size={tight?64:compact?96:160} inverse/></View><View style={{alignSelf:'stretch',gap:10,paddingLeft:tight?48:compact?72:150}}><AppText style={{color:theme.brand.accent,fontWeight:'700',fontSize:15,textAlign:'right'}}>{kicker}</AppText><AppText style={{color:theme.brand.onPrimary,fontSize:compact?25:36,lineHeight:compact?34:46,fontWeight:'700',textAlign:'right'}}>{title}</AppText><AppText style={{color:theme.brand.onPrimary,textAlign:'right',lineHeight:23,fontSize:15}}>{subtitle}</AppText>{action}</View></View>;
}
export function SectionHeading({title,action}:{title:string;action?:{label:string;onPress:()=>void}}){
 const {colors}=useTheme();return <View style={{flexDirection:'row-reverse',alignItems:'center',justifyContent:'space-between',gap:12}}><AppText accessibilityRole="header" style={{color:colors.text,fontSize:17,fontWeight:'700',textAlign:'right',flexShrink:1}}>{title}</AppText>{action&&<Pressable accessibilityRole="button" onPress={action.onPress} style={{minHeight:44,justifyContent:'center'}}><AppText style={{color:colors.link,fontSize:13,fontWeight:'700'}}>{action.label}</AppText></Pressable>}</View>;
}
export function Surface({children}:{children:ReactNode}){
 const {colors}=useTheme();return <View style={{padding:12,gap:10,backgroundColor:colors.surface,borderRadius:12,minWidth:0}}>{children}</View>;
}
export function ProductGrid({children,testID}:{children:ReactNode[];testID?:string}){
 const {width}=useWindowDimensions();
 const [measured,setMeasured]=useState<number|null>(null);
 const grid=productGridLayout(measured??Math.max(0,width-32));
 const items=Children.toArray(children);
 const rows=Array.from({length:Math.ceil(items.length/grid.columns)},(_,row)=>items.slice(row*grid.columns,(row+1)*grid.columns));
 return <View testID={testID} onLayout={event=>{const next=event.nativeEvent.layout.width;if(next>0)setMeasured(old=>old===next?old:next)}} style={{width:'100%',gap:grid.gap}}>{rows.map((row,index)=><View key={index} style={[{width:'100%',flexDirection:'row-reverse',gap:grid.gap,alignItems:'stretch'},Platform.OS==='web'?({contentVisibility:'auto',containIntrinsicSize:'auto 260px'} as ViewStyle&{contentVisibility:string;containIntrinsicSize:string}):undefined]}>{Array.from({length:grid.columns},(_,i)=>{const child=row[i];return <View key={isValidElement(child)?child.key??i:i} style={{flex:1,flexBasis:0,minWidth:0,maxWidth:'100%'}}>{child}</View>})}</View>)}</View>;
}
const styles=StyleSheet.create({scroll:{flexGrow:1,paddingHorizontal:16,paddingTop:12,paddingBottom:20},content:{width:'100%',maxWidth:1160,alignSelf:'center',gap:16},header:{flexDirection:'row-reverse',alignItems:'center',justifyContent:'space-between',gap:8,paddingVertical:12},action:{width:44,height:44,borderRadius:12,alignItems:'center',justifyContent:'center'},hero:{backgroundColor:theme.brand.primary,borderRadius:24,overflow:'hidden',justifyContent:'center'}});
