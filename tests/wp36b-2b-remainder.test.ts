/**
 * WP-36B 餘兩項（2026-12-02 Kerry 拍板）
 * ① 徵兵營單行倒數：正在徵兵的兵種「該行滑桿整列」變倒數條，行高不變（30px），
 *    其餘兵種照常落單；不再抽出獨立計時卡把整個面板鎖死。
 * ② 底圖 contain：等比入安全區、居中，四邊留帶以邊緣同色漸變補；永不裁走熱區。
 */
import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { profileOf, v3CoverFrame, V3_ART_SIZE } from "../src/ui/city/rects.ts"

const src = (path: string) => readFileSync(new URL(`../src/ui/${path}`, import.meta.url), "utf8")

describe("WP-36B ① 徵兵營單行倒數", () => {
  const panel = src("expedition/RecruitPanel.tsx")

  it("不再有獨立計時卡（面板不被整體鎖死）", () => {
    expect(panel).not.toContain("recruit_timer_card")
    expect(panel).not.toContain("徵兵期間禁止再次下單")
    expect(panel).not.toContain("const locked = building.length > 0")
  })

  it("按兵種取進行中批次，只有該行鎖定", () => {
    expect(panel).toContain("const runningByUnit = new Map(building.map((job) => [job.unit, job]))")
    expect(panel).toContain("const job = runningByUnit.get(troupe.id) ?? null")
    expect(panel).toContain("const rowLocked = Boolean(job)")
    expect(panel).toContain("disabled={rowLocked")
  })

  it("倒數條取代該行滑桿，高度固定 30（不改面板行高）", () => {
    expect(panel).toContain("recruit-progress-${troupe.id}")
    expect(panel).toContain("recruit-timer-${troupe.id}")
    expect(panel).toMatch(/height:\s*30,/)
    expect(panel).toContain("餘 {formatSeconds(job.seconds)}")
    // 滑桿整列包在 job 三元內，未徵兵時照常出 slider
    expect(panel).toContain('{job ? (')
    expect(panel).toContain('type="range"')
  })
})

describe("WP-36B ② 底圖 contain", () => {
  it("1280／1920 皆等比入安全區並居中", () => {
    for (const size of [1280, 1920] as const) {
      const profile = profileOf(size)
      const frame = v3CoverFrame(0.4, profile)
      const safe = profile.safe
      expect(frame.w / frame.h).toBeCloseTo(V3_ART_SIZE.w / V3_ART_SIZE.h, 6)
      expect(frame.w).toBeLessThanOrEqual(safe.w + 1e-6)
      expect(frame.h).toBeLessThanOrEqual(safe.h + 1e-6)
      expect(frame.x).toBeCloseTo(safe.x + (safe.w - frame.w) / 2)
      expect(frame.y).toBeCloseTo(safe.y + (safe.h - frame.h) / 2)
      expect(frame.x).toBeGreaterThanOrEqual(safe.x - 1e-6)
      expect(frame.y).toBeGreaterThanOrEqual(safe.y - 1e-6)
    }
  })

  it("1512×982 主測視窗：整張 2496 底圖（含 shrine 左緣）全部可見", () => {
    // 對應 cityFrame(1512, 982)：左欄 276×1.3639、底欄 70×1.3639。
    const s = 982 / 720
    const mapW = 1512 - 276 * s
    const mapH = 982 - 70 * s
    const profile = { ...profileOf(1280), screenW: mapW, screenH: mapH, safe: { x: 0, y: 0, w: mapW, h: mapH } }
    const frame = v3CoverFrame(0.4, profile)
    // contain：底圖左右完整保留，shrine（x 8–98 px）換算後仍在框內
    expect(frame.w / V3_ART_SIZE.w).toBeCloseTo(frame.h / V3_ART_SIZE.h, 6)
    const shrineLeft = (8 / V3_ART_SIZE.w) * frame.w + frame.x
    const shrineRight = (98 / V3_ART_SIZE.w) * frame.w + frame.x
    expect(shrineLeft).toBeGreaterThanOrEqual(frame.x)
    expect(shrineRight).toBeLessThanOrEqual(frame.x + frame.w)
    // 不變形：均勻縮放
    const kx = frame.w / V3_ART_SIZE.w
    const ky = frame.h / V3_ART_SIZE.h
    expect(kx).toBeCloseTo(ky, 6)
  })

  it("世界層容器以邊緣同色漸變補上下帶", () => {
    const city = src("city/CityScreen.tsx")
    expect(city).toContain("linear-gradient(180deg, rgb(223,241,250)")
    expect(city).toContain("rgb(125,120,90) 100%")
  })
})
