import { NextRequest, NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/lib/auth-route'

export async function POST(req: NextRequest) {
  const { user, supabase, errorResponse } = await getAuthenticatedUser()
  if (errorResponse) return errorResponse

  const { friendId, message, inboxId, question } = await req.json()

  if (!friendId || !message) {
    return NextResponse.json({ error: 'friendId と message は必須です' }, { status: 400 })
  }

  const uid = user!.id

  const { data: pendingSend, error: sendError } = await supabase
    .from('pending_sends')
    .insert({ friend_id: friendId, message, inbox_id: inboxId || null, user_id: uid })
    .select()
    .single()

  if (sendError) {
    return NextResponse.json({ error: sendError.message }, { status: 500 })
  }

  if (question) {
    await supabase.from('message_pairs').insert({ friend_id: friendId, question, reply: message, user_id: uid })
  }

  if (inboxId) {
    await supabase.from('inbox').update({ status: 'replied' }).eq('id', inboxId)
  }

  await supabase.from('inbox').insert({
    friend_id: friendId, message, direction: 'outbound',
    status: 'replied', received_at: new Date().toISOString(), user_id: uid,
  })

  return NextResponse.json({ success: true, id: pendingSend.id })
}

export async function GET() {
  const { supabase, errorResponse } = await getAuthenticatedUser()
  if (errorResponse) return errorResponse

  const { data } = await supabase
    .from('pending_sends')
    .select('*, loku_friends(display_name)')
    .eq('status', 'pending')
    .order('created_at', { ascending: true })

  return NextResponse.json({ pending: data || [] })
}
