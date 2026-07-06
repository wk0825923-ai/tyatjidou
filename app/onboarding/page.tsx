'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { createSupabaseBrowser } from '@/lib/supabase'
import Image from 'next/image'

const BASE_URL = 'https://my-app-five-henna-79.vercel.app'

type Step = 0 | 1 | 2 | 3

export default function OnboardingPage() {
  const router = useRouter()
  const supabase = createSupabaseBrowser()

  const [step, setStep] = useState<Step>(0)
  const [userId, setUserId] = useState('')
  const [storeName, setStoreName] = useState('')
  const [apiKey, setApiKey] = useState('')
  const [lineAccountId, setLineAccountId] = useState('')
  const [webhookSecret, setWebhookSecret] = useState('')
  const [saving, setSaving] = useState(false)
  const [skipping, setSkipping] = useState(false)
  const [copied, setCopied] = useState(false)

  const webhookUrl = `${BASE_URL}/api/webhooks/loku/${userId}`

  useEffect(() => {
    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) { router.push('/login'); return }
      setUserId(user.id)
      const { data } = await supabase
        .from('user_settings')
        .select('store_name')
        .eq('user_id', user.id)
        .maybeSingle()
      if (data?.store_name) setStoreName(data.store_name)
    })
  }, [])

  function copyUrl() {
    navigator.clipboard.writeText(webhookUrl)
    setCopied(true)
    setTimeout(() => setCopied(false), 2500)
  }

  async function saveAndFinish() {
    setSaving(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setSaving(false); return }
    await supabase.from('user_settings').upsert({
      user_id: user.id,
      store_name: storeName,
      loku_api_key: apiKey,
      loku_line_account_id: lineAccountId,
      loku_webhook_secret: webhookSecret,
      onboarding_complete: true,
      updated_at: new Date().toISOString(),
    })
    setSaving(false)
    setStep(3)
  }

  async function skipOnboarding() {
    setSkipping(true)
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) { setSkipping(false); return }
    await supabase.from('user_settings').upsert({
      user_id: user.id,
      onboarding_complete: true,
      updated_at: new Date().toISOString(),
    })
    router.push('/')
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#f0fdf4] to-[#e8f5e9] flex flex-col items-center justify-center px-4 py-12">

      {/* ステップインジケーター */}
      {step < 3 && (
        <div className="flex items-center gap-2 mb-8">
          {(['はじめに', 'API連携', 'Webhook']).map((label, i) => (
            <div key={i} className="flex items-center gap-2">
              <div className={`flex items-center justify-center w-7 h-7 rounded-full text-xs font-bold transition-all ${
                i < step ? 'bg-[#06C755] text-white'
                : i === step ? 'bg-[#06C755] text-white ring-4 ring-[#06C755]/20'
                : 'bg-white border-2 border-[#C8CDD8] text-[#C8CDD8]'
              }`}>
                {i < step ? '✓' : i + 1}
              </div>
              <span className={`text-xs font-medium hidden sm:block ${i === step ? 'text-[#06C755]' : 'text-[#9CA3AF]'}`}>{label}</span>
              {i < 2 && <div className={`w-8 h-0.5 ${i < step ? 'bg-[#06C755]' : 'bg-[#E5E7EB]'}`} />}
            </div>
          ))}
        </div>
      )}

      <div className="w-full max-w-md">

        {/* ── Step 0: ようこそ ── */}
        {step === 0 && (
          <div className="bg-white rounded-3xl shadow-xl p-8 text-center">
            <div className="flex justify-center mb-4">
              <Image src="/poses/smile.png" alt="ロク" width={100} height={120} className="drop-shadow-md" />
            </div>
            <h1 className="text-2xl font-black text-foreground mb-2">はじめまして！</h1>
            <p className="text-[#06C755] font-bold text-lg mb-4">ロクだよ！よろしくね🐾</p>
            <p className="text-sm text-muted-foreground leading-relaxed mb-2">
              Loku AI アシスタントは、あなたの LINE ビジネスアカウントをもっと便利に使うためのツールです。
            </p>
            <ul className="text-sm text-left text-muted-foreground space-y-2 mb-6 bg-[#f8fffe] rounded-2xl p-4 border border-[#E8F5E9]">
              <li className="flex items-start gap-2"><span className="text-[#06C755] mt-0.5">✓</span>友だちの熱量をスコアで管理</li>
              <li className="flex items-start gap-2"><span className="text-[#06C755] mt-0.5">✓</span>未読メッセージをリアルタイム通知</li>
              <li className="flex items-start gap-2"><span className="text-[#06C755] mt-0.5">✓</span>AI が返信文を自動提案</li>
            </ul>
            <button
              onClick={() => setStep(1)}
              className="w-full py-3.5 rounded-2xl text-white font-bold text-sm transition-all"
              style={{ background: 'linear-gradient(135deg, #06C755 0%, #04A844 100%)' }}
            >
              設定をはじめる →
            </button>
            <button onClick={skipOnboarding} disabled={skipping} className="mt-3 text-xs text-muted-foreground underline underline-offset-2 disabled:opacity-50">
              {skipping ? '...' : 'あとで設定する'}
            </button>
          </div>
        )}

        {/* ── Step 1: Loku API 連携 ── */}
        {step === 1 && (
          <div className="bg-white rounded-3xl shadow-xl p-8">
            <div className="flex justify-center mb-4">
              <Image src="/poses/smile.png" alt="ロク" width={72} height={86} className="drop-shadow-sm" />
            </div>
            <h2 className="text-xl font-black text-center text-foreground mb-1">Loku と繋ごう</h2>
            <p className="text-sm text-center text-muted-foreground mb-6">API キーを設定するとデータが同期されます</p>

            <div className="flex flex-col gap-4">
              <div>
                <label className="text-xs font-semibold text-muted-foreground mb-1.5 block">店舗名・ビジネス名</label>
                <input
                  type="text"
                  value={storeName}
                  onChange={e => setStoreName(e.target.value)}
                  placeholder="例：ヘアサロン Bloom"
                  className="w-full px-4 py-3 rounded-xl border border-border bg-background text-sm outline-none focus:ring-2 focus:ring-[#06C755]"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground mb-1.5 block">Loku API キー</label>
                <input
                  type="password"
                  value={apiKey}
                  onChange={e => setApiKey(e.target.value)}
                  placeholder="loku_..."
                  className="w-full px-4 py-3 rounded-xl border border-border bg-background text-sm font-mono outline-none focus:ring-2 focus:ring-[#06C755]"
                />
                <p className="text-[11px] text-muted-foreground mt-1">
                  Loku ダッシュボード → アカウント設定 → API キーで確認できます
                </p>
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground mb-1.5 block">LINE アカウント ID <span className="font-normal">(任意)</span></label>
                <input
                  type="text"
                  value={lineAccountId}
                  onChange={e => setLineAccountId(e.target.value)}
                  placeholder="line_account_..."
                  className="w-full px-4 py-3 rounded-xl border border-border bg-background text-sm font-mono outline-none focus:ring-2 focus:ring-[#06C755]"
                />
                <p className="text-[11px] text-muted-foreground mt-1">
                  Loku ダッシュボード → LINE アカウント一覧で確認できます
                </p>
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button onClick={() => setStep(0)} className="flex-1 py-3 rounded-2xl border border-border text-sm text-muted-foreground hover:bg-background transition-all">
                戻る
              </button>
              <button
                onClick={() => setStep(2)}
                disabled={!apiKey.trim()}
                className="flex-[2] py-3 rounded-2xl text-white font-bold text-sm transition-all disabled:opacity-40"
                style={{ background: 'linear-gradient(135deg, #06C755 0%, #04A844 100%)' }}
              >
                次へ →
              </button>
            </div>
            <button onClick={skipOnboarding} className="mt-3 w-full text-xs text-center text-muted-foreground underline underline-offset-2">
              あとで設定する
            </button>
          </div>
        )}

        {/* ── Step 2: Webhook 設定 ── */}
        {step === 2 && (
          <div className="bg-white rounded-3xl shadow-xl p-8">
            <div className="flex justify-center mb-4">
              <Image src="/poses/thanks.png" alt="ロク" width={72} height={86} className="drop-shadow-sm" />
            </div>
            <h2 className="text-xl font-black text-center text-foreground mb-1">通知を受け取ろう</h2>
            <p className="text-sm text-center text-muted-foreground mb-6">Loku からメッセージが届いたとき、すぐに知らせるよ！</p>

            <div className="flex flex-col gap-5">
              {/* 手順1 */}
              <div className="bg-[#f8fffe] border border-[#E8F5E9] rounded-2xl p-4">
                <p className="text-xs font-bold text-[#06C755] mb-2">① この URL を Loku に登録する</p>
                <div className="flex gap-2 items-center">
                  <div className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-border bg-white text-[11px] font-mono text-muted-foreground truncate">
                    {userId ? webhookUrl : '読み込み中...'}
                  </div>
                  <button
                    type="button"
                    onClick={copyUrl}
                    disabled={!userId}
                    className="shrink-0 px-3 py-2 rounded-xl border border-border text-xs font-medium text-foreground hover:bg-background transition-all disabled:opacity-40"
                  >
                    {copied ? '✓ コピー済' : 'コピー'}
                  </button>
                </div>
                <p className="text-[11px] text-muted-foreground mt-2">
                  Loku ダッシュボード → 設定 → Webhook → この URL を貼り付けて保存
                </p>
              </div>

              {/* 手順2 */}
              <div>
                <p className="text-xs font-bold text-[#06C755] mb-2">② Signing Secret をここに貼り付ける</p>
                <input
                  type="password"
                  value={webhookSecret}
                  onChange={e => setWebhookSecret(e.target.value)}
                  placeholder="whsec_..."
                  className="w-full px-4 py-3 rounded-xl border border-border bg-background text-sm font-mono outline-none focus:ring-2 focus:ring-[#06C755]"
                />
                <p className="text-[11px] text-muted-foreground mt-1">
                  Webhook 登録後に表示される「署名シークレット」をコピーして入力
                </p>
              </div>
            </div>

            <div className="flex gap-3 mt-6">
              <button onClick={() => setStep(1)} className="flex-1 py-3 rounded-2xl border border-border text-sm text-muted-foreground hover:bg-background transition-all">
                戻る
              </button>
              <button
                onClick={saveAndFinish}
                disabled={saving || !webhookSecret.trim()}
                className="flex-[2] py-3 rounded-2xl text-white font-bold text-sm transition-all disabled:opacity-40"
                style={{ background: 'linear-gradient(135deg, #06C755 0%, #04A844 100%)' }}
              >
                {saving ? '保存中...' : '完了する ✓'}
              </button>
            </div>
            <button onClick={skipOnboarding} className="mt-3 w-full text-xs text-center text-muted-foreground underline underline-offset-2">
              あとで設定する
            </button>
          </div>
        )}

        {/* ── Step 3: 完了 ── */}
        {step === 3 && (
          <div className="bg-white rounded-3xl shadow-xl p-8 text-center">
            <div className="flex justify-center mb-4">
              <Image src="/poses/yay.png" alt="ロク" width={110} height={130} className="drop-shadow-md animate-bounce" />
            </div>
            <h2 className="text-2xl font-black text-foreground mb-2">準備完了！🎉</h2>
            <p className="text-[#06C755] font-bold mb-4">一緒に頑張ろうね！</p>
            <p className="text-sm text-muted-foreground leading-relaxed mb-8">
              設定が完了しました。マスコットがいつでもそばで応援するよ。設定はいつでも「設定」ページから変更できます。
            </p>
            <button
              onClick={() => router.push('/')}
              className="w-full py-3.5 rounded-2xl text-white font-bold text-sm transition-all"
              style={{ background: 'linear-gradient(135deg, #06C755 0%, #04A844 100%)' }}
            >
              ダッシュボードへ →
            </button>
          </div>
        )}

      </div>
    </div>
  )
}
