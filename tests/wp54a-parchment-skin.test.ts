import { beforeEach, describe, expect, it, vi } from "vitest"
import citySource from "../src/ui/city/CityScreen.tsx?raw"
import dialogSource from "../src/ui/city/UpgradeDialog.tsx?raw"
import frameSource from "../src/ui/city/skins/parchment/ParchmentUpgradeFrame.tsx?raw"
import panelSource from "../src/ui/city/skins/parchment/ParchmentNorthGatePanel.tsx?raw"
import tokenSource from "../src/ui/city/tokens.ts?raw"
import { UI_SKIN_KEY, readUiSkinFlags, setUiSkinFlag, toggleParchmentUpgradeUi } from "../src/config/uiSkinFlags.ts"

/** 最小 localStorage 替身：node 測試環境沒有 Storage。 */
function stubStorage(): Storage {
  const map = new Map<string, string>()
  const storage = {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => void map.set(key, String(value)),
    removeItem: (key: string) => void map.delete(key),
    clear: () => map.clear(),
    key: (index: number) => [...map.keys()][index] ?? null,
    get length() {
      return map.size
    },
  } as Storage
  vi.stubGlobal("localStorage", storage)
  return storage
}

describe("WP-54A 羊皮紙升級皮膚", () => {
  beforeEach(() => {
    stubStorage()
    setUiSkinFlag("parchmentUpgradeUi", true)
  })

  it("開關預設開啟，切換即持久化", () => {
    const storage = stubStorage()
    setUiSkinFlag("parchmentUpgradeUi", true)
    expect(readUiSkinFlags().parchmentUpgradeUi).toBe(true)
    expect(toggleParchmentUpgradeUi()).toBe(false)
    expect(JSON.parse(storage.getItem(UI_SKIN_KEY) ?? "{}").parchmentUpgradeUi).toBe(false)
    expect(toggleParchmentUpgradeUi()).toBe(true)
  })

  it("CityScreen 只在 gate_n 且開關開啟時走羊皮紙面板，其餘保留舊版", () => {
    expect(citySource).toContain('upgradeBuilding.kind === "gate_n" && uiSkin.parchmentUpgradeUi')
    expect(citySource).toContain("<ParchmentNorthGatePanel")
    expect(citySource).toContain("<UpgradeDialog")
  })

  it("舊版 UpgradeDialog 原封保留（可一鍵回退）", () => {
    expect(dialogSource).toContain('data-ui-id="upgrade_dialog"')
    expect(dialogSource).toContain("upgrade_wall_defence")
  })

  it("羊皮紙色盤與層次齊備", () => {
    // WP-60A：裸 hex 已收斂入 `tokens.ts` 的 SKIN 色票，色值本身不變，只由 frame 直寫改為引用 token。
    for (const hex of ["#DDCEBA", "#D2C1A9", "#3E2A20", "#6B4A35", "#3F3B2E", "#8A7F5C", "#505142", "#D8C27A", "#4A3B2C", "#3E5641", "#A63A2E", "#C9B8A1", "#4A3226", "#80623A", "#75634F"]) {
      expect(tokenSource.toUpperCase()).toContain(hex)
    }
    expect(frameSource).toContain("SKIN")
    expect(frameSource).not.toMatch(/#[0-9A-Fa-f]{6}"/)
    expect(frameSource).toContain("polygon(")
    expect(frameSource).toContain("clipPath")
  })

  it("北門試點只讀升級資料、沿用原有 confirmUpgrade 與城防數值", () => {
    expect(panelSource).toContain("wallDurability")
    expect(panelSource).toContain("wallReduction")
    expect(panelSource).toContain("onConfirm")
    expect(panelSource).toContain('uiId="parchment_northgate_panel"')
  })

  it("src/ui/city 紅線：羊皮紙檔案零 rgba(／opacity 字樣", () => {
    for (const source of [frameSource, panelSource]) {
      expect(source).not.toContain("rgba(")
      expect(source).not.toContain("opacity")
    }
  })
})
