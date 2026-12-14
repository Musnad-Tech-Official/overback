'use client';

import {Spinner} from './spinner';
import Link,{useLinkStatus} from 'next/link';
import type {ComponentProps} from 'react';
function Pending(){const {pending}=useLinkStatus();return pending?<span className="ui-link-pending" role="status" aria-label="جارٍ فتح الصفحة"><Spinner aria-hidden="true" className="motion-reduce:animate-none"/></span>:null;}
export default function PendingLink({children,prefetch=false,...props}:ComponentProps<typeof Link>){return <Link prefetch={prefetch} {...props}>{children}<Pending/></Link>}
