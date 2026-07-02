'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import type { LokuFriend } from '@/lib/types'
import { Sidebar } from '../components/Sidebar'
import {
  FileText, TrendingUp, TrendingDown, Minus,
  MessageCircle, Users, Flame, ArrowRight, Zap,
  AlertTriangle, CheckCircle, Clock
} from 'lucide-react'

type HeatStatus = 'hot' | 'warm' | 'cold' | 'dormant'

interface ScoredFriend extends LokuFriend {
  score: number
  status: HeatStatus
  msgCount7d: number
  msgCountPrev7d: number
  daysSince: number | null
}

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
  return { score: s, status, daysSince }
}

const STATUS_COLOR: Record<HeatStatus, string> = {
  hot: '#F97316', warm: '#EAB308', cold: '#3B82F6', dormant: '#9CA3AF',
}
const STATUS_LABEL: Record<HeatStatus, string> = {
  hot: 'ホット', warm: 'ウォーム', cold: 'コールド', dormant: '休眠',
}

const WEEK_RANGE = (() => {
  const end = new Date()
  const start = new Date(end.getTime() - 7 * 86400000)
  return {
    label: `${start.toLocaleDateString('ja-JP', { month: 'long', day: 'numeric' })} 〜${end.toLocaleDateString('ja-JP', { month: 'long', day: 'numeric' })}`,
    start: start.toISOString(),
    prevStart: new Date(start.getTime() - 7 * 86400000).toISOString(),
  }
})()

export default function ReportPage() {
  const [friends, setFriends] = useState<ScoredFriend[]>([])
  const [loading, setLoading] = useState(true)
  const [totalMsg7d, setTotalMsg7d] = useState(0)
  const [totalMsgPrev, setTotalMsgPrev] = useState(0)
  const [totalOut7d, setTotalOut7d] = useState(0)
  const [totalOutPrev, setTotalOutPrev] = useState(0)

  useEffect(() => {
    async function load() {
      const { data: fs } = await supabase.from('loku_friends').select('*')
      if (!fs) return setLoading(false)

      const [{ data: msgs7d }, { data: msgsPrev }, { data: out7d }, { data: outPrev }] = await Promise.all([
        supabase.from('inbox').select('friend_id').gte('received_at', WEEK_RANGE.start).eq('direction', 'inbound'),
        supabase.from('inbox').select('friend_id').gte('received_at', WEEK_RANGE.prevStart).lt('received_at', WEEK_RANGE.start).eq('direction', 'inbound'),
        supabase.from('inbox').select('friend_id').gte('received_at', WEEK_RANGE.start).eq('direction', 'outbound'),
        supabase.from('inbox').select('friend_id').gte('received_at', WEEK_RANGE.prevStart).lt('received_at', WEEK_RANGE.start).eq('direction', 'outbound'),
      ])

      const count7d: Record<string, number> = {}
      const countPrev: Record<string, number> = {}
      const countOut7d: Record<string, number> = {}
      const since30 = new Date(Date.now() - 30 * 86400000).toISOString()
      const { data: msgs30 } = await supabase.from('inbox').select('friend_id').gte('received_at', since30)

      for (const m of msgs7d || []) count7d[m.friend_id] = (count7d[m.friend_id] || 0) + 1
      for (const m of msgsPrev || []) countPrev[m.friend_id] = (countPrev[m.friend_id] || 0) + 1
      for (const m of out7d || []) countOut7d[m.friend_id] = (countOut7d[m.friend_id] || 0) + 1
      const count30: Record<string, number> = {}
      for (const m of msgs30 || []) count30[m.friend_id] = (count30[m.friend_id] || 0) + 1

      setTotalMsg7d((msgs7d || []).length)
      setTotalMsgPrev((msgsPrev || []).length)
      setTotalOut7d((out7d || []).length)
      setTotalOutPrev((outPrev || []).length)

      const scored: ScoredFriend[] = fs.map(f => ({
        ...f,
        msgCount7d: count7d[f.id] || 0,
        msgCountPrev7d: countPrev[f.id] || 0,
        ...calcScore(f, count30[f.id] || 0),
      })).sort((a, b) => b.msgCount7d - a.msgCount7d)

      setFriends(scored)
      setLoading(false)
    }
    load()
  }, [])

  function diff(current: number, prev: number) {
    if (prev === 0 && current === 0) return { pct: 0, label: '±0%', up: null }
    if (prev === 0) return { pct: 100, label: `+${current}件`, up: true }
    const p = Math.round(((current - prev) / prev) * 100)
    return { pct: p, label: p > 0 ? `+${p}%` : `${p}%`, up: p > 0 ? true : p < 0 ? false : null }
  }

  const active7d = friends.filter(f => f.msgCount7d > 0)
  const activePrev = friends.filter(f => f.msgCountPrev7d > 0)
  const statusCounts = { hot: 0, warm: 0, cold: 0, dormant: 0 }
  friends.forEach(f => statusCounts[f.status]++)

  // チャーンリスク
  const churnRisk = friends.filter(f =>
    (f.status === 'cold' && f.daysSince !== null && f.daysSince >= 14) ||
    (f.status === 'dormant' && f.last_message_at)
  ).slice(0, 3)

  // 今週アクチE��ブな友だちTop5
  const topActive = active7d.slice(0, 5)

  const msgDiff = diff(totalMsg7d, totalMsgPrev)
  const outDiff = diff(totalOut7d, totalOutPrev)
  const activeDiff = diff(active7d.length, activePrev.length)

  const avgScore = friends.length > 0
    ? Math.round(friends.reduce((s, f) => s + f.score, 0) / friends.length)
    : 0

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <main className="lg:ml-56 flex-1 p-8 max-w-4xl">
        {/* ヘッダー */}
        <div className="mb-8">
          <div className="flex items-center gap-2 text-muted-foreground text-sm mb-1">
            <FileText size={14} />
            <span>週次レポート · {WEEK_RANGE.label}</span>
          </div>
          <h1 className="text-2xl font-bold text-foreground">週次インテリジェンスレポート</h1>
          <p className="text-muted-foreground text-sm mt-1">LINE友だちとのコミュニケーション状況を自動集計しました</p>
        </div>

        {loading ? (
          <div className="flex items-center gap-3 text-muted-foreground py-20 justify-center">
            <Clock size={20} className="animate-spin" />
            <span>読み込み中...</span>
          </div>
        ) : (
          <div className="space-y-6">
            {/* KPI 4极E*/}
            <div className="grid grid-cols-4 gap-3">
              {[
                { label: '受信メッセージ', value: totalMsg7d, d: msgDiff, Icon: MessageCircle },
                { label: '送信メッセージ', value: totalOut7d, d: outDiff, Icon: ArrowRight },
                { label: 'アクティブな友だち', value: active7d.length, d: activeDiff, Icon: Users },
                { label: '平均熱量スコア', value: avgScore, d: { label: `/ 100`, up: null, pct: 0 }, Icon: Flame },
              ].map(k => (
                <div key={k.label} className="bg-card rounded-2xl border border-border p-4">
                  <div className="flex items-start justify-between mb-2">
                    <k.Icon size={15} className="text-muted-foreground" />
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                      k.d.up === true ? 'bg-green-50 text-green-600'
                      : k.d.up === false ? 'bg-red-50 text-red-500'
                      : 'bg-gray-50 text-gray-500'
                    }`}>
                      {k.d.label}
                    </span>
                  </div>
                  <p className="text-2xl font-bold text-foreground">{k.value}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">{k.label}</p>
                </div>
              ))}
            </div>

            {/* スチE�Eタス刁E��E*/}
            <div className="bg-card rounded-2xl border border-border p-6">
              <h2 className="text-sm font-bold text-foreground mb-4">友だちステータス分布</h2>
              <div className="flex h-3 rounded-full overflow-hidden gap-px mb-4">
                {(['hot', 'warm', 'cold', 'dormant'] as HeatStatus[]).map(s => {
                  const pct = friends.length > 0 ? (statusCounts[s] / friends.length) * 100 : 0
                  if (pct === 0) return null
                  return <div key={s} style={{ width: `${pct}%`, background: STATUS_COLOR[s] }} />
                })}
              </div>
              <div className="grid grid-cols-4 gap-3">
                {(['hot', 'warm', 'cold', 'dormant'] as HeatStatus[]).map(s => (
                  <div key={s} className="text-center">
                    <p className="text-xl font-bold" style={{ color: STATUS_COLOR[s] }}>{statusCounts[s]}</p>
                    <p className="text-[11px] text-muted-foreground">{STATUS_LABEL[s]}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-6">
              {/* 今週アクチE��ブな友だち */}
              <div className="bg-card rounded-2xl border border-border p-6">
                <h2 className="text-sm font-bold text-foreground mb-4 flex items-center gap-2">
                  <TrendingUp size={15} className="text-line-green" />
                  今週よく話した友だち
                </h2>
                {topActive.length === 0 ? (
                  <p className="text-[12px] text-muted-foreground py-4 text-center">今週のやり取りなし</p>
                ) : (
                  <div className="space-y-3">
                    {topActive.map((f, i) => (
                      <div key={f.id} className="flex items-center gap-3">
                        <span className="text-[11px] font-bold text-muted-foreground w-4">{i + 1}</span>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between mb-1">
                            <span className="text-[12px] font-medium text-foreground truncate">{f.display_name}</span>
                            <span className="text-[11px] font-bold" style={{ color: STATUS_COLOR[f.status] }}>
                              {f.msgCount7d}件
                            </span>
                          </div>
                          <div className="h-1.5 bg-background rounded-full overflow-hidden">
                            <div className="h-full rounded-full"
                              style={{
                                width: `${Math.min(100, (f.msgCount7d / (topActive[0]?.msgCount7d || 1)) * 100)}%`,
                                background: STATUS_COLOR[f.status],
                              }} />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* チャーンリスク */}
              <div className="bg-card rounded-2xl border border-border p-6">
                <h2 className="text-sm font-bold text-foreground mb-4 flex items-center gap-2">
                  <AlertTriangle size={15} className="text-amber-500" />
                  来週フォローすべき友だち
                </h2>
                {churnRisk.length === 0 ? (
                  <div className="flex items-center gap-2 text-[12px] text-line-green py-4 justify-center">
                    <CheckCircle size={15} />
                    <span>チャーンリスクなし</span>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {churnRisk.map(f => (
                      <Link key={f.id} href={`/chat/${f.id}`}
                        className="flex items-center gap-3 p-2.5 rounded-xl hover:bg-background transition-all group">
                        <div className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold text-white shrink-0"
                          style={{ background: STATUS_COLOR[f.status] }}>
                          {f.display_name.charAt(0)}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[12px] font-medium text-foreground truncate">{f.display_name}</p>
                          <p className="text-[10px] text-muted-foreground">
                            {f.daysSince !== null ? `${Math.floor(f.daysSince)}日間連絡なし` : ''}
                          </p>
                        </div>
                        <ArrowRight size={12} className="text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                      </Link>
                    ))}
                    {churnRisk.length > 0 && (
                      <Link href="/churn"
                        className="block text-center text-[11px] text-line-green font-semibold py-2 hover:opacity-70 transition-opacity">
                        全てのリスクを見る →
                      </Link>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* 来週のアクション推奨 */}
            <div className="bg-card rounded-2xl border border-border p-6">
              <h2 className="text-sm font-bold text-foreground mb-4 flex items-center gap-2">
                <Zap size={15} className="text-line-green" />
                来週の推奨アクション
              </h2>
              <div className="space-y-2">
                {[
                  totalMsg7d === 0 && { icon: MessageCircle, text: '今週メッセージがありませんでした。アクティブな友だちにメッセージを送ることを検討してください', color: '#D97706' },
                  churnRisk.length > 0 && { icon: AlertTriangle, text: `${churnRisk.length}人にチャーンリスクがあります。チャーン検知で確認してフォローアップしましょう`, color: '#DC2626', link: '/churn' },
                  statusCounts.hot > 0 && { icon: Flame, text: `ホット顧客${statusCounts.hot}人 - 関係が好調です。購入紹介につながるアクションを試しましょう`, color: '#F97316' },
                  active7d.length === 0 && { icon: Users, text: '今週はやり取りがなかった週です。パーソナル配信で一斉にフォローアップしましょう', color: '#7C3AED', link: '/broadcast' },
                  { icon: CheckCircle, text: '今日のアクションリストで優先度の高い友だちから対応しましょう', color: '#06C755', link: '/today' },
                ].filter(Boolean).slice(0, 4).map((item, i) => {
                  if (!item) return null
                  const { icon: Icon, text, color, link } = item as { icon: React.ElementType; text: string; color: string; link?: string }
                  const content = (
                    <div key={i} className="flex items-start gap-3 p-3 rounded-xl bg-background">
                      <div className="w-6 h-6 rounded-lg flex items-center justify-center shrink-0"
                        style={{ background: `${color}15` }}>
                        <Icon size={13} color={color} />
                      </div>
                      <p className="text-[12px] text-foreground leading-relaxed flex-1">{text}</p>
                      {link && <ArrowRight size={13} className="text-muted-foreground shrink-0 mt-0.5" />}
                    </div>
                  )
                  return link ? <Link key={i} href={link} className="block hover:opacity-80 transition-opacity">{content}</Link> : content
                })}
              </div>
            </div>

            {/* 全友だちリスチE*/}
            <div className="bg-card rounded-2xl border border-border p-6">
              <h2 className="text-sm font-bold text-foreground mb-4">全友だちサマリー</h2>
              <div className="space-y-1">
                {friends.map(f => {
                  const change = f.msgCount7d - f.msgCountPrev7d
                  return (
                    <Link key={f.id} href={`/chat/${f.id}`}
                      className="flex items-center gap-3 py-2.5 px-3 rounded-xl hover:bg-background transition-all group">
                      <div className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-bold text-white shrink-0"
                        style={{ background: STATUS_COLOR[f.status] }}>
                        {f.display_name.charAt(0)}
                      </div>
                      <span className="flex-1 text-[13px] font-medium text-foreground truncate">{f.display_name}</span>
                      <span className="text-[11px] px-2 py-0.5 rounded-full font-semibold"
                        style={{ background: `${STATUS_COLOR[f.status]}15`, color: STATUS_COLOR[f.status] }}>
                        {STATUS_LABEL[f.status]} {f.score}
                      </span>
                      <span className="text-[11px] w-16 text-right font-medium">
                        {f.msgCount7d > 0 ? (
                          <span style={{ color: STATUS_COLOR[f.status] }}>{f.msgCount7d}件</span>
                        ) : (
                          <span className="text-muted-foreground">-</span>
                        )}
                      </span>
                      {change !== 0 && (
                        <span className={`text-[10px] font-bold w-12 text-right ${change > 0 ? 'text-green-500' : 'text-red-400'}`}>
                          {change > 0 ? '+' : ''}{change}
                        </span>
                      )}
                      <ArrowRight size={12} className="text-muted-foreground opacity-0 group-hover:opacity-100 transition-opacity" />
                    </Link>
                  )
                })}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}