import Svg,{Circle,Ellipse,G,Path,Rect,Defs,LinearGradient,Stop} from 'react-native-svg';
import {useTheme} from '../theme/theme-provider';
import {theme,brandMark} from '@overback/theme';
export type IntroArt='discover'|'browse'|'delivery'|'start';
const purple='#673DE6',lime='#D6F75B',ink='#201B32',lavender='#C9B5FF';
function Bag({x=0,y=0,scale=1}:{x?:number;y?:number;scale?:number}){
 return <G transform={`translate(${x} ${y}) scale(${scale})`}><Path d={brandMark.handle} stroke={purple} strokeWidth={10} strokeLinecap="round" fill="none"/><Path d={brandMark.bag} fill={purple}/><Path d={brandMark.check} stroke={lime} strokeWidth={11} strokeLinecap="round" strokeLinejoin="round" fill="none"/></G>;
}
function Spark({x,y}:{x:number;y:number}){return <Path transform={`translate(${x} ${y})`} d="M0 -9 Q2 -2 9 0 Q2 2 0 9 Q-2 2 -9 0 Q-2 -2 0 -9Z" fill={lime}/>;}
/** Original scalable scenes; no remote resources, no text baked into illustrations. */
export function OnboardingArt({kind}:{kind:IntroArt}){
 const {mode}=useTheme();const dark=mode==='dark',back=dark?'#35265E':'#EDE6FF',card=dark?'#4B3C70':'#FFFFFF',muted=dark?'#B9A8E7':'#CFC4E6';
 return <Svg width="100%" height="100%" viewBox="0 0 320 260" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
 <Defs><LinearGradient id="ob-bg" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={back}/><Stop offset="1" stopColor={dark?'#241B42':'#F7F3FF'}/></LinearGradient></Defs>
 <Path d="M39 133 Q15 71 76 36 Q132 3 212 32 Q292 49 285 132 Q303 208 222 230 Q127 260 55 209 Q21 181 39 133Z" fill="url(#ob-bg)"/>
 <Ellipse cx="160" cy="226" rx="112" ry="12" fill={ink} opacity=".07"/>
 {kind==='discover'?<G>
 <G transform="translate(48 67) rotate(-12 38 45)"><Rect width="76" height="92" rx="14" fill={card}/><Rect x="18" y="12" width="40" height="58" rx="7" fill={ink}/><Rect x="22" y="17" width="32" height="48" rx="4" fill={lavender}/><Circle cx="38" cy="21" r="2" fill={ink}/><Rect x="19" y="78" width="38" height="5" rx="2.5" fill={muted}/></G>
 <G transform="translate(206 52) rotate(11 34 45)"><Rect width="68" height="96" rx="14" fill={card}/><Path d="M16 48 V35 A18 18 0 0 1 52 35 V48" stroke={purple} strokeWidth="7" fill="none" strokeLinecap="round"/><Rect x="12" y="42" width="14" height="25" rx="6" fill={ink}/><Rect x="42" y="42" width="14" height="25" rx="6" fill={ink}/><Rect x="16" y="79" width="36" height="5" rx="2.5" fill={muted}/></G>
 <Bag x={88} y={79} scale={1.2}/><G transform="translate(217 159)"><Rect width="49" height="45" rx="9" fill={lime}/><Path d="M13 22 21 30 36 15" stroke={ink} strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round"/></G><Spark x={39} y={57}/><Spark x={280} y={119}/>
 </G>:kind==='browse'?<G>
 <G transform="translate(101 22)"><Rect width="118" height="204" rx="23" fill={ink}/><Rect x="7" y="7" width="104" height="190" rx="17" fill={card}/><Rect x="41" y="11" width="36" height="5" rx="2.5" fill={ink}/><Rect x="18" y="30" width="82" height="22" rx="8" fill={back}/><Circle cx="87" cy="40" r="5" stroke={purple} strokeWidth="2" fill="none"/><Path d="m90 44 4 4" stroke={purple} strokeWidth="2"/><Rect x="20" y="38" width="45" height="4" rx="2" fill={muted}/>
 {[0,1,2,3].map((n)=><G key={n} transform={`translate(${18+(n%2)*44} ${62+Math.floor(n/2)*60})`}><Rect width="39" height="52" rx="7" fill={back}/><Rect x="7" y="6" width="25" height="24" rx="6" fill={n%2?lavender:purple}/><Rect x="6" y="36" width="25" height="4" rx="2" fill={muted}/><Rect x="6" y="43" width="15" height="4" rx="2" fill={purple}/></G>)}</G>
 <G transform="translate(44 90) rotate(-12 29 29)"><Rect width="58" height="58" rx="17" fill={lime}/><Path d="M29 42S10 31 10 21c0-11 14-14 19-4 5-10 19-7 19 4 0 10-19 21-19 21Z" fill={purple}/></G>
 <G transform="translate(217 144) rotate(9 29 29)"><Rect width="58" height="58" rx="17" fill={purple}/><Path d="M10 14h8l5 24h22l7-17H20" stroke="white" strokeWidth="3" fill="none" strokeLinecap="round" strokeLinejoin="round"/><Circle cx="26" cy="46" r="3" fill={lime}/><Circle cx="43" cy="46" r="3" fill={lime}/></G><Spark x={248} y={53}/><Spark x={62} y={190}/>
 </G>:kind==='delivery'?<G>
 <G transform="translate(38 46)"><Rect width="244" height="144" rx="20" fill={card}/><Path d="M19 40 76 65 105 18M76 65l-15 56m15-56 64 17 35-62m-35 62 74 31m-74-31-17 45M19 111 61 121l62 6 91-14" stroke={muted} strokeWidth="7" fill="none" strokeLinecap="round"/><Path d="M45 94 Q75 39 113 83 T206 46" stroke={purple} strokeDasharray="5 7" strokeWidth="3" fill="none" strokeLinecap="round"/><Circle cx="45" cy="94" r="8" fill={lime} stroke={purple} strokeWidth="2"/><Path d="M206 16a19 19 0 0 0-19 19c0 17 19 35 19 35s19-18 19-35a19 19 0 0 0-19-19Z" fill={purple}/><Circle cx="206" cy="35" r="7" fill={lime}/></G>
 <G transform="translate(77 146)"><Rect x="0" y="0" width="98" height="61" rx="11" fill={purple}/><Path d="M98 20h29l22 23v18H98Z" fill={lavender}/><Path d="M109 26h15l16 18h-31Z" fill={card}/><Rect x="11" y="13" width="53" height="35" rx="7" fill={lime}/><Path d="m23 31 9 9 19-19" stroke={ink} strokeWidth="4" fill="none" strokeLinecap="round" strokeLinejoin="round"/><Circle cx="26" cy="64" r="13" fill={ink}/><Circle cx="124" cy="64" r="13" fill={ink}/><Circle cx="26" cy="64" r="5" fill={muted}/><Circle cx="124" cy="64" r="5" fill={muted}/></G><Spark x={55} y={31}/>
 </G>:<G>
 <G transform="translate(61 53) rotate(-9 65 57)"><Rect width="130" height="114" rx="17" fill={card}/><Rect x="18" y="18" width="94" height="61" rx="10" fill={purple}/><Path d="M18 39h94" stroke={lavender} strokeWidth="11"/><Rect x="29" y="57" width="23" height="12" rx="3" fill={lime}/><Rect x="19" y="91" width="60" height="6" rx="3" fill={muted}/></G>
 <G transform="translate(151 88) rotate(7 58 60)"><Path d="M58 0 113 21v42c0 38-55 61-55 61S3 101 3 63V21Z" fill={purple}/><Path d="M58 15 98 30v32c0 28-40 47-40 47S18 90 18 62V30Z" fill={lavender}/><Circle cx="58" cy="60" r="24" fill={lime}/><Path d="m44 60 10 10 18-21" fill="none" stroke={ink} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round"/></G><Spark x={264} y={58}/><Spark x={45} y={180}/><Circle cx="88" cy="208" r="9" fill={lime}/>
 </G>}
 </Svg>;
}
