import { createHmac } from 'crypto'
import { createClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

async function processEvent(eventType: string, payload: Record<string, unknown>, userId: string) {
  const friend = payload.friend as Record<string, unknown> | undefined
  const message = payload.message as Record<string, unknown> | undefined

  switch (eventType) {
    case 'friend.followed':
      if (friend) {
        await supabase.from('loku_friends').upsert({
          id: friend.id as string,
          display_name: friend.display_name as string,
          picture_url: (friend.picture_url ?? null) as string | null,
          status: 'following',
          last_message_at: null,
          unread_count: 0,
          last_message_preview: null,
          last_message_direction: null,
          user_id: userId,
        }, { onConflict: 'id' })
      }
      break

    case 'friend.unfollowed':
      if (friend?.id) {
        await supabase.from('loku_friends')
          .update({ status: 'unfollowed' })
          .eq('id', friend.id)
          .eq('user_id', userId)
      }
      break

    case 'message.received':
      if (friend && message) {
        const friendId = friend.id as string
        const text = (message.text ?? message.content ?? '') as string
        const receivedAt = (payload.received_at ?? new Date().toISOString()) as string

        // 友だちを upsert
        await supabase.from('loku_friends').upsert({
          id: friendId,
          display_name: friend.display_name as string,
          picture_url: (friend.picture_url ?? null) as string | null,
          status: 'following',
          last_message_at: receivedAt,
          unread_count: 1,
          last_message_preview: text.slice(0, 100),
          last_message_direction: 'inbound',
          user_id: userId,
        }, { onConflict: 'id' })

        // inbox に追加
        await supabase.from('inbox').insert({
          friend_id: friendId,
          message: text,
          direction: 'inbound',
          status: 'pending',
          received_at: receivedAt,
          user_id: userId,
        })
      }
      break

    case 'member.registered':
    case 'member.tier_changed':
    case 'member.points_added':
    case 'member.visited':
      if (friend) {
        await supabase.from('loku_friends').upsert({
          id: friend.id as string,
          display_name: friend.display_name as string,
          picture_url: (friend.picture_url ?? null) as string | null,
          status: 'following',
          user_id: userId,
        }, { onConflict: 'id' })
      }
      break

    case 'payment.succeeded':
      // チャーンリスクをリセット
      if (friend?.id) {
        await supabase.from('risk_alerts')
          .update({ status: 'resolved' })
          .eq('friend_id', friend.id as string)
          .eq('user_id', userId)
      }
      break
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  const { userId } = await params
  const rawBody = await req.text()

  // ユーザーの webhook secret を取得
  const { data: settings } = await supabase
    .from('user_settings')
    .select('loku_webhook_secret')
    .eq('user_id', userId)
    .single()

  const secret = settings?.loku_webhook_secret ?? process.env.LOKU_WEBHOOK_SECRET
  if (secret) {
    const signature = req.headers.get('loku-signature') ?? ''
    const expected = 'sha256=' + createHmac('sha256', secret.trim()).update(rawBody).digest('hex')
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

  // イベントログ保存とデータ反映を並行実行
  await Promise.all([
    supabase.from('webhook_events').insert({ event_type: eventType, payload, user_id: userId }),
    processEvent(eventType, payload, userId),
  ])

  return NextResponse.json({ ok: true })
}
