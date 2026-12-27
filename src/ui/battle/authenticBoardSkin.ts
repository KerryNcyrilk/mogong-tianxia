import { asset } from "../../lib/asset.ts"
import type { FieldId } from "../../art/manifest.ts"
import { isClassicSkinSearch, readUiSkinFlags } from "../../config/uiSkinFlags.ts"

/**
 * 方案原版 A（2009《墨攻天下》實景＋半透明鎏金硬格）：
 *
 * - 不修改 `src/art/manifest.ts` 的 `fieldSprites`（向下相容既有測試）；
 * - 僅選用經人工視覺覆檢確認「無預烘斜格線」的既有關卡實景底圖；
 *   含預烘斜格的 `shankou_bg.jpg` 與 `qinying_bg.jpg` 自動退回無格線黃沙母圖。
 * - `?skin=classic` 或 `?boardSkin=classic` 一鍵回退原版黑框素格。
 */

export const SAND_FIELD_FALLBACK = "/art/fields/sand_field_1536x1024.webp"
export const AUTHENTIC_FIELD_KEY_PREFIX = "field.authentic."

/** 經人工目檢無預烘格線的關卡實景底圖表（未列出者自動落回無格線黃沙）。 */
export const GRID_FREE_BACKDROPS: Readonly<Partial<Record<FieldId, string>>> = {
  yecun: "/art/fields/yecun_bg.jpg",
  hangu: "/art/fields/hangu_bg.jpg",
  xianyang: "/art/fields/xianyang_bg.jpg",
  linzi: "/art/fields/linzi_bg.jpg",
  chuishui: "/art/fields/chuishui_bg.jpg",
  queu: "/art/fields/queu_bg.jpg",
  julu: "/art/fields/julu_bg.jpg",
  moshou: "/art/fields/moshou_bg.jpg",
}

/** 明確排除含預烘對角線的底圖（避免與程式 12×8 鎏金格線雙重疊加）。 */
export const BAKED_GRID_EXCLUDED_FIELDS: readonly FieldId[] = ["shankou", "qinying"]

export const BOARD_COL_LABELS = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十", "十一", "十二"] as const
export const BOARD_ROW_LABELS = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛"] as const

export const AUTHENTIC_BOARD_COLORS = {
  bezelDark: 0x1b130c,
  bezelMid: 0x352618,
  bezelOuterBorder: 0xc79f56,
  bezelInnerLip: 0x8f6f36,
  cornerFill: 0x261b10,
  cornerGold: 0xe4be6e,
  coordText: 0xdfc182,
  coordStroke: 0x140e09,
  gridShadow: 0x18110a,
  gridGold: 0xe2c072,
  gridRivet: 0xf0d082,
  moveFill: 0x3e9e86,
  moveBorder: 0x9af2d8,
  moveCore: 0xd8fff2,
  boostFill: 0xeec456,
  boostBorder: 0xf6d674,
  attackFill: 0xc83a2a,
  attackBorder: 0xf05a46,
  attackBracket: 0xffd2a8,
  selectGold: 0xffe28c,
  selectInner: 0xfff4cc,
  shadow: 0x0e0a06,
  plateBg: 0x16100a,
  plateAllyBorder: 0xcaa056,
  plateFoeBorder: 0xc9503e,
  plateText: 0xf8ebd0,
} as const

/** 是否啟用 2009 原作風「寫實實景＋半透明鎏金硬格」戰場棋盤。 */
export function isAuthenticBoardSkinActive(search?: string): boolean {
  const raw = search ?? (typeof window !== "undefined" ? window.location.search : "")
  if (raw) {
    try {
      const boardParam = new URLSearchParams(raw).get("boardSkin")?.toLowerCase()
      if (boardParam === "classic") return false
      if (boardParam === "authentic") return true
    } catch {
      // 忽略異常查詢字串，續用預設判斷。
    }
  }
  if (isClassicSkinSearch(raw)) return false
  return readUiSkinFlags().parchmentUpgradeUi
}

/** 回傳指定關卡經基底路徑正規化（支援 Pages `--base=/mogong-tianxia/`）的實景底圖網址。 */
export function authenticStageBackdropSrc(fieldId: FieldId, base?: string): string {
  const rawPath = GRID_FREE_BACKDROPS[fieldId] ?? SAND_FIELD_FALLBACK
  return asset(rawPath, base)
}

/** Pixi 貼圖快取鍵（與 `fieldSprites[fieldId].key` 分離，確保回退零干擾）。 */
export function authenticFieldTextureKey(fieldId: FieldId): string {
  return `${AUTHENTIC_FIELD_KEY_PREFIX}${fieldId}`
}
