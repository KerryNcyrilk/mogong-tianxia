#!/usr/bin/env node
/**
 * WP-63A 證據補拍（`node scripts/wp63a-evidence.mjs`，需先 build）：同一版 build、同一份存檔，只切換「營造令」佇列牌的顯示，
 * 產出 before/after 對照圖；另補拍佇列完工暗金高亮。
 */
import { spawn } from "node:child_process"
import { chromium } from "playwright"

const PORT = 4176
const BASE = `http://127.0.0.1:${PORT}/`
const OUT = "docs/evidence/WP63A"
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

const preview = spawn(
  process.execPath,
  ["node_modules/vite/bin/vite.js", "preview", "--port", String(PORT), "--strictPort"],
  { stdio: ["ignore", "pipe", "pipe"], detached: true, env: { ...process.env, BROWSER: "none" } },
)

let browser
try {
  for (let i = 0; i < 80; i += 1) {
    try {
      const r = await fetch(BASE)
      if (r.ok || r.status === 404) break
    } catch {}
    await sleep(500)
  }
  browser = await chromium.launch({ args: ["--no-sandbox"] })
  const context = await browser.newContext({ viewport: { width: 1440, height: 810 } })
  const page = await context.newPage()

  const dismissStart = async () => {
    for (let i = 0; i < 4; i += 1) {
      const panel = page.locator('[data-ui-id="game_start_panel"]').first()
      if ((await panel.count()) === 0) return
      if (!(await panel.isVisible().catch(() => false))) return
      await page.evaluate(() => {
        const skip = document.querySelector('[data-ui-id="game_start_skip"]')
        if (skip instanceof HTMLElement) skip.click()
      })
      await sleep(300)
    }
  }
  const clearModals = async () => {
    for (let i = 0; i < 5; i += 1) {
      const backdrops = page.locator('[data-ui-id$="_backdrop"]')
      let open = 0
      for (let k = 0; k < (await backdrops.count()); k += 1) {
        if (await backdrops.nth(k).isVisible().catch(() => false)) open += 1
      }
      if (open === 0) return
      await page.keyboard.press("Escape").catch(() => {})
      await sleep(200)
    }
  }

  await page.goto(`${BASE}?dev=1`, { waitUntil: "domcontentloaded" })
  await page.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
  await dismissStart()
  const seedBtn = page.locator('[data-ui-id="dev_seed_high_stock"]').first()
  if (await seedBtn.count()) {
    await seedBtn.click({ timeout: 5000 }).catch(() => {})
    await page.waitForLoadState("domcontentloaded")
    await page.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
    await dismissStart()
  }

  await page.evaluate(() => {
    const read = (key) => {
      const raw = window.localStorage.getItem(key)
      if (!raw) return null
      const parsed = JSON.parse(raw)
      return parsed && parsed.state && typeof parsed.state === "object" ? parsed : { state: parsed }
    }
    const rosterWrap = read("mogong.general.v1")
    if (rosterWrap) {
      const roster = rosterWrap.state ?? rosterWrap
      roster.clearedStages = ["s_yecun"]
      // 終章引導條會壓住地圖中景，取證時先標記已看過，畫面只剩 HUD 與地圖。
      window.localStorage.setItem("mogong.epilogue.v1", "seen")
      window.localStorage.setItem("mogong.general.v1", JSON.stringify(rosterWrap.state ? { ...rosterWrap, state: roster } : roster))
    }
    const internalWrap = read("mogong.internal.v1")
    if (internalWrap) {
      const internal = internalWrap.state ?? internalWrap
      internal.levels = { ...(internal.levels ?? {}), gate_n: 3, gov: 3 }
      internal.slots = [
        { id: "wp63a_ev_slot", kind: "forest", label: "森林", levelAtStart: 1, seconds: 120, remaining: 55, elapsed: 65, status: "building", paid: {} },
      ]
      window.localStorage.setItem("mogong.internal.v1", JSON.stringify(internalWrap.state ? { ...internalWrap, state: internal } : internal))
    }
  })

  await page.reload({ waitUntil: "domcontentloaded" })
  await page.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
  await dismissStart()
  await page.evaluate(() => {
    const collapse = [...document.querySelectorAll('[data-ui-id="dev_console"] button')].find(
      (node) => (node.textContent ?? "").trim() === "收合",
    )
    if (collapse instanceof HTMLElement) collapse.click()
    if (!document.getElementById("wp63a-hide-dev")) {
      const style = document.createElement("style")
      style.id = "wp63a-hide-dev"
      style.textContent = '[data-ui-id="dev_console"],[data-ui-id="dev_console_tab"]{display:none !important}'
      document.head.appendChild(style)
    }
  })
  await sleep(700)
  await clearModals()
  await page.evaluate(() => {
    // 墨門宗卷為可釘住的常駐卷宗，取證時按右上 ✕ 收起，免得壓住地圖中景。
    const closers = [...document.querySelectorAll("button")].filter((node) =>
      /^(✕|×|關閉|收起)$/.test((node.textContent ?? "").trim()),
    )
    for (const node of closers) {
      if (node instanceof HTMLElement) node.click()
    }
  })
  await sleep(400)
  for (let i = 0; i < 3; i += 1) {
    await page.keyboard.press("Escape").catch(() => {})
    await sleep(200)
  }

  const deck = page.locator('[data-ui-id="city_hud_deck"]').first()
  await deck.waitFor({ state: "visible", timeout: 10000 })
  await sleep(400)
  await page.screenshot({ path: `${OUT}/02-hud-after-with-card.png`, animations: "disabled" })

  await page.evaluate(() => {
    if (!document.getElementById("wp63a-hide-deck")) {
      const style = document.createElement("style")
      style.id = "wp63a-hide-deck"
      style.textContent = '[data-ui-id="city_hud_deck"]{visibility:hidden !important}'
      document.head.appendChild(style)
    }
  })
  await sleep(300)
  await page.screenshot({ path: `${OUT}/01-hud-before-no-card.png`, animations: "disabled" })

  await page.evaluate(() => {
    document.getElementById("wp63a-hide-deck")?.remove()
    const read = (key) => {
      const raw = window.localStorage.getItem(key)
      if (!raw) return null
      const parsed = JSON.parse(raw)
      return parsed && parsed.state && typeof parsed.state === "object" ? parsed : { state: parsed }
    }
    const wrap = read("mogong.internal.v1")
    if (!wrap) return
    const internal = wrap.state ?? wrap
    internal.slots = (internal.slots ?? []).map((slot) => ({ ...slot, remaining: 1, elapsed: slot.seconds - 1 }))
    window.localStorage.setItem("mogong.internal.v1", JSON.stringify(wrap.state ? { ...wrap, state: internal } : internal))
  })
  await page.reload({ waitUntil: "domcontentloaded" })
  await page.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
  await dismissStart()
  await page.evaluate(() => {
    const collapse = [...document.querySelectorAll('[data-ui-id="dev_console"] button')].find(
      (node) => (node.textContent ?? "").trim() === "收合",
    )
    if (collapse instanceof HTMLElement) collapse.click()
    if (!document.getElementById("wp63a-hide-dev")) {
      const style = document.createElement("style")
      style.id = "wp63a-hide-dev"
      style.textContent = '[data-ui-id="dev_console"],[data-ui-id="dev_console_tab"]{display:none !important}'
      document.head.appendChild(style)
    }
  })
  await sleep(2600)
  await clearModals()
  await page.screenshot({ path: `${OUT}/13-queue-done-gold.png`, animations: "disabled" })
  console.log("EVIDENCE_OK")
} finally {
  if (browser) await browser.close().catch(() => {})
  try {
    process.kill(-preview.pid, "SIGKILL")
  } catch {
    preview.kill("SIGKILL")
  }
}
