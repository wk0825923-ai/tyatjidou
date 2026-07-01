import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
)

export async function POST(req: NextRequest) {
  const { friendId, message, inboxId, question } = await req.json()

  if (!friendId || !message) {
    return NextResponse.json({ error: 'friendId と message は必須です' }, { status: 400 })
  }

  const { data: pendingSend, error: sendError } = await supabase
    .from('pending_sends')
    .insert({ friend_id: friendId, message, inbox_id: inboxId || null })
    .select()
    .single()

  if (sendError) {
    return NextResponse.json({ error: sendError.message }, { status: 500 })
  }

  if (question) {
    await supabase.from('message_pairs').insert({
      friend_id: friendId,
      question,
      reply: message,
    })
  }

  if (inboxId) {
    await supabase.from('inbox').update({ status: 'replied' }).eq('id', inboxId)
  }

  await supabase.from('inbox').insert({
    friend_id: friendId,
    message,
    direction: 'outbound',
    status: 'replied',
    received_at: new Date().toISOString(),
  })

  return NextResponse.json({ success: true, id: pendingSend.id })
}

export async function GET() {
  const { data } = await supabase
    .from('pending_sends')
    .select('*, loku_friends(display_name)')
    .eq('status', 'pending')
    .order('created_at', { ascending: true })

  return NextResponse.json({ pending: data || [] })
}
