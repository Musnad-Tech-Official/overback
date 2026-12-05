export const theme = {
 brand: { primary: '#673DE6', accent: '#D6F75B', ink: '#201B32', onPrimary:'#FFFFFF' },
 light: { background: '#F8FAF7', surface: '#FFFFFF', text: '#201B32', muted: '#625B70', border: '#E5E1EA', link:'#673DE6', success:'#216039', successSurface:'#E6F3E9', danger:'#A52A32', dangerSurface:'#FCE8EA', warning:'#805300', warningSurface:'#FFF1CC', info:'#174A8B', infoSurface:'#E3EEFF' },
 dark: { background: '#151220', surface: '#211C30', text: '#F8F6FC', muted: '#BDB5CD', border: '#40384F', link:'#B6A4FF', success:'#A6E4BC', successSurface:'#173A29', danger:'#FFB4BB', dangerSurface:'#48232C', warning:'#FFDB83', warningSurface:'#493718', info:'#B8D5FF', infoSurface:'#203652' },
 radius: { small: 8, medium: 12, large: 20 },
 spacing: { xs:4, sm:8, md:12, lg:16, xl:24, xxl:32 },
 typography: { family:'Tajawal', regular:400, medium:500, bold:700, body:16, caption:14, heading:28 },
 control: { minHeight:48, maxFormWidth:520 },
} as const;
export type ThemeMode = 'light'|'dark';
export type ThemePreference = ThemeMode|'system';
export function resolveTheme(preference:ThemePreference,system:ThemeMode|null|undefined):ThemeMode {
 return preference==='system'?(system==='dark'?'dark':'light'):preference;
}

export const brandMark={bag:"M26 40 Q22 40 21 46 L14 91 Q12 104 26 104 H94 Q108 104 106 91 L99 46 Q98 40 94 40 Z",handle:"M42 40 V34 A18 18 0 0 1 78 34 V40",check:"M39 70 L54 85 L83 56"} as const;

/** Grid dimensions use measured container width, not the window or device width. */
export function productGridLayout(availableWidth:number){
 const width=Number.isFinite(availableWidth)?Math.max(0,Math.min(1160,Math.floor(availableWidth))):0;
 const gap=12;
 const columns=width>=968?4:width>=618?3:width>=332?2:1;
 return {columns,gap,itemWidth:Math.floor((width-gap*(columns-1))/columns)};
}
