// Adapted from shadcn/ui new-york card registry (MIT), preserving Overback tokens.
import type {ComponentProps} from 'react';
import {cn} from '../../lib/utils';
export function Card({className,...props}:ComponentProps<'div'>){return <div data-slot="card" className={cn('flex min-w-0 flex-col gap-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-4 shadow-sm sm:p-5',className)} {...props}/>;}
export function CardHeader({className,...props}:ComponentProps<'div'>){return <div data-slot="card-header" className={cn('grid gap-1',className)} {...props}/>;}
export function CardTitle({className,...props}:ComponentProps<'h2'>){return <h2 data-slot="card-title" className={cn('text-lg font-bold leading-tight',className)} {...props}/>;}
export function CardDescription({className,...props}:ComponentProps<'p'>){return <p data-slot="card-description" className={cn('text-sm text-[var(--muted)]',className)} {...props}/>;}
export function CardContent({className,...props}:ComponentProps<'div'>){return <div data-slot="card-content" className={cn('min-w-0',className)} {...props}/>;}
