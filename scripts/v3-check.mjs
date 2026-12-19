// v3 換皮座標權威檢查：data/cityLayoutV3.json
// 1) 所有 polygon 頂點在畫布內；2) badge 落在 polygon 內；3) 17 個 zone 兩兩不重疊（8px 採樣）；
// 4) 底圖存在且尺寸與 layout.art 一致；5) 每個 zone 都有 label／action。
import { existsSync, readFileSync } from "node:fs"
import { dirname, resolve } from "node:path"
import { fileURLToPath } from "node:url"

const here = dirname(fileURLToPath(import.meta.url))
const root = resolve(here, "..")
const file = resolve(root, "data/cityLayoutV3.json")
const layout = JSON.parse(readFileSync(file, "utf8"))
const zones = layout.zones
const W = layout.art.w
const H = layout.art.h
const issues = []

function inside(zone, x, y) {
  let hit = false
  const pts = zone.polygon
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i, i += 1) {
    const [xi, yi] = pts[i]
    const [xj, yj] = pts[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit
  }
  return hit
}

for (const zone of zones) {
  if (!zone.label || !zone.action) issues.push(`${zone.id} missing label/action`)
  if (zone.polygon.length < 4) issues.push(`${zone.id} polygon < 4 points`)
  for (const [x, y] of zone.polygon) {
    if (x < 0 || y < 0 || x > W || y > H) issues.push(`${zone.id} vertex out of canvas (${x},${y})`)
  }
  if (!inside(zone, zone.badge[0], zone.badge[1])) issues.push(`${zone.id} badge outside polygon`)
}

const step = 8
let overlaps = 0
for (let a = 0; a < zones.length; a += 1) {
  for (let b = a + 1; b < zones.length; b += 1) {
    const za = zones[a]
    const zb = zones[b]
    const ax = za.polygon.map((p) => p[0])
    const ay = za.polygon.map((p) => p[1])
    const bx = zb.polygon.map((p) => p[0])
    const by = zb.polygon.map((p) => p[1])
    const x0 = Math.max(Math.min(...ax), Math.min(...bx))
    const x1 = Math.min(Math.max(...ax), Math.max(...bx))
    const y0 = Math.max(Math.min(...ay), Math.min(...by))
    const y1 = Math.min(Math.max(...ay), Math.max(...by))
    if (x1 <= x0 || y1 <= y0) continue
    let shared = 0
    for (let y = y0; y <= y1; y += step) {
      for (let x = x0; x <= x1; x += step) {
        if (inside(za, x, y) && inside(zb, x, y)) shared += 1
      }
    }
    if (shared > 0) {
      overlaps += 1
      issues.push(`${za.id} × ${zb.id} overlap samples ${shared}`)
    }
  }
}

function readImageDimensions(bytes) {
  if (bytes.length >= 24 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { format: "PNG", w: bytes.readUInt32BE(16), h: bytes.readUInt32BE(20) }
  }
  if (bytes.length >= 30 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") {
    const chunk = bytes.toString("ascii", 12, 16)
    if (chunk === "VP8X") {
      return { format: "WebP", w: 1 + bytes.readUIntLE(24, 3), h: 1 + bytes.readUIntLE(27, 3) }
    }
    if (chunk === "VP8L" && bytes[20] === 0x2f) {
      const bits = bytes.readUInt32LE(21)
      return { format: "WebP", w: (bits & 0x3fff) + 1, h: ((bits >> 14) & 0x3fff) + 1 }
    }
    if (chunk === "VP8 " && bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
      return { format: "WebP", w: bytes.readUInt16LE(26) & 0x3fff, h: bytes.readUInt16LE(28) & 0x3fff }
    }
  }
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2
    while (i + 1 < bytes.length) {
      if (bytes[i] !== 0xff) break
      while (i < bytes.length && bytes[i] === 0xff) i += 1
      if (i >= bytes.length) break
      const marker = bytes[i]
      i += 1
      if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd9)) {
        if (marker === 0xd9) break
        continue
      }
      if (marker === 0xda) break
      if (i + 1 >= bytes.length) break
      const len = bytes.readUInt16BE(i)
      if (len < 2 || i + len > bytes.length) break
      const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
      if (isSof && i + 7 <= bytes.length) {
        return { format: "JPEG", h: bytes.readUInt16BE(i + 3), w: bytes.readUInt16BE(i + 5) }
      }
      i += len
    }
  }
  return null
}

const artPath = resolve(root, "public", layout.art.src.replace(/^\//, ""))
let artStatus = "missing"
if (!existsSync(artPath)) issues.push(`art missing ${artPath}`)
else {
  const bytes = readFileSync(artPath)
  if (bytes.length < 200_000) issues.push(`art too small ${bytes.length}B`)
  const dims = readImageDimensions(bytes)
  if (!dims) {
    issues.push(`art dimensions unreadable ${artPath}`)
    artStatus = "unreadable"
  } else if (dims.w !== W || dims.h !== H) {
    issues.push(`art dimensions ${dims.w}×${dims.h} !== layout ${W}×${H}`)
    artStatus = `${dims.w}×${dims.h}!=${W}×${H}`
  } else {
    artStatus = `ok (${dims.format} ${dims.w}×${dims.h})`
  }
}

const rows = zones.map((zone) => {
  const xs = zone.polygon.map((p) => p[0])
  const ys = zone.polygon.map((p) => p[1])
  const w = Math.max(...xs) - Math.min(...xs)
  const h = Math.max(...ys) - Math.min(...ys)
  return `  ${zone.id.padEnd(10)} ${String(zone.label).padEnd(6)} bbox ${String(Math.min(...xs)).padStart(4)},${String(Math.min(...ys)).padStart(4)} ${String(w).padStart(4)}×${String(h).padStart(4)} badge ${zone.badge.join(",")}`
})

const pass = issues.length === 0
process.stdout.write(`${rows.join("\n")}\n`)
process.stdout.write(
  `v3-layout: ${pass ? "PASS" : "FAIL"} (${zones.length} zones, ${W}×${H}, overlaps ${overlaps}, art ${artStatus})\n`,
)
if (!pass) {
  console.error(issues.join("\n"))
  process.exit(1)
}
