import { requireManager } from '@/console/access'
import { Frame } from '@/console/shell/frame'
import { readNavigationFeatures } from '@/lib/admin-navigation-features'
import { staffRoleLabels } from '@/lib/staff-access'

export const dynamic = 'force-dynamic'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { role } = await requireManager()
  const features = readNavigationFeatures()
  return <Frame role={role} roleLabel={staffRoleLabels[role]} features={features}>{children}</Frame>
}
