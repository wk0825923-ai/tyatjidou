const { createClient } = require('@supabase/supabase-js')
const { spawnSync } = require('child_process')
const { writeFileSync, unlinkSync } = require('fs')
const { join } = require('path')
const { tmpdir } = require('os')

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://jfalipljqvuzigmxzeoy.supabase.co'
// フォールバック用 anon キー（公開キー）。RLSが user_id=auth.uid() のため、
// anon 単独ではキュー系テーブルを 1 行も読めず処理できない（＝縮退運転）。
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpmYWxpcGxqcXZ1emlnbXh6ZW95Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI4MDc2ODcsImV4cCI6MjA5ODM4MzY4N30.Wqw8W3LBJetv0edidP8QJNuuQh0-sRjPgB9kXKmcvjA'
// 認証の優先順位（すべて env 注入。start-daemon.ps1 が .env.local から読み込む）:
//  1) service_role キー … 全テナントを RLS バイパスで処理（将来のサーバー化向け）
//  2) ユーザーのメール/パスワード … 自分のテナントとしてログインし RLS を正当に通過
//     （デスクトップ常駐は単一ユーザーなので、これで十分かつ service_role より安全）
//  3) どちらも無ければ anon … RLS で全ブロックされ縮退運転
const SUPABASE_SERVICE_ROLE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim()
const LOKU_USER_EMAIL = (process.env.LOKU_USER_EMAIL || '').trim()
const LOKU_USER_PASSWORD = (process.env.LOKU_USER_PASSWORD || '').trim()
// Loku本体 公式API（送信はこちらを直叩き。ローカル Claude CLI + MCP 依存を排除）
const LOKU_API_BASE = (process.env.LOKU_API_BASE || 'https://l.oku-ai.co.jp/api/v1').trim()
const LOKU_API_KEY = (process.env.LOKU_API_KEY || '').trim()
const CLAUDE_PS1 = 'C:\\Users\\Daiya\\AppData\\Roaming\\npm\\claude.ps1'

const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY || SUPABASE_ANON_KEY, {
  auth: { autoRefreshToken: true, persistSession: false },
})
let authMode = SUPABASE_SERVICE_ROLE_KEY ? 'service_role' : 'anon'

// service_role が無ければユーザーログインしてセッションを張る（RLS を自テナントで通過）
async function initAuth() {
  if (SUPABASE_SERVICE_ROLE_KEY) return
  if (LOKU_USER_EMAIL && LOKU_USER_PASSWORD) {
    const { error } = await supabase.auth.signInWithPassword({
      email: LOKU_USER_EMAIL,
      password: LOKU_USER_PASSWORD,
    })
    authMode = error ? 'anon(ログイン失敗)' : 'user'
    if (error) log(`⚠️ ユーザーログイン失敗: ${error.message}`)
  }
}
const processing = new Set()

function log(msg) {
  console.log(`[${new Date().toLocaleTimeString('ja-JP')}] ${msg}`)
}

function callClaude(prompt, allowedTools) {
  const promptFile = join(tmpdir(), `loku-prompt-${Date.now()}.txt`)
  try {
    const bom = Buffer.from([0xEF, 0xBB, 0xBF])
    writeFileSync(promptFile, Buffer.concat([bom, Buffer.from(prompt, 'utf8')]))
    const toolsArg = allowedTools ? `--allowedTools '${allowedTools}'` : ''
    const psCommand = `$p = Get-Content -Raw -Path '${promptFile}'; & '${CLAUDE_PS1}' -p $p ${toolsArg}`
    return spawnSync('powershell', ['-NonInteractive', '-Command', psCommand], {
      timeout: 90000,
      encoding: 'utf8',
    })
  } finally {
    try { unlinkSync(promptFile) } catch {}
  }
}

// Loku本体 公式APIでテキスト送信。Idempotency-Key で二重送信を防止（同一 row.id なら安全に再送）。
async function sendLokuMessage(friendId, text, idempotencyKey) {
  const res = await fetch(`${LOKU_API_BASE}/messages`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${LOKU_API_KEY}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': idempotencyKey,
    },
    body: JSON.stringify({ friendId, messages: [{ type: 'text', text }] }),
  })
  if (!res.ok) {
    const body = await res.text().catch(() => '')
    throw new Error(`Loku API ${res.status}: ${body.slice(0, 200)}`)
  }
  return res.json().catch(() => ({}))
}

async function sendViaLoku(row) {
  if (processing.has(row.id)) return
  processing.add(row.id)

  try {
    const { data: current } = await supabase
      .from('pending_sends')
      .select('status')
      .eq('id', row.id)
      .single()

    if (!current || current.status !== 'pending') return
    if (!LOKU_API_KEY) throw new Error('LOKU_API_KEY 未設定（.env.local に設定してください）')

    log(`送信中: ${row.friend_id} - "${row.message}"`)

    // row.id を Idempotency-Key に使う（再試行しても二重送信されない）
    await sendLokuMessage(row.friend_id, row.message, row.id)

    await supabase.from('pending_sends').update({ status: 'sent' }).eq('id', row.id)
    log(`✓ 送信完了: ${row.id}`)
  } catch (err) {
    log(`✗ 送信失敗 (${row.id}): ${err.message}`)
    await supabase.from('pending_sends').update({ status: 'failed' }).eq('id', row.id)
  } finally {
    processing.delete(row.id)
  }
}

async function suggestViaLoku(row) {
  if (processing.has(`suggest-${row.id}`)) return
  processing.add(`suggest-${row.id}`)

  try {
    const { data: current } = await supabase
      .from('suggestion_requests')
      .select('status')
      .eq('id', row.id)
      .single()

    if (!current || current.status !== 'pending') return

    log(`AI返信案生成中: ${row.friend_id}`)

    const prompt = `mcp__claude_ai_Loku__ai_suggest_chat_replyツールを使って、友達ID「${row.friend_id}」への返信候補を生成してください。生成した返信文のみを出力してください。説明・前置き・引用符は不要です。`
    const result = callClaude(prompt, 'mcp__claude_ai_Loku__ai_suggest_chat_reply')

    if (result.status === 0) {
      const suggestion = result.stdout.trim()
      await supabase
        .from('suggestion_requests')
        .update({ suggestion, status: 'done' })
        .eq('id', row.id)
      log(`✓ 返信案生成完了: "${suggestion.slice(0, 30)}..."`)
    } else {
      throw new Error(result.stderr?.slice(0, 200) || 'Claude CLI error')
    }
  } catch (err) {
    log(`✗ 返信案生成失敗 (${row.id}): ${err.message}`)
    await supabase.from('suggestion_requests').update({ status: 'failed' }).eq('id', row.id)
  } finally {
    processing.delete(`suggest-${row.id}`)
  }
}

async function generateInsight(row) {
  if (processing.has(`insight-${row.id}`)) return
  processing.add(`insight-${row.id}`)

  try {
    const { data: current } = await supabase
      .from('friend_insights')
      .select('status')
      .eq('id', row.id)
      .single()

    if (!current || current.status !== 'pending') return

    await supabase.from('friend_insights').update({ status: 'generating' }).eq('id', row.id)
    log(`顧客インサイト生成中: ${row.friend_id}`)

    const prompt = `友達ID「${row.friend_id}」の会話を分析してください。
mcp__claude_ai_Loku__chat_friends_with_messagesで会話履歴を取得してから、以下のJSONのみを出力してください（説明不要）：
{"summary":"この人との関係性を2〜3文で要約","next_step":"次にすべき具体的なアクション1文","caution":"注意点（なければnull）","tags":["タグ1","タグ2"]}`

    const result = callClaude(prompt, 'mcp__claude_ai_Loku__chat_friends_with_messages')

    if (result.status === 0) {
      const output = result.stdout.trim()
      const match = output.match(/\{[\s\S]*\}/)
      if (!match) throw new Error('JSON not found in output')
      const parsed = JSON.parse(match[0])
      await supabase.from('friend_insights').update({
        summary: parsed.summary || null,
        next_step: parsed.next_step || null,
        caution: parsed.caution || null,
        tags: Array.isArray(parsed.tags) ? parsed.tags : [],
        status: 'done',
        generated_at: new Date().toISOString(),
      }).eq('id', row.id)
      log(`✓ インサイト生成完了: ${row.friend_id}`)
    } else {
      throw new Error(result.stderr?.slice(0, 200) || 'Claude CLI error')
    }
  } catch (err) {
    log(`✗ インサイト生成失敗 (${row.id}): ${err.message}`)
    await supabase.from('friend_insights').update({ status: 'failed' }).eq('id', row.id)
  } finally {
    processing.delete(`insight-${row.id}`)
  }
}

async function generateBroadcast(row) {
  if (processing.has(`broadcast-${row.id}`)) return
  processing.add(`broadcast-${row.id}`)

  try {
    const { data: current } = await supabase
      .from('personalized_broadcasts')
      .select('status')
      .eq('id', row.id)
      .single()

    if (!current || current.status !== 'pending') return

    await supabase.from('personalized_broadcasts').update({ status: 'generating' }).eq('id', row.id)
    log(`パーソナルメッセージ生成中: ${row.friend_name} (${row.friend_id})`)

    const prompt = `友達ID「${row.friend_id}」（名前: ${row.friend_name}）に向けて個別メッセージを1つ書いてください。
まずmcp__claude_ai_Loku__chat_friends_with_messagesで会話履歴を確認してから、以下の目的に沿った自然な日本語メッセージを生成してください。
目的: ${row.purpose}
ルール:
- メッセージ本文のみ出力する（前置き・説明・引用符不要）
- 相手の名前や会話の文脈を自然に反映させる
- 200文字以内`

    const result = callClaude(prompt, 'mcp__claude_ai_Loku__chat_friends_with_messages')

    if (result.status === 0) {
      const generated_message = result.stdout.trim()
      await supabase
        .from('personalized_broadcasts')
        .update({ generated_message, status: 'done' })
        .eq('id', row.id)
      log(`✓ パーソナルメッセージ生成完了: ${row.friend_name} - "${generated_message.slice(0, 30)}..."`)
    } else {
      throw new Error(result.stderr?.slice(0, 200) || 'Claude CLI error')
    }
  } catch (err) {
    log(`✗ パーソナルメッセージ生成失敗 (${row.id}): ${err.message}`)
    await supabase.from('personalized_broadcasts').update({ status: 'failed' }).eq('id', row.id)
  } finally {
    processing.delete(`broadcast-${row.id}`)
  }
}

async function processPending() {
  const { data: sends } = await supabase
    .from('pending_sends')
    .select('*')
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
  for (const row of sends || []) sendViaLoku(row)

  const { data: suggestions } = await supabase
    .from('suggestion_requests')
    .select('*')
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
  for (const row of suggestions || []) suggestViaLoku(row)

  const { data: broadcasts } = await supabase
    .from('personalized_broadcasts')
    .select('*')
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
  for (const row of broadcasts || []) generateBroadcast(row)

  const { data: insights } = await supabase
    .from('friend_insights')
    .select('*')
    .eq('status', 'pending')
    .order('created_at', { ascending: true })
  for (const row of insights || []) generateInsight(row)
}

async function main() {
  log('Lokuデーモン起動 (送信 + AI返信案 + パーソナル配信)')
  await initAuth()
  if (authMode === 'service_role') {
    log('認証: service_role（全テナント・RLSバイパス・正常）')
  } else if (authMode === 'user') {
    log(`認証: ユーザーログイン（${LOKU_USER_EMAIL} / 自テナントを処理・正常）`)
  } else {
    log('⚠️ 警告: 認証情報が無いため anon で縮退運転中。')
    log('⚠️ RLS によりキューが読めず、送信/AI/配信/インサイトは処理されません。')
    log('⚠️ 対処: .env.local に LOKU_USER_EMAIL / LOKU_USER_PASSWORD を追記して再起動してください。')
  }

  await processPending()

  supabase
    .channel('loku-daemon')
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'pending_sends' }, (p) => {
      if (p.new?.status === 'pending') sendViaLoku(p.new)
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'suggestion_requests' }, (p) => {
      if (p.new?.status === 'pending') suggestViaLoku(p.new)
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'personalized_broadcasts' }, (p) => {
      if (p.new?.status === 'pending') generateBroadcast(p.new)
    })
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'friend_insights' }, (p) => {
      if (p.new?.status === 'pending') generateInsight(p.new)
    })
    .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'friend_insights' }, (p) => {
      if (p.new?.status === 'pending') generateInsight(p.new)
    })
    .subscribe((status) => {
      if (status === 'SUBSCRIBED') log('Realtime接続OK - 監視中...')
      if (status === 'CHANNEL_ERROR') log('Realtimeエラー。ポーリングで継続')
    })

  setInterval(processPending, 10000)

  process.on('SIGINT', () => { log('停止'); process.exit(0) })
}

main().catch((err) => { console.error('起動エラー:', err); process.exit(1) })
