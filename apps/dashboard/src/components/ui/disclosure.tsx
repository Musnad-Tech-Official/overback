'use client';
import type {ComponentProps} from 'react';
import {ChevronDown} from 'lucide-react';
import {cn} from '../../lib/utils';
import {Button} from './button';
import {Collapsible,CollapsibleTrigger,CollapsibleContent} from './collapsible';

// Keep form children mounted when collapsed, preserving draft input and native submission.
export function Disclosure(props:ComponentProps<typeof Collapsible>){return <Collapsible {...props}/>;}
export function DisclosureTrigger({children,className,...props}:ComponentProps<'button'>){return <CollapsibleTrigger asChild><Button {...props} type="button" data-slot="disclosure-trigger" variant="ghost" className={cn('group/disclosure-trigger flex w-full justify-between gap-2 whitespace-normal text-start',className)}>{children}<ChevronDown aria-hidden="true" className="shrink-0 transition-transform group-data-[state=open]/disclosure-trigger:rotate-180 motion-reduce:transition-none"/></Button></CollapsibleTrigger>;}
export function DisclosureContent({className,...props}:ComponentProps<typeof CollapsibleContent>){return <CollapsibleContent {...props} forceMount className={cn('data-[state=closed]:hidden',className)}/>;}
