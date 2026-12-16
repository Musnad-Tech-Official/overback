import type {ComponentProps} from 'react';
import {AdminShell as ClientShell} from './admin-shell-client';
import {readNavigationFeatures} from '../lib/admin-navigation-features';
import {staffRoleLabels} from '../lib/staff-access';

// Legacy per-page visibility hints are accepted temporarily for a narrow migration.
// Navigation now derives exclusively from the verified role, not these hints.
type Props=Omit<ComponentProps<typeof ClientShell>,'features'|'roleLabel'>&{
 owner?:boolean;catalog?:boolean;inventory?:boolean;orders?:boolean;payments?:boolean;courier?:boolean;
};
export function AdminShell({owner:_owner,catalog:_catalog,inventory:_inventory,orders:_orders,payments:_payments,courier:_courier,...props}:Props){
 const features=readNavigationFeatures();
 return <ClientShell {...props} roleLabel={staffRoleLabels[props.role]} features={features}/>;
}
