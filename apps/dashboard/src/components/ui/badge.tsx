import type {ComponentProps} from 'react';
import {cn} from '../../lib/utils';
export function Badge({className,tone='neutral',...props}:ComponentProps<'span'>&{tone?:'neutral'|'success'|'danger'|'warning'|'info'}){
 const colors={neutral:'bg-[var(--bg)] text-[var(--muted)]',success:'bg-[var(--success-surface)] text-[var(--success)]',danger:'bg-[var(--danger-surface)] text-[var(--danger)]',warning:'bg-[var(--warning-surface)] text-[var(--warning)]',info:'bg-[var(--info-surface)] text-[var(--info)]'};
 return <span className={cn('inline-flex items-center rounded-full px-3 py-1 text-xs font-bold',colors[tone],className)} {...props}/>;
}
