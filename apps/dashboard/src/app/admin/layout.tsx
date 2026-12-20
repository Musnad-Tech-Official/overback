import { requireManager } from '@/console/access'
import { Frame } from '@/console/shell/frame'
import { staffRoleLabels } from '@/lib/staff-access'

export const dynamic = 'force-dynamic'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const { role } = await requireManager()
  return <Frame roleLabel={staffRoleLabels[role]}>{children}</Frame>
}
