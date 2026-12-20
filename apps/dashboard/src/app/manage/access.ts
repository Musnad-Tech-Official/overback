import {redirect} from 'next/navigation'
import {serverAuth,hasAuthConfig} from '@/lib/server-auth'
import {resolveStaffAccess} from '@/lib/staff-access'
import {canManageCatalog} from '@/lib/catalog-admin'

export async function manager(){
  if(!hasAuthConfig()) redirect('/')
  const db=await serverAuth()
  const access=await resolveStaffAccess(db)
  if(access.kind!=='allowed'||!canManageCatalog(access.role)) redirect('/')
  return db
}
