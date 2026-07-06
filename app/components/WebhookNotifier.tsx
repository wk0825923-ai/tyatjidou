'use client'

import React, { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase'

const EVENT_LABELS: Record<string, { emoji: string; text: string }> = {
  'friend.followed':       { emoji: '👋', text: '新しい友だちが追加されました' },
  'friend.unfollowed':     { emoji: '👤', text: '友だちが解除されました' },
  'message.received':      { emoji: '💬', text: '新しいメッセージが届きました' },
  'member.registered':     { emoji: '🎉', text: '新しい会員が登録しました' },
  'member.tier_changed':   { emoji: '⭐', text: '会員ランクが変わりました' },
  'member.points_added':   { emoji: '🪙', text: 'ポイントが付与されました' },
  'member.visited':        { emoji: '🏪', text: '来店が記録されました' },
  'reservation.created':   { emoji: '📅', text: '予約が作成されました' },
  'reservation.updated':   { emoji: '📝', text: '予約が更新されました' },
  'reservation.cancelled': { emoji: '❌', text: '予約がキャンセルされました' },
  'form.submitted':        { emoji: '📋', text: 'フォームが送信されました' },
  'payment.succeeded':     { emoji: '💳', text: '決済が完了しました' },
  'payment.refunded':      { emoji: '↩️', text: '返金が処理されました' },
  'payment.failed':        { emoji: '⚠️', text: '決済に失敗しました' },
}

interface Toast {
  id: string
  emoji: string
  text: string
  name?: string
}

export function WebhookNotifier() {
  const [toasts, setToasts] = useState<Toast[]>([])

  useEffect(() => {
    const channel = supabase
      .channel('webhook-events')
      .on('postgres_changes', {
        event: 'INSERT',
        schema: 'public',
        table: 'webhook_events',
      }, (payload) => {
        const row = payload.new as { event_type: string; payload: Record<string, unknown> }
        const label = EVENT_LABELS[row.event_type] ?? { emoji: '🔔', text: row.event_type }
        const name = (row.payload?.friend as Record<string, unknown>)?.display_name as string | undefined

        const toast: Toast = { id: crypto.randomUUID(), ...label, name }
        setToasts(prev => [...prev, toast])
        setTimeout(() => setToasts(prev => prev.filter(t => t.id !== toast.id)), 4000)
        // マスコットバッジを増やす
        window.dispatchEvent(new CustomEvent('webhook-notification'))
      })
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [])

  if (toasts.length === 0) return null

  return (
    <div className="fixed top-14 right-3 z-50 flex flex-col gap-2 lg:top-4">
      {toasts.map(t => (
        <div key={t.id}
          className="flex items-center gap-3 bg-card border border-border rounded-2xl px-4 py-3 shadow-lg animate-fade-in min-w-[220px]"
        >
          <span className="text-xl leading-none">{t.emoji}</span>
          <div>
            <p className="text-[13px] font-semibold text-foreground">{t.text}</p>
            {t.name && <p className="text-[11px] text-muted-foreground mt-0.5">{t.name}</p>}
          </div>
        </div>
      ))}
    </div>
  )
}
