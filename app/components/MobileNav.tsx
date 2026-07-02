'use client'

import React from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Mail, BarChart2, MessageSquare, CalendarCheck, Radio, Settings } from 'lucide-react'

function MascotToggle() {
  return (
    <button
      onClick={() => {
        // Electron の場合はネイティブマスコット、ブラウザの場合はウェブマスコット
        const bridge = (window as any).electronBridge
        if (bridge) {
          bridge.toggleMascot()
        } else {
          (window as any).__mascotToggle?.()
        }
      }}
      className="text-xl leading-none p-1 rounded-lg hover:bg-background transition-all"
      title="マスコットを表示/非表示"
    >
      🤖
    </button>
  )
}

const G = '#06C755'

const NAV = [
  { href: '/',          label: '受信箱',   Icon: Mail          },
  { href: '/score',     label: 'スコア',   Icon: BarChart2     },
  { href: '/pairs',     label: 'Q&A',      Icon: MessageSquare },
  { href: '/today',     label: 'ToDo',     Icon: CalendarCheck },
  { href: '/broadcast', label: '配信',     Icon: Radio         },
  { href: '/settings',  label: '設定',     Icon: Settings      },
]

export function MobileNav() {
  const pathname = usePathname()
  return (
    <>
      {/* モバイルトップヘッダー */}
      <header className="lg:hidden fixed top-0 left-0 right-0 z-30 bg-card border-b border-border px-4 h-12 flex items-center gap-2.5">
        <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
          style={{ background: 'linear-gradient(135deg, #06C755 0%, #04A844 100%)' }}>
          <span className="text-white font-black text-base leading-none">L</span>
        </div>
        <span className="font-bold text-foreground text-[15px] flex-1">Loku AIアシスタント</span>
        <MascotToggle />
      </header>

      {/* ボトムナビゲーション */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-card border-t border-border flex">
        {NAV.map(({ href, label, Icon }) => {
          const active = href === '/' ? pathname === '/' : pathname.startsWith(href)
          return (
            <Link key={href} href={href}
              className="flex-1 flex flex-col items-center justify-center py-2 gap-0.5 transition-colors"
              style={active ? { color: G } : undefined}>
              <Icon size={20} strokeWidth={active ? 2.5 : 1.8}
                color={active ? G : '#9CA3AF'} />
              <span className="text-[10px] font-medium"
                style={{ color: active ? G : '#9CA3AF' }}>
                {label}
              </span>
            </Link>
          )
        })}
      </nav>
    </>
  )
}
