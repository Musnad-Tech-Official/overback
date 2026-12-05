import type {ComponentProps} from 'react';
import {cn} from '../../lib/utils';
export function Input({className,...props}:ComponentProps<'input'>){
 return <input data-slot="input" className={cn('block min-h-12 w-full min-w-0 rounded-xl border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--ink)] placeholder:text-[var(--muted)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand)] disabled:opacity-50',className)} {...props}/>;
}
