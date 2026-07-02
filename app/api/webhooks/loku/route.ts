import { createHmac } from 'crypto'
import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

function strip(s: string) {
  return s.replace(/^﻿/, '').trim()
}

export async function POST(req: NextRequest) {
  const rawBody = await req.text()
  const secret = process.env.LOKU_WEBHOOK_SECRET

  // シークレットが設定されている場合のみ署名検証
  if (secret) {
    const signature = req.headers.get('loku-signature') ?? ''
    const expected = 'sha256=' + createHmac('sha256', strip(secret)).update(rawBody).digest('hex')
    if (signature !== expected) {
      return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
    }
  }

  let payload: Record<string, unknown>
  try {
    payload = JSON.parse(rawBody)
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const eventType = (payload.type ?? payload.event ?? 'unknown') as string

  await supabase.from('webhook_events').insert({ event_type: eventType, payload })

  return NextResponse.json({ ok: true })
}
