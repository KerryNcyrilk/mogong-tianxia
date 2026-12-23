import { readFileSync } from "node:fs"
import { describe, expect, it, beforeEach } from "vitest"
import {
  DEFAULT_VFX_FLAGS,
  VFX_FLAGS,
  VFX_FLAG_KEY,
  allVfxFlags,
  getVfxFlags,
  isAllVfxOff,
  isAllVfxOn,
  loadVfxFlags,
  parseVfxFlags,
  resetVfxFlagsForTest,
  saveVfxFlags,
  serializeVfxFlags,
  setAllVfx,
  setVfxFlag,
  subscribeVfxFlags,
  toggleAllVfx,
  vfxOn,
} from "../src/config/vfxFlags.ts"

class MemStore {
  map = new Map<string, string>()
  getItem(key: string) {
    return this.map.get(key) ?? null
  }
  setItem(key: string, value: string) {
    this.map.set(key, value)
  }
}

describe("WP-41A-0 演出開關底座（雙層回退防護）", () => {
  beforeEach(() => resetVfxFlagsForTest())

  it("七個開關齊備且預設全開", () => {
    expect(VFX_FLAGS).toHaveLength(7)
    expect(VFX_FLAGS).toEqual([
      "battleMotionVfx",
      "battleProjectileVfx",
      "battleCinemaVfx",
      "cityAtmosphereVfx",
      "uiJuiceVfx",
      "tutorialFocusVfx",
      "worldMapClickVfx",
    ])
    expect(Object.values(DEFAULT_VFX_FLAGS).every(Boolean)).toBe(true)
    expect(isAllVfxOn(getVfxFlags())).toBe(true)
  })

  it("解析容錯：壞 JSON／非物件／缺欄一律回預設 true", () => {
    expect(parseVfxFlags("not json")).toEqual(DEFAULT_VFX_FLAGS)
    expect(parseVfxFlags("[]")).toEqual(DEFAULT_VFX_FLAGS)
    expect(parseVfxFlags('{"battleMotionVfx":false}').battleMotionVfx).toBe(false)
    expect(parseVfxFlags('{"battleMotionVfx":false}').uiJuiceVfx).toBe(true)
    expect(parseVfxFlags('{"battleMotionVfx":"no"}').battleMotionVfx).toBe(true)
    expect(parseVfxFlags(null)).toEqual(DEFAULT_VFX_FLAGS)
  })

  it("序列化只寫布林、讀回一致", () => {
    const flags = { ...DEFAULT_VFX_FLAGS, battleMotionVfx: false }
    const raw = serializeVfxFlags(flags)
    expect(JSON.parse(raw).battleMotionVfx).toBe(false)
    expect(parseVfxFlags(raw)).toEqual(flags)
  })

  it("存檔／讀檔走注入的 storage，key 固定", () => {
    const box = new MemStore()
    saveVfxFlags({ ...DEFAULT_VFX_FLAGS, uiJuiceVfx: false }, box)
    expect(box.map.get(VFX_FLAG_KEY)).toBeTruthy()
    expect(loadVfxFlags(box).uiJuiceVfx).toBe(false)
    expect(loadVfxFlags(new MemStore()).uiJuiceVfx).toBe(true)
  })

  it("單一開關即時生效並通知訂閱者", () => {
    const seen: number[] = []
    const off = subscribeVfxFlags(() => seen.push(1))
    expect(vfxOn("battleCinemaVfx")).toBe(true)
    setVfxFlag("battleCinemaVfx", false)
    expect(vfxOn("battleCinemaVfx")).toBe(false)
    expect(seen.length).toBe(1)
    off()
    setVfxFlag("battleCinemaVfx", true)
    expect(seen.length).toBe(1)
  })

  it("一鍵切換：全關 → 全開 → 全關；全關判定正確", () => {
    expect(isAllVfxOn(getVfxFlags())).toBe(true)
    const off = toggleAllVfx(getVfxFlags())
    expect(isAllVfxOff(off)).toBe(true)
    expect(allVfxFlags(false)).toEqual(off)
    expect(isAllVfxOff(toggleAllVfx(off))).toBe(false)
  })

  it("setAllVfx 與 vfxOn 熱路徑一致", () => {
    setAllVfx(false)
    expect(vfxOn("battleMotionVfx")).toBe(false)
    expect(vfxOn("uiJuiceVfx")).toBe(false)
    setAllVfx(true)
    expect(VFX_FLAGS.every((flag) => vfxOn(flag))).toBe(true)
  })

  it("開發控制台有演出特效頁與一鍵切換鈕", () => {
    const src = readFileSync(new URL("../src/ui/dev/DevConsole.tsx", import.meta.url), "utf8")
    expect(src).toContain('data-ui-id="dev_tab_vfx"')
    expect(src).toContain('data-ui-id="vfx_master_toggle"')
    expect(src).toContain("vfx_flag_${flag}")
  })
})
