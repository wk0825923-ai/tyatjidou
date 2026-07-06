'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import type { InboxMessage, LokuFriend, FriendInsight } from '@/lib/types'
import { Sparkles, ChevronDown, ChevronUp, RefreshCw, Loader2, Tag, ArrowRight, AlertCircle } from 'lucide-react'

// ── インサイトパネル ──────────────────────────────────────
function InsightPanel({
  friendId, friendName,
}: { friendId: string; friendName: string }) {
  const [open, setOpen] = useState(false)
  const [insight, setInsight] = useState<FriendInsight | null>(null)
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    supabase
      .from('friend_insights')
      .select('*')
      .eq('friend_id', friendId)
      .maybeSingle()
      .then(({ data }) => { if (data) setInsight(data as FriendInsight) })
  }, [friendId])

  async function generate() {
    setLoading(true)
    const { data: existing } = await supabase
      .from('friend_insights')
      .select('id')
      .eq('friend_id', friendId)
      .maybeSingle()

    let row: FriendInsight
    if (existing) {
      const { data } = await supabase
        .from('friend_insights')
        .update({ status: 'pending', summary: null, next_step: null, caution: null, tags: [] })
        .eq('id', existing.id)
        .select()
        .single()
      row = data as FriendInsight
    } else {
      const { data } = await supabase
        .from('friend_insights')
        .insert({ friend_id: friendId })
        .select()
        .single()
      row = data as FriendInsight
    }
    setInsight(row)

    // Realtime監視
    const channel = supabase
      .channel(`insight-${row.id}`)
      .on('postgres_changes', {
        event: 'UPDATE', schema: 'public', table: 'friend_insights',
        filter: `id=eq.${row.id}`,
      }, (payload) => {
        const updated = payload.new as FriendInsight
        setInsight(updated)
        if (updated.status === 'done' || updated.status === 'failed') {
          setLoading(false)
          channel.unsubscribe()
        }
      })
      .subscribe()

    // タイムアウト
    setTimeout(() => {
      setLoading(false)
      channel.unsubscribe()
    }, 90000)
  }

  const isGenerating = loading || insight?.status === 'pending' || insight?.status === 'generating'
  const isDone = insight?.status === 'done'

  return (
    <div className="border-b border-[#E5E9F0]">
      <button
        onClick={() => setOpen(o => !o)}
        className="w-full flex items-center gap-2 px-4 py-2.5 text-[12px] font-semibold transition-colors hover:bg-[#F3F5F8]"
        style={{ color: isDone ? '#047A35' : '#6B7280', background: isDone ? '#F0FDF4' : undefined }}
      >
        <Sparkles size={13} />
        <span>AIインサイト {isDone && insight?.generated_at ? `（${new Date(insight.generated_at).toLocaleDateString('ja-JP')}生成）` : ''}</span>
        {open ? <ChevronUp size={13} className="ml-auto" /> : <ChevronDown size={13} className="ml-auto" />}
      </button>

      {open && (
        <div className="px-4 pb-4 pt-1 bg-white">
          {!insight || insight.status === 'failed' ? (
            <div className="text-center py-4">
              <p className="text-[12px] text-muted-foreground mb-3">
                {insight?.status === 'failed'
                  ? 'インサイトの生成に失敗しました'
                  : `${friendName}さんとの関係をAIが分析します`}
              </p>
              <button
                onClick={generate}
                disabled={isGenerating}
                className="flex items-center gap-2 text-[12px] font-semibold px-4 py-2 rounded-xl mx-auto transition-all"
                style={{ background: '#EBF9F2', color: '#047A35' }}
              >
                <Sparkles size={13} />
                {isGenerating ? '生成中...' : insight?.status === 'failed' ? '再生成' : '分析を開始'}
              </button>
            </div>
          ) : isGenerating ? (
            <div className="flex items-center gap-3 py-4 text-[12px] text-muted-foreground">
              <Loader2 size={15} className="animate-spin text-line-green shrink-0" />
              <span>会話履歴を読み込んで分析中です...</span>
            </div>
          ) : (
            <div className="space-y-3">
              {/* サマリー */}
              <div className="bg-[#F0FDF4] rounded-xl p-3">
                <p className="text-[10px] font-bold text-[#047A35] mb-1">関係性サマリー</p>
                <p className="text-[12px] text-foreground leading-relaxed">{insight.summary}</p>
              </div>

              {/* 次のステップ */}
              {insight.next_step && (
                <div className="flex items-start gap-2 bg-background rounded-xl p-3">
                  <ArrowRight size={13} className="text-line-green mt-0.5 shrink-0" />
                  <div>
                    <p className="text-[10px] font-bold text-muted-foreground mb-0.5">次のアクション</p>
                    <p className="text-[12px] text-foreground">{insight.next_step}</p>
                  </div>
                </div>
              )}

              {/* 注意点 */}
              {insight.caution && (
                <div className="flex items-start gap-2 bg-amber-50 rounded-xl p-3">
                  <AlertCircle size={13} className="text-amber-500 mt-0.5 shrink-0" />
                  <div>
                    <p className="text-[10px] font-bold text-amber-600 mb-0.5">注意点</p>
                    <p className="text-[12px] text-foreground">{insight.caution}</p>
                  </div>
                </div>
              )}

              {/* タグ */}
              {insight.tags && insight.tags.length > 0 && (
                <div className="flex items-center gap-1.5 flex-wrap">
                  <Tag size={11} className="text-muted-foreground" />
                  {insight.tags.map(tag => (
                    <span key={tag} className="text-[10px] px-2 py-0.5 rounded-full bg-[#EBF9F2] text-[#047A35] font-medium border border-[#C8F2DC]">
                      {tag}
                    </span>
                  ))}
                </div>
              )}

              {/* 再生成 */}
              <button
                onClick={generate}
                disabled={isGenerating}
                className="flex items-center gap-1.5 text-[11px] text-muted-foreground hover:text-foreground transition-colors mt-1"
              >
                <RefreshCw size={11} />
                インサイトを更新
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ── メインページ ──────────────────────────────────────────
export default function ChatPage() {
  const params = useParams()
  const friendId = params.friendId as string

  const [friend, setFriend] = useState<LokuFriend | null>(null)
  const [messages, setMessages] = useState<InboxMessage[]>([])
  const [reply, setReply] = useState('')
  const [suggestion, setSuggestion] = useState('')
  const [loading, setLoading] = useState(true)
  const [suggesting, setSuggesting] = useState(false)
  const [sending, setSending] = useState(false)
  const [sentNotice, setSentNotice] = useState('')
  const bottomRef = useRef<HTMLDivElement>(null)
  const activeIntervals = useRef<Set<ReturnType<typeof setInterval>>>(new Set())

  useEffect(() => { fetchData() }, [friendId])
  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages])
  useEffect(() => () => { activeIntervals.current.forEach(clearInterval) }, [])

  async function fetchData() {
    setLoading(true)
    const [{ data: friendData }, { data: msgData }] = await Promise.all([
      supabase.from('loku_friends').select('*').eq('id', friendId).single(),
      supabase.from('inbox').select('*').eq('friend_id', friendId).order('received_at', { ascending: true }),
    ])
    setFriend(friendData)
    setMessages(msgData || [])
    setLoading(false)
    await supabase.from('loku_friends').update({ unread_count: 0 }).eq('id', friendId)
  }

  function lastPendingInbound() {
    const pending = messages.filter(m => m.direction === 'inbound' && m.status === 'pending')
    return pending[pending.length - 1] ?? null
  }

  async function handleSuggest() {
    setSuggesting(true)
    setSuggestion('')

    const { data: req, error } = await supabase
      .from('suggestion_requests')
      .insert({ friend_id: friendId })
      .select()
      .single()

    if (error || !req) {
      setSuggestion('エラー: 返信案の生成に失敗しました')
      setSuggesting(false)
      return
    }

    const timeout = setTimeout(() => {
      setSuggestion('タイムアウト。デーモンが起動しているか確認してください。')
      setSuggesting(false)
      channel.unsubscribe()
    }, 60000)

    const channel = supabase
      .channel(`suggestion-${req.id}`)
      .on('postgres_changes', {
        event: 'UPDATE', schema: 'public', table: 'suggestion_requests',
        filter: `id=eq.${req.id}`,
      }, (payload) => {
        const updated = payload.new as { status: string; suggestion: string | null }
        if (updated.status === 'done' && updated.suggestion) {
          clearTimeout(timeout)
          setSuggestion(updated.suggestion)
          setReply(updated.suggestion)
          setSuggesting(false)
          channel.unsubscribe()
        } else if (updated.status === 'failed') {
          clearTimeout(timeout)
          setSuggestion('AI返信案の生成に失敗しました。')
          setSuggesting(false)
          channel.unsubscribe()
        }
      })
      .subscribe()
  }

  async function handleSend() {
    const text = reply.trim()
    if (!text) return
    setSending(true)
    setSentNotice('')

    const pending = lastPendingInbound()
    const res = await fetch('/api/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        friendId,
        message: text,
        inboxId: pending?.id ?? null,
        question: pending?.message ?? null,
      }),
    })
    const data = await res.json()

    if (data.success) {
      setMessages(prev => [
        ...prev,
        {
          id: `local-${Date.now()}`,
          friend_id: friendId,
          message: text,
          direction: 'outbound',
          status: 'replied',
          received_at: new Date().toISOString(),
          created_at: new Date().toISOString(),
        },
      ])
      setReply('')
      setSuggestion('')
      setSentNotice('送信中...')
      pollSendStatus(data.id)
    } else {
      setSentNotice('エラー: ' + (data.error || '送信に失敗しました'))
    }
    setSending(false)
  }

  function pollSendStatus(pendingSendId: string) {
    const start = Date.now()
    const interval = setInterval(async () => {
      const { data } = await supabase.from('pending_sends').select('status').eq('id', pendingSendId).single()
      const done = data?.status === 'sent' || data?.status === 'failed' || Date.now() - start > 120000
      if (data?.status === 'sent') setSentNotice('✓ LINEに送信しました')
      else if (data?.status === 'failed') setSentNotice('✗ 送信失敗。ローカルデーモンが起動しているか確認してください')
      else if (Date.now() - start > 120000) setSentNotice('送信待ち中（デーモン未起動の可能性があります）')
      if (done) { clearInterval(interval); activeIntervals.current.delete(interval) }
    }, 2000)
    activeIntervals.current.add(interval)
  }

  function formatTime(dateStr: string) {
    return new Date(dateStr).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' })
  }

  function formatDateHeader(dateStr: string) {
    const d = new Date(dateStr)
    const today = new Date()
    if (d.toDateString() === today.toDateString()) return '今日'
    return d.toLocaleDateString('ja-JP', { month: 'long', day: 'numeric' })
  }

  const grouped: { date: string; messages: InboxMessage[] }[] = []
  for (const msg of messages) {
    const day = msg.received_at.slice(0, 10)
    const last = grouped[grouped.length - 1]
    if (last && last.date === day) last.messages.push(msg)
    else grouped.push({ date: day, messages: [msg] })
  }

  if (loading) {
    return (
      <div className="lg:ml-56 min-h-screen flex items-center justify-center bg-[#F3F5F8]">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-[#06C755] border-t-transparent rounded-full animate-spin mx-auto mb-3" />
          <p className="text-sm text-[#9CA0B0]">読み込み中...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="lg:ml-56 flex-1 bg-[#F3F5F8] flex flex-col min-h-screen">
      {/* ヘッダー */}
      <div className="bg-white sticky top-14 lg:top-0 z-10 shadow-[0_1px_4px_rgba(13,20,33,0.06)]">
        <div className="px-4 py-3 flex items-center gap-3 border-b border-[#E5E9F0]">
          <Link href="/"
            className="w-8 h-8 flex items-center justify-center rounded-lg bg-[#F3F5F8] text-[#5C6480] hover:bg-[#E5E9F0] transition-colors">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <path d="M15 19l-7-7 7-7" />
            </svg>
          </Link>

          {friend?.picture_url ? (
            <img src={friend.picture_url} alt={friend.display_name}
              className="w-9 h-9 rounded-full object-cover ring-2 ring-[#E5E9F0]" />
          ) : (
            <div className="w-9 h-9 rounded-full flex items-center justify-center font-bold text-white text-sm shrink-0"
              style={{ background: 'linear-gradient(135deg, #06C755, #04A844)' }}>
              {friend?.display_name[0]}
            </div>
          )}

          <div className="flex-1 min-w-0">
            <p className="font-semibold text-[#0D1421] text-sm">{friend?.display_name}</p>
            <p className="text-xs text-[#9CA0B0]">LINE友だち · {messages.length}件</p>
          </div>
        </div>

        {/* インサイトパネル */}
        {friend && <InsightPanel friendId={friendId} friendName={friend.display_name} />}
      </div>

      {/* メッセージエリア */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-4xl mb-3">💬</p>
            <p className="text-sm text-[#9CA0B0]">メッセージ履歴がありません</p>
          </div>
        ) : (
          grouped.map(group => (
            <div key={group.date}>
              <div className="flex items-center gap-3 mb-4">
                <div className="flex-1 h-px bg-[#E5E9F0]" />
                <span className="text-xs text-[#9CA0B0] font-medium px-2">{formatDateHeader(group.date)}</span>
                <div className="flex-1 h-px bg-[#E5E9F0]" />
              </div>
              <div className="space-y-2">
                {group.messages.map(msg => (
                  <div key={msg.id} className={`flex ${msg.direction === 'outbound' ? 'justify-end' : 'justify-start'}`}>
                    {msg.direction === 'inbound' && (
                      <div className="w-7 h-7 rounded-full flex items-center justify-center font-bold text-white text-xs shrink-0 mr-2 self-end mb-1"
                        style={{ background: 'linear-gradient(135deg, #06C755, #04A844)' }}>
                        {friend?.display_name[0]}
                      </div>
                    )}
                    <div className={`max-w-xs lg:max-w-md ${msg.direction === 'outbound' ? 'items-end' : 'items-start'} flex flex-col`}>
                      <div className={`px-4 py-2.5 rounded-2xl ${
                        msg.direction === 'outbound'
                          ? 'rounded-br-sm text-white'
                          : 'rounded-bl-sm bg-white border border-[#E5E9F0] text-[#0D1421]'
                      }`}
                        style={msg.direction === 'outbound' ? { background: 'linear-gradient(135deg, #06C755, #04A844)' } : undefined}>
                        <p className="text-sm leading-relaxed">{msg.message}</p>
                      </div>
                      <p className="text-[10px] mt-1 text-[#9CA0B0]">{formatTime(msg.received_at)}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))
        )}
        <div ref={bottomRef} />
      </div>

      {/* AI返信案 */}
      {suggestion && (
        <div className="mx-4 mb-2 p-4 rounded-2xl border"
          style={{ background: '#EBF9F2', borderColor: '#C8F2DC' }}>
          <div className="flex items-center gap-2 mb-2">
            <div className="w-5 h-5 rounded-full flex items-center justify-center" style={{ background: '#06C755' }}>
              <span className="text-white text-xs font-bold">AI</span>
            </div>
            <p className="text-xs font-semibold" style={{ color: '#047A35' }}>AI返信案</p>
          </div>
          <p className="text-sm leading-relaxed text-[#0D1421]">{suggestion}</p>
        </div>
      )}

      {/* 送信通知 */}
      {sentNotice && (
        <div className={`mx-4 mb-2 px-4 py-2.5 rounded-xl text-sm font-medium border ${
          sentNotice.startsWith('エラー') || sentNotice.startsWith('✗')
            ? 'bg-red-50 text-red-700 border-red-200'
            : sentNotice.startsWith('✓')
            ? 'border-[#C8F2DC] text-[#047A35]'
            : 'bg-amber-50 text-amber-700 border-amber-200'
        }`}
          style={sentNotice.startsWith('✓') ? { background: '#EBF9F2' } : undefined}>
          {sentNotice}
        </div>
      )}

      {/* 入力エリア */}
      <div className="bg-white border-t border-[#E5E9F0] p-4">
        <div className="flex items-end gap-3">
          <textarea
            value={reply}
            onChange={e => setReply(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) handleSend() }}
            placeholder="返信を入力... (Ctrl+Enter で送信)"
            rows={3}
            className="flex-1 border border-[#E5E9F0] rounded-xl px-4 py-3 text-sm resize-none focus:outline-none focus:border-[#06C755] text-[#0D1421] placeholder-[#9CA0B0] transition-colors"
            style={{ background: '#F3F5F8' }}
          />
          <div className="flex flex-col gap-2">
            <button
              onClick={handleSuggest}
              disabled={suggesting}
              className="px-4 py-2.5 text-sm font-semibold rounded-xl border transition-all disabled:opacity-50 whitespace-nowrap"
              style={{ background: '#EFF6FF', borderColor: '#BFDBFE', color: '#2563EB' }}>
              {suggesting ? (
                <span className="flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
                  生成中
                </span>
              ) : '✨ AI返信案'}
            </button>
            <button
              onClick={handleSend}
              disabled={sending || !reply.trim()}
              className="px-4 py-2.5 text-sm font-semibold rounded-xl text-white transition-all disabled:opacity-40"
              style={{ background: '#06C755' }}>
              {sending ? (
                <span className="flex items-center gap-1.5">
                  <span className="w-3.5 h-3.5 border-2 border-white/50 border-t-white rounded-full animate-spin" />
                  送信中
                </span>
              ) : (
                <span className="flex items-center gap-1.5">
                  送信
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                    <line x1="22" y1="2" x2="11" y2="13" /><polygon points="22 2 15 22 11 13 2 9 22 2" />
                  </svg>
                </span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
