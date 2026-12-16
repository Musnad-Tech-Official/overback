import type {ComponentProps} from 'react';
import {AdminShell as ClientShell} from './admin-shell-client';
import {readNavigationFeatures} from '../lib/admin-navigation-features';
export function AdminShell(props:Omit<ComponentProps<typeof ClientShell>,'features'>){
 const features=readNavigationFeatures();
 return <ClientShell {...props} features={features}/>;
}
