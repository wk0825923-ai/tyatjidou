'use client'

import React, { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import type { LokuFriend } from '@/lib/types'
import { Sidebar } from '../components/Sidebar'
import {
  CalendarCheck, MessageCircle, Flame, ArrowRight,
  RotateCcw, Bell, Zap, Clock
} from 'lucide-react'

type HeatStatus = 'hot' | 'warm' | 'cold' | 'dormant'
type ActionType = 'reply' | 'followup' | 'contact' | 'reactivate' | 'winback'

interface ScoredFriend extends LokuFriend {
  score: number
  status: HeatStatus
  msgCount30d: number
  daysSince: number | null
}

interface ActionItem {
  friend: ScoredFriend
  type: ActionType
  priority: number
  reason: string
  suggestedMsg: string
}

const ACTION_CONFIG: Record<ActionType, {
  label: string
  Icon: React.ElementType
  color: string
  bg: string
  border: string
}> = {
  reply:      { label: '未読返信',       Icon: Bell,        color: '#DC2626', bg: '#FEF2F2', border: '#FECACA' },
  followup:   { label: 'フォローアップ', Icon: MessageCircle, color: '#D97706', bg: '#FFFBEB', border: '#FDE68A' },
  contact:    { label: '今日連絡',       Icon: Zap,         color: '#06C755', bg: '#F0FDF4', border: '#BBF7D0' },
  reactivate: { label: '熱量維持',       Icon: Flame,       color: '#EA580C', bg: '#FFF7ED', border: '#FED7AA' },
  winback:    { label: '再活性化',       Icon: RotateCcw,   color: '#7C3AED', bg: '#F5F3FF', border: '#DDD6FE' },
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

function computeAction(f: ScoredFriend): ActionItem | null {
  const d = f.daysSince !== null ? Math.floor(f.daysSince) : null

  if (f.unread_count > 0) {
    return {
      friend: f, type: 'reply', priority: 100,
      reason: `${f.unread_count}件の未読メッセージが届いています`,
      suggestedMsg: 'ありがとうございます。確認しました',
    }
  }
  if (f.status === 'hot' && f.last_message_direction === 'inbound' && d !== null && d >= 1) {
    return {
      friend: f, type: 'followup', priority: 88,
      reason: `${d}日間返信していません。ホット顧客からのメッセージです`,
      suggestedMsg: 'お待たせしてすみません。ご連絡いただきありがとうございます',
    }
  }
  if (f.status === 'hot' && d !== null && d >= 3) {
    return {
      friend: f, type: 'contact', priority: 75,
      reason: `${d}日間連絡なし。関係維持に最適なタイミングです`,
      suggestedMsg: 'こんにちは。最近いかがお過ごしですか',
    }
  }
  if (f.status === 'warm' && d !== null && d >= 7) {
    return {
      friend: f, type: 'reactivate', priority: 60,
      reason: `${d}日間連絡なし。このままだとコールドに移行します`,
      suggestedMsg: 'お久しぶりです！その後いかがですか',
    }
  }
  if (f.status === 'cold' && f.msgCount30d > 0 && d !== null && d >= 14) {
    return {
      friend: f, type: 'winback', priority: 40,
      reason: `30日以内に${f.msgCount30d}件の会話履歴あり。再活性化の余地があります`,
      suggestedMsg: 'ご無沙汰しております。また何かお役に立てることがあればご連絡ください',
    }
  }
  return null
}

const TODAY = new Date().toLocaleDateString('ja-JP', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' })

export default function TodayPage() {
  const [items, setItems] = useState<ActionItem[]>([])
  const [loading, setLoading] = useState(true)
  const [sent, setSent] = useState<Set<string>>(new Set())
  const [sending, setSending] = useState<Set<string>>(new Set())

  useEffect(() => {
    async function load() {
      const { data: friends } = await supabase.from('loku_friends').select('*')
      if (!friends) return setLoading(false)

      const since30 = new Date(Date.now() - 30 * 86400000).toISOString()
      const { data: msgs } = await supabase
        .from('inbox')
        .select('friend_id')
        .gte('received_at', since30)

      const counts: Record<string, number> = {}
      for (const m of msgs || []) counts[m.friend_id] = (counts[m.friend_id] || 0) + 1

      const scored: ScoredFriend[] = friends.map(f => ({
        ...f,
        msgCount30d: counts[f.id] || 0,
        ...calcScore(f, counts[f.id] || 0),
      }))

      const actionItems = scored
        .map(computeAction)
        .filter((x): x is ActionItem => x !== null)
        .sort((a, b) => b.priority - a.priority)

      setItems(actionItems)
      setLoading(false)
    }
    load()
  }, [])

  async function handleSend(item: ActionItem) {
    setSending(prev => new Set(prev).add(item.friend.id))
    await supabase.from('pending_sends').insert({
      friend_id: item.friend.id,
      message: item.suggestedMsg,
    })
    setSent(prev => new Set(prev).add(item.friend.id))
    setSending(prev => { const s = new Set(prev); s.delete(item.friend.id); return s })
  }

  const byType: Record<ActionType, ActionItem[]> = {
    reply: [], followup: [], contact: [], reactivate: [], winback: [],
  }
  items.forEach(i => byType[i.type].push(i))

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <main className="lg:ml-56 flex-1 px-4 py-6 lg:p-8 max-w-3xl">
        {/* ヘッダー */}
        <div className="mb-6 lg:mb-8">
          <div className="flex items-center gap-2 text-muted-foreground text-sm mb-1">
            <CalendarCheck size={14} />
            <span>{TODAY}</span>
          </div>
          <h1 className="text-2xl font-bold text-foreground">今日のアクションリスト</h1>
          <p className="text-muted-foreground text-sm mt-1">AIが優先度順にアプローチすべき友だちをピックアップしました</p>
        </div>

        {loading ? (
          <div className="flex items-center gap-3 text-muted-foreground py-20 justify-center">
            <Clock size={20} className="animate-spin" />
            <span>読み込み中...</span>
          </div>
        ) : items.length === 0 ? (
          <div className="text-center py-20">
            <div className="w-16 h-16 rounded-2xl bg-line-green/10 flex items-center justify-center mx-auto mb-4">
              <CalendarCheck size={28} className="text-line-green" />
            </div>
            <p className="font-semibold text-foreground">今日のアクションはありません</p>
            <p className="text-sm text-muted-foreground mt-1">全ての友だちとのコミュニケーションは良好です</p>
          </div>
        ) : (
          <>
            {/* KPI */}
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4 lg:gap-3 mb-6 lg:mb-8">
              {[
                { label: '合計', count: items.length, color: '#0D1421' },
                { label: '未読返信', count: byType.reply.length, color: '#DC2626' },
                { label: 'フォロー', count: byType.followup.length + byType.contact.length, color: '#D97706' },
                { label: '再活性化', count: byType.reactivate.length + byType.winback.length, color: '#7C3AED' },
              ].map(k => (
                <div key={k.label} className="bg-card rounded-2xl p-4 border border-border">
                  <p className="text-2xl font-bold" style={{ color: k.color }}>{k.count}</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">{k.label}</p>
                </div>
              ))}
            </div>

            {/* アクションリスト*/}
            <div className="space-y-3">
              {items.map(item => {
                const cfg = ACTION_CONFIG[item.type]
                const isSent = sent.has(item.friend.id)
                const isSending = sending.has(item.friend.id)
                return (
                  <div key={item.friend.id}
                    className="bg-card rounded-2xl border p-5 transition-all"
                    style={{ borderColor: isSent ? '#BBF7D0' : cfg.border }}
                  >
                    <div className="flex items-start gap-4">
                      {/* アイコン */}
                      <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                        style={{ background: cfg.bg }}>
                        <cfg.Icon size={18} color={cfg.color} />
                      </div>

                      {/* コンチE��チE*/}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                            style={{ background: cfg.bg, color: cfg.color }}>
                            {cfg.label}
                          </span>
                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                            style={{ background: `${STATUS_COLOR[item.friend.status]}15`, color: STATUS_COLOR[item.friend.status] }}>
                            {STATUS_LABEL[item.friend.status]} {item.friend.score}
                          </span>
                        </div>
                        <p className="font-semibold text-foreground truncate">{item.friend.display_name}</p>
                        <p className="text-[12px] text-muted-foreground mt-0.5">{item.reason}</p>

                        {/* 提案メッセージ */}
                        <div className="mt-3 bg-background rounded-xl p-3 text-[12px] text-foreground border border-border">
                          <span className="text-[10px] text-muted-foreground block mb-1">提案メッセージ</span>
                          {item.suggestedMsg}
                        </div>
                      </div>

                      {/* アクションボタン */}
                      <div className="flex flex-col gap-2 shrink-0">
                        <button
                          onClick={() => handleSend(item)}
                          disabled={isSent || isSending}
                          className="flex items-center gap-1.5 text-[12px] font-semibold px-3 py-2 rounded-lg transition-all disabled:opacity-50"
                          style={{
                            background: isSent ? '#BBF7D0' : '#06C755',
                            color: isSent ? '#047A35' : 'white',
                          }}
                        >
                          {isSending ? <Clock size={13} className="animate-spin" /> : null}
                          {isSent ? '送信済み' : isSending ? '送信中...' : '送信'}
                        </button>
                        <Link href={`/chat/${item.friend.id}`}
                          className="flex items-center gap-1.5 text-[12px] text-muted-foreground px-3 py-2 rounded-lg border border-border hover:bg-background transition-all justify-center">
                          開く <ArrowRight size={12} />
                        </Link>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          </>
        )}
      </main>
    </div>
  )
}