import {
  ARTBOARD,
  CAMERA_DEFAULT_ZOOM,
  CAMERA_ZOOMS,
  UI_1280,
  UI_1920,
  type UiNode,
  type UiProfile,
} from "./tokens.ts"

export interface ScreenBox {
  x: number
  y: number
  w: number
  h: number
}

export const AREA_IDS = ["area_left", "area_chat", "area_actions", "area_queue"] as const
export const SUBJECT_IDS = ["gov", "drill", "gate_s"] as const

/** Safe viewport at the 1280 baseline: (276,0) through (1280,650). */
export const SAFE_RECT: ScreenBox = UI_1280.safe

/** 1920 safe rect is the scaled baseline, not a second measurement. */
export const SAFE_RECT_1920: ScreenBox = UI_1920.safe

export const CAMERA = {
  zooms: CAMERA_ZOOMS,
  zoom: CAMERA_DEFAULT_ZOOM,
  offset: { x: UI_1280.camera.offsetX, y: UI_1280.camera.offsetY },
  offset1920: { x: UI_1920.camera.offsetX, y: UI_1920.camera.offsetY },
} as const

export function profileOf(size: 1280 | 1920): UiProfile {
  return size === 1280 ? UI_1280 : UI_1920
}

/**
 * UI rectangles do not take zoom. Callers still pass zoom so a check can
 * prove the returned list is identical at 0.4 / 0.5 / 1.0 / 1.2.
 */
export function layoutAt(zoom: number, profile: UiProfile): readonly UiNode[] {
  void zoom
  return profile.nodes
}

export function resolutionScale(profile: UiProfile): number {
  return profile.screenW / UI_1280.screenW
}

/** World layer frame. 1920 multiplies zoom by the 1.5 screen scale so the composition matches. */
export function artboardFrame(zoom: number, profile: UiProfile): ScreenBox {
  const resScale = resolutionScale(profile)
  return {
    x: profile.camera.offsetX,
    y: profile.camera.offsetY,
    w: ARTBOARD.w * zoom * resScale,
    h: ARTBOARD.h * zoom * resScale,
  }
}

/** v3 底圖原生尺寸（2496×1440，比例 1.733）。 */
export const V3_ART_SIZE = { w: 2496, h: 1440 } as const

/**
 * WP-47：v3 底圖的超寬延伸版。
 *
 * 原始美術 2496×1440（16:10 未滿的超寬屏左右會留帶），延伸版把同一場景左右各鏡射 800px
 * 併成 4096×1440，核心 2496×1440 仍然置中。世界層的 contain 框不變（17 個熱區座標零改動），
 * 只把延伸段鋪喺下面，令 2.6:1 以上的超寬屏左右帶都係真風景。
 */
export const WIDE_WORLD = {
  src: "/art/v3/city_full_base_v16_pano_4096x2000.jpg",
  w: 4096,
  h: 2000,
  /** 核心 2496×1440 左右各留 800px 同場景延伸。 */
  margin: 800,
  /** 核心上方留 280px 天空霧帶、下方留 280px 地面延伸，令常見比例都鋪得滿。 */
  padTop: 280,
} as const

/**
 * v3 base-map frame：**contain**（2026-12-02 Kerry 拍板）。
 *
 * 舊版 cover／stretch 在 1512×982 會左右各裁約 139 底圖 px，`shrine`（x 8–98）
 * 整塊被裁走；改成在安全區內等比縮放至最大並居中，四邊露出的帶用同色漸變補
 * （見 CityScreen 世界層容器）。熱區用百分比定位，隨 frame 一齊縮放，不會變形。
 */
export function v3CoverFrame(_zoom: number, profile: UiProfile): ScreenBox {
  const safe = profile.safe
  const k = Math.min(safe.w / V3_ART_SIZE.w, safe.h / V3_ART_SIZE.h)
  const w = V3_ART_SIZE.w * k
  const h = V3_ART_SIZE.h * k
  return {
    x: safe.x + (safe.w - w) / 2,
    y: safe.y + (safe.h - h) / 2,
    w,
    h,
  }
}

/**
 * WP-53A：世界層 pano 在畫面上的實際方框（與 CityScreen `v3_world_wide` 同一算式）。
 * 熱區校準器與世界層共用，確保手繪座標同實機鋪圖一格不差。
 */
export function v3WideScreenFrame(core: ScreenBox): ScreenBox {
  const k = core.w / V3_ART_SIZE.w
  return {
    x: core.x - WIDE_WORLD.margin * k,
    y: core.y - WIDE_WORLD.padTop * k,
    w: WIDE_WORLD.w * k,
    h: WIDE_WORLD.h * k,
  }
}

/** Artboard pixel box → screen pixel box. Same formula as artboardFrame. */
export function worldBoxToScreen(box: ScreenBox, zoom: number, profile: UiProfile): ScreenBox {
  const resScale = resolutionScale(profile)
  return {
    x: box.x * zoom * resScale + profile.camera.offsetX,
    y: box.y * zoom * resScale + profile.camera.offsetY,
    w: box.w * zoom * resScale,
    h: box.h * zoom * resScale,
  }
}

/**
 * 主城版面自適應：寬 ≥ 900 走「左欄 276＋底欄 160」橫向版；窄屏收成
 * 地圖鋪滿 + 左欄抽屜 + 兩排精簡底欄，任何寬高比都唔會留底圖被頂出畫面。
 */
export interface CityFrame {
  compact: boolean
  scale: number
  leftW: number
  barH: number
  mapW: number
  mapH: number
  drawerScale: number
}

export const COMPACT_BREAKPOINT = 900

export function cityFrame(vw: number, vh: number): CityFrame {
  const compact = vw < COMPACT_BREAKPOINT
  /**
   * 橫向版按高度等比縮放：276×720 的左欄與 70 高的底欄要剛剛貼滿 viewport 底邊，
   * 否則寬高比一偏（1440×900）左欄底部就會露出背景、武將卡被截。寬度唔再參與取小，
   * 因為底圖會自己鋪滿 mapW，HUD 只跟高度。
   */
  const fit = vh / 720
  const scale = compact ? Math.max(0.6, Math.min(vw / 720, vh / 1000, 1.2)) : Math.max(0.65, Math.min(fit, 1.9))
  const leftW = compact ? 0 : 276 * scale
  // WP-39A：底欄由 70 拉高到 160（720 基準），聊天記錄與工部隊列一併舒展。
  const barH = compact ? Math.round(Math.min(112, Math.max(86, vh * 0.135))) : 160 * scale
  const mapW = compact ? vw : Math.max(320, vw - leftW)
  const mapH = Math.max(200, vh - barH)
  const drawerScale = compact ? Math.min((vh - barH) / 720, vw / 276) : scale
  return { compact, scale, leftW, barH, mapW, mapH, drawerScale }
}
