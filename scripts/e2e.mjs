#!/usr/bin/env node
/**
 * WP-63A：出征補兵與主城佇列牌端到端驗收（Playwright Chromium）。
 *
 * 覆蓋：
 *   ① 選關頁「全軍補滿」：未滿編可按 → 一按即轉「兵員已滿」，讀數歸零，兵營庫存相應下降。
 *   ② 結算頁「陣容兵力」百分比與「補滿再戰」掣：一按即由兵營撥兵接戰，兵力守恆不倒退。
 *   ③ 主城營造令佇列牌：實時倒數、點牌直開對應建築卷宗、新局重置無殘留。
 *
 * 任一項失敗 exit 1。
 */

import { spawn } from "node:child_process"
import { mkdirSync, writeFileSync, appendFileSync } from "node:fs"
import { chromium } from "playwright"

const BASE = process.env.QA_BASE ?? "http://127.0.0.1:4173/"
const OUT = process.env.QA_OUT ?? "e2e-out"
const PORT = Number(process.env.QA_PORT ?? 4173)
const ROSTER_KEY = "mogong.general.v1"
const INTERNAL_KEY = "mogong.internal.v1"

const results = []
const pageErrors = []
const consoleErrors = []
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

function record(name, ok, note = "") {
  results.push({ name, ok, note })
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${note ? ` — ${note}` : ""}`)
}

async function waitServer(url, tries = 60) {
  for (let index = 0; index < tries; index += 1) {
    try {
      const response = await fetch(url)
      if (response.ok || response.status === 404) return true
    } catch {
      /* 未起好 */
    }
    await sleep(500)
  }
  throw new Error(`preview server 未能在時限內啟動：${url}`)
}

async function dismissStart(page) {
  for (let index = 0; index < 4; index += 1) {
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

async function clearModals(page) {
  for (let index = 0; index < 5; index += 1) {
    const backdrops = page.locator('[data-ui-id$="_backdrop"]')
    let open = 0
    for (let i = 0; i < (await backdrops.count()); i += 1) {
      if (await backdrops.nth(i).isVisible().catch(() => false)) open += 1
    }
    if (open === 0) return
    await page.keyboard.press("Escape").catch(() => {})
    await sleep(200)
  }
}

const num = (text) => Number(String(text).replace(/[^\d.-]/g, ""))

/** 讀 localStorage 內的存檔（兼容 { schema, state } 包裝）。 */
async function readSave(page, key) {
  return page.evaluate((storageKey) => {
    const raw = window.localStorage.getItem(storageKey)
    if (!raw) return null
    const parsed = JSON.parse(raw)
    return parsed && parsed.state && typeof parsed.state === "object" ? parsed.state : parsed
  }, key)
}

async function main() {
  mkdirSync(OUT, { recursive: true })
  const preview = spawn(
    process.execPath,
    ["node_modules/vite/bin/vite.js", "preview", "--port", String(PORT), "--strictPort"],
    { stdio: ["ignore", "pipe", "pipe"], detached: true, env: { ...process.env, BROWSER: "none" } },
  )
  const previewLog = []
  preview.stdout.on("data", (chunk) => previewLog.push(String(chunk)))
  preview.stderr.on("data", (chunk) => previewLog.push(String(chunk)))

  let browser
  try {
    await waitServer(BASE)
    browser = await chromium.launch({ args: ["--no-sandbox"] })
    const context = await browser.newContext({ viewport: { width: 1440, height: 810 } })
    const page = await context.newPage()
    page.on("pageerror", (error) => pageErrors.push(String(error)))
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text())
    })

    // ——— 開場：高庫存種子＋可掃蕩關卡 ———
    await page.goto(`${BASE}?dev=1`, { waitUntil: "domcontentloaded" })
    await page.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
    await dismissStart(page)
    const seed = page.locator('[data-ui-id="dev_seed_high_stock"]').first()
    if (await seed.count()) {
      await seed.click({ timeout: 5000 }).catch(() => {})
      await page.waitForLoadState("domcontentloaded")
      await page.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
      await dismissStart(page)
    }

    const seeded = await page.evaluate(
      ({ rosterKey, internalKey }) => {
        const read = (key) => {
          const raw = window.localStorage.getItem(key)
          if (!raw) return null
          const parsed = JSON.parse(raw)
          return parsed && parsed.state && typeof parsed.state === "object" ? parsed : { state: parsed }
        }
        const rosterWrap = read(rosterKey)
        if (!rosterWrap) return { ok: false, reason: "no-roster" }
        const roster = rosterWrap.state ?? rosterWrap
        const generalId = roster.activeId ?? roster.generals?.[0]?.id
        if (!generalId) return { ok: false, reason: "no-general" }
        // 刻意留缺口：一格刀兵只放 60 人，兵營庫存充足 → 可以一鍵補滿。
        roster.clearedStages = ["s_yecun"]
        roster.troops = { ...(roster.troops ?? {}), blade: 4000, bow: 2000 }
        roster.formation = [
          { generalId, unit: "blade", count: 60 },
          { generalId: null, unit: null, count: 0 },
          { generalId: null, unit: null, count: 0 },
        ]
        window.localStorage.setItem(rosterKey, JSON.stringify(rosterWrap.state ? { ...rosterWrap, state: roster } : roster))

        const internalWrap = read(internalKey)
        if (!internalWrap) return { ok: false, reason: "no-internal" }
        const internal = internalWrap.state ?? internalWrap
        // 北門入口要 gate_n ≥ 2 才現身；官府亦拉高，令出征頁籤可用。
        internal.levels = { ...(internal.levels ?? {}), gate_n: 3, gov: 3 }
        internal.slots = [
          {
            id: "wp63a_e2e_slot",
            kind: "forest",
            label: "森林",
            levelAtStart: 1,
            seconds: 120,
            remaining: 55,
            elapsed: 65,
            status: "building",
            paid: {},
          },
        ]
        window.localStorage.setItem(internalKey, JSON.stringify(internalWrap.state ? { ...internalWrap, state: internal } : internal))
        return { ok: true, generalId }
      },
      { rosterKey: ROSTER_KEY, internalKey: INTERNAL_KEY },
    )
    record("種子存檔（出征陣容留缺口＋建造佇列）", seeded.ok === true, seeded.ok ? "" : String(seeded.reason))

    await page.reload({ waitUntil: "domcontentloaded" })
    await page.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
    await dismissStart(page)
    await page.evaluate(() => {
      const collapse = [...document.querySelectorAll('[data-ui-id="dev_console"] button')].find(
        (node) => (node.textContent ?? "").trim() === "收合",
      )
      if (collapse instanceof HTMLElement) collapse.click()
      if (!document.getElementById("wp63a-e2e-hide")) {
        const style = document.createElement("style")
        style.id = "wp63a-e2e-hide"
        style.textContent = '[data-ui-id="dev_console"],[data-ui-id="dev_console_tab"]{display:none !important}'
        document.head.appendChild(style)
      }
    })
    await sleep(500)
    await clearModals(page)

    // ——— ③ 主城佇列牌 ———
    const card = page.locator('[data-ui-id="hud_queue_card"]').first()
    const cardVisible = await card.isVisible().catch(() => false)
    record("主城營造令佇列牌現身", cardVisible)
    if (cardVisible) {
      const firstText = (await card.innerText()).replace(/\s+/g, " ")
      record("佇列牌顯示建築中文名與倒數", /森林/.test(firstText) && /00:\d{2}/.test(firstText), firstText.slice(0, 48))
      await sleep(1600)
      const laterText = (await card.innerText()).replace(/\s+/g, " ")
      record("佇列牌倒數遞減", laterText !== firstText, `${firstText.slice(-12)} → ${laterText.slice(-12)}`)
      await page.screenshot({ path: `${OUT}/e2e_01_queue_card.png`, animations: "disabled" })

      // 點牌直開對應建築卷宗
      await page.locator('[data-ui-id^="hud_queue_row_"]').first().click({ timeout: 5000 }).catch(() => {})
      const dialog = page.locator('[data-ui-id="upgrade_dialog"]').first()
      const opened = await dialog
        .waitFor({ state: "visible", timeout: 6000 })
        .then(() => true)
        .catch(() => false)
      record("點佇列牌直開對應建築視窗", opened)
      await page.screenshot({ path: `${OUT}/e2e_02_queue_open.png`, animations: "disabled" })
      await clearModals(page)
      await sleep(300)
    }

    // ——— ① 出征選關「全軍補滿」 ———
    const entry = page.locator('[data-ui-id="northgate_siege_entry"]').first()
    await entry.click({ timeout: 8000 }).catch(() => {})
    await page.locator('[data-ui-id="gate_modal"]').first().waitFor({ state: "visible", timeout: 8000 })
    await page.locator('[data-ui-id="gate_tab_expedition"]').first().click({ timeout: 6000 })
    await page.locator('[data-ui-id="stage_map"]').first().waitFor({ state: "visible", timeout: 8000 })

    const readoutBefore = (await page.locator('[data-ui-id="stage_fill_readout"]').first().innerText()).replace(/\s+/g, " ")
    const stockBefore = (await readSave(page, ROSTER_KEY))?.troops?.blade ?? 0
    record("選關頁顯示陣容兵力與缺口", /陣容兵力/.test(readoutBefore) && /尚缺 [1-9]/.test(readoutBefore), readoutBefore)

    const fillBtn = page.locator('[data-ui-id="stage_fill_all"]').first()
    const enabled = await fillBtn.isEnabled()
    record("未滿編時「全軍補滿」可點", enabled)
    await page.screenshot({ path: `${OUT}/e2e_03_stage_fill.png`, animations: "disabled" })
    await fillBtn.click({ timeout: 6000 })
    await sleep(700)
    const fillText = (await fillBtn.innerText()).replace(/\s+/g, "")
    const readoutAfter = (await page.locator('[data-ui-id="stage_fill_readout"]').first().innerText()).replace(/\s+/g, " ")
    const stockAfter = (await readSave(page, ROSTER_KEY))?.troops?.blade ?? 0
    record("補滿後掣轉停用態「兵員已滿」", /兵員已滿/.test(fillText) && !(await fillBtn.isEnabled()), fillText)
    record("補滿後讀數「尚缺 0」", /尚缺 0/.test(readoutAfter), readoutAfter)
    const pctAfter = num((readoutAfter.match(/陣容兵力 (\d+)%/) ?? [])[1])
    record("補滿後兵力百分比為 100%", pctAfter === 100, `${pctAfter}%`)
    record("補兵嚴格由兵營扣減", stockBefore - stockAfter > 0, `刀兵 ${stockBefore} → ${stockAfter}`)
    await page.screenshot({ path: `${OUT}/e2e_04_stage_full.png`, animations: "disabled" })

    // ——— ② 結算頁補滿再戰 ———
    let sweepOk = false
    const sweep = page.locator('[data-ui-id="stage_sweep_s_yecun"]').first()
    if (await sweep.count()) {
      await sweep.click({ timeout: 8000 }).catch(() => {})
      sweepOk = await page
        .locator('[data-ui-id="settle_screen"]')
        .first()
        .waitFor({ state: "visible", timeout: 40000 })
        .then(() => true)
        .catch(() => false)
    }
    record("掃蕩進入戰後結算", sweepOk)
    if (sweepOk) {
      const pctText = (await page.locator('[data-ui-id="settle_force_pct"]').first().innerText()).replace(/\s+/g, " ")
      record("結算頁顯示陣容兵力殘兵比例", /陣容兵力：\d+%/.test(pctText), pctText)
      await page.screenshot({ path: `${OUT}/e2e_05_settle.png`, animations: "disabled" })

      const refillBtn = page
        .locator('[data-ui-id="settle-refill"], [data-ui-id="settle-refill-next"], [data-ui-id="settle-next-stage"]')
        .first()
      const hasRefill = (await refillBtn.count()) > 0
      record("結算頁提供補滿接戰掣", hasRefill, hasRefill ? (await refillBtn.innerText()).replace(/\s+/g, " ") : "")
      const stockPreRefill = (await readSave(page, ROSTER_KEY))?.troops?.blade ?? 0
      if (hasRefill) await refillBtn.click({ timeout: 8000 }).catch(() => {})
      await sleep(1200)
      const stockPostRefill = (await readSave(page, ROSTER_KEY))?.troops?.blade ?? 0
      const backInBattle = await page
        .locator('[data-ui-id="settle_screen"], [data-ui-id="battle_cell_layer"]')
        .first()
        .isVisible()
        .catch(() => false)
      record("補滿後即接戰（結算或棋盤重開）", backInBattle)
      record("補滿再戰仍由兵營扣兵（零無中生有）", stockPostRefill <= stockPreRefill, `刀兵 ${stockPreRefill} → ${stockPostRefill}`)
      await page.screenshot({ path: `${OUT}/e2e_06_refill_fight.png`, animations: "disabled" })
    }
  } finally {
    if (browser) await browser.close().catch(() => {})
    try {
      process.kill(-preview.pid, "SIGKILL")
    } catch {
      preview.kill("SIGKILL")
    }
  }

  record("零未捕獲 JS 錯誤（pageerror）", pageErrors.length === 0, pageErrors.slice(0, 3).join(" | "))
  record("零 console.error", consoleErrors.length === 0, consoleErrors.slice(0, 3).join(" | "))

  const passed = results.filter((row) => row.ok).length
  const summary = [
    "## E2E（Playwright · 1440×810 · Chromium headless）",
    "",
    `- 檢查項：**${passed}／${results.length} 通過**`,
    `- pageerror：**${pageErrors.length}**；console.error：**${consoleErrors.length}**`,
    "",
    "| 檢查 | 結果 | 備註 |",
    "| --- | --- | --- |",
    ...results.map((row) => `| ${row.name} | ${row.ok ? "✅" : "❌"} | ${String(row.note).replace(/\|/g, "／").slice(0, 140)} |`),
    "",
  ].join("\n")
  writeFileSync(`${OUT}/summary.md`, summary, "utf8")
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`)
  console.log(summary)
  process.exit(results.some((row) => !row.ok) ? 1 : 0)
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
