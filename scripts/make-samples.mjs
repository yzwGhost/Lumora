// 生成演示用图片（纯 SVG 渲染成 JPEG），仅用于本地试用
import fs from 'node:fs'
import path from 'node:path'
import sharp from 'sharp'

const outDir = path.resolve(process.argv[2] || 'tmp/samples')
const count = Number(process.argv[3] || 12)
fs.mkdirSync(outDir, { recursive: true })

const palettes = [
  ['#F8DCAB', '#E7A45F', '#FFF8E4', '#A06E42', '#6B4728'],
  ['#A9C5DD', '#5B87A8', '#FDF6E3', '#4E6E80', '#2F4858'],
  ['#CBDAC5', '#7C9A82', '#F5F2E1', '#5A7360', '#3A4C40'],
  ['#F2B8A8', '#C9705E', '#FFEAD8', '#8A4E44', '#5C3129'],
  ['#B7BEDC', '#6D76A8', '#F5F0FF', '#4B527A', '#2C3049'],
  ['#EFE0C4', '#C9A876', '#FFF9EC', '#8A7451', '#5B4B32'],
  ['#9FB8B0', '#4E6E68', '#E9F3EE', '#3B514C', '#22322E'],
  ['#F5C7B0', '#D98A5F', '#FFF3E2', '#95583A', '#63351F'],
]

function rng(seed) {
  let s = (seed * 2654435761) % 4294967296
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648 }
}

function scene(i) {
  const p = palettes[i % palettes.length]
  const r = rng(i + 7)
  const sx = 140 + r() * 900, sy = 120 + r() * 260, sr = 60 + r() * 60
  const w = 1600, h = 1200
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
    <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="${p[0]}"/><stop offset="1" stop-color="${p[1]}"/></linearGradient></defs>
    <rect width="${w}" height="${h}" fill="url(#g)"/>
    <circle cx="${sx.toFixed(0)}" cy="${sy.toFixed(0)}" r="${sr.toFixed(0)}" fill="${p[2]}" opacity=".85"/>
    <path d="M0 ${(h * .62 + r() * 60).toFixed(0)} L${(w * .22 + r() * 120).toFixed(0)} ${(h * .40 + r() * 90).toFixed(0)}
      L${(w * .46 + r() * 120).toFixed(0)} ${(h * .56 + r() * 60).toFixed(0)}
      L${(w * .70 + r() * 100).toFixed(0)} ${(h * .38 + r() * 60).toFixed(0)}
      L${w} ${(h * .55 + r() * 60).toFixed(0)} L${w} ${h} L0 ${h}Z" fill="${p[3]}" opacity=".92"/>
    <path d="M0 ${(h * .78 + r() * 50).toFixed(0)} L${(w * .26 + r() * 90).toFixed(0)} ${(h * .60 + r() * 60).toFixed(0)}
      L${(w * .52 + r() * 90).toFixed(0)} ${(h * .75 + r() * 40).toFixed(0)}
      L${(w * .78 + r() * 80).toFixed(0)} ${(h * .61 + r() * 50).toFixed(0)}
      L${w} ${(h * .76 + r() * 40).toFixed(0)} L${w} ${h} L0 ${h}Z" fill="${p[4]}"/>
  </svg>`
}

for (let i = 0; i < count; i++) {
  const buf = await sharp(Buffer.from(scene(i))).jpeg({ quality: 88 }).toBuffer()
  const name = `IMG_${String(2000 + i)}.jpg`
  fs.writeFileSync(path.join(outDir, name), buf)
}
console.log('samples written to', outDir)
