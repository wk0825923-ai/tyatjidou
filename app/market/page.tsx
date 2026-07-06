'use client'

import React, { useState } from 'react'
import { Sidebar } from '../components/Sidebar'
import {
  Store, Star, ShieldCheck, Sparkles, Send, ArrowLeft,
  TrendingUp, Repeat, Award, Users, Wallet, Lock,
} from 'lucide-react'

const G = '#06C755'

// ── 型 ───────────────────────────────────────────────────
interface Mascot {
  id: string
  face: string
  name: string
  biz: string
  level: string
  trained: number      // 学習した返信数
  accuracy: number     // 応答精度 %
  replies: number      // 累計対応数
  rating: number
  ratingN: number
  price: number        // 0 = 自分のマスコット（販売元）
  lineage: string[]
  tags: string[]
  trials: Record<string, string>
  seller?: boolean
}

interface RefluxLog {
  ico: string; who: string; detail: string; trained: number; royalty: number
}

// ── マスコットデータ ──────────────────────────────────────
const MASCOTS: Mascot[] = [
  {
    id: 'komachi', face: '🦊', name: 'こまちゃん', biz: '税理士事務所', level: 'Lv.42 一人前',
    trained: 8420, accuracy: 94, replies: 12800, rating: 4.8, ratingN: 63, price: 0, seller: true,
    lineage: ['初代 こまちゃん'], tags: ['確定申告', '初回相談', '料金案内', '日程調整'],
    trials: {
      料金: '初回のご相談は無料です。顧問契約は月額3万円〜、規模に応じてお見積りしますね😊',
      予約: 'ご予約承ります！ご希望の日時を2〜3候補いただけますか？',
      default: 'ありがとうございます！税務のことなら何でもお聞きくださいね。まずはお困りごとを教えてください。',
    },
  },
  {
    id: 'hari', face: '🐰', name: 'はりぴょん', biz: '鍼灸サロン', level: 'Lv.55 ベテラン',
    trained: 15200, accuracy: 96, replies: 24100, rating: 4.9, ratingN: 118, price: 48000,
    lineage: ['初代 はりぴょん'], tags: ['肩こり', '予約', '回数券', 'アフターケア'],
    trials: {
      料金: '初回体験は60分3,980円です✨ 回数券だと1回あたりぐっとお得になりますよ！',
      予約: '空き状況お調べしますね！平日夜と土日、どちらがご希望ですか？',
      default: 'お身体のお悩み、聞かせてくださいね🌿 肩こり・腰痛・自律神経、なんでもご相談ください。',
    },
  },
  {
    id: 'men', face: '🍜', name: 'めんつる', biz: 'ラーメン店', level: 'Lv.38 一人前',
    trained: 6100, accuracy: 91, replies: 9400, rating: 4.6, ratingN: 41, price: 29000,
    lineage: ['初代 めんつる'], tags: ['メニュー', '混雑状況', 'クーポン', 'テイクアウト'],
    trials: {
      料金: '看板の特製豚骨は980円！大盛り無料デーは毎週水曜です🍜',
      予約: '当店は行列必至なので、テイクアウト予約が確実ですよ！ご注文どうぞ。',
      default: 'いらっしゃい！本日のおすすめは限定20食の煮干しそばです。何にします？',
    },
  },
  {
    id: 'bika', face: '💅', name: 'びかりん', biz: 'ネイルサロン', level: 'Lv.61 達人',
    trained: 19800, accuracy: 97, replies: 31200, rating: 4.9, ratingN: 205, price: 65000,
    lineage: ['初代 びかりん'], tags: ['デザイン相談', '予約', 'リペア', 'キャンペーン'],
    trials: {
      料金: 'ワンカラー5,500円〜、アートはデザインによって+1,100円〜です💕',
      予約: 'ご新規さま歓迎です！お爪の状態を伺いたいので、写真送っていただけますか？',
      default: 'こんにちは💅 なりたいイメージや好きな色、ありますか？一緒に決めましょう！',
    },
  },
]

const REFLUX_SCENARIOS: RefluxLog[] = [
  { ico: '🐰', who: 'はりぴょん（鍼灸サロン）', detail: '回数券の問い合わせ対応を学習', trained: 180, royalty: 1200 },
  { ico: '🍜', who: 'めんつる（ラーメン店）', detail: '混雑時間帯の案内パターンを学習', trained: 95, royalty: 600 },
  { ico: '💅', who: 'びかりん（ネイルサロン）', detail: 'デザイン相談の言い回しを学習', trained: 220, royalty: 1500 },
  { ico: '🦊', who: 'こまちゃん系列店', detail: '確定申告期の頻出質問を学習', trained: 310, royalty: 2000 },
]

type Tab = 'shop' | 'seller' | 'owned'
interface ChatMsg { role: 'user' | 'bot'; text: string }

// ── メインページ ─────────────────────────────────────────
export default function MarketPage() {
  const [tab, setTab] = useState<Tab>('shop')
  const [wallet, setWallet] = useState(50000)
  const [owned, setOwned] = useState<string[]>([])
  const [selected, setSelected] = useState<string | null>(null)

  // 育て主ダッシュボード用
  const [reflux, setReflux] = useState<RefluxLog[]>([])
  const sellerBoost = reflux.reduce((s, r) => s + r.trained, 0)
  const royalty = reflux.reduce((s, r) => s + r.royalty, 0)
  const salesCount = Math.min(4, reflux.length)

  function buy(m: Mascot) {
    if (owned.includes(m.id)) return
    if (wallet < m.price) return
    setWallet(w => w - m.price)
    setOwned(o => [...o, m.id])
  }

  function simulateReflux() {
    const s = REFLUX_SCENARIOS[Math.floor(Math.random() * REFLUX_SCENARIOS.length)]
    setReflux(r => [...r, s])
  }

  const shopMascots = MASCOTS.filter(m => !m.seller)
  const selMascot = selected ? MASCOTS.find(m => m.id === selected) ?? null : null

  return (
    <div className="flex min-h-screen bg-[#F3F5F8]">
      <Sidebar />

      <main className="flex-1 lg:ml-56 min-w-0">
        {/* ヘッダー */}
        <div className="sticky top-14 lg:top-0 z-20 bg-white border-b border-[#E5E9F0] px-6 py-4 flex items-center justify-between">
          <div>
            <h1 className="text-[15px] font-bold text-[#0D1421] flex items-center gap-2">
              <Store size={16} color={G} /> のれん分けマーケット
            </h1>
            <p className="text-xs text-[#9CA0B0] mt-0.5">育てたAIマスコットを売買・データ還流で育てる</p>
          </div>
          <div className="flex items-center gap-2 text-sm px-4 py-2 rounded-xl font-semibold bg-[#FFF9EC] text-[#B4820E] border border-[#F3E3B0]">
            <Wallet size={14} /> 残高 ¥{wallet.toLocaleString()}
          </div>
        </div>

        <div className="px-6 py-6 max-w-7xl">
          {/* タブ */}
          {!selMascot && (
            <div className="flex gap-2 mb-6 flex-wrap">
              {([
                { key: 'shop' as const, Icon: Store, label: 'マーケット' },
                { key: 'seller' as const, Icon: TrendingUp, label: '育て主ダッシュボード' },
                { key: 'owned' as const, Icon: ShieldCheck, label: `購入済み (${owned.length})` },
              ]).map(t => (
                <button key={t.key} onClick={() => setTab(t.key)}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-[13px] font-medium transition-all border ${
                    tab === t.key
                      ? 'border-transparent text-white bg-line-green'
                      : 'bg-card border-border text-muted-foreground hover:border-[#C8CDD8] hover:text-foreground'
                  }`}
                  style={tab === t.key ? { background: G } : undefined}>
                  <t.Icon size={13} />
                  {t.label}
                </button>
              ))}
            </div>
          )}

          {/* 詳細ビュー */}
          {selMascot ? (
            <MascotDetail
              m={selMascot}
              owned={owned.includes(selMascot.id)}
              canAfford={wallet >= selMascot.price}
              onBack={() => setSelected(null)}
              onBuy={() => buy(selMascot)}
            />
          ) : tab === 'shop' ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {shopMascots.map(m => (
                <MascotCard key={m.id} m={m} owned={owned.includes(m.id)} onClick={() => setSelected(m.id)} />
              ))}
            </div>
          ) : tab === 'seller' ? (
            <SellerDashboard
              reflux={reflux} sellerBoost={sellerBoost} royalty={royalty}
              salesCount={salesCount} onSimulate={simulateReflux}
            />
          ) : (
            <OwnedList owned={owned} onSelect={setSelected} />
          )}
        </div>
      </main>
    </div>
  )
}

// ── マスコットカード ─────────────────────────────────────
function MascotCard({ m, owned, onClick }: { m: Mascot; owned: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick}
      className="relative text-left bg-white rounded-2xl border border-[#E5E9F0] p-5 hover:border-[#06C755] hover:shadow-[0_6px_18px_rgba(13,20,33,0.08)] hover:-translate-y-0.5 transition-all">
      {owned && (
        <span className="absolute top-3 right-3 text-[11px] font-bold px-2 py-0.5 rounded-full text-white" style={{ background: G }}>
          購入済み
        </span>
      )}
      <span className="text-4xl block mb-1.5">{m.face}</span>
      <div className="font-bold text-[#0D1421] text-[15px]">{m.name}</div>
      <div className="text-xs font-semibold text-[#3B82F6] mt-0.5 mb-2.5">{m.biz}</div>
      <span className="inline-flex items-center gap-1 text-[11px] text-[#B4820E] bg-[#FFF9EC] border border-[#F3E3B0] px-2 py-0.5 rounded-full">
        <Star size={10} /> {m.level}
      </span>
      <div className="h-1.5 rounded-full bg-[#F3F5F8] overflow-hidden my-3">
        <div className="h-full rounded-full transition-all duration-700"
          style={{ width: `${m.accuracy}%`, background: `linear-gradient(90deg, #3B82F6, ${G})` }} />
      </div>
      <div className="flex justify-between text-[11px] text-[#9CA0B0]">
        <span>応答精度 {m.accuracy}%</span>
        <span>★{m.rating} ({m.ratingN})</span>
      </div>
      <div className="mt-3 text-lg font-black" style={{ color: G }}>¥{m.price.toLocaleString()}</div>
    </button>
  )
}

// ── マスコット詳細 ───────────────────────────────────────
function MascotDetail({ m, owned, canAfford, onBack, onBuy }: {
  m: Mascot; owned: boolean; canAfford: boolean; onBack: () => void; onBuy: () => void
}) {
  const [chat, setChat] = useState<ChatMsg[]>([{ role: 'bot', text: m.trials.default }])
  const [input, setInput] = useState('')
  const [turns, setTurns] = useState(0)
  const trialLeft = Math.max(0, 3 - turns)

  function send() {
    const txt = input.trim()
    if (!txt || turns >= 3) return
    let reply = m.trials.default
    if (/料金|いくら|値段|価格|費用/.test(txt)) reply = m.trials.料金
    else if (/予約|空き|予定|日時/.test(txt)) reply = m.trials.予約
    setChat(c => [...c, { role: 'user', text: txt }, { role: 'bot', text: reply }])
    setInput('')
    setTurns(t => t + 1)
  }

  return (
    <div>
      <button onClick={onBack} className="flex items-center gap-1.5 text-sm text-[#9CA0B0] hover:text-[#0D1421] mb-4 transition-colors">
        <ArrowLeft size={15} /> マーケットに戻る
      </button>

      <div className="grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-5">
        {/* アバター */}
        <div className="bg-white rounded-2xl border border-[#E5E9F0] p-6 text-center h-fit">
          <span className="text-6xl block">{m.face}</span>
          <div className="font-bold text-[#0D1421] text-lg mt-2">{m.name}</div>
          <div className="text-sm font-semibold text-[#3B82F6]">{m.biz}</div>
          <span className="inline-flex items-center gap-1 text-[11px] text-[#B4820E] bg-[#FFF9EC] border border-[#F3E3B0] px-2 py-0.5 rounded-full mt-3">
            <Star size={10} /> {m.level}
          </span>
        </div>

        <div className="space-y-4">
          {/* ステータス */}
          <Card title="ステータス" Icon={Award}>
            <div className="grid grid-cols-2 gap-3">
              <Stat k="学習した返信数" v={`${m.trained.toLocaleString()}件`} accent />
              <Stat k="応答精度" v={`${m.accuracy}%`} accent />
              <Stat k="累計対応数" v={`${m.replies.toLocaleString()}件`} />
              <Stat k="レビュー" v={`★${m.rating} (${m.ratingN})`} />
            </div>
            <div className="mt-3.5">
              <p className="text-[11px] text-[#9CA0B0] mb-1.5">得意な対応</p>
              <div className="flex flex-wrap gap-1.5">
                {m.tags.map(t => (
                  <span key={t} className="text-[11px] bg-[#F3F5F8] border border-[#E5E9F0] px-2 py-0.5 rounded-full text-[#5C6480]">{t}</span>
                ))}
              </div>
            </div>
          </Card>

          {/* 血統書 */}
          <Card title="血統書" Icon={ShieldCheck}>
            <div className="flex items-center gap-2 flex-wrap text-sm">
              {m.lineage.map((p, i) => (
                <React.Fragment key={i}>
                  <span className="bg-[#F3F5F8] border border-[#E5E9F0] px-2.5 py-1 rounded-lg font-semibold text-[#5C6480]">{p}</span>
                  <span style={{ color: G }}>→</span>
                </React.Fragment>
              ))}
              <span className="inline-flex items-center gap-1 bg-[#FFF9EC] border border-[#F3E3B0] px-2.5 py-1 rounded-lg font-semibold text-[#B4820E]">
                <Lock size={12} /> 血統(核)ロック・再販不可
              </span>
            </div>
            <p className="text-[12px] text-[#9CA0B0] mt-2.5 leading-relaxed">
              購入後にあなたが育てた&quot;派生分&quot;はあなたの資産になりますが、元の育て主の血統は親として残り、コピー再販はできません。
            </p>
          </Card>

          {/* 試用チャット */}
          <Card title="試用チャット" Icon={Sparkles} extra={<span className="text-[11px] text-[#D97706] font-normal ml-1">— 無料は3往復まで</span>}>
            <div className="bg-[#F3F5F8] rounded-xl p-3.5 max-h-72 overflow-y-auto flex flex-col gap-2.5">
              {chat.map((c, i) => (
                <div key={i} className={`max-w-[80%] px-3 py-2 rounded-2xl text-[13px] leading-relaxed ${
                  c.role === 'user'
                    ? 'self-end text-white rounded-br-sm'
                    : 'self-start bg-white border border-[#E5E9F0] rounded-bl-sm'
                }`} style={c.role === 'user' ? { background: '#3B82F6' } : undefined}>
                  {c.role === 'bot' && <span className="block text-[10px] font-bold mb-0.5" style={{ color: G }}>{m.name}</span>}
                  {c.text}
                </div>
              ))}
            </div>
            <div className="flex gap-2 mt-3">
              <input
                value={input}
                onChange={e => setInput(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter') send() }}
                placeholder="「料金は？」「予約したい」など試してみて…"
                className="flex-1 bg-[#F3F5F8] border border-[#E5E9F0] rounded-xl px-3.5 py-2.5 text-[13px] text-[#0D1421] focus:outline-none focus:border-[#3B82F6]"
              />
              <button onClick={send}
                className="px-4 rounded-xl text-white font-semibold flex items-center gap-1.5 text-sm"
                style={{ background: G }}>
                <Send size={14} /> 送信
              </button>
            </div>
            <p className="text-[11px] text-[#D97706] mt-2">
              {trialLeft > 0 ? `残り ${trialLeft} 往復` : '試用終了 — 気に入ったら購入を🏮'}
            </p>
          </Card>

          {/* 購入 */}
          <div className="bg-white rounded-2xl border border-[#E5E9F0] p-6 text-center">
            {owned ? (
              <>
                <div className="text-lg font-bold flex items-center justify-center gap-1.5" style={{ color: G }}>
                  <ShieldCheck size={18} /> 購入済み
                </div>
                <p className="text-[13px] text-[#9CA0B0] mt-1">「購入済み」タブから利用・育成できます</p>
              </>
            ) : (
              <>
                <div className="text-2xl font-black mb-1" style={{ color: G }}>¥{m.price.toLocaleString()}</div>
                <p className="text-xs text-[#9CA0B0] mb-4">のれん分け価格・再販不可 / 利用データは元の育て主にも匿名で還流</p>
                <button onClick={onBuy} disabled={!canAfford}
                  className="px-6 py-3 rounded-xl text-white font-bold text-[15px] transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  style={{ background: G }}>
                  🏮 のれん分けを受ける
                </button>
                {!canAfford && <p className="text-[11px] text-[#EF4444] mt-2">残高が足りません</p>}
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}

// ── 育て主ダッシュボード ─────────────────────────────────
function SellerDashboard({ reflux, sellerBoost, royalty, salesCount, onSimulate }: {
  reflux: RefluxLog[]; sellerBoost: number; royalty: number; salesCount: number; onSimulate: () => void
}) {
  const base = 8420, baseAcc = 94
  const trained = base + sellerBoost
  const acc = Math.min(99, baseAcc + Math.floor(sellerBoost / 400))

  return (
    <div>
      <div className="bg-white rounded-2xl border border-[#E5E9F0] p-5 mb-4 flex items-center gap-4">
        <span className="text-4xl">🦊</span>
        <div>
          <p className="font-bold text-[#0D1421]">あなたのマスコット「こまちゃん」</p>
          <p className="text-[13px] text-[#9CA0B0]">のれん分け先が使うほど、還流データで学習量と精度が上がります</p>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        <MetricCard Icon={Sparkles} k="学習した返信数" v={trained.toLocaleString()} delta={sellerBoost > 0 ? `+${sellerBoost.toLocaleString()} (還流)` : '還流待ち'} accent />
        <MetricCard Icon={TrendingUp} k="応答精度" v={`${acc}%`} delta={acc > baseAcc ? `+${acc - baseAcc}pt` : '—'} accent />
        <MetricCard Icon={Users} k="のれん分け先" v={`${salesCount}件`} delta="" />
        <MetricCard Icon={Wallet} k="継続ロイヤリティ" v={`¥${royalty.toLocaleString()}`} delta="" gold />
      </div>

      <div className="bg-white rounded-2xl border border-[#E5E9F0] p-5">
        <p className="font-bold text-[#0D1421] flex items-center gap-2 mb-1">
          <Repeat size={16} color={G} /> データ還流ログ
        </p>
        <p className="text-[13px] text-[#9CA0B0] mb-3">
          のれん分け先での利用が、匿名化・抽象化された学習シグナルとして戻ってきます。
        </p>

        {reflux.length === 0 ? (
          <div className="py-8 text-center text-[#9CA0B0] text-sm">
            まだ還流はありません。<br />下のボタンで「のれん分け先が接客した」状況をシミュレートできます。
          </div>
        ) : (
          <div>
            {reflux.slice().reverse().map((r, i) => (
              <div key={i} className="flex items-center gap-3 py-2.5 border-b border-[#F0F2F5] last:border-none text-sm">
                <span className="text-xl">{r.ico}</span>
                <div className="min-w-0">
                  <div className="font-semibold text-[#0D1421]">{r.who}</div>
                  <div className="text-[12px] text-[#9CA0B0]">{r.detail}</div>
                </div>
                <span className="ml-auto font-bold shrink-0" style={{ color: G }}>
                  +{r.trained}件 / +¥{r.royalty.toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}

        <button onClick={onSimulate}
          className="mt-4 px-5 py-2.5 rounded-xl text-white font-bold text-sm flex items-center gap-2"
          style={{ background: G }}>
          <Repeat size={15} /> のれん分け先の接客をシミュレート
        </button>
      </div>
    </div>
  )
}

// ── 購入済みリスト ───────────────────────────────────────
function OwnedList({ owned, onSelect }: { owned: string[]; onSelect: (id: string) => void }) {
  if (owned.length === 0) {
    return (
      <div className="py-16 text-center text-[#9CA0B0] text-sm">
        まだ購入したマスコットはありません。<br />マーケットから&quot;のれん分け&quot;を受けてみましょう。
      </div>
    )
  }
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {owned.map(id => {
        const m = MASCOTS.find(x => x.id === id)!
        return (
          <button key={id} onClick={() => onSelect(id)}
            className="relative text-left bg-white rounded-2xl border border-[#E5E9F0] p-5 hover:border-[#06C755] hover:shadow-[0_6px_18px_rgba(13,20,33,0.08)] transition-all">
            <span className="absolute top-3 right-3 inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-[#F3F5F8] text-[#9CA0B0] border border-[#E5E9F0]">
              <Lock size={10} /> 再販不可
            </span>
            <span className="text-4xl block mb-1.5">{m.face}</span>
            <div className="font-bold text-[#0D1421] text-[15px]">{m.name}</div>
            <div className="text-xs font-semibold text-[#3B82F6] mt-0.5 mb-2.5">{m.biz}</div>
            <div className="h-1.5 rounded-full bg-[#F3F5F8] overflow-hidden my-3">
              <div className="h-full rounded-full" style={{ width: `${m.accuracy}%`, background: `linear-gradient(90deg, #3B82F6, ${G})` }} />
            </div>
            <div className="flex justify-between text-[11px] text-[#9CA0B0]">
              <span>応答精度 {m.accuracy}%</span>
              <span>あなたの派生 +0</span>
            </div>
          </button>
        )
      })}
    </div>
  )
}

// ── 共通UI ──────────────────────────────────────────────
function Card({ title, Icon, extra, children }: {
  title: string; Icon: React.ElementType; extra?: React.ReactNode; children: React.ReactNode
}) {
  return (
    <div className="bg-white rounded-2xl border border-[#E5E9F0] p-5">
      <p className="text-sm font-semibold text-[#0D1421] mb-3.5 flex items-center gap-2">
        <Icon size={15} color={G} /> {title}{extra}
      </p>
      {children}
    </div>
  )
}

function Stat({ k, v, accent }: { k: string; v: string; accent?: boolean }) {
  return (
    <div className="bg-[#F3F5F8] rounded-xl px-3.5 py-3">
      <div className="text-[11px] text-[#9CA0B0]">{k}</div>
      <div className="text-lg font-black mt-0.5" style={{ color: accent ? G : '#0D1421' }}>{v}</div>
    </div>
  )
}

function MetricCard({ Icon, k, v, delta, accent, gold }: {
  Icon: React.ElementType; k: string; v: string; delta: string; accent?: boolean; gold?: boolean
}) {
  return (
    <div className="bg-white rounded-2xl border border-[#E5E9F0] p-4">
      <div className="text-[12px] text-[#9CA0B0] flex items-center gap-1.5"><Icon size={13} /> {k}</div>
      <div className="text-2xl font-black mt-1" style={{ color: gold ? '#B4820E' : accent ? G : '#0D1421' }}>{v}</div>
      {delta && <div className="text-[11px] mt-0.5" style={{ color: G }}>{delta}</div>}
    </div>
  )
}
