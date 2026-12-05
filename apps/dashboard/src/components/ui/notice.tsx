import type {ReactNode} from 'react';
export function Notice({children,error=false}:{children:ReactNode;error?:boolean}){
 return <div role={error?'alert':'status'} className="rounded-xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-sm leading-relaxed" style={{color:error?'var(--danger)':'var(--ink)'}}>{children}</div>;
}
