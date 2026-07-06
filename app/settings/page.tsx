'use client'

import React, { useState, useEffect } from 'react'
import { createSupabaseBrowser } from '@/lib/supabase'
import { useRouter } from 'next/navigation'

const BASE_URL = 'https://my-app-five-henna-79.vercel.app'

const COLOR_PRESETS = [
  { label: '緑',       hue: 0,    hex: '#06C755' },
  { label: '水色',     hue: 60,   hex: '#00C5C7' },
  { label: '青',       hue: 120,  hex: '#2196F3' },
  { label: '紫',       hue: 150,  hex: '#9C27B0' },
  { label: 'ピンク',   hue: 175,  hex: '#E91E8C' },
  { label: '赤',       hue: -120, hex: '#F44336' },
  { label: 'オレンジ', hue: -90,  hex: '#FF9800' },
  { label: '黄',       hue: -60,  hex: '#FFD600' },
]

const SIZE_PRESETS = [
  { label: '小', size: 0.8 },
  { label: '中', size: 1.0 },
  { label: '大', size: 1.25 },
]

export default function SettingsPage() {
  const router = useRouter()
  const supabase = createSupabaseBrowser()
  const [userId, setUserId] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [lineAccountId, setLineAccountId] = useState('')
  const [webhookSecret, setWebhookSecret] = useState('')
  const [storeName, setStoreName] = useState('')
  const [saved, setSaved] = useState(false)
  const [loading, setLoading] = useState(true)
  const [copied, setCopied] = useState(false)
  const [mascotMsgs, setMascotMsgs] = useState('')
  const [mascotName, setMascotName] = useState('ロク')
  const [mascotHue, setMascotHue] = useState(0)
  const [mascotSize, setMascotSize] = useState(1.0)

  function dispatchMascotConfig(hue: number, name: string, size: number, msgs: string[]) {
    window.dispatchEvent(new CustomEvent('mascot-config', { detail: { hue, name, size } }))
    if (msgs.length > 0)
      window.dispatchEvent(new CustomEvent('mascot-messages', { detail: msgs }))
  }

  useEffect(() => {
    async function load() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return
      setUserId(user.id)
      const { data } = await supabase.from('user_settings').select('*').eq('user_id', user.id).single()
      if (data) {
        setApiKey(data.loku_api_key ?? '')
        setLineAccountId(data.loku_line_account_id ?? '')
        setWebhookSecret(data.loku_webhook_secret ?? '')
        setStoreName(data.store_name ?? '')
        setMascotMsgs((data.mascot_messages ?? []).join('\n'))
        setMascotName(data.mascot_name ?? 'ロク')
        setMascotHue(data.mascot_hue ?? 0)
        setMascotSize(data.mascot_size ?? 1.0)
        dispatchMascotConfig(
          data.mascot_hue ?? 0,
          data.mascot_name ?? 'ロク',
          data.mascot_size ?? 1.0,
          data.mascot_messages ?? []
        )
      }
      setLoading(false)
    }
    load()
  }, [supabase])

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return
    const msgs = mascotMsgs.split('\n').map(s => s.trim()).filter(Boolean)
    await supabase.from('user_settings').upsert({
      user_id: user.id,
      loku_api_key: apiKey,
      loku_line_account_id: lineAccountId,
      loku_webhook_secret: webhookSecret,
      store_name: storeName,
      mascot_messages: msgs,
      mascot_name: mascotName,
      mascot_hue: mascotHue,
      mascot_size: mascotSize,
      updated_at: new Date().toISOString(),
    })
    dispatchMascotConfig(mascotHue, mascotName, mascotSize, msgs)
    setSaved(true)
    setTimeout(() => setSaved(false), 2000)
  }

  async function handleLogout() {
    await supabase.auth.signOut()
    router.push('/login')
    router.refresh()
  }

  function copyWebhookUrl() {
    navigator.clipboard.writeText(`${BASE_URL}/api/webhooks/loku/${userId}`)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  if (loading) return (
    <div className="lg:ml-56 flex-1 px-4 py-6 flex items-center justify-center">
      <p className="text-muted-foreground text-sm">読み込み中...</p>
    </div>
  )

  return (
    <div className="lg:ml-56 flex-1 px-4 py-6 lg:p-8 max-w-lg">
      <h1 className="text-xl font-bold text-foreground mb-6">設定</h1>

      <form onSubmit={handleSave} className="flex flex-col gap-5">
        {/* 店舗情報 */}
        <section className="bg-card border border-border rounded-2xl p-5 flex flex-col gap-4">
          <h2 className="font-semibold text-foreground text-sm">店舗情報</h2>
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">店舗名・ビジネス名</label>
            <input
              type="text"
              value={storeName}
              onChange={e => setStoreName(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-border bg-background text-foreground text-sm outline-none focus:ring-2 focus:ring-[#06C755]"
            />
          </div>
        </section>

        {/* マスコットカスタマイズ */}
        <section className="bg-card border border-border rounded-2xl p-5 flex flex-col gap-5">
          <h2 className="font-semibold text-foreground text-sm">マスコットのカスタマイズ</h2>

          {/* 名前 */}
          <div>
            <label className="text-xs text-muted-foreground mb-1.5 block">名前</label>
            <input
              type="text"
              value={mascotName}
              onChange={e => setMascotName(e.target.value)}
              maxLength={10}
              placeholder="ロク"
              className="w-full px-3 py-2.5 rounded-xl border border-border bg-background text-foreground text-sm outline-none focus:ring-2 focus:ring-[#06C755]"
            />
          </div>

          {/* カラー */}
          <div>
            <label className="text-xs text-muted-foreground mb-2 block">カラー</label>
            <div className="flex flex-wrap gap-2">
              {COLOR_PRESETS.map(({ label, hue, hex }) => (
                <button
                  key={hue}
                  type="button"
                  onClick={() => setMascotHue(hue)}
                  title={label}
                  className="flex flex-col items-center gap-1 group"
                >
                  <span
                    className="w-9 h-9 rounded-full border-[3px] transition-all"
                    style={{
                      background: hex,
                      borderColor: mascotHue === hue ? '#222' : 'transparent',
                      boxShadow: mascotHue === hue ? `0 0 0 2px ${hex}55` : 'none',
                    }}
                  />
                  <span className="text-[10px] text-muted-foreground">{label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* サイズ */}
          <div>
            <label className="text-xs text-muted-foreground mb-2 block">サイズ</label>
            <div className="flex gap-2">
              {SIZE_PRESETS.map(({ label, size }) => (
                <button
                  key={size}
                  type="button"
                  onClick={() => setMascotSize(size)}
                  className="flex-1 py-2 rounded-xl border text-sm font-medium transition-all"
                  style={{
                    borderColor: mascotSize === size ? '#06C755' : undefined,
                    color: mascotSize === size ? '#06C755' : undefined,
                    background: mascotSize === size ? '#06C75510' : undefined,
                  }}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* セリフ */}
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">カスタムセリフ</label>
            <p className="text-[11px] text-muted-foreground mb-1.5">1行に1つ入力。アイドル中にランダムで話します。</p>
            <textarea
              value={mascotMsgs}
              onChange={e => setMascotMsgs(e.target.value)}
              rows={4}
              placeholder={'今日も一緒に頑張ろう！\nお客さんからの反応どうだった？\nひと休みしてね〜'}
              className="w-full px-3 py-2.5 rounded-xl border border-border bg-background text-foreground text-sm outline-none focus:ring-2 focus:ring-[#06C755] resize-none font-sans"
            />
          </div>
        </section>

        {/* Loku API 連携 */}
        <section className="bg-card border border-border rounded-2xl p-5 flex flex-col gap-4">
          <h2 className="font-semibold text-foreground text-sm">Loku API 連携</h2>
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">API キー</label>
            <input
              type="password"
              value={apiKey}
              onChange={e => setApiKey(e.target.value)}
              placeholder="loku_..."
              className="w-full px-3 py-2.5 rounded-xl border border-border bg-background text-foreground text-sm outline-none focus:ring-2 focus:ring-[#06C755] font-mono"
            />
          </div>
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">LINE アカウント ID</label>
            <input
              type="text"
              value={lineAccountId}
              onChange={e => setLineAccountId(e.target.value)}
              placeholder="line_account_..."
              className="w-full px-3 py-2.5 rounded-xl border border-border bg-background text-foreground text-sm outline-none focus:ring-2 focus:ring-[#06C755] font-mono"
            />
          </div>
        </section>

        {/* Webhook 設定 */}
        <section className="bg-card border border-border rounded-2xl p-5 flex flex-col gap-4">
          <h2 className="font-semibold text-foreground text-sm">Loku Webhook 設定</h2>
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">あなたの Webhook URL</label>
            <div className="flex gap-2">
              <div className="flex-1 px-3 py-2.5 rounded-xl border border-border bg-background text-[11px] text-muted-foreground font-mono overflow-hidden text-ellipsis whitespace-nowrap">
                {userId ? `${BASE_URL}/api/webhooks/loku/${userId}` : '読み込み中...'}
              </div>
              <button
                type="button"
                onClick={copyWebhookUrl}
                className="px-3 py-2 rounded-xl border border-border text-xs text-foreground hover:bg-background transition-all shrink-0"
              >
                {copied ? '✓' : 'コピー'}
              </button>
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">この URL を Loku の Webhook 設定に登録してください</p>
          </div>
          <div>
            <label className="text-xs text-muted-foreground mb-1 block">Signing Secret（whsec_...）</label>
            <input
              type="password"
              value={webhookSecret}
              onChange={e => setWebhookSecret(e.target.value)}
              placeholder="whsec_..."
              className="w-full px-3 py-2.5 rounded-xl border border-border bg-background text-foreground text-sm outline-none focus:ring-2 focus:ring-[#06C755] font-mono"
            />
          </div>
        </section>

        <button
          type="submit"
          className="w-full py-3 rounded-xl text-white font-semibold text-sm transition-all"
          style={{ background: 'linear-gradient(135deg, #06C755 0%, #04A844 100%)' }}
        >
          {saved ? '✓ 保存しました' : '保存する'}
        </button>
      </form>

      <button
        onClick={handleLogout}
        className="mt-6 w-full py-3 rounded-xl border border-border text-muted-foreground text-sm hover:bg-card transition-all"
      >
        ログアウト
      </button>
    </div>
  )
}
