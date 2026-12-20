import { cache } from 'react'
import { redirect } from 'next/navigation'
import { hasAuthConfig, serverAuth } from '@/lib/server-auth'
import { resolveStaffAccess } from '@/lib/staff-access'

// React cache is scoped to the server render. Each page guards its own reads
// because App Router layouts persist across navigations and run in parallel.
export const requireManager = cache(async () => {
  if (!hasAuthConfig()) redirect('/')
  const db = await serverAuth()
  const access = await resolveStaffAccess(db)
  if (access.kind !== 'allowed' || (access.role !== 'owner' && access.role !== 'admin')) redirect('/')
  return { db, role: access.role }
})
