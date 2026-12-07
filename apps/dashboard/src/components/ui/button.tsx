import * as React from 'react';
import {PendingNativeButton} from './pending-native-button';
import {Slot} from '@radix-ui/react-slot';
import {cva,type VariantProps} from 'class-variance-authority';
import {cn} from '../../lib/utils';
export const buttonVariants=cva('inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand)] disabled:pointer-events-none disabled:opacity-50',{
 variants:{variant:{default:'bg-[var(--primary)] text-[var(--on-primary)] hover:opacity-90',accent:'bg-[var(--accent)] text-[#201B32] hover:opacity-90',danger:'bg-[var(--danger-surface)] text-[var(--danger)] hover:opacity-90',outline:'border border-[var(--border)] bg-[var(--surface)] text-[var(--ink)] hover:bg-[var(--bg)]',ghost:'text-[var(--ink)] hover:bg-[var(--bg)]'}},defaultVariants:{variant:'default'}
});
export function Button({className,variant,asChild=false,pendingLabel,...props}:React.ComponentProps<'button'>&VariantProps<typeof buttonVariants>&{asChild?:boolean;pendingLabel?:string}){
 const style=cn(buttonVariants({variant}),className);
 if(asChild)return <Slot data-slot="button" className={style} {...props}/>;
 return <PendingNativeButton data-slot="button" className={style} pendingLabel={pendingLabel} {...props}/>;
}
