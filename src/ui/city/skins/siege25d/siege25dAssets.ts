/**
 * 北門告急 2.5D 美術資產落槽器。
 *
 * 使用 Vite `import.meta.glob` 動態收斂 `src/ui/city/skins/siege25d/assets/*.webp`：
 * - 素材到位前編譯零報錯，渲染器自動退回程序化水墨青銅繪製。
 * - 豆包產出的 5 張寫實 WebP 放入 `./assets/` 後即刻自動接管，且完整相容 GitHub Pages `--base=/mogong-tianxia/`。
 * - 嚴守零 redline（絕不修改 `public/art/**`）。
 */

import { SIEGE_25D_ASSET_SPECS, type Siege25dAssetSpec, type Siege25dSpriteKey } from "../../../../config/siege25dTypes.ts"

const assetModules = import.meta.glob("./assets/*.webp", {
  eager: true,
  import: "default",
}) as Record<string, string>

export interface Siege25dAssetUrls {
  bg: string | null
  sprites: Partial<Record<Siege25dSpriteKey, string>>
}

function findUrl(filename: string): string | null {
  for (const [path, url] of Object.entries(assetModules)) {
    if (path.endsWith(`/${filename}`) || path === filename) return url
  }
  return null
}

let cachedUrls: Siege25dAssetUrls | null = null

export function getSiege25dAssetUrls(): Siege25dAssetUrls {
  if (cachedUrls) return cachedUrls
  const sprites: Partial<Record<Siege25dSpriteKey, string>> = {}
  for (const spec of SIEGE_25D_ASSET_SPECS) {
    if (spec.key === "bg") continue
    const url = findUrl(spec.filename)
    if (url) sprites[spec.key] = url
  }
  cachedUrls = {
    bg: findUrl("north-gate-25d-bg.webp"),
    sprites,
  }
  return cachedUrls
}

export function getSiege25dAssetSpec(key: "bg" | Siege25dSpriteKey): Siege25dAssetSpec {
  const found = SIEGE_25D_ASSET_SPECS.find((s) => s.key === key)
  return found ?? SIEGE_25D_ASSET_SPECS[0]!
}

/**
 * 預載並快取 HTMLImageElement（僅瀏覽器環境呼叫；缺檔時優雅回傳 null）。
 */
export interface LoadedSiege25dImages {
  bg: HTMLImageElement | null
  sprites: Partial<Record<Siege25dSpriteKey, HTMLImageElement>>
}

export function loadSiege25dImages(): LoadedSiege25dImages {
  const urls = getSiege25dAssetUrls()
  const out: LoadedSiege25dImages = { bg: null, sprites: {} }
  if (typeof Image === "undefined") return out
  if (urls.bg) {
    const img = new Image()
    img.src = urls.bg
    out.bg = img
  }
  for (const [key, url] of Object.entries(urls.sprites) as [Siege25dSpriteKey, string][]) {
    const img = new Image()
    img.src = url
    out.sprites[key] = img
  }
  return out
}
