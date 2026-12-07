import type {ComponentProps} from 'react';
import {cn} from '../../lib/utils';
export function Select({className,children,...props}:ComponentProps<'select'>){
 return <select data-slot="select" className={cn('block min-h-11 w-full rounded-lg border border-[var(--border)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--ink)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand)] disabled:opacity-50',className)} {...props}>{children}</select>;
}
