import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

function findSimilarReply(question: string, pairs: { question: string; reply: string }[]) {
  if (pairs.length === 0) return null

  const qWords = question.toLowerCase().split(/[\s　、。！？!?]+/).filter(w => w.length > 1)
  if (qWords.length === 0) return null

  let best = { score: 0, reply: '' }

  for (const pair of pairs) {
    const pWords = pair.question.toLowerCase().split(/[\s　、。！？!?]+/).filter(w => w.length > 1)
    const common = qWords.filter(w => pWords.some(pw => pw.includes(w) || w.includes(pw)))
    const score = common.length / Math.max(qWords.length, pWords.length, 1)
    if (score > best.score) {
      best = { score, reply: pair.reply }
    }
  }

  return best.score >= 0.25 ? best.reply : null
}

function templateReply(question: string): string {
  const q = question.toLowerCase()
  if (q.includes('料金') || q.includes('値段') || q.includes('いくら') || q.includes('費用')) {
    return 'ご質問ありがとうございます！料金についてはプランによって異なります。詳細を確認してご連絡いたします。'
  }
  if (q.includes('使い方') || q.includes('方法') || q.includes('やり方') || q.includes('どうやって')) {
    return 'ありがとうございます！使い方についてご説明いたします。まずは...'
  }
  if (q === '✨' || q.includes('ありがとう') || q.includes('ありがとございます')) {
    return 'ありがとうございます！引き続きよろしくお願いいたします。'
  }
  if (q.includes('いつ') || q.includes('日程') || q.includes('スケジュール')) {
    return 'ご確認いただきありがとうございます。日程については改めてご連絡いたします。'
  }
  if (q.includes('申し込み') || q.includes('登録') || q.includes('参加')) {
    return 'ありがとうございます！お申し込みの詳細をご案内いたします。'
  }
  return `ご連絡ありがとうございます。内容を確認してご回答いたします。少々お待ちください。`
}

export async function POST(req: NextRequest) {
  const { question } = await req.json()

  if (!question || typeof question !== 'string') {
    return NextResponse.json({ suggestion: '' })
  }

  const { data: pairs } = await supabase
    .from('message_pairs')
    .select('question, reply')
    .order('created_at', { ascending: false })
    .limit(100)

  const fromPairs = findSimilarReply(question, pairs || [])
  if (fromPairs) {
    return NextResponse.json({ suggestion: fromPairs, source: 'pairs' })
  }

  const template = templateReply(question)
  return NextResponse.json({ suggestion: template, source: 'template' })
}
