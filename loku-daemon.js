const { createClient } = require('@supabase/supabase-js')
const { spawnSync } = require('child_process')
const { writeFileSync, unlinkSync } = require('fs')
const { join } = require('path')
const { tmpdir } = require('os')

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://jfalipljqvuzigmxzeoy.supabase.co'
// フォールバック用 anon キー（公開キー）。RLSが user_id=auth.uid() のため、
// anon 単独ではキュー系テーブルを 1 行も読めず処理できない（＝縮退運転）。
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImpmYWxpcGxqcXZ1emlnbXh6ZW95Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODI4MDc2ODcsImV4cCI6MjA5ODM4MzY4N30.Wqw8W3LBJetv0edidP8QJNuuQh0-sRjPgB9kXKmcvjA'
// バックグラウンドワーカーは全テナントのキューを処理するため RLS をバイパスする service_role が必須。
// 値は env で注入（start-daemon.ps1 が .env.local から読み込む）。未設定なら anon に縮退。
const SUPABASE_KEY = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim() || SUPABASE_ANON_KEY
const USING_SERVICE_ROLE = SUPABASE_KEY !== SUPABASE_ANON_KEY
const CLAUDE_PS1 = 'C:\\Users\\Daiya\\AppData\\Roaming\\npm\\claude.ps1'

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY)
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

    log(`送信中: ${row.friend_id} - "${row.message}"`)

    const prompt = `mcp__claude_ai_Loku__chat_sendツールだけを使って、以下のメッセージを今すぐ送信してください。他のツールは使わないでください。\nfriendId: ${row.friend_id}\nmessage: ${row.message}`
    const result = callClaude(prompt, 'mcp__claude_ai_Loku__chat_send')

    if (result.status === 0) {
      await supabase.from('pending_sends').update({ status: 'sent' }).eq('id', row.id)
      log(`✓ 送信完了: ${row.id}`)
    } else {
      throw new Error(result.stderr?.slice(0, 200) || 'Claude CLI error')
    }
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
  if (USING_SERVICE_ROLE) {
    log('認証: service_role キー使用（RLSバイパス・正常）')
  } else {
    log('⚠️ 警告: service_role キー未設定のため anon キーで縮退運転中。')
    log('⚠️ RLS により全テナントのキューが読めず、送信/AI/配信/インサイトは処理されません。')
    log('⚠️ 対処: .env.local に SUPABASE_SERVICE_ROLE_KEY=... を追記して再起動してください。')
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
