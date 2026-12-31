'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useTheme } from 'next-themes'
import { ChevronDown, Ellipsis, LogOut, Moon, PanelRight, Sun, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { SidebarProvider, Sidebar, SidebarContent, SidebarHeader, SidebarFooter, useSidebar } from '@/components/ui/sidebar'
import { Collapsible, CollapsibleTrigger, CollapsibleContent } from '@/components/ui/collapsible'
import { InstallDashboard } from '@/components/dashboard-pwa'
import { logout } from '@/app/actions'
import type { NavigationFeatures } from '@/lib/admin-navigation'
import type { StaffRole } from '@/lib/staff-access'
import { Brand } from './brand'
import { currentRoute, groups, operationalSections, routes, type ConsoleRoute } from './routes'
import s from './frame.module.css'

type Props = { children: React.ReactNode; role: StaffRole; roleLabel: string; features?: NavigationFeatures }
export function Frame(props: Props) {
  return <SidebarProvider data-console="" className={s.frame}><Workspace {...props} /></SidebarProvider>
}

function Workspace({ children, role, roleLabel, features }: Props) {
  const path = usePathname()
  const active = currentRoute(path)
  const extraSections = operationalSections(role, features)
  const { toggleSidebar, setOpenMobile, openMobile, isMobile, open } = useSidebar()
  const { resolvedTheme, setTheme } = useTheme()
  function destination(route: ConsoleRoute) {
    return <Link key={route.href} href={route.href} prefetch={false} className={s.link}
      aria-current={route === active ? 'page' : undefined} onClick={() => setOpenMobile(false)}>
      <route.icon aria-hidden size={18} />{route.label}
    </Link>
  }
  return <>
    <a className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:bg-card" href="#work">تجاوز القائمة</a>
    <Sidebar side="right">
      <SidebarHeader className="flex-row items-center justify-between border-b px-5 py-4">
        <Brand />
        {isMobile && <Button aria-label="إغلاق القائمة" size="icon" variant="ghost" onClick={toggleSidebar}><X /></Button>}
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="أقسام المتجر" className={s.menu}>
          {groups.map(group => {
            const links = routes.filter(r => r.group === group).map(destination)
            return group ? <Collapsible key={group} defaultOpen>
              <CollapsibleTrigger className={s.group} asChild>
                <Button variant="ghost" size="sm">{group}<ChevronDown /></Button>
              </CollapsibleTrigger>
              <CollapsibleContent>{links}</CollapsibleContent>
            </Collapsible> : links
          })}
          {extraSections.map(section => (
            <Collapsible key={section.label} defaultOpen={false}>
              <CollapsibleTrigger className={s.group} asChild>
                <Button variant="ghost" size="sm">{section.label}<ChevronDown /></Button>
              </CollapsibleTrigger>
              <CollapsibleContent>{section.items.map(destination)}</CollapsibleContent>
            </Collapsible>
          ))}
        </nav>
      </SidebarContent>
      <SidebarFooter className="border-t p-4">
        <InstallDashboard />
        <div className="flex items-center justify-between text-sm">
          <span>{roleLabel}</span>
          <form action={logout}><Button size="sm" variant="ghost" type="submit" aria-label="تسجيل الخروج"><LogOut />خروج</Button></form>
        </div>
      </SidebarFooter>
    </Sidebar>
    <div className="min-w-0 flex-1">
      <header className={s.header}>
        <Button variant="ghost" size="icon" aria-label="تبديل القائمة" aria-expanded={isMobile ? openMobile : open} onClick={toggleSidebar}><PanelRight /></Button>
        <h1>{active?.title ?? 'أوفر باك'}</h1>
        <Button className="ms-auto" variant="ghost" size="icon" aria-label="تبديل المظهر" onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}>
          <Moon className="dark:hidden" /><Sun className="hidden dark:block" />
        </Button>
      </header>
      <main id="work" tabIndex={-1} className={s.main}>{children}</main>
    </div>
    <nav aria-label="التنقل السريع" className={s.tabs}>
      {routes.slice(0, 4).map(destination)}
      <Button variant="ghost" className={s.link} onClick={() => setOpenMobile(true)} aria-expanded={openMobile}><Ellipsis />المزيد</Button>
    </nav>
  </>
}
