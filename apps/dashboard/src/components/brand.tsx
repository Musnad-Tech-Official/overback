import Image from 'next/image';
export function Brand({compact=false}:{compact?:boolean}){
 return <span className="inline-flex items-center gap-2" dir="rtl"><span className="brand-graphic"><Image className="brand-mark-light" src="/overback-mark.svg" width={36} height={36} alt="" priority/><Image className="brand-mark-dark" src="/overback-mark-inverse.svg" width={36} height={36} alt="" priority/></span><span className="grid leading-tight text-[var(--ink)]"><strong className="text-base">أوفر باك</strong><small className="text-xs text-[var(--muted)]">{compact?'لوحة الإدارة':'overback'}</small></span></span>;
}
