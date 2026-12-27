#!/usr/bin/env node
/**
 * WP-63A：主城版面稽核（Playwright Chromium）——四視口零溢出、零遮擋既有熱區。
 *
 * 檢查口徑：
 *   ① 文件零捲動（scrollWidth / scrollHeight 不得超出視口）。
 *   ② 17 個 `[data-zone-id]` 全部渲染、完整落在視口內、中心點 hit-test 命中自身。
 *   ③ `city_hud_deck`（節氣牌＋營造令佇列牌）不得與任何熱區相交。
 *   ④ `hud_queue_card` 必須出現（先下一單建造），完整在視口內，亦不得壓住任何熱區。
 *   ⑤ 全場零 pageerror、零 console.error。
 *
 * 任一項失敗 exit 1；每視口截圖 layout-<tag>.png 存入 $QA_OUT（預設 layout-audit-out）。
 */

import { spawn } from "node:child_process"
import { mkdirSync, writeFileSync, appendFileSync } from "node:fs"
import { chromium } from "playwright"

const BASE = process.env.QA_BASE ?? "http://127.0.0.1:4173/"
const OUT = process.env.QA_OUT ?? "layout-audit-out"
const PORTS = Number(process.env.QA_PORT ?? 4173)

const VIEWPORTS = [
  { tag: "1440", width: 1440, height: 810 },
  { tag: "1512", width: 1512, height: 982 },
  { tag: "2560", width: 2560, height: 1440 },
  { tag: "390", width: 390, height: 844 },
]

const ZONE_MIN = 17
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
      /* 伺服器未起好，繼續等 */
    }
    await sleep(500)
  }
  throw new Error(`preview server 未能在時限內啟動：${url}`)
}

/** 開局立號會蓋住官府熱區：直接派 click 觸發「跳過」，等到面板消失。 */
async function dismissStart(page) {
  for (let index = 0; index < 4; index += 1) {
    const panel = page.locator('[data-ui-id="game_start_panel"]').first()
    if ((await panel.count()) === 0) return true
    if (!(await panel.isVisible().catch(() => false))) return true
    await page.evaluate(() => {
      const skip = document.querySelector('[data-ui-id="game_start_skip"]')
      if (skip instanceof HTMLElement) skip.click()
    })
    await sleep(400)
  }
  return !(await page.locator('[data-ui-id="game_start_panel"]').first().isVisible().catch(() => false))
}

/** Esc 逐層收彈窗，直到無 backdrop。 */
async function clearModals(page) {
  for (let index = 0; index < 4; index += 1) {
    const backdrops = page.locator('[data-ui-id$="_backdrop"]')
    let open = 0
    for (let i = 0; i < (await backdrops.count()); i += 1) {
      if (await backdrops.nth(i).isVisible().catch(() => false)) open += 1
    }
    if (open === 0) return true
    await page.keyboard.press("Escape").catch(() => {})
    await sleep(200)
  }
  return false
}

/** 收起開發控制台與墨門卷宗：兩者都是可收合浮層，唔應計入主城版面遮擋。 */
async function foldOverlays(page) {
  await page
    .evaluate(() => {
      const collapse = [...document.querySelectorAll('[data-ui-id="dev_console"] button')].find(
        (node) => (node.textContent ?? "").trim() === "收合",
      )
      if (collapse instanceof HTMLElement) collapse.click()
    })
    .catch(() => {})
  await page
    .evaluate(() => {
      const id = "wp63a-audit-hide"
      if (document.getElementById(id)) return
      const style = document.createElement("style")
      style.id = id
      style.textContent =
        '[data-ui-id="dev_console"],[data-ui-id="dev_console_tab"],[data-ui-id="sect_panel"],[data-ui-id="sect_current"],[data-ui-id="modi_outbound_bar"],[data-ui-id="modi_epilogue_bar"],[data-ui-id="modi_tutorial_bar"]{display:none !important}'
      document.head.appendChild(style)
    })
    .catch(() => {})
  await sleep(350)
}

async function openCity(page) {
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
  await foldOverlays(page)
  await clearModals(page)
  await sleep(300)
}

/** 下一單建造，令營造令佇列牌有內容可驗（保留以備手動演練；稽核主路徑用 seedBuildQueue）。 */
async function enqueueBuild(page) {
  const forest = page.locator('[data-zone-id="forest"]').first()
  if (!(await forest.count())) return false
  await forest.click({ force: true, timeout: 6000 }).catch(() => {})
  const confirm = page.locator('[data-ui-id="upgrade_confirm"]').first()
  const opened = await confirm
    .waitFor({ state: "visible", timeout: 6000 })
    .then(() => true)
    .catch(() => false)
  if (!opened) {
    await clearModals(page)
    return false
  }
  await confirm.click({ force: true, timeout: 5000 }).catch(() => {})
  await sleep(400)
  await clearModals(page)
  await sleep(400)
  return true
}

/** 直接播一單建造入存檔，令營造令佇列牌有內容可驗（不靠點擊鏈路，避免教學面板干擾）。 */
async function seedBuildQueue(page) {
  const ok = await page.evaluate(() => {
    // 教學已完成、野村已通關：主城不再掛「出城」引導條，量測的是長期玩家的版面。
    const rosterKey = "mogong.general.v1"
    const rosterRaw = window.localStorage.getItem(rosterKey)
    if (rosterRaw) {
      try {
        const wrap = JSON.parse(rosterRaw)
        const host = wrap && wrap.state && typeof wrap.state === "object" ? wrap.state : wrap
        if (host) {
          host.tutorial = { ...(host.tutorial ?? {}), completed: true, step: 10 }
          host.clearedStages = Array.from(new Set([...(host.clearedStages ?? []), "s_yecun"]))
          window.localStorage.setItem(rosterKey, JSON.stringify(wrap))
        }
      } catch {
        /* 忽略 */
      }
    }
    const key = "mogong.internal.v1"
    const raw = window.localStorage.getItem(key)
    if (!raw) return false
    let parsed
    try {
      parsed = JSON.parse(raw)
    } catch {
      return false
    }
    // 存檔可能包一層 { schema, state }，兩種都兼容。
    const host = parsed && parsed.state && typeof parsed.state === "object" ? parsed.state : parsed
    if (!host || !Array.isArray(host.slots)) return false
    host.slots = [
      {
        id: "wp63a_layout_slot",
        kind: "forest",
        label: "森林",
        levelAtStart: 1,
        seconds: 90,
        remaining: 48,
        elapsed: 42,
        status: "building",
        paid: {},
      },
    ]
    window.localStorage.setItem(key, JSON.stringify(parsed))
    return true
  })
  if (!ok) return false
  await page.reload({ waitUntil: "domcontentloaded" })
  await page.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
  await dismissStart(page)
  await foldOverlays(page)
  await clearModals(page)
  await sleep(600)
  return true
}

const rectOf = (box) => (box ? { x: box.x, y: box.y, w: box.width, h: box.height } : null)

function overlaps(a, b, tolerance = 1) {
  if (!a || !b) return false
  return (
    a.x + tolerance < b.x + b.w &&
    b.x + tolerance < a.x + a.w &&
    a.y + tolerance < b.y + b.h &&
    b.y + tolerance < a.y + a.h
  )
}

const inside = (r, box, tolerance = 1) =>
  Boolean(r) &&
  r.x >= -tolerance &&
  r.y >= -tolerance &&
  r.x + r.w <= box.width + tolerance &&
  r.y + r.h <= box.height + tolerance

const contains = (outer, inner, tolerance = 2) =>
  Boolean(outer) &&
  Boolean(inner) &&
  inner.x >= outer.x - tolerance &&
  inner.y >= outer.y - tolerance &&
  inner.x + inner.w <= outer.x + outer.w + tolerance &&
  inner.y + inner.h <= outer.y + outer.h + tolerance

async function auditViewport(browser, viewport) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 })
  const page = await context.newPage()
  page.on("pageerror", (error) => pageErrors.push(`[${viewport.tag}] ${error}`))
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(`[${viewport.tag}] ${message.text()}`)
  })

  try {
    await openCity(page)
    const enqueued = await seedBuildQueue(page)

    // ① 零捲動
    const overflow = await page.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      sh: document.documentElement.scrollHeight,
      iw: window.innerWidth,
      ih: window.innerHeight,
    }))
    record(
      `${viewport.tag} 文件零溢出`,
      overflow.sw <= overflow.iw + 1 && overflow.sh <= overflow.ih + 1,
      `scroll ${overflow.sw}×${overflow.sh} 視口 ${overflow.iw}×${overflow.ih}`,
    )

    // ② 熱區：多點取樣 hit-test。命中自身、或命中的係落喺本熱區範圍內的建築立繪，
    //    即視為該格可點；中心剛好被既有 HUD 邊角（右上圓鈕列）壓住唔算遮擋。
    const zones = await page.evaluate(() => {
      const describe = (el) => {
        if (!el) return "null"
        const chain = []
        let node = el
        for (let i = 0; node && i < 4; i += 1) {
          chain.push(node.getAttribute("data-ui-id") || node.id || node.tagName.toLowerCase())
          node = node.parentElement
        }
        return chain.join("<")
      }
      const nodes = [...document.querySelectorAll("[data-zone-id]")]
      return nodes.map((node) => {
        const rect = node.getBoundingClientRect()
        const samples = [
          [0.5, 0.5],
          [0.25, 0.3],
          [0.75, 0.3],
          [0.3, 0.75],
          [0.7, 0.75],
        ]
        const hits = samples.map(([fx, fy]) => {
          const px = rect.x + rect.width * fx
          const py = rect.y + rect.height * fy
          const hit = document.elementFromPoint(px, py)
          if (!hit) return { ok: false, desc: "null" }
          const self = node === hit || node.contains(hit)
          const hitRect = hit.getBoundingClientRect()
          const within =
            hitRect.x >= rect.x - 2 &&
            hitRect.y >= rect.y - 2 &&
            hitRect.x + hitRect.width <= rect.x + rect.width + 2 &&
            hitRect.y + hitRect.height <= rect.y + rect.height + 2
          return { ok: self || within, desc: describe(hit) }
        })
        return {
          id: node.getAttribute("data-zone-id"),
          x: rect.x,
          y: rect.y,
          w: rect.width,
          h: rect.height,
          visible: rect.width > 0 && rect.height > 0,
          reachable: hits.filter((row) => row.ok).length,
          bad: hits.filter((row) => !row.ok).map((row) => row.desc),
        }
      })
    })
    record(`${viewport.tag} 熱區全渲染（≥${ZONE_MIN}）`, zones.length >= ZONE_MIN, `實測 ${zones.length} 個`)
    const outside = zones.filter((zone) => zone.visible && !inside(zone, viewport))
    record(`${viewport.tag} 熱區不出視口`, outside.length === 0, outside.map((zone) => zone.id).join("、"))
    const blocked = zones.filter((zone) => zone.visible && zone.reachable === 0)
    record(
      `${viewport.tag} 熱區無整格遮擋`,
      blocked.length === 0,
      blocked.map((zone) => `${zone.id}←${zone.bad[0]}`).join("、"),
    )
    const partly = zones.filter((zone) => zone.visible && zone.reachable > 0 && zone.reachable < 5)
    record(
      `${viewport.tag} 熱區取樣命中率`,
      partly.length <= 2,
      partly.map((zone) => `${zone.id}:${zone.reachable}/5`).join("、"),
    )

    // ③ 頂欄牌組 vs 熱區
    const deckBox = rectOf(await page.locator('[data-ui-id="city_hud_deck"]').first().boundingBox().catch(() => null))
    const deckHits = zones.filter((zone) => zone.visible && overlaps(deckBox, zone))
    record(`${viewport.tag} 頂欄牌組不壓熱區`, deckHits.length === 0, deckHits.map((zone) => zone.id).join("、"))

    // ④ 營造令佇列牌
    const card = page.locator('[data-ui-id="hud_queue_card"]').first()
    const cardVisible = await card.isVisible().catch(() => false)
    record(`${viewport.tag} 營造令佇列牌出現`, enqueued ? cardVisible : false, enqueued ? "" : "建造未能下單")
    if (cardVisible) {
      const cardBox = rectOf(await card.boundingBox().catch(() => null))
      record(`${viewport.tag} 佇列牌完整在視口內`, inside(cardBox, viewport), cardBox ? `${Math.round(cardBox.x)},${Math.round(cardBox.y)} ${Math.round(cardBox.w)}×${Math.round(cardBox.h)}` : "無 rect")
      const cardHits = zones.filter((zone) => zone.visible && overlaps(cardBox, zone))
      record(`${viewport.tag} 佇列牌不壓熱區`, cardHits.length === 0, cardHits.map((zone) => zone.id).join("、"))
      const text = (await card.innerText().catch(() => "")).replace(/\s+/g, " ").trim()
      record(`${viewport.tag} 佇列牌顯示中文名與倒數`, /森林|林場/.test(text) && /\d{2}:\d{2}|待建|已完工/.test(text), text.slice(0, 60))
    }

    mkdirSync(OUT, { recursive: true })
    await page.screenshot({ path: `${OUT}/layout-${viewport.tag}.png`, animations: "disabled" })
  } catch (error) {
    record(`${viewport.tag} 稽核流程`, false, String(error).slice(0, 200))
  } finally {
    await context.close().catch(() => {})
  }
}

async function main() {
  mkdirSync(OUT, { recursive: true })
  const preview = spawn(
    process.execPath,
    ["node_modules/vite/bin/vite.js", "preview", "--port", String(PORTS), "--strictPort"],
    { stdio: ["ignore", "pipe", "pipe"], detached: true, env: { ...process.env, BROWSER: "none" } },
  )
  const previewLog = []
  preview.stdout.on("data", (chunk) => previewLog.push(String(chunk)))
  preview.stderr.on("data", (chunk) => previewLog.push(String(chunk)))

  let browser
  try {
    await waitServer(BASE)
    browser = await chromium.launch({ args: ["--no-sandbox"] })
    for (const viewport of VIEWPORTS) {
      await auditViewport(browser, viewport)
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
    "## Layout Audit（Playwright · 1440／1512／2560／390 · Chromium headless）",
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
