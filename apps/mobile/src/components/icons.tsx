import type {ReactNode} from 'react';
import Svg,{Path,Rect,Circle} from 'react-native-svg';
import {useTheme} from '../theme/theme-provider';
export type IconName='home'|'categories'|'heart'|'cart'|'account'|'search'|'bell'|'pin'|'package'|'chevron'|'close'|'eye'|'eye-off'|'check'|'alert'|'menu'|'truck'|'tag'|'settings'|'plus'|'support'|'filter'|'arrow-right';
export function Icon({name,size=24,color,filled=false}:{name:IconName;size?:number;color?:string;filled?:boolean}){
 const {colors}=useTheme();
 const p={stroke:color??colors.text,strokeWidth:1.8,strokeLinecap:'round' as const,strokeLinejoin:'round' as const,fill:'none' as const};
 const shapes:Record<IconName,ReactNode>={
 home:<Path {...p} d="M3 10.5 12 3l9 7.5V21h-6v-7H9v7H3Z"/>,
 categories:<><Rect {...p} x="3" y="3" width="7" height="7" rx="1.5"/><Rect {...p} x="14" y="3" width="7" height="7" rx="1.5"/><Rect {...p} x="3" y="14" width="7" height="7" rx="1.5"/><Rect {...p} x="14" y="14" width="7" height="7" rx="1.5"/></>,
 heart:<Path {...p} fill={filled?color??colors.text:'none'} d="M20.8 9c0 4-8.8 10-8.8 10S3.2 13 3.2 9a4.8 4.8 0 0 1 8.8-2.5A4.8 4.8 0 0 1 20.8 9Z"/>,
 cart:<><Path {...p} d="M2 3h3l3 12h11l3-9H6"/><Circle {...p} cx="9" cy="20" r="1.5"/><Circle {...p} cx="18" cy="20" r="1.5"/></>,
 account:<><Circle {...p} cx="12" cy="7" r="4"/><Path {...p} d="M4 21v-2a8 8 0 0 1 16 0v2"/></>,
 search:<><Circle {...p} cx="10.5" cy="10.5" r="6.5"/><Path {...p} d="m16 16 5 5"/></>,
 bell:<Path {...p} d="M18 8a6 6 0 0 0-12 0c0 6-3 7-3 9h18c0-2-3-3-3-9ZM10 21h4"/>,
 pin:<><Path {...p} d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z"/><Circle {...p} cx="12" cy="10" r="2.5"/></>,
 package:<Path {...p} d="m12 3 9 5v9l-9 5-9-5V8Zm-9 5 9 5 9-5m-9 5v9M7.5 5.5l9 5"/>,
 chevron:<Path {...p} d="m15 6-6 6 6 6"/>,close:<Path {...p} d="m6 6 12 12M6 18 18 6"/>,
 eye:<><Path {...p} d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7Z"/><Circle {...p} cx="12" cy="12" r="3"/></>,
 'eye-off':<Path {...p} d="m3 3 18 18M10 5a10 10 0 0 1 12 7s-1.2 2-3.2 3.8M14 19a10 10 0 0 1-12-7s1.2-2 3.2-3.8"/>,
 check:<Path {...p} d="m5 12 4 4L19 6"/>,alert:<><Path {...p} d="M12 3 2 21h20L12 3Zm0 6v5m0 3v.5"/></>,
 menu:<Path {...p} d="M4 6h16M4 12h16M4 18h16"/>,
 truck:<><Path {...p} d="M2 5h13v13H2Zm13 5h4l3 4v4h-7"/><Circle {...p} cx="6" cy="19" r="2"/><Circle {...p} cx="18" cy="19" r="2"/></>,
 tag:<><Path {...p} d="M3 3h8l10 10-8 8L3 11Z"/><Circle {...p} cx="7.5" cy="7.5" r="1.5"/></>,
 support:<Path {...p} d="M3 12a9 9 0 0 1 18 0v5a3 3 0 0 1-3 3h-2M3 12v4a2 2 0 0 0 2 2h2v-7H5a2 2 0 0 0-2 2m18-1v4a2 2 0 0 1-2 2h-2v-7h2a2 2 0 0 1 2 2"/>,
 filter:<Path {...p} d="M4 6h16M7 12h10M10 18h4"/>,
 'arrow-right':<Path {...p} d="M4 12h16m-6-6 6 6-6 6"/>,
 plus:<Path {...p} d="M12 5v14M5 12h14"/>,
 settings:<><Path {...p} d="m10 3-1 3-3 1-3 3v4l3 3 3 1 1 3h4l1-3 3-1 3-3v-4l-3-3-3-1-1-3Z"/><Circle {...p} cx="12" cy="12" r="3"/></>
 };
 return <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{shapes[name]}</Svg>;
}
