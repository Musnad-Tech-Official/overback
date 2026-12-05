import type {ReactNode} from 'react';
export function EmptyState({title,description,action}:{title:string;description:string;action?:ReactNode}){
 return <div className="flex min-h-48 flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-[var(--border)] p-6 text-center"><span aria-hidden="true" className="grid h-12 w-12 place-items-center rounded-full bg-[var(--bg)] text-[var(--brand)]">—</span><h2 className="text-lg font-bold">{title}</h2><p className="max-w-sm text-sm">{description}</p>{action}</div>;
}
