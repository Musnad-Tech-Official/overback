import Image from 'next/image';
export function Brand({compact=false}:{compact?:boolean}){
 return <span className="inline-flex items-center gap-2" dir="rtl"><Image src="/overback-mark.svg" width={48} height={48} alt="" priority/><span className="grid leading-tight text-[var(--ink)]"><strong className="text-xl">أوفر باك</strong><span className="text-sm font-bold" dir="ltr">overback</span>{!compact&&<small className="text-[var(--muted)]">لوحة الإدارة</small>}</span></span>;
}
