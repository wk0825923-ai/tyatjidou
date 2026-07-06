'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import type { LokuFriend } from '@/lib/types'
import { Sidebar } from '../components/Sidebar'
import { Flame, Thermometer, Snowflake, Moon, TrendingUp } from 'lucide-react'

type HeatStatus = 'hot' | 'warm' | 'cold' | 'dormant'

interface ScoredFriend extends LokuFriend {
  score: number
  status: HeatStatus
  msgCount30d: number
  inboundCount: number
  outboundCount: number
  daysSinceContact: number | null
}

interface DailyCount { date: string; inbound: number; outbound: number }

const STATUS_CONFIG: Record<HeatStatus, { label: string; Icon: React.ElementType; color: string; ring: string; badge: string; bar: string }> = {
  hot:     { label: 'ホット',   Icon: Flame,       color: '#F97316', ring: '#F97316', badge: 'bg-orange-50 text-orange-600 border-orange-200', bar: '#F97316' },
  warm:    { label: 'ウォーム', Icon: Thermometer,  color: '#D97706', ring: '#EAB308', badge: 'bg-amber-50 text-amber-600 border-amber-200',   bar: '#EAB308' },
  cold:    { label: 'コールド', Icon: Snowflake,    color: '#2563EB', ring: '#3B82F6', badge: 'bg-blue-50 text-blue-600 border-blue-200',       bar: '#3B82F6' },
  dormant: { label: '休眠',    Icon: Moon,         color: '#6B7280', ring: '#9CA3AF', badge: 'bg-gray-50 text-gray-500 border-gray-200',       bar: '#9CA3AF' },
}

function calcScore(f: LokuFriend, msgCount30d: number, inboundCount: number): { score: number; status: HeatStatus; daysSinceContact: number | null } {
  let s = 0
  let daysSinceContact: number | null = null
  if (f.last_message_at) {
    daysSinceContact = (Date.now() - new Date(f.last_message_at).getTime()) / 86400000
    s += daysSinceContact <= 1 ? 40 : daysSinceContact <= 3 ? 35 : daysSinceContact <= 7 ? 25 : daysSinceContact <= 14 ? 18 : daysSinceContact <= 30 ? 10 : daysSinceContact <= 90 ? 4 : 0
  }
  s += msgCount30d >= 15 ? 30 : msgCount30d >= 8 ? 22 : msgCount30d >= 4 ? 14 : msgCount30d >= 2 ? 8 : msgCount30d >= 1 ? 4 : 0
  if (f.unread_count > 0) s += 20
  if (f.last_message_direction === 'inbound') s += 10
  else if (f.last_message_direction === 'outbound') s += 3
  s = Math.min(100, s)
  const status: HeatStatus = s >= 70 ? 'hot' : s >= 40 ? 'warm' : s >= 20 ? 'cold' : 'dormant'
  return { score: s, status, daysSinceContact }
}

// ── チャートコンポーネント ──────────────────────────────

function StatusBreakdown({ friends }: { friends: ScoredFriend[] }) {
  const counts = { hot: 0, warm: 0, cold: 0, dormant: 0 }
  friends.forEach(f => counts[f.status]++)
  const total = friends.length || 1

  return (
    <div className="space-y-0">
      {/* セグメントバー */}
      <div className="flex h-3 rounded-full overflow-hidden gap-px mb-5">
        {(['hot', 'warm', 'cold', 'dormant'] as HeatStatus[]).map(s => {
          const pct = (counts[s] / total) * 100
          if (pct === 0) return null
          return (
            <div key={s} className="h-full transition-all duration-700"
              style={{ width: `${pct}%`, backgroundColor: STATUS_CONFIG[s].ring }} />
          )
        })}
      </div>

      {/* 各ステータス行 */}
      <div className="space-y-2.5">
        {(['hot', 'warm', 'cold', 'dormant'] as HeatStatus[]).map(s => {
          const cfg = STATUS_CONFIG[s]
          const count = counts[s]
          const pct = Math.round((count / total) * 100)
          return (
            <div key={s} className="flex items-center gap-3">
              <div className={`inline-flex items-center gap-1.5 shrink-0 text-xs font-semibold px-2.5 py-1 rounded-lg border w-[88px] ${cfg.badge}`}>
                <cfg.Icon size={10} />
                {cfg.label}
              </div>
              <div className="flex-1 h-1.5 rounded-full bg-border overflow-hidden">
                <div className="h-full rounded-full transition-all duration-700"
                  style={{ width: `${pct}%`, backgroundColor: cfg.ring }} />
              </div>
              <div className="flex items-baseline gap-1.5 shrink-0 w-16 justify-end">
                <span className="text-sm font-bold text-foreground tabular-nums">{count}<span className="text-xs font-normal text-muted-foreground ml-0.5">人</span></span>
                <span className="text-xs text-muted-foreground tabular-nums w-8 text-right">{pct}%</span>
              </div>
            </div>
          )
        })}
      </div>

      <div className="flex items-center justify-between pt-4 mt-1 border-t border-border">
        <span className="text-xs text-muted-foreground">友だち合計</span>
        <span className="text-sm font-bold text-foreground">{total} 人</span>
      </div>
    </div>
  )
}

function ScoreDistribution({ friends, avgScore }: { friends: ScoredFriend[]; avgScore: number }) {
  const bands = [
    { label: '0–19',   min: 0,  max: 20,  color: '#9CA3AF', bg: '#F3F4F6' },
    { label: '20–39',  min: 20, max: 40,  color: '#3B82F6', bg: '#EFF6FF' },
    { label: '40–59',  min: 40, max: 60,  color: '#EAB308', bg: '#FEFCE8' },
    { label: '60–79',  min: 60, max: 80,  color: '#FB923C', bg: '#FFF7ED' },
    { label: '80–100', min: 80, max: 101, color: '#F97316', bg: '#FFF4EE' },
  ].map(b => ({
    ...b,
    count: friends.filter(f => f.score >= b.min && f.score < b.max).length,
  }))

  const maxCount = Math.max(...bands.map(b => b.count), 1)

  return (
    <div className="space-y-3">
      {/* バー + ラベル */}
      <div className="flex items-end gap-2 h-28">
        {bands.map(b => {
          const heightPct = maxCount > 0 ? (b.count / maxCount) * 100 : 0
          return (
            <div key={b.label} className="flex-1 flex flex-col items-center gap-1.5">
              {b.count > 0 && (
                <span className="text-xs font-bold tabular-nums" style={{ color: b.color }}>{b.count}</span>
              )}
              <div className="w-full rounded-t-lg transition-all duration-700 min-h-[4px]"
                style={{
                  height: b.count > 0 ? `${Math.max(heightPct, 8)}%` : '4px',
                  backgroundColor: b.count > 0 ? b.color : '#E5E9F0',
                  opacity: b.count > 0 ? 0.85 : 1,
                }} />
            </div>
          )
        })}
      </div>

      {/* X軸ラベル */}
      <div className="flex gap-2">
        {bands.map(b => (
          <div key={b.label} className="flex-1 text-center">
            <span className="text-[10px] text-muted-foreground tabular-nums">{b.label}</span>
          </div>
        ))}
      </div>

      <div className="flex items-center justify-between pt-2 border-t border-border">
        <span className="text-xs text-muted-foreground">平均スコア</span>
        <span className="text-sm font-bold text-line-green tabular-nums">{avgScore} pt</span>
      </div>
    </div>
  )
}

function ActivityChart({ daily }: { daily: DailyCount[] }) {
  if (daily.length === 0) return <div className="text-[#9CA0B0] text-sm py-8 text-center">データなし</div>
  const W = 320, H = 100, padX = 8, padY = 10
  const maxVal = Math.max(...daily.map(d => d.inbound + d.outbound), 1)
  const pts = daily.map((d, i) => ({
    x: padX + (i / Math.max(daily.length - 1, 1)) * (W - padX * 2),
    y: padY + (1 - (d.inbound + d.outbound) / maxVal) * (H - padY * 2),
    d,
  }))
  const linePath = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')
  const areaPath = `${linePath} L${pts[pts.length - 1].x.toFixed(1)},${H} L${pts[0].x.toFixed(1)},${H} Z`

  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className="w-full">
      <defs>
        <linearGradient id="actGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#06C755" stopOpacity="0.2" />
          <stop offset="100%" stopColor="#06C755" stopOpacity="0" />
        </linearGradient>
      </defs>
      {[0.25, 0.5, 0.75].map(t => (
        <line key={t} x1={padX} y1={padY + (1 - t) * (H - padY * 2)} x2={W - padX} y2={padY + (1 - t) * (H - padY * 2)}
          stroke="#E5E9F0" strokeWidth="1" />
      ))}
      <path d={areaPath} fill="url(#actGrad)" />
      <path d={linePath} fill="none" stroke="#06C755" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      {pts.filter((_, i) => i % Math.ceil(pts.length / 6) === 0 || i === pts.length - 1).map((p, i) => (
        <text key={i} x={p.x} y={H - 2} textAnchor="middle" fill="#9CA0B0" fontSize="8">
          {p.d.date.slice(5)}
        </text>
      ))}
    </svg>
  )
}

function InboundRateChart({ friends }: { friends: ScoredFriend[] }) {
  const top = [...friends].sort((a, b) => (b.inboundCount + b.outboundCount) - (a.inboundCount + a.outboundCount)).slice(0, 6)
  if (top.length === 0) return <div className="text-[#9CA0B0] text-sm py-8 text-center">データなし</div>
  return (
    <div className="space-y-3">
      {top.map(f => {
        const total = f.inboundCount + f.outboundCount || 1
        const inPct = Math.round((f.inboundCount / total) * 100)
        return (
          <div key={f.id}>
            <div className="flex justify-between text-xs mb-1.5">
              <span className="text-[#5C6480] font-medium truncate max-w-[130px]">{f.display_name}</span>
              <span className="text-[#9CA0B0] ml-2 shrink-0">受信 {inPct}% / 送信 {100 - inPct}%</span>
            </div>
            <div className="h-2 rounded-full bg-[#F3F5F8] overflow-hidden flex">
              <div className="h-full rounded-l-full transition-all duration-700" style={{ width: `${inPct}%`, background: '#06C755' }} />
              <div className="h-full rounded-r-full transition-all duration-700" style={{ width: `${100 - inPct}%`, background: '#3B82F6' }} />
            </div>
          </div>
        )
      })}
      <div className="flex gap-4 pt-2 text-xs text-[#9CA0B0]">
        <span><span className="inline-block w-2 h-2 rounded-full mr-1.5" style={{ background: '#06C755' }} />受信（相手から）</span>
        <span><span className="inline-block w-2 h-2 rounded-full mr-1.5" style={{ background: '#3B82F6' }} />送信（自分から）</span>
      </div>
    </div>
  )
}

// ── メインページ ───────────────────────────────────────

export default function ScorePage() {
  const [friends, setFriends] = useState<ScoredFriend[]>([])
  const [daily, setDaily] = useState<DailyCount[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<HeatStatus | 'all'>('all')

  useEffect(() => { fetchData() }, [])

  async function fetchData() {
    setLoading(true)
    const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000).toISOString()

    const [{ data: fd }, { data: msgs }] = await Promise.all([
      supabase.from('loku_friends').select('*'),
      supabase.from('inbox').select('friend_id, direction, received_at').gte('received_at', thirtyDaysAgo),
    ])

    const countMap: Record<string, { total: number; inbound: number; outbound: number }> = {}
    const dayMap: Record<string, { inbound: number; outbound: number }> = {}

    for (const m of msgs || []) {
      if (!countMap[m.friend_id]) countMap[m.friend_id] = { total: 0, inbound: 0, outbound: 0 }
      countMap[m.friend_id].total++
      if (m.direction === 'inbound') countMap[m.friend_id].inbound++
      else countMap[m.friend_id].outbound++
      const day = m.received_at.slice(0, 10)
      if (!dayMap[day]) dayMap[day] = { inbound: 0, outbound: 0 }
      if (m.direction === 'inbound') dayMap[day].inbound++
      else dayMap[day].outbound++
    }

    const dailyArr: DailyCount[] = []
    for (let i = 29; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10)
      dailyArr.push({ date: d, ...(dayMap[d] || { inbound: 0, outbound: 0 }) })
    }
    setDaily(dailyArr)

    const scored: ScoredFriend[] = (fd || []).map(f => {
      const cm = countMap[f.id] || { total: 0, inbound: 0, outbound: 0 }
      return { ...f, ...calcScore(f, cm.total, cm.inbound), msgCount30d: cm.total, inboundCount: cm.inbound, outboundCount: cm.outbound }
    }).sort((a, b) => b.score - a.score)

    setFriends(scored)
    setLoading(false)
  }

  const filtered = filter === 'all' ? friends : friends.filter(f => f.status === filter)
  const counts = {
    all: friends.length,
    hot: friends.filter(f => f.status === 'hot').length,
    warm: friends.filter(f => f.status === 'warm').length,
    cold: friends.filter(f => f.status === 'cold').length,
    dormant: friends.filter(f => f.status === 'dormant').length,
  }
  const avgScore = friends.length ? Math.round(friends.reduce((s, f) => s + f.score, 0) / friends.length) : 0

  const tabs = [
    { key: 'all' as const,     Icon: TrendingUp,   label: 'すべて' },
    { key: 'hot' as const,     Icon: Flame,        label: 'ホット' },
    { key: 'warm' as const,    Icon: Thermometer,  label: 'ウォーム' },
    { key: 'cold' as const,    Icon: Snowflake,    label: 'コールド' },
    { key: 'dormant' as const, Icon: Moon,         label: '休眠' },
  ]

  function formatDays(d: number | null) {
    if (d === null) return '接触なし'
    if (d < 1) return '今日'
    if (d < 2) return '昨日'
    return `${Math.floor(d)}日前`
  }

  return (
    <div className="flex min-h-screen bg-[#F3F5F8]">
      <Sidebar />

      <main className="flex-1 lg:ml-56 min-w-0">
        {/* ヘッダー */}
        <div className="sticky top-14 lg:top-0 z-20 bg-white border-b border-[#E5E9F0] px-6 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-[15px] font-bold text-[#0D1421]">熱量スコアダッシュボード</h1>
            <p className="text-xs text-[#9CA0B0] mt-0.5">友だちのエンゲージメント分析</p>
          </div>
          <button onClick={fetchData}
            className="flex items-center gap-2 text-sm px-4 py-2 rounded-xl font-semibold transition-all"
            style={{ background: '#06C755', color: 'white' }}
            onMouseEnter={e => (e.currentTarget.style.background = '#05AD4B')}
            onMouseLeave={e => (e.currentTarget.style.background = '#06C755')}>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <polyline points="1 4 1 10 7 10" /><polyline points="23 20 23 14 17 14" />
              <path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 0 1 3.51 15" />
            </svg>
            更新
          </button>
        </div>

        <div className="px-6 py-6 max-w-7xl">
          {loading ? (
            <div className="py-32 text-center text-[#9CA0B0] text-sm">読み込み中...</div>
          ) : (
            <>
              {/* 分析グラフ */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
                <div className="bg-white rounded-2xl border border-[#E5E9F0] p-5 shadow-[0_1px_4px_rgba(13,20,33,0.06)]">
                  <p className="text-sm font-semibold text-[#0D1421] mb-0.5">ステータス分布</p>
                  <p className="text-xs text-[#9CA0B0] mb-4">友だちの熱量ゾーン内訳</p>
                  <StatusBreakdown friends={friends} />
                </div>

                <div className="bg-white rounded-2xl border border-[#E5E9F0] p-5 shadow-[0_1px_4px_rgba(13,20,33,0.06)]">
                  <p className="text-sm font-semibold text-[#0D1421] mb-0.5">スコア分布</p>
                  <p className="text-xs text-[#9CA0B0] mb-4">
                    各スコア帯の人数（平均スコア: <span className="font-bold" style={{ color: '#06C755' }}>{avgScore}</span>）
                  </p>
                  <ScoreDistribution friends={friends} avgScore={avgScore} />
                </div>

                <div className="bg-white rounded-2xl border border-[#E5E9F0] p-5 shadow-[0_1px_4px_rgba(13,20,33,0.06)]">
                  <p className="text-sm font-semibold text-[#0D1421] mb-0.5">30日間のメッセージ推移</p>
                  <p className="text-xs text-[#9CA0B0] mb-4">受信＋送信の合計メッセージ数</p>
                  <ActivityChart daily={daily} />
                </div>

                <div className="bg-white rounded-2xl border border-[#E5E9F0] p-5 shadow-[0_1px_4px_rgba(13,20,33,0.06)]">
                  <p className="text-sm font-semibold text-[#0D1421] mb-0.5">友だち別 受信/送信比率</p>
                  <p className="text-xs text-[#9CA0B0] mb-4">メッセージが多い上位6人（過去30日）</p>
                  <InboundRateChart friends={friends} />
                </div>
              </div>

              {/* フィルタータブ */}
              <div className="flex gap-2 mb-4 flex-wrap">
                {tabs.map(t => (
                  <button key={t.key} onClick={() => setFilter(t.key)}
                    className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[13px] font-medium transition-all border ${
                      filter === t.key
                        ? 'border-transparent text-white bg-line-green'
                        : 'bg-card border-border text-muted-foreground hover:border-[#C8CDD8] hover:text-foreground'
                    }`}>
                    <t.Icon size={13} />
                    {t.label}
                    <span className={`text-xs px-1.5 py-0.5 rounded-full ml-0.5 ${
                      filter === t.key ? 'bg-white/20 text-white' : 'bg-background text-muted-foreground'
                    }`}>
                      {counts[t.key]}
                    </span>
                  </button>
                ))}
              </div>

              {/* 友だちリスト */}
              {filtered.length === 0 ? (
                <div className="py-16 text-center text-[#9CA0B0] text-sm">該当する友だちがいません</div>
              ) : (
                <div className="space-y-2">
                  {filtered.map((f, idx) => {
                    const cfg = STATUS_CONFIG[f.status]
                    const CIRC = 2 * Math.PI * 16
                    const offset = CIRC - (f.score / 100) * CIRC
                    return (
                      <div key={f.id}
                        className="bg-white rounded-xl border border-[#E5E9F0] p-4 hover:border-[#C8CDD8] hover:shadow-[0_4px_12px_rgba(13,20,33,0.08)] transition-all">
                        <div className="flex items-center gap-4">
                          <div className="text-base font-black text-[#C8CDD8] w-6 text-center shrink-0">{idx + 1}</div>
                          {f.picture_url ? (
                            <img src={f.picture_url} alt={f.display_name} className="w-10 h-10 rounded-full object-cover shrink-0" />
                          ) : (
                            <div className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-white shrink-0"
                              style={{ background: `linear-gradient(135deg, ${cfg.ring}, ${cfg.ring}CC)` }}>
                              {f.display_name[0]}
                            </div>
                          )}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-2">
                              <span className="font-semibold text-[#0D1421] text-sm">{f.display_name}</span>
                              <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full border font-medium ${cfg.badge}`}>
                                <cfg.Icon size={10} />
                                {cfg.label}
                              </span>
                              {f.unread_count > 0 && (
                                <span className="text-xs bg-red-500 text-white px-1.5 py-0.5 rounded-full font-bold">
                                  未読 {f.unread_count}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-3">
                              <div className="flex-1 bg-[#F3F5F8] rounded-full h-1.5 overflow-hidden">
                                <div className="h-full rounded-full transition-all duration-700"
                                  style={{ width: `${f.score}%`, backgroundColor: cfg.bar }} />
                              </div>
                              <div className="flex gap-3 text-xs text-[#9CA0B0] shrink-0">
                                <span>📅 {formatDays(f.daysSinceContact)}</span>
                                <span>💬 {f.msgCount30d}件</span>
                                {f.msgCount30d > 0 && (
                                  <span>↩ 受信{Math.round(f.inboundCount / f.msgCount30d * 100)}%</span>
                                )}
                              </div>
                            </div>
                          </div>
                          <div className="relative shrink-0">
                            <svg width="44" height="44" style={{ transform: 'rotate(-90deg)' }}>
                              <circle cx="22" cy="22" r="16" fill="none" stroke="#E5E9F0" strokeWidth="3" />
                              <circle cx="22" cy="22" r="16" fill="none" stroke={cfg.ring} strokeWidth="3"
                                strokeDasharray={CIRC} strokeDashoffset={offset} strokeLinecap="round" />
                            </svg>
                            <span className="absolute inset-0 flex items-center justify-center text-xs font-black"
                              style={{ color: cfg.ring }}>
                              {f.score}
                            </span>
                          </div>
                          <Link href={`/chat/${f.id}`}
                            className="shrink-0 px-3 py-1.5 text-white text-xs font-semibold rounded-lg transition-colors"
                            style={{ background: '#06C755' }}
                            onMouseEnter={e => (e.currentTarget.style.background = '#05AD4B')}
                            onMouseLeave={e => (e.currentTarget.style.background = '#06C755')}>
                            返信
                          </Link>
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </main>
    </div>
  )
}
