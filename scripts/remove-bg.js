const { Jimp } = require('jimp')
const path = require('path')

const INPUT  = path.join(__dirname, '..', 'electron', 'chara.png')
const OUTPUT = path.join(__dirname, '..', 'electron', 'chara-transparent.png')

async function main() {
  console.log('読み込み中...')
  const img = await Jimp.read(INPUT)

  const { data, width, height } = img.bitmap

  // 四隅から背景色をサンプリングして平均を取る
  const corners = [[2,2],[2,height-3],[width-3,2],[width-3,height-3]]
  let sumR=0,sumG=0,sumB=0
  for (const [cx,cy] of corners) {
    const i=(cy*width+cx)*4
    sumR+=data[i]; sumG+=data[i+1]; sumB+=data[i+2]
  }
  const bgR=Math.round(sumR/4), bgG=Math.round(sumG/4), bgB=Math.round(sumB/4)
  console.log(`背景色: rgb(${bgR}, ${bgG}, ${bgB})`)

  const THRESHOLD_HARD = 28
  const THRESHOLD_SOFT = 55

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4
      const r = data[idx], g = data[idx+1], b = data[idx+2]
      const dist = Math.sqrt((r-bgR)**2 + (g-bgG)**2 + (b-bgB)**2)

      if (dist < THRESHOLD_HARD) {
        data[idx+3] = 0
      } else if (dist < THRESHOLD_SOFT) {
        data[idx+3] = Math.round(((dist-THRESHOLD_HARD)/(THRESHOLD_SOFT-THRESHOLD_HARD))*255)
      }
    }
  }

  await img.write(OUTPUT)
  console.log(`完了: ${OUTPUT}`)
}

main().catch(err => { console.error(err); process.exit(1) })
