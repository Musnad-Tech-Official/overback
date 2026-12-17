import type { ComponentProps } from 'react';
import { AdminShell as ClientShell } from './admin-shell-client';
import { readNavigationFeatures } from '../lib/admin-navigation-features';
import { staffRoleLabels } from '../lib/staff-access';

// The verified staff role and feature configuration are the sole inputs to navigation visibility.
type Props = Omit<ComponentProps<typeof ClientShell>, 'features' | 'roleLabel'>;
export function AdminShell(props: Props) {
  const features = readNavigationFeatures();
  return <ClientShell {...props} roleLabel={staffRoleLabels[props.role]} features={features} />;
}
