'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { supabase } from '@/lib/supabase'
import type { MessagePair } from '@/lib/types'
import { Sidebar } from '../components/Sidebar'

export default function PairsPage() {
  const [pairs, setPairs] = useState<MessagePair[]>([])
  const [loading, setLoading] = useState(true)
  const [pendingCount, setPendingCount] = useState(0)

  useEffect(() => {
    Promise.all([fetchPairs(), fetchPendingCount()])
  }, [])

  async function fetchPairs() {
    const { data } = await supabase
      .from('message_pairs')
      .select('*')
      .order('created_at', { ascending: false })
    setPairs(data || [])
    setLoading(false)
  }

  async function fetchPendingCount() {
    const { count } = await supabase
      .from('pending_sends')
      .select('*', { count: 'exact', head: true })
      .eq('status', 'pending')
    setPendingCount(count || 0)
  }

  const autoTarget = 100
  const progress = Math.min(100, (pairs.length / autoTarget) * 100)
  const remaining = Math.max(0, autoTarget - pairs.length)

  const stage = pairs.length >= 100 ? 'ready' : pairs.length >= 50 ? 'growing' : 'collecting'
  const stageConfig = {
    ready:      { label: '自動返信可能',  emoji: '🤖', color: '#06C755', bg: '#EBF9F2', border: '#C8F2DC' },
    growing:    { label: '成長中',       emoji: '🌱', color: '#EAB308', bg: '#FFFBEB', border: '#FDE68A' },
    collecting: { label: 'データ蓄積中', emoji: '📝', color: '#3B82F6', bg: '#EFF6FF', border: '#BFDBFE' },
  }[stage]

  return (
    <div className="flex min-h-screen bg-[#F3F5F8]">
      <Sidebar />

      <main className="flex-1 lg:ml-56 min-w-0">
        {/* ヘッダー */}
        <div className="sticky top-14 lg:top-0 z-20 bg-white border-b border-[#E5E9F0] px-6 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-[15px] font-bold text-[#0D1421]">Q&Aペア</h1>
            <p className="text-xs text-[#9CA0B0] mt-0.5">自動返信の学習データ</p>
          </div>
          <div className="flex items-center gap-2 px-4 py-2 rounded-xl border font-semibold text-sm"
            style={{ background: stageConfig.bg, borderColor: stageConfig.border, color: stageConfig.color }}>
            {stageConfig.emoji} {stageConfig.label}
          </div>
        </div>

        <div className="px-6 py-6 max-w-4xl">
          {/* 統計カード */}
          <div className="grid grid-cols-3 gap-3 mb-5">
            <div className="bg-white rounded-2xl border border-[#E5E9F0] p-4 text-center shadow-[0_1px_4px_rgba(13,20,33,0.06)]">
              <p className="text-2xl font-black" style={{ color: '#06C755' }}>{pairs.length}</p>
              <p className="text-xs text-[#9CA0B0] mt-1 font-medium">Q&Aペア</p>
            </div>
            <div className="bg-white rounded-2xl border border-[#E5E9F0] p-4 text-center shadow-[0_1px_4px_rgba(13,20,33,0.06)]">
              <p className="text-2xl font-black text-orange-500">{pendingCount}</p>
              <p className="text-xs text-[#9CA0B0] mt-1 font-medium">送信待ち</p>
            </div>
            <div className="bg-white rounded-2xl border border-[#E5E9F0] p-4 text-center shadow-[0_1px_4px_rgba(13,20,33,0.06)]">
              <p className="text-2xl font-black text-[#0D1421]">{autoTarget}</p>
              <p className="text-xs text-[#9CA0B0] mt-1 font-medium">自動化目標</p>
            </div>
          </div>

          {/* プログレスカード */}
          <div className="bg-white rounded-2xl border border-[#E5E9F0] p-5 mb-5 shadow-[0_1px_4px_rgba(13,20,33,0.06)]">
            <div className="flex items-center justify-between mb-3">
              <div>
                <p className="text-sm font-semibold text-[#0D1421]">自動返信解放まで</p>
                <p className="text-xs text-[#9CA0B0] mt-0.5">
                  {pairs.length >= 100
                    ? '目標達成！類似質問への自動返信が有効です'
                    : `あと ${remaining} 件のペアで自動返信が使えます`}
                </p>
              </div>
              <div className="text-right">
                <p className="text-2xl font-black" style={{ color: '#06C755' }}>{Math.round(progress)}%</p>
                <p className="text-xs text-[#9CA0B0]">{pairs.length} / {autoTarget}</p>
              </div>
            </div>
            <div className="h-3 bg-[#F3F5F8] rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-700"
                style={{ width: `${progress}%`, background: 'linear-gradient(90deg, #06C755 0%, #04A844 100%)' }}
              />
            </div>
            {pairs.length >= 100 && (
              <div className="mt-3 flex items-center gap-2 text-xs font-medium px-3 py-2 rounded-xl"
                style={{ background: '#EBF9F2', color: '#047A35' }}>
                <span>✓</span> 自動返信モードが利用可能です
              </div>
            )}
          </div>

          {/* ペアリスト */}
          {loading ? (
            <div className="py-20 text-center text-[#9CA0B0] text-sm">読み込み中...</div>
          ) : pairs.length === 0 ? (
            <div className="bg-white rounded-2xl border border-[#E5E9F0] p-10 text-center shadow-[0_1px_4px_rgba(13,20,33,0.06)]">
              <p className="text-5xl mb-4">📝</p>
              <p className="text-[#0D1421] font-semibold mb-1">まだペアがありません</p>
              <p className="text-sm text-[#9CA0B0] mb-6">
                チャット画面で返信を送るとここにQ&Aペアが蓄積されます
              </p>
              <Link href="/"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold text-white"
                style={{ background: '#06C755' }}>
                受信トレイへ
              </Link>
            </div>
          ) : (
            <div className="space-y-3">
              {pairs.map((pair, i) => (
                <div key={pair.id}
                  className="bg-white rounded-xl border border-[#E5E9F0] p-4 hover:border-[#C8CDD8] hover:shadow-[0_4px_12px_rgba(13,20,33,0.06)] transition-all">
                  {/* Q */}
                  <div className="flex items-start gap-3 mb-3">
                    <span className="shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white"
                      style={{ background: '#3B82F6' }}>Q</span>
                    <p className="text-sm text-[#5C6480] leading-relaxed">{pair.question}</p>
                  </div>
                  {/* 区切り */}
                  <div className="ml-9 border-l-2 border-[#F3F5F8] pl-3 mb-3">
                    {/* A */}
                    <div className="flex items-start gap-3">
                      <span className="shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold text-white"
                        style={{ background: '#06C755' }}>A</span>
                      <p className="text-sm text-[#0D1421] leading-relaxed font-medium">{pair.reply}</p>
                    </div>
                  </div>
                  {/* フッター */}
                  <div className="flex items-center justify-between ml-9 pt-2 border-t border-[#F3F5F8]">
                    <p className="text-xs text-[#9CA0B0]">
                      {new Date(pair.created_at).toLocaleDateString('ja-JP', {
                        month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit',
                      })}
                    </p>
                    <div className="flex items-center gap-2">
                      <span className="text-xs text-[#9CA0B0]">#{pairs.length - i}</span>
                      {pair.auto_replied && (
                        <span className="text-xs px-2 py-0.5 rounded-full font-medium"
                          style={{ background: '#F3E8FF', color: '#7C3AED' }}>
                          自動返信
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
