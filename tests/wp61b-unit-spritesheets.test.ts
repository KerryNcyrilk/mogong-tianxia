// WP-61B：14 套 2.5D 敵我精靈圖集（我方 ally_* 墨綠 ＋ 敵方 enemy_* 深靛藍）完整性與接線守衛。
import { existsSync, readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { ALLY_UNIT_CODES, SQUAD_ANIM, unitCodeForType, unitSpritesheetPaths } from "../src/combat/spriteRig/unitSpriteManifest.ts"

const ROOT = "public/art/units/spritesheets"
const STATES = ["idle", "move", "attack", "hit", "die"] as const
const EXPECT: Record<string, number> = { idle: 4, move: 6, attack: 6, hit: 2, die: 4 }

const read = (p: string) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8")
const file = (p: string) => new URL(`../${p}`, import.meta.url)

interface SheetFrame {
  frame: { x: number; y: number; w: number; h: number }
  trimmed: boolean
  spriteSourceSize: { x: number; y: number; w: number; h: number }
  sourceSize: { w: number; h: number }
  anchor: { x: number; y: number }
}
interface Sheet {
  frames: Record<string, SheetFrame>
  animations: Record<string, string[]>
  meta: { image: string; size: { w: number; h: number }; unit_name_zh: string }
}

const codes = [
  ...ALLY_UNIT_CODES,
  ...ALLY_UNIT_CODES.map((code) => `enemy_${code.slice(5)}`),
]

describe("WP-61B 圖集落位與規格", () => {
  it("14 套 PNG＋JSON 齊備，且路徑與 manifest 約定一致", () => {
    expect(codes).toHaveLength(14)
    for (const code of codes) {
      const { png, json } = unitSpritesheetPaths(code)
      const rel = `${ROOT}/${code}`
      expect(existsSync(file(`${rel}.png`)), `${rel}.png 缺失`).toBe(true)
      expect(existsSync(file(`${rel}.json`)), `${rel}.json 缺失`).toBe(true)
      // manifest 產生的 URL 必須指向同一批檔（asset() 只加前綴）
      expect(png.endsWith(`${code}.png`)).toBe(true)
      expect(json.endsWith(`${code}.json`)).toBe(true)
    }
  })

  it("每套 JSON：22 幀、五段動畫齊、逐格 Trim、anchor(0.5,0.88)", () => {
    for (const code of codes) {
      const sheet = JSON.parse(read(`${ROOT}/${code}.json`)) as Sheet
      expect(Object.keys(sheet.frames)).toHaveLength(22)
      expect(sheet.meta.image).toBe(`${code}.png`)
      for (const state of STATES) {
        const list = sheet.animations[state]
        expect(list, `${code} 缺 ${state} 動畫`).toBeDefined()
        expect(list).toHaveLength(EXPECT[state])
        for (const name of list) {
          expect(name.startsWith(`${code}_${state}_`), `${code} 幀名不符：${name}`).toBe(true)
          const row = sheet.frames[name]
          expect(row, `${code} 缺幀 ${name}`).toBeTruthy()
          expect(row.trimmed).toBe(true)
          expect(row.anchor).toEqual({ x: 0.5, y: 0.88 })
          expect(row.sourceSize.w).toBeGreaterThan(0)
          expect(row.sourceSize.h).toBeGreaterThan(0)
          // 裁剪框必須落在 sourceSize 內
          expect(row.spriteSourceSize.x + row.frame.w).toBeLessThanOrEqual(row.sourceSize.w)
          expect(row.spriteSourceSize.y + row.frame.h).toBeLessThanOrEqual(row.sourceSize.h)
        }
      }
      // 圖集總尺寸與 meta 一致（Pixi 貼圖邊界不得越界）
      for (const row of Object.values(sheet.frames)) {
        expect(row.frame.x + row.frame.w).toBeLessThanOrEqual(sheet.meta.size.w)
        expect(row.frame.y + row.frame.h).toBeLessThanOrEqual(sheet.meta.size.h)
      }
    }
  })

  it("敵我分套：defender 讀 enemy_*、attacker 讀 ally_*，不做額外 tint", () => {
    // UnitType 與圖集代碼名稱不同：弓兵類型為 `bow`，圖集叫 `archer`。
    const table: Array<[string, string]> = [
      ["blade", "ally_blade"],
      ["halberd", "ally_halberd"],
      ["cavalry", "ally_cavalry"],
      ["bow", "ally_archer"],
      ["shield", "ally_shield"],
      ["scholar", "ally_scholar"],
      ["beast", "ally_beast"],
    ]
    for (const [type, code] of table) {
      expect(unitCodeForType(type as never, "attacker")).toBe(code)
      expect(unitCodeForType(type as never, "defender")).toBe(`enemy_${code.slice(5)}`)
    }
    const canvas = read("src/ui/BattleCanvas.tsx")
    expect(canvas).not.toContain("tint")
  })

  it("manifest 優先讀 sheet.animations[state]，並相容 <code>_<state>_<idx>", () => {
    const manifest = read("src/combat/spriteRig/unitSpriteManifest.ts")
    expect(manifest).toContain("json.animations?.[state]")
    expect(manifest).toContain("`${code}_${state}_${index}`")
    expect(manifest).toContain("orig: new Rectangle(0, 0, desc.originWidth, desc.originHeight)")
    expect(manifest).toContain("trim: new Rectangle(desc.trimX, desc.trimY, desc.w, desc.h)")
  })

  it("雙層 Rollback 仍在：spriteRigFlags 預設啟用、?spriteRig=0 可秒退", () => {
    const flags = read("src/combat/spriteRig/spriteRigFlags.ts")
    expect(flags).toContain('SPRITE_RIG_QUERY = "spriteRig"')
    expect(flags).toContain("SPRITE_RIG_DEFAULT = true")
    expect(flags).toContain("mogong.combat.spriteRig.v1")
    const dev = read("src/ui/dev/DevSpriteRigPanel.tsx")
    expect(dev).toContain("spriteRig")
  })

  it("七兵種動畫幀數與規格書一致（idle 4／move 6／attack 6／hit 2／die 4，attack 第 3 幀觸發）", () => {
    expect(SQUAD_ANIM.idle.frames).toBe(4)
    expect(SQUAD_ANIM.move.frames).toBe(6)
    expect(SQUAD_ANIM.attack.frames).toBe(6)
    expect(SQUAD_ANIM.attack.impactFrame).toBe(2)
    expect(SQUAD_ANIM.hit.frames).toBe(2)
    expect(SQUAD_ANIM.die.frames).toBe(4)
    expect(SQUAD_ANIM.die.clamp).toBe(true)
  })
})

describe("WP-61C 棋盤除錯殘留清除", () => {
  const canvas = read("src/ui/BattleCanvas.tsx")
  it("有正式場地背景時不再畫佔位地面與「缺槽」提示", () => {
    expect(canvas).not.toContain("缺槽 ${ground.key}")
    expect(canvas).toContain("if (!fieldTexture)")
  })
  it("陣地帥旗（左上綠三角／右上黑三角）已移除", () => {
    expect(canvas).not.toContain("bannerWave")
    expect(canvas).not.toContain("0x6e8b4f, alpha: 0.72")
  })
})
