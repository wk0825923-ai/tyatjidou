'use client'

import { useEffect, useRef } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { createSupabaseBrowser } from '@/lib/supabase'
import { Sidebar } from './Sidebar'
import { MobileNav } from './MobileNav'
import { MascotWidget } from './MascotWidget'
import { WebhookNotifier } from './WebhookNotifier'

const SKIP_ROUTES = ['/login', '/signup', '/onboarding']

function OnboardingGuard() {
  const pathname = usePathname()
  const router = useRouter()
  const checked = useRef(false)

  useEffect(() => {
    if (SKIP_ROUTES.some(r => pathname.startsWith(r))) return
    if (checked.current) return
    const supabase = createSupabaseBrowser()
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return
      const { data } = await supabase
        .from('user_settings')
        .select('onboarding_complete')
        .eq('user_id', user.id)
        .maybeSingle()
      checked.current = true
      if (!data?.onboarding_complete) router.push('/onboarding')
    })
  }, [pathname, router])

  return null
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const isSkip = SKIP_ROUTES.some(r => pathname.startsWith(r))

  if (isSkip) return <>{children}</>

  return (
    <>
      <OnboardingGuard />
      <Sidebar />
      <MobileNav />
      <MascotWidget />
      <WebhookNotifier />
      <div className="lg:contents pt-14 pb-16 lg:pt-0 lg:pb-0">
        {children}
      </div>
    </>
  )
}
