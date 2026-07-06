'use client'

import React from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import {
  Mail, BarChart2, MessageSquare,
  CalendarCheck, Radio, AlertTriangle, FileText, Settings, Store,
} from 'lucide-react'

const G = '#06C755'

const NAV_MAIN = [
  { href: '/', label: '受信トレイ', Icon: Mail },
  { href: '/score', label: '熱量スコア', Icon: BarChart2 },
  { href: '/pairs', label: 'Q&Aペア', Icon: MessageSquare },
]

const NAV_AI = [
  { href: '/today', label: '今日のToDo', Icon: CalendarCheck },
  { href: '/broadcast', label: 'AIパーソナル配信', Icon: Radio },
  { href: '/churn', label: 'チャーン検知', Icon: AlertTriangle },
  { href: '/report', label: '週次レポート', Icon: FileText },
]

const NAV_MARKET = [
  { href: '/market', label: 'Lokuちゃんマーケット', Icon: Store },
]

function NavItem({ href, label, Icon }: { href: string; label: string; Icon: React.ElementType }) {
  const pathname = usePathname()
  const active = href === '/' ? pathname === '/' : pathname.startsWith(href)
  return (
    <Link href={href}
      className={`flex items-center gap-3 px-3 py-2.5 rounded-xl text-[13px] font-medium transition-all ${
        active
          ? 'text-[#047A35]'
          : 'text-muted-foreground hover:bg-background hover:text-foreground'
      }`}
      style={active ? { background: '#EBF9F2' } : undefined}
    >
      <Icon size={16} color={active ? G : undefined} strokeWidth={active ? 2.5 : 2} />
      {label}
    </Link>
  )
}

export function Sidebar() {
  return (
    <aside className="fixed left-0 top-0 bottom-0 w-56 bg-card border-r border-border hidden lg:flex flex-col z-30">
      {/* ロゴ */}
      <div className="px-5 pt-6 pb-5 border-b border-border">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
            style={{ background: 'linear-gradient(135deg, #06C755 0%, #04A844 100%)' }}>
            <span className="text-white font-black text-xl leading-none">L</span>
          </div>
          <div>
            <p className="font-bold text-card-foreground text-[15px] leading-snug">Loku</p>
            <p className="text-[10px] text-muted-foreground leading-none">AIアシスタント</p>
          </div>
        </div>
      </div>

      {/* ナビゲーション */}
      <nav className="flex-1 p-3 space-y-0.5 mt-1 overflow-y-auto">
        <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider px-3 mb-2">メニュー</p>
        {NAV_MAIN.map(n => <NavItem key={n.href} {...n} />)}

        <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider px-3 mt-4 mb-2">AI機能</p>
        {NAV_AI.map(n => <NavItem key={n.href} {...n} />)}

        <p className="text-[10px] font-semibold text-muted-foreground uppercase tracking-wider px-3 mt-4 mb-2">マーケット</p>
        {NAV_MARKET.map(n => <NavItem key={n.href} {...n} />)}
      </nav>

      {/* フッター */}
      <div className="p-4 border-t border-border space-y-2">
        <MascotButton />
        <NavItem href="/settings" label="設定" Icon={Settings} />
        <div className="flex items-center gap-2 px-1">
          <div className="w-2 h-2 rounded-full bg-line-green" />
          <p className="text-[11px] text-muted-foreground">オンライン</p>
        </div>
      </div>
    </aside>
  )
}

function MascotButton() {
  return (
    <button
      onClick={() => {
        const bridge = (window as any).electronBridge
        if (bridge) bridge.toggleMascot()
        else (window as any).__mascotToggle?.()
      }}
      className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-[12px] font-medium text-muted-foreground hover:bg-background hover:text-foreground transition-all border border-border"
    >
      <span className="text-base leading-none">🤖</span>
      マスコットを表示
    </button>
  )
}
