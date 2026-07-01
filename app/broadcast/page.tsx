'use client'

import React, { useEffect, useState, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import type { LokuFriend } from '@/lib/types'
import { Sidebar } from '../components/Sidebar'
import { Radio, Flame, Thermometer, Snowflake, Moon, Check, Loader2, Send, Pencil, X, ChevronDown } from 'lucide-react'

type HeatStatus = 'hot' | 'warm' | 'cold' | 'dormant'

interface ScoredFriend extends LokuFriend {
  score: number
  status: HeatStatus
  msgCount30d: number
}

interface BroadcastRow {
  id: string
  friend_id: string
  friend_name: string
  purpose: string
  generated_message: string | null
  status: 'pending' | 'generating' | 'done' | 'sent' | 'failed'
}

const STATUS_CONFIG = {
  hot:     { label: 'ホット',   Icon: Flame,       color: '#F97316', bg: 'bg-orange-50 text-orange-600 border-orange-200' },
  warm:    { label: 'ウォーム', Icon: Thermometer,  color: '#EAB308', bg: 'bg-amber-50 text-amber-600 border-amber-200'   },
  cold:    { label: 'コールド', Icon: Snowflake,    color: '#3B82F6', bg: 'bg-blue-50 text-blue-600 border-blue-200'       },
  dormant: { label: '休眠',    Icon: Moon,         color: '#9CA3AF', bg: 'bg-gray-50 text-gray-500 border-gray-200'       },
}

function calcScore(f: LokuFriend, msgCount30d: number) {
  let s = 0
  if (f.last_message_at) {
    const d = (Date.now() - new Date(f.last_message_at).getTime()) / 86400000
    s += d <= 1 ? 40 : d <= 3 ? 35 : d <= 7 ? 25 : d <= 14 ? 18 : d <= 30 ? 10 : d <= 90 ? 4 : 0
  }
  s += msgCount30d >= 15 ? 30 : msgCount30d >= 8 ? 22 : msgCount30d >= 4 ? 14 : msgCount30d >= 2 ? 8 : msgCount30d >= 1 ? 4 : 0
  if (f.unread_count > 0) s += 20
  if (f.last_message_direction === 'inbound') s += 10
  else if (f.last_message_direction === 'outbound') s += 3
  s = Math.min(100, s)
  const status: HeatStatus = s >= 70 ? 'hot' : s >= 40 ? 'warm' : s >= 20 ? 'cold' : 'dormant'
  return { score: s, status }
}

type Step = 'setup' | 'generating' | 'preview'

export default function BroadcastPage() {
  const [friends, setFriends] = useState<ScoredFriend[]>([])
  const [loading, setLoading] = useState(true)
  const [step, setStep] = useState<Step>('setup')
  const [purpose, setPurpose] = useState('')
  const [filter, setFilter] = useState<HeatStatus | 'all'>('all')
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [rows, setRows] = useState<BroadcastRow[]>([])
  const [edited, setEdited] = useState<Record<string, string>>({})
  const [editingId, setEditingId] = useState<string | null>(null)
  const [sentIds, setSentIds] = useState<Set<string>>(new Set())
  const [sendingIds, setSendingIds] = useState<Set<string>>(new Set())

  useEffect(() => {
    async function load() {
      const { data: fs } = await supabase.from('loku_friends').select('*')
      if (!fs) return setLoading(false)
      const since30 = new Date(Date.now() - 30 * 86400000).toISOString()
      const { data: msgs } = await supabase.from('inbox').select('friend_id').gte('received_at', since30)
      const counts: Record<string, number> = {}
      for (const m of msgs || []) counts[m.friend_id] = (counts[m.friend_id] || 0) + 1
      const scored: ScoredFriend[] = fs.map(f => ({
        ...f, msgCount30d: counts[f.id] || 0, ...calcScore(f, counts[f.id] || 0),
      })).sort((a, b) => b.score - a.score)
      setFriends(scored)
      setLoading(false)
    }
    load()
  }, [])

  const filtered = filter === 'all' ? friends : friends.filter(f => f.status === filter)

  function toggleAll() {
    if (selected.size === filtered.length) {
      setSelected(new Set())
    } else {
      setSelected(new Set(filtered.map(f => f.id)))
    }
  }

  function toggleFriend(id: string) {
    setSelected(prev => {
      const s = new Set(prev)
      s.has(id) ? s.delete(id) : s.add(id)
      return s
    })
  }

  async function startGenerate() {
    if (!purpose.trim() || selected.size === 0) return
    const sid = crypto.randomUUID()
    setSessionId(sid)
    setStep('generating')

    const selectedFriends = friends.filter(f => selected.has(f.id))
    const inserts = selectedFriends.map(f => ({
      session_id: sid,
      friend_id: f.id,
      friend_name: f.display_name,
      purpose: purpose.trim(),
      status: 'pending',
    }))
    await supabase.from('personalized_broadcasts').insert(inserts)

    // リアルタイムで結果を監視
    const channel = supabase
      .channel(`broadcast-${sid}`)
      .on('postgres_changes', {
        event: 'UPDATE', schema: 'public', table: 'personalized_broadcasts',
        filter: `session_id=eq.${sid}`,
      }, (payload) => {
        setRows(prev => prev.map(r => r.id === payload.new.id ? payload.new as BroadcastRow : r))
      })
      .subscribe()

    const { data } = await supabase
      .from('personalized_broadcasts')
      .select('*')
      .eq('session_id', sid)
      .order('created_at')
    setRows(data as BroadcastRow[] || [])
    setStep('generating')

    return () => { supabase.removeChannel(channel) }
  }

  // 生成完了チェック
  useEffect(() => {
    if (step !== 'generating' || rows.length === 0) return
    const allDone = rows.every(r => r.status === 'done' || r.status === 'failed')
    if (allDone) setStep('preview')
  }, [rows, step])

  // ポーリング（Realtimeが届かない場合のバックアップ）
  useEffect(() => {
    if (step !== 'generating' || !sessionId) return
    const timer = setInterval(async () => {
      const { data } = await supabase
        .from('personalized_broadcasts')
        .select('*')
        .eq('session_id', sessionId)
      if (data) setRows(data as BroadcastRow[])
    }, 3000)
    return () => clearInterval(timer)
  }, [step, sessionId])

  async function sendOne(row: BroadcastRow) {
    const msg = edited[row.id] ?? row.generated_message ?? ''
    if (!msg.trim()) return
    setSendingIds(prev => new Set(prev).add(row.id))
    await supabase.from('pending_sends').insert({ friend_id: row.friend_id, message: msg })
    await supabase.from('personalized_broadcasts').update({ status: 'sent' }).eq('id', row.id)
    setSentIds(prev => new Set(prev).add(row.id))
    setSendingIds(prev => { const s = new Set(prev); s.delete(row.id); return s })
  }

  async function sendAll() {
    const sendable = rows.filter(r => r.status === 'done' && !sentIds.has(r.id))
    for (const row of sendable) await sendOne(row)
  }

  const doneCount = rows.filter(r => r.status === 'done' || r.status === 'failed').length
  const sentCount = sentIds.size

  return (
    <div className="flex min-h-screen bg-background">
      <Sidebar />
      <main className="lg:ml-56 flex-1 px-4 py-6 lg:p-8 max-w-4xl">
        {/* ヘッダー */}
        <div className="mb-6 lg:mb-8">
          <div className="flex items-center gap-2 text-muted-foreground text-sm mb-1">
            <Radio size={14} />
            <span>AI パーソナル配信</span>
          </div>
          <h1 className="text-2xl font-bold text-foreground">パーソナライズ一斉配信</h1>
          <p className="text-muted-foreground text-sm mt-1">
            AIが各友だちの会話履歴を読み込み、一人ひとりに合わせたメッセージを自動生成します
          </p>
        </div>

        {/* スチE��プインジケーター */}
        <div className="flex items-center gap-0 mb-8">
          {[
            { n: 1, label: '設定' },
            { n: 2, label: 'AI生成中' },
            { n: 3, label: '確認・送信' },
          ].map((s, i) => {
            const stepNum = step === 'setup' ? 1 : step === 'generating' ? 2 : 3
            const done = stepNum > s.n
            const active = stepNum === s.n
            return (
              <React.Fragment key={s.n}>
                <div className="flex items-center gap-2">
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-[12px] font-bold transition-all ${
                    done ? 'bg-line-green text-white' : active ? 'bg-[#0D1421] text-white' : 'bg-border text-muted-foreground'
                  }`}>
                    {done ? <Check size={13} /> : s.n}
                  </div>
                  <span className={`text-[12px] font-medium ${active ? 'text-foreground' : 'text-muted-foreground'}`}>{s.label}</span>
                </div>
                {i < 2 && <div className="flex-1 h-px bg-border mx-3 max-w-12" />}
              </React.Fragment>
            )
          })}
        </div>

        {/* ── スチE��チE: 設宁E── */}
        {step === 'setup' && (
          <div className="space-y-6">
            {/* 目皁E�E劁E*/}
            <div className="bg-card rounded-2xl border border-border p-6">
              <label className="block text-sm font-semibold text-foreground mb-2">
                配信の目皁E<span className="text-red-500">*</span>
              </label>
              <textarea
                value={purpose}
                onChange={e => setPurpose(e.target.value)}
                placeholder="例）先週ご購入いただいたお客様にお礼と使い心地を確認したい&#10;例）3ヶ月以上連絡していない方に近況確認と新サービスのご案内をしたい"
                className="w-full h-28 bg-background border border-border rounded-xl p-3 text-sm text-foreground resize-none focus:outline-none focus:ring-2 focus:ring-line-green/30 placeholder:text-muted-foreground"
              />
              <p className="text-[11px] text-muted-foreground mt-2">
                AIはこの目的と友だちの会話履歴を組み合わせて、個別のメッセージを生成します
              </p>
            </div>

            {/* 友だち選抁E*/}
            <div className="bg-card rounded-2xl border border-border p-6">
              <div className="flex flex-col gap-3 mb-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-foreground">送信先を選択</p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">{selected.size}人選択中</p>
                </div>
                {/* フィルター */}
                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
                  {(['all', 'hot', 'warm', 'cold', 'dormant'] as const).map(f => {
                    const cfg = f === 'all' ? null : STATUS_CONFIG[f]
                    return (
                      <button key={f}
                        onClick={() => setFilter(f)}
                        className={`text-[11px] px-2.5 py-1 rounded-lg font-medium border transition-all ${
                          filter === f ? 'border-foreground text-foreground bg-background' : 'border-transparent text-muted-foreground hover:bg-background'
                        }`}>
                        {f === 'all' ? 'すべて' : cfg!.label}
                      </button>
                    )
                  })}
                </div>
              </div>

              {loading ? (
                <div className="flex items-center gap-2 text-muted-foreground py-6 justify-center text-sm">
                  <Loader2 size={16} className="animate-spin" />読み込み中
                </div>
              ) : (
                <>
                  <button onClick={toggleAll} className="flex items-center gap-2 text-[12px] text-muted-foreground mb-3 hover:text-foreground">
                    <div className={`w-4 h-4 rounded border flex items-center justify-center transition-all ${
                      selected.size === filtered.length && filtered.length > 0 ? 'bg-line-green border-line-green' : 'border-border'
                    }`}>
                      {selected.size === filtered.length && filtered.length > 0 && <Check size={10} color="white" />}
                    </div>
                    すべて選択
                  </button>
                  <div className="space-y-1.5 max-h-72 overflow-y-auto">
                    {filtered.map(f => {
                      const cfg = STATUS_CONFIG[f.status]
                      const isSelected = selected.has(f.id)
                      return (
                        <div key={f.id}
                          onClick={() => toggleFriend(f.id)}
                          className={`flex items-center gap-3 p-3 rounded-xl cursor-pointer transition-all border ${
                            isSelected ? 'border-line-green bg-[#F0FDF4]' : 'border-transparent hover:bg-background'
                          }`}>
                          <div className={`w-4 h-4 rounded border flex items-center justify-center shrink-0 transition-all ${
                            isSelected ? 'bg-line-green border-line-green' : 'border-border'
                          }`}>
                            {isSelected && <Check size={10} color="white" />}
                          </div>
                          <div className="w-8 h-8 rounded-full bg-muted-foreground/20 flex items-center justify-center text-[13px] font-bold text-muted-foreground shrink-0">
                            {f.display_name.charAt(0)}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="text-[13px] font-medium text-foreground truncate">{f.display_name}</p>
                            <p className="text-[11px] text-muted-foreground truncate">{f.last_message_preview || 'メッセージなし'}</p>
                          </div>
                          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${cfg.bg}`}>
                            {cfg.label}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                </>
              )}
            </div>

            <button
              onClick={startGenerate}
              disabled={!purpose.trim() || selected.size === 0}
              className="w-full flex items-center justify-center gap-2 py-3.5 rounded-2xl font-semibold text-white transition-all disabled:opacity-40"
              style={{ background: 'linear-gradient(135deg, #06C755 0%, #04A844 100%)' }}
            >
              <Radio size={18} />
              {selected.size}人へのAIメッセージを生成する
            </button>
          </div>
        )}

        {/* ── スチE��チE: 生�E中 ── */}
        {step === 'generating' && (
          <div className="bg-card rounded-2xl border border-border p-8">
            <div className="flex items-center gap-3 mb-6">
              <Loader2 size={20} className="animate-spin text-line-green" />
              <div>
                <p className="font-semibold text-foreground">AIがメチE��ージを生成中...</p>
                <p className="text-[12px] text-muted-foreground mt-0.5">{doneCount}/{rows.length}件完了</p>
              </div>
            </div>
            {/* プログレスバ�E */}
            <div className="h-2 bg-background rounded-full overflow-hidden mb-6">
              <div className="h-full bg-line-green rounded-full transition-all"
                style={{ width: `${rows.length > 0 ? (doneCount / rows.length) * 100 : 0}%` }} />
            </div>
            <div className="space-y-2">
              {rows.map(row => (
                <div key={row.id} className="flex items-center gap-3 py-2 border-b border-border last:border-0">
                  <div className="w-5 h-5 shrink-0">
                    {row.status === 'done' ? <Check size={16} className="text-line-green" />
                     : row.status === 'failed' ? <X size={16} className="text-red-500" />
                     : <Loader2 size={16} className="animate-spin text-muted-foreground" />}
                  </div>
                  <span className="text-[13px] text-foreground">{row.friend_name}</span>
                  <span className={`text-[11px] ml-auto ${
                    row.status === 'done' ? 'text-line-green' : row.status === 'failed' ? 'text-red-500' : 'text-muted-foreground'
                  }`}>
                    {row.status === 'done' ? '完了' : row.status === 'failed' ? '失敗' : '生成中...'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ── スチE��チE: プレビュー�E�E��信 ── */}
        {step === 'preview' && (
          <div className="space-y-4">
            {/* 一括送信バ�E */}
            <div className="bg-card rounded-2xl border border-border p-4 flex items-center justify-between">
              <div>
                <p className="font-semibold text-foreground text-sm">
                  {rows.filter(r => r.status === 'done').length}件のメチE��ージが生成されました
                </p>
                <p className="text-[11px] text-muted-foreground mt-0.5">
                  内容を確認してから送信してください
                </p>
              </div>
              <button
                onClick={sendAll}
                disabled={sentCount === rows.filter(r => r.status === 'done').length}
                className="flex items-center gap-2 px-5 py-2.5 rounded-xl font-semibold text-white text-sm transition-all disabled:opacity-40"
                style={{ background: 'linear-gradient(135deg, #06C755 0%, #04A844 100%)' }}
              >
                <Send size={15} />
                全員に送信
              </button>
            </div>

            {rows.map(row => {
              const isSent = sentIds.has(row.id)
              const isSending = sendingIds.has(row.id)
              const isEditing = editingId === row.id
              const msg = edited[row.id] ?? row.generated_message ?? ''

              return (
                <div key={row.id} className={`bg-card rounded-2xl border p-5 transition-all ${
                  isSent ? 'border-line-green/40 opacity-70' : 'border-border'
                }`}>
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-full bg-muted-foreground/20 flex items-center justify-center text-[12px] font-bold text-muted-foreground">
                        {row.friend_name.charAt(0)}
                      </div>
                      <span className="font-semibold text-foreground text-sm">{row.friend_name}</span>
                    </div>
                    {isSent && (
                      <span className="text-[11px] text-line-green font-semibold flex items-center gap-1">
                        <Check size={12} /> 送信済み
                      </span>
                    )}
                    {row.status === 'failed' && (
                      <span className="text-[11px] text-red-500">生成失敗</span>
                    )}
                  </div>

                  {row.status === 'done' && (
                    <>
                      {isEditing ? (
                        <textarea
                          value={msg}
                          onChange={e => setEdited(prev => ({ ...prev, [row.id]: e.target.value }))}
                          className="w-full h-24 bg-background border border-line-green/50 rounded-xl p-3 text-sm text-foreground resize-none focus:outline-none focus:ring-2 focus:ring-line-green/30"
                          autoFocus
                        />
                      ) : (
                        <div className="bg-[#EBF9F2] rounded-xl p-4 text-sm text-foreground">
                          {msg}
                        </div>
                      )}

                      <div className="flex items-center gap-2 mt-3">
                        <button
                          onClick={() => setEditingId(isEditing ? null : row.id)}
                          className="flex items-center gap-1.5 text-[12px] text-muted-foreground px-3 py-1.5 rounded-lg border border-border hover:bg-background transition-all"
                        >
                          <Pencil size={12} />
                          {isEditing ? '完了' : '編集'}
                        </button>
                        <button
                          onClick={() => sendOne(row)}
                          disabled={isSent || isSending || !msg.trim()}
                          className="flex items-center gap-1.5 text-[12px] font-semibold px-3 py-1.5 rounded-lg transition-all ml-auto disabled:opacity-40"
                          style={{ background: '#06C755', color: 'white' }}
                        >
                          {isSending ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />}
                          {isSending ? '送信中...' : isSent ? '送信済み' : '送信'}
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )
            })}

            <button
              onClick={() => { setStep('setup'); setRows([]); setSessionId(null); setSentIds(new Set()); setEdited({}) }}
              className="w-full py-3 text-sm text-muted-foreground hover:text-foreground border border-border rounded-2xl transition-all"
            >
              新しい配信を作成
            </button>
          </div>
        )}
      </main>
    </div>
  )
}