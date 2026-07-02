'use client'

import React, { useState } from 'react'
import Link from 'next/link'
import { createSupabaseBrowser } from '@/lib/supabase'

export default function SignupPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [storeName, setStoreName] = useState('')
  const [done, setDone] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    setError(null)
    const supabase = createSupabaseBrowser()
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { store_name: storeName } },
    })
    if (error) {
      setError(error.message)
      setLoading(false)
      return
    }
    // user_settings にストア名を保存
    if (data.user) {
      await supabase.from('user_settings').upsert({
        user_id: data.user.id,
        store_name: storeName,
      })
    }
    setDone(true)
  }

  if (done) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background px-4">
        <div className="text-center">
          <div className="text-4xl mb-4">📧</div>
          <h2 className="text-lg font-bold text-foreground mb-2">確認メールを送信しました</h2>
          <p className="text-sm text-muted-foreground">{email} を確認してください</p>
          <Link href="/login" className="mt-6 inline-block text-sm text-[#06C755] hover:underline">
            ログインへ →
          </Link>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4"
            style={{ background: 'linear-gradient(135deg, #06C755 0%, #04A844 100%)' }}>
            <span className="text-white font-black text-3xl leading-none">L</span>
          </div>
          <h1 className="text-xl font-bold text-foreground">新規アカウント登録</h1>
          <p className="text-sm text-muted-foreground mt-1">Loku AI アシスタント</p>
        </div>

        <form onSubmit={handleSignup} className="flex flex-col gap-3">
          <input
            type="text"
            placeholder="店舗名・ビジネス名"
            value={storeName}
            onChange={e => setStoreName(e.target.value)}
            required
            className="w-full px-4 py-3 rounded-xl border border-border bg-card text-foreground text-sm outline-none focus:ring-2 focus:ring-[#06C755]"
          />
          <input
            type="email"
            placeholder="メールアドレス"
            value={email}
            onChange={e => setEmail(e.target.value)}
            required
            className="w-full px-4 py-3 rounded-xl border border-border bg-card text-foreground text-sm outline-none focus:ring-2 focus:ring-[#06C755]"
          />
          <input
            type="password"
            placeholder="パスワード（8文字以上）"
            value={password}
            onChange={e => setPassword(e.target.value)}
            minLength={8}
            required
            className="w-full px-4 py-3 rounded-xl border border-border bg-card text-foreground text-sm outline-none focus:ring-2 focus:ring-[#06C755]"
          />
          {error && <p className="text-red-500 text-xs text-center">{error}</p>}
          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 rounded-xl text-white font-semibold text-sm transition-opacity disabled:opacity-60"
            style={{ background: 'linear-gradient(135deg, #06C755 0%, #04A844 100%)' }}
          >
            {loading ? '登録中...' : '無料で始める'}
          </button>
        </form>

        <p className="text-center text-sm text-muted-foreground mt-6">
          すでにアカウントをお持ちの方は{' '}
          <Link href="/login" className="text-[#06C755] font-medium hover:underline">
            ログイン
          </Link>
        </p>
      </div>
    </div>
  )
}
