'use client';
import Link,{useLinkStatus} from 'next/link';
import type {ComponentProps} from 'react';
function Pending(){const {pending}=useLinkStatus();return pending?<span className="ui-link-pending" role="status" aria-label="جارٍ فتح الصفحة"><span className="ui-spinner" aria-hidden="true"/></span>:null;}
export default function PendingLink({children,...props}:ComponentProps<typeof Link>){return <Link {...props}>{children}<Pending/></Link>}
