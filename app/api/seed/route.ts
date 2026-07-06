import { NextResponse } from 'next/server'
import { getAuthenticatedUser } from '@/lib/auth-route'

export async function POST() {
  const { supabase, errorResponse } = await getAuthenticatedUser()
  if (errorResponse) return errorResponse

  const { data: settings } = await supabase
    .from('user_settings')
    .select('loku_api_key')
    .maybeSingle()

  if (!settings?.loku_api_key) {
    return NextResponse.json({ message: 'APIキーが設定されていません。設定ページで Loku API キーを入力してください。' })
  }

  return NextResponse.json({ message: 'データはLokuのWebhook経由でリアルタイムに同期されます。' })
}
