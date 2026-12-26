import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, test } from "vitest"
import { fieldSprites, type FieldId } from "../src/art/manifest.ts"
import {
  AUTHENTIC_BOARD_COLORS,
  BAKED_GRID_EXCLUDED_FIELDS,
  BOARD_COL_LABELS,
  BOARD_ROW_LABELS,
  GRID_FREE_BACKDROPS,
  SAND_FIELD_FALLBACK,
  authenticFieldTextureKey,
  authenticStageBackdropSrc,
  isAuthenticBoardSkinActive,
} from "../src/ui/battle/authenticBoardSkin.ts"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")
const ALL_FIELDS: FieldId[] = [
  "yecun",
  "shankou",
  "qinying",
  "hangu",
  "xianyang",
  "linzi",
  "chuishui",
  "queu",
  "julu",
  "moshou",
]

describe("2009 原作風戰場硬格（方案原版 A）", () => {
  test("預設啟用，?skin=classic 與 ?boardSkin=classic 正確回退，?boardSkin=authentic 可顯式開啟", () => {
    expect(isAuthenticBoardSkinActive("")).toBe(true)
    expect(isAuthenticBoardSkinActive("?skin=sanguo")).toBe(true)
    expect(isAuthenticBoardSkinActive("?skin=classic")).toBe(false)
    expect(isAuthenticBoardSkinActive("?boardSkin=classic")).toBe(false)
    expect(isAuthenticBoardSkinActive("?skin=classic&boardSkin=authentic")).toBe(true)
  })

  test("8 關無預烘格線實景全數存在於 public/art/fields/；shankou 與 qinying 退回黃沙母圖", () => {
    for (const fieldId of ALL_FIELDS) {
      const url = authenticStageBackdropSrc(fieldId, "/")
      expect(existsSync(join(ROOT, "public", url.slice(1))), `${fieldId}: ${url}`).toBe(true)
      expect(authenticFieldTextureKey(fieldId)).toBe(`field.authentic.${fieldId}`)
    }
    for (const excluded of BAKED_GRID_EXCLUDED_FIELDS) {
      expect(GRID_FREE_BACKDROPS[excluded]).toBeUndefined()
      expect(authenticStageBackdropSrc(excluded, "/")).toBe(SAND_FIELD_FALLBACK)
    }
    expect(authenticStageBackdropSrc("hangu", "/")).toBe("/art/fields/hangu_bg.jpg")
    expect(authenticStageBackdropSrc("yecun", "/")).toBe("/art/fields/yecun_bg.jpg")
  })

  test("支援 GitHub Pages 子路徑前綴（--base=/mogong-tianxia/）", () => {
    expect(authenticStageBackdropSrc("hangu", "/mogong-tianxia/")).toBe("/mogong-tianxia/art/fields/hangu_bg.jpg")
    expect(authenticStageBackdropSrc("qinying", "/mogong-tianxia/")).toBe(
      "/mogong-tianxia/art/fields/sand_field_1536x1024.webp",
    )
  })

  test("不改動 manifest.ts 的 fieldSprites（十關仍指共用黃沙母圖，零破壞既有測試）", () => {
    for (const fieldId of ALL_FIELDS) {
      expect(fieldSprites[fieldId].src).toContain("sand_field_1536x1024.webp")
    }
  })

  test("12×8 經典經緯座標齊備且色碼表完整", () => {
    expect(BOARD_COL_LABELS).toHaveLength(12)
    expect(BOARD_ROW_LABELS).toHaveLength(8)
    expect(AUTHENTIC_BOARD_COLORS.gridGold).toBe(0xe2c072)
    expect(AUTHENTIC_BOARD_COLORS.bezelOuterBorder).toBe(0xc79f56)
  })

  test("BattleCanvas 接線完整且保持經典回退與零 console.*", () => {
    const src = readFileSync(join(ROOT, "src/ui/BattleCanvas.tsx"), "utf8")
    expect(src).toContain("isAuthenticBoardSkinActive")
    expect(src).toContain("authenticStageBackdropSrc")
    expect(src).toContain("authenticFieldTextureKey")
    expect(src).toContain("data-board-skin")
    expect(src).toContain("drawBronzeBezelAndCoords")
    expect(src).toContain("drawCornerBracketsPixi")
    expect(src).toContain("BOARD_COL_LABELS")
    expect(src).toContain("BOARD_ROW_LABELS")
    expect(src).not.toMatch(/\bconsole\.(log|warn|error|info|debug)\b/)
  })
})
