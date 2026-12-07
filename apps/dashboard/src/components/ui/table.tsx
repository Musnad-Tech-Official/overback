// Adapted from shadcn/ui table registry (MIT); semantic table with RTL and overflow.
import type {ComponentProps} from 'react';
import {cn} from '../../lib/utils';
export function Table({className,label,...props}:ComponentProps<'table'>&{label:string}){
 return <div data-slot="table-container" role="region" aria-label={label} tabIndex={0} className="relative w-full overflow-x-auto rounded-xl border border-[var(--border)] focus-visible:outline-2 focus-visible:outline-[var(--brand)]"><table data-slot="table" className={cn('w-full caption-bottom text-sm text-start [&_th]:h-12 [&_th]:bg-[var(--bg)] [&_th]:font-bold [&_th]:text-start [&_th]:text-[var(--muted)] [&_th]:whitespace-nowrap [&_th]:px-4 [&_td]:px-4 [&_td]:py-3 [&_td]:align-middle [&_tbody_tr]:border-t [&_tbody_tr]:border-[var(--border)] [&_tbody_tr:hover]:bg-[var(--bg)]',className)} {...props}/></div>;
}
