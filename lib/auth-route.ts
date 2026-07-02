import { createSupabaseServer } from './supabase-server'
import { NextResponse } from 'next/server'

export async function getAuthenticatedUser() {
  const supabase = await createSupabaseServer()
  const { data: { user }, error } = await supabase.auth.getUser()
  if (!user || error) {
    return { user: null, supabase, errorResponse: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) }
  }
  return { user, supabase, errorResponse: null }
}
