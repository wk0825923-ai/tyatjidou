'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import type { LokuFriend } from '@/lib/types'
import { Users, MessageCircle, Flame, TrendingUp, Thermometer, Snowflake, Moon } from 'lucide-react'

type HeatStatus = 'hot' | 'warm' | 'cold' | 'dormant'

interface ScoredFriend extends LokuFriend {
  score: number
  status: HeatStatus
  msgCount30d: number
  daysSince: number | null
}

interface DailyCount { date: string; count: number }

const STATUS = {
  hot:     { label: 'ホット',   Icon: Flame,       ring: '#F97316', badge: 'bg-orange-50 text-orange-600 border-orange-200' },
  warm:    { label: 'ウォーム', Icon: Thermometer,  ring: '#EAB308', badge: 'bg-amber-50 text-amber-600 border-amber-200'   },
  cold:    { label: 'コールド', Icon: Snowflake,    ring: '#3B82F6', badge: 'bg-blue-50 text-blue-600 border-blue-200'       },
  dormant: { label: '休眠',    Icon: Moon,         ring: '#9CA3AF', badge: 'bg-gray-50 text-gray-500 border-gray-200'       },
}

const CIRC = 2 * Math.PI * 20

function calcScore(f: LokuFriend, msgCount30d: number) {
  let s = 0
  let daysSince: number | null = null
  if (f.last_message_at) {
    daysSince = (Date.now() - new Date(f.last_message_at).getTime()) / 86400000
    s += daysSince <= 1 ? 40 : daysSince <= 3 ? 35 : daysSince <= 7 ? 25 : daysSince <= 14 ? 18 : daysSince <= 30 ? 10 : daysSince <= 90 ? 4 : 0
  }
  s += msgCount30d >= 15 ? 30 : msgCount30d >= 8 ? 22 : msgCount30d >= 4 ? 14 : msgCount30d >= 2 ? 8 : msgCount30d >= 1 ? 4 : 0
  if (f.unread_count > 0) s += 20
  if (f.last_message_direction === 'inbound') s += 10
  else if (f.last_message_direction === 'outbound') s += 3
  s = Math.min(100, s)
  const status: HeatStatus = s >= 70 ? 'hot' : s >= 40 ? 'warm' : s >= 20 ? 'cold' : 'dormant'
  return { score: s, status, msgCount30d, daysSince }
}

function ScoreRing({ score, color }: { score: number; color: string }) {
  const offset = CIRC - (score / 100) * CIRC
  return (
    <svg width="52" height="52" style={{ transform: 'rotate(-90deg)' }}>
      <circle cx="26" cy="26" r="20" fill="none" stroke="#E5E9F0" strokeWidth="3.5" />
      <circle cx="26" cy="26" r="20" fill="none" stroke={color} strokeWidth="3.5"
        strokeDasharray={CIRC} strokeDashoffset={offset} strokeLinecap="round"
        style={{ transition: 'stroke-dashoffset 1s ease' }} />
    </svg>
  )
}

function Sparkline({ data, colorClass = 'text-line-green' }: { data: number[]; colorClass?: string }) {
  const W = 64, H = 32
  const pts = data.length < 2 ? data.concat(data) : data
  const max = Math.max(...pts, 1)
  const coords = pts.map((v, i) => ({
    x: parseFloat(((i / (pts.length - 1)) * W).toFixed(2)),
    y: parseFloat((H - 3 - (v / max) * (H - 6)).toFixed(2)),
  }))
  const flat = max === 0
  const yFlat = flat ? 16 : undefined
  const linePath = flat
    ? `M0,16 L${W},16`
    : coords.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ')
  const areaPath = flat
    ? `M0,16 L${W},16 L${W},${H} L0,${H} Z`
    : `${linePath} L${W},${H} L0,${H} Z`
  const gradId = `sg-${colorClass}-${pts.length}`

  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} className={`${colorClass} shrink-0`} aria-hidden="true">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="currentColor" stopOpacity={flat ? '0.1' : '0.18'} />
          <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={areaPath} fill={`url(#${gradId})`} />
      <path d={linePath} fill="none" stroke="currentColor" strokeWidth="1.75"
        strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  )
}

function formatDays(d: number | null) {
  if (d === null) return '—'
  if (d < 1) return '今日'
  if (d < 2) return '昨日'
  return `${Math.floor(d)}日前`
}

type FilterKey = HeatStatus | 'all'

export default function InboxPage() {
  const [friends, setFriends] = useState<ScoredFriend[]>([])
  const [daily, setDaily] = useState<DailyCount[]>([])
  const [loading, setLoading] = useState(true)
  const [seeding, setSeeding] = useState(false)
  const [notice, setNotice] = useState('')
  const [filter, setFilter] = useState<FilterKey>('all')

  useEffect(() => {
    fetchFriends()
    loadMascotConfig()
    const interval = setInterval(() => fetchFriends(), 60000)
    return () => clearInterval(interval)
  }, [])

  async function loadMascotConfig() {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const { data } = await supabase.from('user_settings').select('mascot_hue,mascot_name,mascot_size,mascot_messages').eq('user_id', user.id).single()
    if (!data) return
    window.dispatchEvent(new CustomEvent('mascot-config', {
      detail: { hue: data.mascot_hue ?? 0, name: data.mascot_name ?? 'ロク', size: data.mascot_size ?? 1.0 }
    }))
    const msgs = data.mascot_messages ?? []
    if (msgs.length > 0)
      window.dispatchEvent(new CustomEvent('mascot-messages', { detail: msgs }))
  }

  async function fetchFriends() {
    setLoading(true)
    const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000).toISOString()
    const sevenDaysAgo = new Date(Date.now() - 7 * 86400000).toISOString()

    const [{ data: fd }, { data: msgs }] = await Promise.all([
      supabase.from('loku_friends').select('*').order('last_message_at', { ascending: false }),
      supabase.from('inbox').select('friend_id, received_at').gte('received_at', thirtyDaysAgo),
    ])

    const countMap: Record<string, number> = {}
    const dayMap: Record<string, number> = {}
    for (const m of msgs || []) {
      countMap[m.friend_id] = (countMap[m.friend_id] || 0) + 1
      const day = m.received_at.slice(0, 10)
      dayMap[day] = (dayMap[day] || 0) + 1
    }

    const dailyArr: DailyCount[] = []
    for (let i = 29; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10)
      dailyArr.push({ date: d, count: dayMap[d] || 0 })
    }
    setDaily(dailyArr)

    const scored = (fd || []).map(f => ({ ...f, ...calcScore(f, countMap[f.id] || 0) }))
    scored.sort((a, b) => b.score - a.score)
    setFriends(scored)
    setLoading(false)
  }

  async function handleSeed() {
    setSeeding(true); setNotice('')
    await fetchFriends()
    setNotice('データを更新しました')
    setSeeding(false)
  }

  const filtered = filter === 'all' ? friends : friends.filter(f => f.status === filter)
  const totalUnread = friends.reduce((s, f) => s + f.unread_count, 0)

  // 未読数が変化したらマスコットバッジへ反映（Electron IPC 経由）
  useEffect(() => {
    window.dispatchEvent(new CustomEvent('update-unread', { detail: totalUnread }))
  }, [totalUnread])
  const avgScore = friends.length ? Math.round(friends.reduce((s, f) => s + f.score, 0) / friends.length) : 0
  const hotCount = friends.filter(f => f.status === 'hot').length
  const todayCount = friends.filter(f => f.daysSince !== null && f.daysSince < 1).length

  // 今週のメッセージ数（直近7日）
  const weekMsgs = daily.slice(-7).reduce((s, d) => s + d.count, 0)
  const prevWeekMsgs = daily.slice(-14, -7).reduce((s, d) => s + d.count, 0)
  const weekDiff = weekMsgs - prevWeekMsgs

  const sparkData = daily.map(d => d.count)
  const weekSparkData = daily.slice(-7).map(d => d.count)

  const counts: Record<FilterKey, number> = {
    all: friends.length,
    hot: friends.filter(f => f.status === 'hot').length,
    warm: friends.filter(f => f.status === 'warm').length,
    cold: friends.filter(f => f.status === 'cold').length,
    dormant: friends.filter(f => f.status === 'dormant').length,
  }

  const tabs: { key: FilterKey; Icon: React.ElementType; label: string }[] = [
    { key: 'all',     Icon: Users,        label: 'すべて'   },
    { key: 'hot',     Icon: Flame,        label: 'ホット'   },
    { key: 'warm',    Icon: Thermometer,  label: 'ウォーム' },
    { key: 'cold',    Icon: Snowflake,    label: 'コールド' },
    { key: 'dormant', Icon: Moon,         label: '休眠'     },
  ]

  return (
    <div className="flex min-h-screen bg-background">
      <main className="flex-1 lg:ml-56 min-w-0">
        {/* ヘッダー */}
        <div className="sticky top-14 lg:top-0 z-20 bg-card border-b border-border px-6 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-[15px] font-bold text-foreground">受信トレイ</h1>
            <p className="text-xs text-muted-foreground mt-0.5">友だち一覧・熱量管理</p>
          </div>
          <button onClick={handleSeed} disabled={seeding}
            className="flex items-center gap-2 text-sm px-4 py-2 rounded-xl font-semibold text-white transition-all disabled:opacity-50 bg-line-green hover:opacity-90">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
              <polyline points="1 4 1 10 7 10" /><polyline points="23 20 23 14 17 14" />
              <path d="M20.49 9A9 9 0 0 0 5.64 5.64L1 10m22 4l-4.64 4.36A9 9 0 0 1 3.51 15" />
            </svg>
            {seeding ? '同期中...' : 'データ同期'}
          </button>
        </div>

        <div className="px-6 py-6 max-w-7xl">
          {notice && (
            <div className={`mb-5 px-4 py-3 rounded-xl text-sm font-medium border ${
              notice.startsWith('エラー')
                ? 'bg-red-50 text-red-700 border-red-200'
                : 'bg-green-50 text-line-green border-green-200'
            }`}>
              {notice}
            </div>
          )}

          {/* ── KPIカード（Lokuスタイル）── */}
          {!loading && (
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 mb-6">

              {/* 友だち数 */}
              <div data-slot="card"
                className="bg-card text-card-foreground flex flex-col gap-6 rounded-xl border border-border py-6 shadow-sm relative overflow-hidden">
                <div data-slot="card-header"
                  className="flex flex-row items-center justify-between pb-2 px-6">
                  <div data-slot="card-title" className="text-sm font-medium text-muted-foreground">友だち数</div>
                  <Users className="size-5 text-muted-foreground" aria-hidden="true" />
                </div>
                <div data-slot="card-content" className="px-6">
                  <div className="flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-2xl font-bold">{friends.length}</div>
                      <p className="text-xs mt-1 text-muted-foreground">
                        ホット <span className="text-line-green font-semibold">{hotCount}</span> 人
                      </p>
                    </div>
                    <Sparkline data={friends.map((_, i) => i < hotCount ? 2 : 1)} />
                  </div>
                </div>
              </div>

              {/* 今週のメッセージ */}
              <div data-slot="card"
                className="bg-card text-card-foreground flex flex-col gap-6 rounded-xl border border-border py-6 shadow-sm relative overflow-hidden">
                <div data-slot="card-header"
                  className="flex flex-row items-center justify-between pb-2 px-6">
                  <div data-slot="card-title" className="text-sm font-medium text-muted-foreground">今週のメッセージ</div>
                  <MessageCircle className="size-5 text-muted-foreground" aria-hidden="true" />
                </div>
                <div data-slot="card-content" className="px-6">
                  <div className="flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-2xl font-bold">{weekMsgs}</div>
                      <p className="text-xs text-muted-foreground mt-1">30日累計 {sparkData.reduce((s, v) => s + v, 0)}</p>
                      <p className="text-xs mt-1 text-line-green">
                        先週比 {weekDiff >= 0 ? '+' : ''}{weekDiff}
                      </p>
                    </div>
                    <Sparkline data={sparkData} />
                  </div>
                </div>
              </div>

              {/* 未読 */}
              <div data-slot="card"
                className="bg-card text-card-foreground flex flex-col gap-6 rounded-xl border border-border py-6 shadow-sm relative overflow-hidden">
                <div data-slot="card-header"
                  className="flex flex-row items-center justify-between pb-2 px-6">
                  <div data-slot="card-title" className="text-sm font-medium text-muted-foreground">未読メッセージ</div>
                  <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none"
                    stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"
                    className="size-5 text-muted-foreground" aria-hidden="true">
                    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/>
                  </svg>
                </div>
                <div data-slot="card-content" className="px-6">
                  <div className="flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-2xl font-bold">{totalUnread}</div>
                      <p className={`text-xs mt-1 ${totalUnread > 0 ? 'text-line-green' : 'text-muted-foreground'}`}>
                        {totalUnread > 0 ? '今すぐ返信が必要' : '未読なし'}
                      </p>
                    </div>
                    <Sparkline
                      data={weekSparkData}
                      colorClass={totalUnread > 0 ? 'text-line-green' : 'text-muted-foreground/60'} />
                  </div>
                </div>
              </div>

              {/* ホット友だち */}
              <div data-slot="card"
                className="bg-card text-card-foreground flex flex-col gap-6 rounded-xl border border-border py-6 shadow-sm relative overflow-hidden">
                <div data-slot="card-header"
                  className="flex flex-row items-center justify-between pb-2 px-6">
                  <div data-slot="card-title" className="text-sm font-medium text-muted-foreground">平均熱量スコア</div>
                  <TrendingUp className="size-5 text-muted-foreground" aria-hidden="true" />
                </div>
                <div data-slot="card-content" className="px-6">
                  <div className="flex items-end justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-2xl font-bold">{avgScore}</div>
                      <p className={`text-xs mt-1 ${todayCount > 0 ? 'text-line-green' : 'text-muted-foreground'}`}>
                        本日接触 {todayCount} 人
                      </p>
                    </div>
                  </div>
                </div>
                {/* 装飾アイコン */}
                <TrendingUp
                  className="pointer-events-none absolute -bottom-3 -right-2 size-24 text-line-green/[0.06]"
                  aria-hidden="true" />
              </div>

            </div>
          )}

          {/* フィルタータブ */}
          <div className="flex gap-2 mb-5 flex-wrap">
            {tabs.map(t => (
              <button key={t.key} onClick={() => setFilter(t.key)}
                className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[13px] font-medium transition-all border ${
                  filter === t.key
                    ? 'border-transparent text-white bg-line-green shadow-sm'
                    : 'bg-card border-border text-muted-foreground hover:border-[#C8CDD8] hover:text-foreground'
                }`}>
                <t.Icon size={13} />
                <span>{t.label}</span>
                <span className={`text-xs px-1.5 py-0.5 rounded-full ${
                  filter === t.key ? 'bg-white/20 text-white' : 'bg-background text-muted-foreground'
                }`}>
                  {counts[t.key]}
                </span>
              </button>
            ))}
          </div>

          {/* カードグリッド */}
          {loading ? (
            <div className="py-32 text-center text-muted-foreground text-sm">読み込み中...</div>
          ) : filtered.length === 0 ? (
            <div className="py-32 text-center">
              <p className="text-5xl mb-4">💬</p>
              <p className="text-foreground font-semibold mb-1">データがありません</p>
              <p className="text-muted-foreground text-sm mb-6">「データ同期」を押してください</p>
              <button onClick={handleSeed} disabled={seeding}
                className="px-6 py-2.5 rounded-xl text-sm font-semibold text-white bg-line-green hover:opacity-90 disabled:opacity-50">
                {seeding ? '同期中...' : 'データ同期する'}
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filtered.map(f => {
                const st = STATUS[f.status]
                const isUnread = f.unread_count > 0
                return (
                  <Link key={f.id} href={`/chat/${f.id}`}
                    className="group bg-card rounded-2xl border border-border overflow-hidden shadow-sm hover:shadow-md hover:-translate-y-0.5 transition-all duration-200"
                    style={isUnread ? { borderColor: st.ring + '60', boxShadow: `0 0 0 1px ${st.ring}30, 0 4px 16px ${st.ring}15` } : undefined}
                  >
                    {/* アバター部分 */}
                    <div className="relative h-24 flex items-center justify-center"
                      style={{ background: `linear-gradient(135deg, ${st.ring}18 0%, ${st.ring}08 100%)` }}>
                      <div className="absolute top-3 left-3">
                        <span className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full border font-medium ${st.badge}`}>
                          <st.Icon size={10} />
                          {st.label}
                        </span>
                      </div>
                      {isUnread && (
                        <span className="absolute top-3 right-3">
                          <span className="relative flex h-2.5 w-2.5">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-60" style={{ backgroundColor: st.ring }} />
                            <span className="relative inline-flex rounded-full h-2.5 w-2.5" style={{ backgroundColor: st.ring }} />
                          </span>
                        </span>
                      )}
                      {f.picture_url ? (
                        <img src={f.picture_url} alt={f.display_name}
                          className="w-16 h-16 rounded-full object-cover ring-4 ring-white shadow-lg" />
                      ) : (
                        <div className="w-16 h-16 rounded-full flex items-center justify-center text-white font-black text-2xl ring-4 ring-white shadow-lg"
                          style={{ background: `linear-gradient(135deg, ${st.ring} 0%, ${st.ring}CC 100%)` }}>
                          {f.display_name[0]}
                        </div>
                      )}
                    </div>

                    {/* 情報部分 */}
                    <div className="p-4">
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <div className="min-w-0">
                          <p className="font-bold text-card-foreground text-sm truncate">{f.display_name}</p>
                          {f.last_message_preview && (
                            <p className="text-xs text-muted-foreground truncate mt-0.5 leading-relaxed">
                              {f.last_message_direction === 'outbound' && <span className="opacity-60">送信: </span>}
                              {f.last_message_preview}
                            </p>
                          )}
                        </div>
                        <div className="relative shrink-0">
                          <ScoreRing score={f.score} color={st.ring} />
                          <span className="absolute inset-0 flex items-center justify-center text-xs font-black"
                            style={{ color: st.ring }}>
                            {f.score}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-3 border-t border-border">
                        <span className="text-xs text-muted-foreground">📅 {formatDays(f.daysSince)}</span>
                        {isUnread ? (
                          <span className="text-xs font-bold text-white px-2 py-0.5 rounded-full"
                            style={{ background: st.ring }}>
                            {f.unread_count} 未読
                          </span>
                        ) : (
                          <span className="text-xs text-muted-foreground">💬 {f.msgCount30d}件</span>
                        )}
                      </div>
                    </div>
                  </Link>
                )
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
