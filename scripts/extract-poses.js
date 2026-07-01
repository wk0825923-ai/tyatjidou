const { Jimp } = require('jimp')
const path = require('path')
const fs = require('fs')

const SRC = 'C:/Users/Daiya/Downloads/koya株式会社/Loku/ロゴ写真/いろいろLokuちゃん.png'
const OUT = path.join(__dirname, '..', 'electron', 'poses')

if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true })

const BG_R = 254, BG_G = 253, BG_B = 249
const THRESHOLD = 35

function isBg(r, g, b) {
  return Math.sqrt((r-BG_R)**2+(g-BG_G)**2+(b-BG_B)**2) < THRESHOLD
}

function removeBg(img) {
  const { data, width, height } = img.bitmap
  const TH = 55, TS = 80
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y*width+x)*4
      const dist = Math.sqrt((data[i]-BG_R)**2+(data[i+1]-BG_G)**2+(data[i+2]-BG_B)**2)
      if (dist < TH) data[i+3] = 0
      else if (dist < TS) data[i+3] = Math.round(((dist-TH)/(TS-TH))*255)
    }
  }
  return img
}

// 各列の非背景ピクセル数を返す
function colActivity(img, x, y0, y1) {
  const { data, width } = img.bitmap
  let count = 0
  for (let y = y0; y < y1; y++) {
    const i = (y*width+x)*4
    if (!isBg(data[i], data[i+1], data[i+2])) count++
  }
  return count
}

// y範囲内で非背景ピクセルが多い行バンドを探す
function rowActivity(img, y, x0, x1) {
  const { data, width } = img.bitmap
  let count = 0
  for (let x = x0; x < x1; x++) {
    const i = (y*width+x)*4
    if (!isBg(data[i], data[i+1], data[i+2])) count++
  }
  return count
}

async function main() {
  console.log('読み込み中...')
  const src = await Jimp.read(SRC)
  const { width, height } = src.bitmap

  // y=600以降で行アクティビティを計測して各セクション境界を探す
  console.log('\n=== 行スキャン (y=580〜1254) ===')
  const bands = []
  let inBand = false, bandStart = 0
  for (let y = 580; y < height; y++) {
    const activity = rowActivity(src, y, 0, width)
    if (!inBand && activity > 15) { inBand = true; bandStart = y }
    if (inBand && activity < 5) {
      if (y - bandStart > 20) {
        bands.push({ y0: bandStart, y1: y })
        console.log(`band y=${bandStart}–${y} (h=${y-bandStart})`)
      }
      inBand = false
    }
  }
  if (inBand) { bands.push({ y0: bandStart, y1: height }); console.log(`band y=${bandStart}–${height}`) }

  // バンドを2行分（表情 + ポーズ）と仮定
  // 表情いろいろ: bands の下から2番目、いろんなポーズ: 最後のband
  if (bands.length < 2) { console.error('バンド検出失敗'); return }
  const row1band = bands[bands.length-2]
  const row2band = bands[bands.length-1]
  console.log('\n表情いろいろ band:', row1band)
  console.log('いろんなポーズ band:', row2band)

  // 各バンドで列クラスタを検出
  function detectCols(band, expectedCount) {
    const slots = []
    let inSlot = false, slotStart = 0
    for (let x = 0; x < width; x++) {
      const act = colActivity(src, x, band.y0, band.y1)
      if (!inSlot && act > 3) { inSlot = true; slotStart = x }
      if (inSlot && act <= 3) { slots.push({ x0: slotStart, x1: x }); inSlot = false }
    }
    if (inSlot) slots.push({ x0: slotStart, x1: width })
    // 小さいスロットを除外してキャラクター本体のみ残す
    const minW = (width / expectedCount) * 0.3
    return slots.filter(s => s.x1 - s.x0 > minW)
  }

  const row1cols = detectCols(row1band, 5)
  const row2cols = detectCols(row2band, 6)
  console.log('\n表情 cols:', row1cols.map(c => `x=${c.x0}-${c.x1}`).join(', '))
  console.log('ポーズ cols:', row2cols.map(c => `x=${c.x0}-${c.x1}`).join(', '))

  const POSES_ROW1 = ['smile','excited','thinking','yay','sad']
  const POSES_ROW2 = ['thanks','walk','write','work','idea','flag']

  // 切り出し＆背景除去
  async function extract(name, x0, x1, y0, y1) {
    const pad = 8
    const cx = Math.max(0, x0-pad), cw = Math.min(width, x1+pad) - cx
    const cy = Math.max(0, y0-pad), ch = Math.min(height, y1+pad) - cy
    const cropped = src.clone().crop({ x: cx, y: cy, w: cw, h: ch })
    removeBg(cropped)
    const out = path.join(OUT, `${name}.png`)
    await cropped.write(out)
    console.log(`✓ ${name}.png  (${cx},${cy}) ${cw}×${ch}`)
  }

  console.log('\n=== 切り出し ===')
  for (let i = 0; i < Math.min(row1cols.length, POSES_ROW1.length); i++) {
    const c = row1cols[i]
    await extract(POSES_ROW1[i], c.x0, c.x1, row1band.y0, row1band.y1)
  }
  for (let i = 0; i < Math.min(row2cols.length, POSES_ROW2.length); i++) {
    const c = row2cols[i]
    await extract(POSES_ROW2[i], c.x0, c.x1, row2band.y0, row2band.y1)
  }

  console.log('\n完了!')
}

main().catch(err => { console.error(err); process.exit(1) })
