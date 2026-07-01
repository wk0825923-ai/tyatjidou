'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import type { LokuFriend } from '@/lib/types'
import { Sidebar } from '../components/Sidebar'
import { AlertTriangle, ArrowRight, TrendingDown, Clock, MessageCircle, Zap } from 'lucide-react'

type HeatStatus = 'hot' | 'warm' | 'cold' | 'dormant'
type RiskLevel = 'critical' | 'high' | 'medium'

interface ScoredFriend extends LokuFriend {
  score: number
  status: HeatStatus
  msgCount30d: number
  daysSince: number | null
}

interface ChurnRiskFriend extends ScoredFriend {
  riskLevel: RiskLevel
  riskScore: number
  riskReason: string
  riskRecommendation: string
}

const RISK_CONFIG: Record<RiskLevel, {
  label: string
  color: string
  bg: string
  border: string
  Icon: React.ElementType
}> = {
  critical: { label: '緊急',   color: '#DC2626', bg: '#FEF2F2', border: '#FECACA', Icon: AlertTriangle },
  high:     { label: '高リスク', color: '#D97706', bg: '#FFFBEB', border: '#FDE68A', Icon: TrendingDown  },
  medium:   { label: '注意',   color: '#6B7280', bg: '#F9FAFB', border: '#E5E7EB', Icon: Clock          },
}

const STATUS_COLOR: Record<HeatStatus, string> = {
  hot: '#F97316', warm: '#EAB308', cold: '#3B82F6', dormant: '#9CA3AF',
}
const STATUS_LABEL: Record<HeatStatus, string> = {
  hot: 'ホット', warm: 'ウォーム', cold: 'コールド', dormant: '休眠',
}

function calcScore(f: LokuFriend, msgCount30d: number): { score: number; status: HeatStatus; daysSince: number | null } {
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

function computeChurnRisk(f: ScoredFriend): ChurnRiskFriend | null {
  const d = f.daysSince !== null ? Math.floor(f.daysSince) : null

  // 休眠 かつ 過去にめE��取りあり
  if (f.status === 'dormant' && f.msgCount30d === 0 && f.last_message_at) {
    const totalDays = Math.floor((Date.now() - new Date(f.last_message_at).getTime()) / 86400000)
    if (totalDays > 30) {
      return {
        ...f, riskLevel: 'critical',
        riskScore: 95,
        riskReason: `${totalDays}日間連絡なし。実質皁E��関係が途絶えてぁE��す`,
        riskRecommendation: 'すぐに近況確認メッセージを送りましょう',
      }
    }
  }

  // コールドかつ最近まで頻繁にやり取りがあった
  if (f.status === 'cold' && d !== null && d >= 14) {
    if (f.msgCount30d >= 2) {
      return {
        ...f, riskLevel: 'high',
        riskScore: 75,
        riskReason: `30日以冁E��${f.msgCount30d}件の会話があった�Eに${d}日間連絡なし`,
        riskRecommendation: '以前の会話を参考にした個別メッセージが効果的です',
      }
    }
    return {
      ...f, riskLevel: 'high',
      riskScore: 65,
      riskReason: `${d}日間連絡なし。関係が冷えてぁE��す`,
      riskRecommendation: '近況確認や季節のご挨拶を送りましょう',
    }
  }

  // ウォーム かつ 急速に冷え込んでぁE��
  if (f.status === 'warm' && d !== null && d >= 10) {
    return {
      ...f, riskLevel: 'medium',
      riskScore: 45,
      riskReason: `${d}日間連絡なし。このままコールドに移行する可能性があります`,
      riskRecommendation: '今週中に一度コンタクトを取りましょう',
    }
  }

  // ホットかつ最後が自分からだった＋返信なし
  if (f.status === 'hot' && f.last_message_direction === 'outbound' && d !== null && d >= 5) {
    return {
      ...f, riskLevel: 'medium',
      riskScore: 40,
      riskReason: `${d}日間、相手から�E返信がありません`,
      riskRecommendation: '別のアプローチで再度コンタクトを試みましょう',
    }
  }

  return null
}

export default function ChurnPage() {
  const [risks, setRisks] = useState<ChurnRiskFriend[]>([])
  const [loading, setLoading] = useState(true)
  const [filterLevel, setFilterLevel] = useState<RiskLevel | 'all'>('all')
  const [sending, setSending] = useState<Set<string>>(new Set())
  const [sent, setSent] = useState<Set<string>>(new Set())

  useEffect(() => {
    async function load() {
      const { data: friends } = await supabase.from('loku_friends').select('*')
      if (!friends) return setLoading(false)

      const since30 = new Date(Date.now() - 30 * 86400000).toISOString()
      const { data: msgs } = await supabase.from('inbox').select('friend_id').gte('received_at', since30)
      const counts: Record<string, number> = {}
      for (const m of msgs || []) counts[m.friend_id] = (counts[m.friend_id] || 0) + 1

      const scored: ScoredFriend[] = friends.map(f => ({
        ...f, msgCount30d: counts[f.id] || 0, ...calcScore(f, counts[f.id] || 0),
      }))

      const riskList = scored
        .map(computeChurnRisk)
        .filter((x): x is ChurnRiskFriend => x !== null)
        .sort((a, b) => b.riskScore - a.riskScore)

      setRisks(riskList)
      setLoading(false)
    }
    load()
  }, [])

  async function handleQuickSend(f: ChurnRiskFriend) {
    setSending(prev => new Set(prev).add(f.id))
    const msg = `お乁E��ぶりです！E{f.display_name}さん、最近いかがお過ごしですか�E�またご連絡できれば嬉しぁE��す。`
    await supabase.from('pending_sends').insert({ friend_id: f.id, message: msg })
    setSent(prev => new Set(prev).add(f.id))
    setSending(prev => { const s = new Set(prev); s.delete(f.id); return s })
  }

  const filtered = filterLevel === 'all' ? risks : risks.filter(r => r.riskLevel === filterLevel)

  const counts = { critical: 0, high: 0, medium: 0 }
  risks.forEach(r => counts[r.riskLevel]++)

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <main className="lg:ml-56 flex-1 p-8 max-w-3xl">
        {/* ヘッダー */}
        <div className="mb-8">
          <div className="flex items-center gap-2 text-muted-foreground text-sm mb-1">
            <AlertTriangle size={14} />
            <span>チャーン検知</span>
          </div>
          <h1 className="text-2xl font-bold text-foreground">チャーンリスク</h1>
          <p className="text-muted-foreground text-sm mt-1">
            関係が冷え込む前に介�Eが忁E��な友だちをAIが検知しました
          </p>
        </div>

        {loading ? (
          <div className="flex items-center gap-3 text-muted-foreground py-20 justify-center">
            <Clock size={20} className="animate-spin" />
            <span>刁E��中...</span>
          </div>
        ) : (
          <>
            {/* KPIサマリー */}
            <div className="grid grid-cols-3 gap-3 mb-6">
              {([['critical', '緊急'], ['high', '高リスク'], ['medium', '注意']] as const).map(([level, label]) => {
                const cfg = RISK_CONFIG[level]
                return (
                  <div key={level} className="bg-card rounded-2xl border p-4"
                    style={{ borderColor: counts[level] > 0 ? cfg.border : '#E5E9F0' }}>
                    <div className="flex items-start justify-between">
                      <div>
                        <p className="text-2xl font-bold" style={{ color: counts[level] > 0 ? cfg.color : '#9CA3AF' }}>
                          {counts[level]}
                        </p>
                        <p className="text-[11px] text-muted-foreground mt-0.5">{label}</p>
                      </div>
                      <cfg.Icon size={18} color={counts[level] > 0 ? cfg.color : '#9CA3AF'} />
                    </div>
                  </div>
                )
              })}
            </div>

            {risks.length === 0 ? (
              <div className="text-center py-20">
                <div className="w-16 h-16 rounded-2xl bg-line-green/10 flex items-center justify-center mx-auto mb-4">
                  <Zap size={28} className="text-line-green" />
                </div>
                <p className="font-semibold text-foreground">チャーンリスクは検知されてぁE��せん</p>
                <p className="text-sm text-muted-foreground mt-1">全ての友だちとの関係は良好な状態です</p>
              </div>
            ) : (
              <>
                {/* フィルタータチE*/}
                <div className="flex gap-2 mb-4">
                  {([['all', 'すべて', risks.length], ['critical', '緊急', counts.critical], ['high', '高リスク', counts.high], ['medium', '注意', counts.medium]] as const).map(([level, label, count]) => (
                    <button key={level}
                      onClick={() => setFilterLevel(level)}
                      className={`flex items-center gap-1.5 text-[12px] font-medium px-3 py-1.5 rounded-xl transition-all border ${
                        filterLevel === level
                          ? 'bg-foreground text-background border-foreground'
                          : 'border-border text-muted-foreground hover:border-foreground hover:text-foreground'
                      }`}>
                      {label}
                      <span className={`text-[10px] px-1.5 py-0.5 rounded-full font-bold ${
                        filterLevel === level ? 'bg-white/20' : 'bg-muted-foreground/10'
                      }`}>{count}</span>
                    </button>
                  ))}
                </div>

                {/* リスクリスチE*/}
                <div className="space-y-3">
                  {filtered.map(f => {
                    const cfg = RISK_CONFIG[f.riskLevel]
                    const isSent = sent.has(f.id)
                    const isSending = sending.has(f.id)
                    return (
                      <div key={f.id} className="bg-card rounded-2xl border p-5 transition-all"
                        style={{ borderColor: cfg.border }}>
                        <div className="flex items-start gap-4">
                          {/* リスクアイコン */}
                          <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                            style={{ background: cfg.bg }}>
                            <cfg.Icon size={18} color={cfg.color} />
                          </div>

                          {/* 惁E�� */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap mb-1">
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                                style={{ background: cfg.bg, color: cfg.color }}>
                                {cfg.label}
                              </span>
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                                style={{ background: `${STATUS_COLOR[f.status]}15`, color: STATUS_COLOR[f.status] }}>
                                {STATUS_LABEL[f.status]} {f.score}
                              </span>
                            </div>
                            <p className="font-semibold text-foreground">{f.display_name}</p>
                            <p className="text-[12px] text-muted-foreground mt-1">{f.riskReason}</p>

                            {/* 推奨アクション */}
                            <div className="mt-3 flex items-start gap-2 text-[12px]"
                              style={{ color: cfg.color }}>
                              <Zap size={13} className="shrink-0 mt-0.5" />
                              <span>{f.riskRecommendation}</span>
                            </div>
                          </div>

                          {/* アクション */}
                          <div className="flex flex-col gap-2 shrink-0">
                            <button
                              onClick={() => handleQuickSend(f)}
                              disabled={isSent || isSending}
                              className="flex items-center gap-1.5 text-[12px] font-semibold px-3 py-2 rounded-lg transition-all disabled:opacity-50"
                              style={{
                                background: isSent ? '#BBF7D0' : cfg.color,
                                color: isSent ? '#047A35' : 'white',
                              }}
                            >
                              {isSending ? <Clock size={13} className="animate-spin" /> : <MessageCircle size={13} />}
                              {isSent ? '送信済み' : isSending ? '送信中' : '連絡する'}
                            </button>
                            <Link href={`/chat/${f.id}`}
                              className="flex items-center gap-1 text-[12px] text-muted-foreground px-3 py-2 rounded-lg border border-border hover:bg-background transition-all justify-center">
                              開く <ArrowRight size={12} />
                            </Link>
                          </div>
                        </div>

                        {/* リスクスコアバ�E */}
                        <div className="mt-4 pt-4 border-t border-border">
                          <div className="flex items-center justify-between mb-1.5">
                            <span className="text-[11px] text-muted-foreground">チャーンリスクスコア</span>
                            <span className="text-[11px] font-bold" style={{ color: cfg.color }}>{f.riskScore}</span>
                          </div>
                          <div className="h-1.5 bg-background rounded-full overflow-hidden">
                            <div className="h-full rounded-full transition-all"
                              style={{ width: `${f.riskScore}%`, background: cfg.color }} />
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </>
            )}
          </>
        )}
      </main>
    </div>
  )
}