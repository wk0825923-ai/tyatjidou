import { createHmac } from 'crypto'
import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'

function stripBom(s: string) {
  return s.replace(/^﻿/, '').trim()
}

function getSupabase() {
  const key = stripBom(
    process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  )
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key)
}

// DB書き込みのエラーを握り潰さず可視化する（silent fail 対策）。
// RLSで拒否された場合ここに出るので、service_role 未設定などの構造問題に即気づける。
function chk(userId: string, label: string, res: { error: { message: string } | null }) {
  if (res.error) console.error(`[webhook:${userId}] ${label} failed: ${res.error.message}`)
}

async function processEvent(eventType: string, payload: Record<string, unknown>, userId: string, supabase: ReturnType<typeof getSupabase>) {
  const friend = payload.friend as Record<string, unknown> | undefined
  const message = payload.message as Record<string, unknown> | undefined

  switch (eventType) {
    case 'friend.followed':
      if (friend) {
        chk(userId, 'friend.followed upsert', await supabase.from('loku_friends').upsert({
          id: friend.id as string,
          display_name: friend.display_name as string,
          picture_url: (friend.picture_url ?? null) as string | null,
          status: 'following',
          last_message_at: null,
          unread_count: 0,
          last_message_preview: null,
          last_message_direction: null,
          user_id: userId,
        }, { onConflict: 'id' }))
      }
      break

    case 'friend.unfollowed':
      if (friend?.id) {
        chk(userId, 'friend.unfollowed update', await supabase.from('loku_friends')
          .update({ status: 'unfollowed' })
          .eq('id', friend.id)
          .eq('user_id', userId))
      }
      break

    case 'message.received':
      if (friend && message) {
        const friendId = friend.id as string
        const text = (message.text ?? message.content ?? '') as string
        const receivedAt = (payload.received_at ?? new Date().toISOString()) as string

        // 友だちを upsert
        chk(userId, 'message.received friend upsert', await supabase.from('loku_friends').upsert({
          id: friendId,
          display_name: friend.display_name as string,
          picture_url: (friend.picture_url ?? null) as string | null,
          status: 'following',
          last_message_at: receivedAt,
          unread_count: 1,
          last_message_preview: text.slice(0, 100),
          last_message_direction: 'inbound',
          user_id: userId,
        }, { onConflict: 'id' }))

        // inbox に追加
        chk(userId, 'message.received inbox insert', await supabase.from('inbox').insert({
          friend_id: friendId,
          message: text,
          direction: 'inbound',
          status: 'pending',
          received_at: receivedAt,
          user_id: userId,
        }))
      }
      break

    case 'member.registered':
    case 'member.tier_changed':
    case 'member.points_added':
    case 'member.visited':
      if (friend) {
        chk(userId, 'member.* upsert', await supabase.from('loku_friends').upsert({
          id: friend.id as string,
          display_name: friend.display_name as string,
          picture_url: (friend.picture_url ?? null) as string | null,
          status: 'following',
          user_id: userId,
        }, { onConflict: 'id' }))
      }
      break

    case 'payment.succeeded':
      // チャーンリスクをリセット
      if (friend?.id) {
        chk(userId, 'payment.succeeded risk update', await supabase.from('risk_alerts')
          .update({ status: 'resolved' })
          .eq('friend_id', friend.id as string)
          .eq('user_id', userId))
      }
      break
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const supabase = getSupabase()
  const { userId } = await params
  const rawBody = await req.text()

  // ユーザーの webhook secret を取得して署名検証
  const { data: settings } = await supabase
    .from('user_settings')
    .select('loku_webhook_secret')
    .eq('user_id', userId)
    .single()

  const rawSecret = settings?.loku_webhook_secret ?? process.env.LOKU_WEBHOOK_SECRET
  if (rawSecret) {
    const secret = stripBom(rawSecret)
    const signature = req.headers.get('loku-signature') ?? ''
    const keyBuf = Buffer.from(secret.replace(/^whsec_/, ''), 'hex')
    const expectedHex  = 'sha256=' + createHmac('sha256', keyBuf).update(rawBody).digest('hex')
    const expectedFull = 'sha256=' + createHmac('sha256', secret).update(rawBody).digest('hex')
    if (signature !== expectedHex && signature !== expectedFull) {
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

  // service_role 未設定だと RLS により processEvent の同期書き込みが全滅する。
  // 起動時ではなく初回リクエスト時に一度だけ警告を出す（構造問題の早期発見）。
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
    console.warn('[webhook] SUPABASE_SERVICE_ROLE_KEY 未設定: 友だち/inbox 同期は RLS で失敗します（webhook_events の生ログのみ保存）')
  }

  // イベントログ保存（fetch で直接 REST API を呼ぶ）
  const sbUrl = stripBom(process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://jfalipljqvuzigmxzeoy.supabase.co')
  const sbKey = stripBom(
    process.env.SUPABASE_SERVICE_ROLE_KEY
      ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
      ?? ''
  )
  const insertRes = await fetch(`${sbUrl}/rest/v1/webhook_events`, {
    method: 'POST',
    headers: {
      'apikey': sbKey,
      'Authorization': `Bearer ${sbKey}`,
      'Content-Type': 'application/json',
      'Prefer': 'return=minimal',
    },
    body: JSON.stringify({ event_type: eventType, payload, user_id: userId }),
  })

  if (!insertRes.ok) {
    const errText = await insertRes.text()
    return NextResponse.json({ ok: false, status: insertRes.status, body: errText }, { status: 500 })
  }

  await processEvent(eventType, payload, userId, supabase)

  return NextResponse.json({ ok: true })
}
