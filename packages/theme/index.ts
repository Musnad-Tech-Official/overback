export const theme = {
 brand: { primary: '#673DE6', accent: '#D6F75B', ink: '#201B32', onPrimary:'#FFFFFF' },
 light: { background: '#F8FAF7', surface: '#FFFFFF', text: '#201B32', muted: '#625B70', fieldBorder:'#867F95', border: '#E5E1EA', link:'#673DE6', success:'#216039', successSurface:'#E6F3E9', danger:'#A52A32', dangerSurface:'#FCE8EA', warning:'#805300', warningSurface:'#FFF1CC', info:'#174A8B', infoSurface:'#E3EEFF' },
 dark: { background: '#151220', surface: '#211C30', text: '#F8F6FC', muted: '#BDB5CD', fieldBorder:'#90869F', border: '#40384F', link:'#B6A4FF', success:'#A6E4BC', successSurface:'#173A29', danger:'#FFB4BB', dangerSurface:'#48232C', warning:'#FFDB83', warningSurface:'#493718', info:'#B8D5FF', infoSurface:'#203652' },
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

export const brandMark={outline:"M64.2 9.3 C46 7.6 29.1 15 20.5 24.4 C10.5 35.8 5.6 49.7 6 63 C5.8 82 15 96 32 106 C51 116.6 74 110 88 98.5 C95 92 99.2 82.4 101.5 73.9 C91 79.7 81 82.1 71.9 82.8 C65 90.6 58 94.4 46.3 91 C35.8 87.9 30 77.6 30.9 62.6 C31.6 44.2 42.8 28.6 55 28.5 C69 27.3 78.9 37.6 76.4 62.2 C88.9 60.9 100 55.3 102.5 49.4 C102.7 45.6 101.4 39.4 100.2 36.2 C107 41.4 109 46.5 104.3 53.7 C96.5 63.7 78.3 67.1 63.8 66.5 L63.3 65.5 L64.3 57.2 C64.5 56.1 63.8 56 63 56.6 L42.1 70.6 Q41 71.4 42 72.4 L59.2 87.4 Q60.4 88.5 60.8 86.8 L61.4 80.3 Q61.5 79.3 62.8 79.3 C82.8 80.3 104 73 111 61.2 C119 47.8 109.4 39.7 99.8 35.6 C92 17 78.5 10.6 64.2 9.3 Z",parcel:"M99.9 64.8 L100.2 69.3 L95.4 71.9 L95.2 67.1 Z M89.7 64.8 L91.5 65.6 L91.5 67.1 L92.8 67.6 L92.9 66.2 L94.8 67.2 L94.6 71.8 L89.5 69.5 Z M99.8 64.2 L95.2 66.5 L93.2 65.8 L97.6 63.5 Z M96.5 62.8 L92.1 65.1 L90.1 64.4 L94.8 62.1 Z"} as const;
export const brandGradient=["#8A20ED","#7520DE","#5912AD","#7613DD"] as const;

/** Grid dimensions use measured container width, not the window or device width. */
export function productGridLayout(availableWidth:number){
 const width=Number.isFinite(availableWidth)?Math.max(0,Math.min(1160,Math.floor(availableWidth))):0;
 const gap=12;
 const columns=width>=968?4:width>=618?3:width>=280?2:1;
 return {columns,gap,itemWidth:Math.floor((width-gap*(columns-1))/columns)};
}
