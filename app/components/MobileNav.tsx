'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Mail, BarChart2, Radio, Settings, MoreHorizontal, MessageSquare, CalendarCheck, TrendingDown, FileText, Store } from 'lucide-react'

function MascotToggle() {
  return (
    <button
      onClick={() => {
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

const MAIN_NAV = [
  { href: '/',          label: '受信箱', Icon: Mail     },
  { href: '/score',     label: 'スコア', Icon: BarChart2 },
  { href: '/broadcast', label: '配信',   Icon: Radio    },
  { href: '/settings',  label: '設定',   Icon: Settings },
]

const MORE_NAV = [
  { href: '/market', label: 'Lokuちゃん', Icon: Store },
  { href: '/pairs',  label: 'Q&A',      Icon: MessageSquare },
  { href: '/today',  label: 'ToDo',     Icon: CalendarCheck },
  { href: '/churn',  label: 'チャーン', Icon: TrendingDown  },
  { href: '/report', label: '週次レポート', Icon: FileText  },
]

export function MobileNav() {
  const pathname = usePathname()
  const [moreOpen, setMoreOpen] = useState(false)

  const isMoreActive = MORE_NAV.some(n => pathname.startsWith(n.href))

  return (
    <>
      {/* モバイルトップヘッダー（h-14 = 56px） */}
      <header className="lg:hidden fixed top-0 left-0 right-0 z-30 bg-card border-b border-border px-4 h-14 flex items-center gap-2.5">
        <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
          style={{ background: 'linear-gradient(135deg, #06C755 0%, #04A844 100%)' }}>
          <span className="text-white font-black text-base leading-none">L</span>
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-bold text-foreground text-[14px] leading-tight">Loku AIアシスタント</p>
          <p className="text-[10px] text-muted-foreground leading-tight">💻 PCでの閲覧を推奨します</p>
        </div>
        <MascotToggle />
      </header>

      {/* 右スライドパネル（backdrop） */}
      <div
        className={`lg:hidden fixed inset-0 z-40 transition-opacity duration-200 ${moreOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
        style={{ background: 'rgba(0,0,0,0.25)' }}
        onClick={() => setMoreOpen(false)}
      />

      {/* 右スライドパネル（本体） */}
      <div className={`lg:hidden fixed top-14 right-0 bottom-14 w-48 z-40 bg-card border-l border-border shadow-2xl flex flex-col p-3 gap-1 transition-transform duration-200 ease-out ${moreOpen ? 'translate-x-0' : 'translate-x-full'}`}>
        <p className="text-[10px] font-semibold text-muted-foreground px-3 pt-1 pb-2 tracking-wide uppercase">メニュー</p>
        {MORE_NAV.map(({ href, label, Icon }) => {
          const active = pathname.startsWith(href)
          return (
            <Link key={href} href={href}
              onClick={() => setMoreOpen(false)}
              className="flex items-center gap-3 px-3 py-2.5 rounded-xl transition-colors"
              style={active ? { background: '#f0fdf4', color: G } : { color: '#4B5563' }}>
              <Icon size={18} strokeWidth={active ? 2.5 : 1.8} color={active ? G : '#9CA3AF'} />
              <span className="text-sm font-medium">{label}</span>
            </Link>
          )
        })}
      </div>

      {/* ボトムナビゲーション */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-card border-t border-border flex">
        {MAIN_NAV.map(({ href, label, Icon }) => {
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
        <button
          onClick={() => setMoreOpen(v => !v)}
          className="flex-1 flex flex-col items-center justify-center py-2 gap-0.5 transition-colors">
          <MoreHorizontal size={20} strokeWidth={moreOpen || isMoreActive ? 2.5 : 1.8}
            color={moreOpen || isMoreActive ? G : '#9CA3AF'} />
          <span className="text-[10px] font-medium"
            style={{ color: moreOpen || isMoreActive ? G : '#9CA3AF' }}>
            その他
          </span>
        </button>
      </nav>
    </>
  )
}
