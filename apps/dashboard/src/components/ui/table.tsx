import type {ComponentProps} from 'react';
import {cn} from '../../lib/utils';
export function Table({className,label,...props}:ComponentProps<'table'>&{label:string}){
 return <div role="region" aria-label={label} tabIndex={0} className="overflow-x-auto rounded-xl border border-[var(--border)] focus-visible:outline-2 focus-visible:outline-[var(--brand)]"><table className={cn('w-full border-collapse text-start text-sm [&_th]:bg-[var(--bg)] [&_th]:font-bold [&_th]:text-[var(--muted)] [&_th]:whitespace-nowrap [&_th]:p-3 [&_td]:p-3 [&_td]:border-b [&_td]:border-[var(--border)] [&_tr:last-child_td]:border-0',className)} {...props}/></div>;
}
