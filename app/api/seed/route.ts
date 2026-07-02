import { NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/lib/auth-route'

const FRIENDS = [
  {
    id: '01KNHBHKAF43C7B64XT6X3YEZD',
    display_name: '小柳だいや',
    picture_url: 'https://sprofile.line-scdn.net/0hT4NnpLi0CxtjFxX3KqR1JRNHCHFAZlIJTSRBeFYSUnkKc08aSCZHKF4VV3hXIhwfHHlHegURAStBOy5LGCVGBgYUPkIfXi04EA8FBw1oJWsNdS8LKG0AJ1MWFlgqbixNFzEMPR1eO2MIRkQRSCFCdAkTIWANWi4IIUBnTWYlZZgMFXxOTnBNfV8fXCLf',
    status: 'following',
    last_message_at: '2026-06-30T09:20:34.529Z',
    unread_count: 0,
    last_message_preview: 'こんにちは',
    last_message_direction: 'outbound',
  },
  {
    id: '01KP676NFPBDMXT01J4J9K6YTR',
    display_name: '岩木詞音',
    picture_url: 'https://sprofile.line-scdn.net/0hfJlJg7ABOWVBMywkyPBHGjFjOg9iQmB3awJ2BCQ2YAV5AytkawBwBiFnMwIuBHsyOVJxCydhNV1NIE4DX2XFUUYDZFR9Cn46ZVx_gg',
    status: 'following',
    last_message_at: '2026-06-30T09:19:41.741Z',
    unread_count: 0,
    last_message_preview: 'こんにちは',
    last_message_direction: 'outbound',
  },
  {
    id: '01KT6QY3D1S912QJEYPCMDWDC2',
    display_name: '奥村こうき',
    picture_url: 'https://sprofile.line-scdn.net/0heSH8dHU_OnxlQS64t2JEAxURORZGMGNuSi52EgIUYUtZeSgsSiNyHFESbEUKI3kjQSF2SlJCZ09pUk0aexfGSGJxZ01ZeH0jQS58mw',
    status: 'following',
    last_message_at: '2026-06-03T12:39:36.045Z',
    unread_count: 1,
    last_message_preview: '✨',
    last_message_direction: 'inbound',
  },
]

const SAMPLE_INBOX = [
  { friend_id: '01KT6QY3D1S912QJEYPCMDWDC2', message: '✨', direction: 'inbound', status: 'pending', received_at: '2026-06-03T12:39:36.045Z' },
  { friend_id: '01KP676NFPBDMXT01J4J9K6YTR', message: 'Lokuについて教えてください', direction: 'inbound', status: 'replied', received_at: '2026-04-30T15:05:00.000Z' },
  { friend_id: '01KP676NFPBDMXT01J4J9K6YTR', message: 'LokuはLINE公式アカウントをスマートに管理できるツールです！', direction: 'outbound', status: 'replied', received_at: '2026-04-30T15:08:00.000Z' },
  { friend_id: '01KP676NFPBDMXT01J4J9K6YTR', message: 'こんにちは', direction: 'outbound', status: 'replied', received_at: '2026-06-30T09:19:41.741Z' },
  { friend_id: '01KNHBHKAF43C7B64XT6X3YEZD', message: 'こんにちは', direction: 'outbound', status: 'replied', received_at: '2026-06-30T09:20:34.529Z' },
]

export async function POST() {
  const { user, supabase, errorResponse } = await getAuthenticatedUser()
  if (errorResponse) return errorResponse

  const friendsWithUser = FRIENDS.map(f => ({ ...f, user_id: user!.id }))
  const { error: friendsError } = await supabase
    .from('loku_friends')
    .upsert(friendsWithUser, { onConflict: 'id' })

  if (friendsError) {
    return NextResponse.json({ error: friendsError.message }, { status: 500 })
  }

  const { count } = await supabase
    .from('inbox')
    .select('*', { count: 'exact', head: true })

  if ((count || 0) === 0) {
    const inboxWithUser = SAMPLE_INBOX.map(m => ({ ...m, user_id: user!.id }))
    const { error: inboxError } = await supabase.from('inbox').insert(inboxWithUser)
    if (inboxError) {
      return NextResponse.json({ error: inboxError.message }, { status: 500 })
    }
  }

  return NextResponse.json({ message: `${FRIENDS.length}件の友だちデータを同期しました` })
}
