'use client'

import React, { useState, useEffect } from 'react'

const POSES = ['/mascot/front.png', '/mascot/smile.png', '/mascot/excited.png', '/mascot/idea.png', '/mascot/thinking.png']
const MESSAGES = ['こんにちは！', 'お疲れさま！', 'がんばって！', 'ナイスアイデア！', '考え中...']

export function MascotWidget() {
  const [visible, setVisible] = useState(false)
  const [poseIndex, setPoseIndex] = useState(0)
  const [message, setMessage] = useState<string | null>(null)
  const [bounce, setBounce] = useState(false)
  const [badge, setBadge] = useState(0)

  useEffect(() => {
    const saved = localStorage.getItem('mascot-visible')
    if (saved === 'true') setVisible(true)

    const onNotify = () => setBadge(n => n + 1)
    window.addEventListener('webhook-notification', onNotify)
    return () => window.removeEventListener('webhook-notification', onNotify)
  }, [])

  function toggle() {
    setVisible(v => {
      localStorage.setItem('mascot-visible', String(!v))
      return !v
    })
  }

  function tap() {
    setBadge(0)
    const next = (poseIndex + 1) % POSES.length
    setPoseIndex(next)
    setMessage(MESSAGES[next])
    setBounce(true)
    setTimeout(() => setBounce(false), 400)
    setTimeout(() => setMessage(null), 2000)
  }

  return (
    <>
      {/* トグルボタン（ヘッダー用に外部から呼べるよう window に公開） */}
      {typeof window !== 'undefined' && ((window as any).__mascotToggle = toggle)}

      {visible && (
        <div className="fixed bottom-20 right-3 z-50 flex flex-col items-center gap-1 select-none lg:bottom-6">
          {/* 吹き出し */}
          {message && (
            <div className="bg-white border border-border rounded-xl px-3 py-1.5 text-[12px] font-medium text-foreground shadow-md whitespace-nowrap animate-fade-in">
              {message}
              <div className="absolute bottom-[-6px] right-6 w-3 h-3 bg-white border-r border-b border-border rotate-45" />
            </div>
          )}
          {/* マスコット画像 */}
          <div className="relative">
            <button
              onClick={tap}
              className={`w-20 h-20 transition-transform active:scale-90 ${bounce ? 'animate-bounce' : ''}`}
              style={{ filter: 'drop-shadow(0 4px 8px rgba(0,0,0,0.15))' }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={POSES[poseIndex]} alt="マスコット" className="w-full h-full object-contain" />
            </button>
            {badge > 0 && (
              <div className="absolute -top-1 -right-1 min-w-[20px] h-5 bg-red-500 rounded-full flex items-center justify-center px-1 shadow-md">
                <span className="text-white text-[11px] font-bold leading-none">{badge > 99 ? '99+' : badge}</span>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  )
}
