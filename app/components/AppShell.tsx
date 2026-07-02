'use client'

import { usePathname } from 'next/navigation'
import { Sidebar } from './Sidebar'
import { MobileNav } from './MobileNav'
import { MascotWidget } from './MascotWidget'
import { WebhookNotifier } from './WebhookNotifier'

const AUTH_ROUTES = ['/login', '/signup']

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const isAuth = AUTH_ROUTES.some(r => pathname.startsWith(r))

  if (isAuth) return <>{children}</>

  return (
    <>
      <Sidebar />
      <MobileNav />
      <MascotWidget />
      <WebhookNotifier />
      <div className="lg:contents pt-12 pb-16 lg:pt-0 lg:pb-0">
        {children}
      </div>
    </>
  )
}
