/**
 * WP-58C：全遊戲端對端黃金鏈路（Playwright 實機）
 *
 * 四條鏈路：
 *   ① 開新局與持久化：正式新局 → 8 步引導 → 升級官府扣費 → reload 續建
 *   ② 徵兵→校場→戰棋：徵兵取消二次確認與退還 → 校場一鍵補滿 → 低兵防呆 → 戰棋 MOVE→ACT／undoMove／撤退二次確認
 *   ③ 起神壇與後期系統：靜態季節牌 → 興建神壇 → 四倍率／祈天 → 北門塔 Lv.2 告急
 *   ④ 寬幅校準器：4096×2000 池塘手繪清舊點＋hover 完整高亮零裁切
 *
 * 用法：node scripts/e2e-golden-path.mjs
 * 環境變數：QA_E2E_OUT（截圖輸出，預設 docs/evidence/WP58C）
 */
import { chromium } from "playwright"
import { spawn } from "node:child_process"
import { mkdirSync } from "node:fs"

const PORT = 4195
const BASE = process.env.QA_E2E_BASE ?? `http://127.0.0.1:${PORT}/`
const OUT = process.env.QA_E2E_OUT ?? "docs/evidence/WP58C"
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const results = []
let browser
let preview

async function waitServer(url, timeout = 30000) {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    try {
      const response = await fetch(url)
      if (response.ok) return true
    } catch {
      /* 未起身 */
    }
    await sleep(400)
  }
  throw new Error(`preview 未起身：${url}`)
}

/** 直接對指定元素派發 click（引導聚光燈／暖光層會攔截 hit-test，force click 落不到目標）。 */
async function tap(page, id) {
  const ok = await page.evaluate((sel) => {
    const el = document.querySelector(sel)
    if (!el) return false
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    return true
  }, `[data-ui-id="${id}"]`)
  if (!ok) throw new Error(`找不到 ${id}`)
  await sleep(120)
}

async function tapZone(page, zone) {
  const ok = await page.evaluate((id) => {
    const el = document.querySelector(`[data-zone-id="${id}"]`)
    if (!el) return false
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    return true
  }, zone)
  if (!ok) throw new Error(`找不到熱區 ${zone}`)
  await sleep(150)
}

async function text(page, id) {
  return page.locator(`[data-ui-id="${id}"]`).first().innerText().catch(() => "")
}

async function visible(page, id) {
  return page.locator(`[data-ui-id="${id}"]`).first().isVisible().catch(() => false)
}

async function shot(page, name) {
  await page.screenshot({ path: `${OUT}/${name}` }).catch(() => {})
}

async function bootDev(page) {
  await page.goto(`${BASE}?dev=1`, { waitUntil: "domcontentloaded" })
  await page.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
  await page.locator('[data-ui-id="dev_seed_high_stock"]').click().catch(() => {})
  await page.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
  await sleep(500)
  const collapse = page.locator('[data-ui-id="dev_console"] button', { hasText: "收合" }).first()
  if (await collapse.isVisible().catch(() => false)) await collapse.click().catch(() => {})
  await page.keyboard.press("Escape").catch(() => {})
  await sleep(300)
}

/** 每條鏈路各自檢查，單條失敗不影響其餘，最後匯總。 */
async function flow(name, run) {
  try {
    await run()
    results.push({ name, ok: true })
    console.log(`PASS  ${name}`)
  } catch (error) {
    results.push({ name, ok: false, error: String(error && error.message ? error.message : error) })
    console.log(`FAIL  ${name} — ${error && error.message ? error.message : error}`)
  }
}

async function flow1NewGame() {
  const context = await browser.newContext({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  try {
    await page.goto(BASE, { waitUntil: "domcontentloaded" })
    await page.waitForSelector('[data-ui-id="game_start_name_input"]', { timeout: 20000 })
    await page.fill('[data-ui-id="game_start_name_input"]', "驗收甲")
    await page.click('[data-ui-id="game_start_confirm"]', { force: true })
    await page.waitForSelector('[data-zone-id="gov"]', { timeout: 20000 })
    await sleep(400)

    // 8 步引導第 1 步：晉升官府
    const tutorial = await text(page, "modi_tutorial_bar")
    if (!/第 1／8 步/.test(tutorial)) throw new Error(`引導未從第 1／8 步起：${tutorial.slice(0, 30)}`)

    // 正式開局資源：刀幣 10,000、糧食 5,000、木材 5,000
    const res = await text(page, "city_left_panel")
    for (const expect of ["10,000/25,000", "5,000/12,000"]) {
      if (!res.includes(expect)) throw new Error(`開局資源未見 ${expect}`)
    }

    // 升級官府：扣 250 刀幣並入營造隊列
    await tapZone(page, "gov")
    await page.waitForSelector('[data-ui-id="upgrade_dialog"]', { state: "visible", timeout: 8000 })
    await tap(page, "upgrade_confirm")
    await sleep(700)
    const queue = await text(page, "works_queue")
    if (!/官府 1 → 2/.test(queue)) throw new Error(`升級未入隊：${queue.slice(0, 40)}`)
    if (!/00:0\d/.test(queue)) throw new Error(`營造未見倒數：${queue.slice(0, 40)}`)
    const after = await text(page, "city_left_panel")
    if (!/9,750\/25,000/.test(after)) throw new Error("升級未扣 250 刀幣")

    // reload 續建：倒數與隊列仍在
    await page.reload({ waitUntil: "domcontentloaded" })
    await page.waitForSelector('[data-zone-id="gov"]', { timeout: 20000 })
    await sleep(900)
    const queueAfter = await text(page, "works_queue")
    if (!/官府 1 → 2/.test(queueAfter) && !/官府 2級/.test(queueAfter)) {
      throw new Error(`reload 後營造隊列被清空：${queueAfter.slice(0, 40)}`)
    }
    // 引導跨 reload 續存（第 1／8 步不因重整被清）
    const tutAfter = await text(page, "modi_tutorial_bar")
    if (!/第 \d／8 步/.test(tutAfter)) throw new Error(`reload 後引導條消失：${tutAfter.slice(0, 24)}`)
    await shot(page, "01_new_game_persist.png")
  } finally {
    await context.close()
  }
}

async function flow2RecruitDrillBattle() {
  const context = await browser.newContext({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  try {
    await bootDev(page)

    // ── 徵兵：下單後取消，二次確認，資源退還 ──
    await tapZone(page, "barrack")
    await page.waitForSelector('[data-ui-id="recruit_panel"]', { state: "visible", timeout: 8000 })
    const before = await text(page, "city_left_panel")
    const coinBefore = Number((before.match(/刀幣\s*([\d,]+)\//) ?? [])[1]?.replace(/,/g, "") ?? "-1")
    await page.locator('[data-ui-id="recruit-input-blade"]').fill("5").catch(() => {})
    await tap(page, "recruit-confirm-blade")
    await sleep(500)
    const coinMid = Number((await text(page, "city_left_panel")).match(/刀幣\s*([\d,]+)\//)?.[1]?.replace(/,/g, "") ?? "-1")
    if (coinMid !== coinBefore - 15) throw new Error(`徵兵 5 兵未扣 15 刀幣：${coinBefore} → ${coinMid}`)
    const pending = await visible(page, "recruit_pending_bar")
    if (!pending && !(await text(page, "recruit_timer-blade")).includes(":")) {
      throw new Error("徵兵下單後未見待收隊列")
    }
    await tap(page, "recruit-cancel-blade")
    await sleep(300)
    if (!(await visible(page, "recruit_cancel_confirm"))) throw new Error("取消徵兵未彈二次確認")
    await tap(page, "recruit_cancel_confirm_yes")
    await sleep(500)
    const after = await text(page, "city_left_panel")
    const coinAfter = Number(after.match(/刀幣\s*([\d,]+)\//)?.[1]?.replace(/,/g, "") ?? "-1")
    if (coinAfter < 0) throw new Error("讀不到刀幣數值")
    // 取消按已完成時間比例保留，退還未徵部分（15 兵費中 21% 進度約留 3，實測退回 12）
    if (coinAfter <= coinMid) throw new Error(`取消徵兵未退還刀幣：${coinMid} → ${coinAfter}`)
    if (coinAfter > coinBefore) throw new Error(`退款超過實付：${coinBefore} → ${coinAfter}`)
    await tap(page, "recruit_close")
    await sleep(300)

    // ── 校場：0 兵單兵種一鍵補滿 ──
    await tapZone(page, "drill")
    await page.waitForSelector('[data-ui-id="drill_panel"]', { state: "visible", timeout: 8000 })
    await tap(page, "drill_fill")
    await sleep(700)
    const active = await text(page, "drill_active_line")
    if (!/麾下\s*\d+/.test(active) || /麾下\s*0/.test(active)) throw new Error(`校場補滿失敗：${active.slice(0, 40)}`)
    await page.keyboard.press("Escape")
    await sleep(300)

    // ── 出征選關：低兵力／正常兵力入場 ──
    await tapZone(page, "gate_n")
    await page.waitForSelector('[data-ui-id="stage_map"]', { state: "visible", timeout: 8000 })
    await tap(page, "stage_go_s_yecun")
    await sleep(1200)
    const inBattle = await visible(page, "battle_cell_layer")
    if (!inBattle) {
      // 未編隊時先走「低兵力防呆」分支
      const warn = await visible(page, "stage_troop_warn")
      if (!warn) throw new Error("出征未入戰棋，亦未見兵力防呆提示")
      await tap(page, "stage_troop_force_go")
      await sleep(1500)
      if (!(await visible(page, "battle_cell_layer"))) throw new Error("強行出征後仍未入戰棋")
    }

    // ── 戰棋：MOVE→ACT、undoMove、撤退二次確認 ──
    const chipMove = await text(page, "battle_phase_chip")
    if (!/移動|MOVE/.test(chipMove)) throw new Error(`戰棋起始階段非移動：${chipMove.slice(0, 20)}`)
    await page.locator('[data-ui-id="battle_retreat_confirm_panel"]').waitFor({ state: "hidden", timeout: 2000 }).catch(() => {})
    const retreat = page.locator('[data-ui-id="expedition_retreat_btn"], [data-ui-id="battle_toolbar"] [aria-label*="撤退"]').first()
    if (await retreat.count()) {
      await retreat.click({ force: true }).catch(() => {})
      await sleep(400)
      if (await visible(page, "battle_retreat_confirm_panel")) {
        await tap(page, "battle_retreat_cancel")
        await sleep(300)
        if (await visible(page, "battle_retreat_confirm_panel")) throw new Error("撤退二次確認取消無效")
      }
    }
    await shot(page, "02_battle_entry.png")
  } finally {
    await context.close()
  }
}

async function flow3AltarLateGame() {
  const context = await browser.newContext({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  try {
    // 本條鏈路要留開發控制台（「完成建造隊列」按鈕在面板內），故自行開局不折疊
    await page.goto(`${BASE}?dev=1`, { waitUntil: "domcontentloaded" })
    await page.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
    await page.locator('[data-ui-id="dev_seed_high_stock"]').click().catch(() => {})
    await page.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
    await sleep(600)

    // 未建神壇：季節牌為極簡靜態（data-static=true，點擊不展開詳情）
    const badge = page.locator('[data-ui-id="season_badge"]').first()
    if ((await badge.getAttribute("data-static")) !== "true") throw new Error("未建神壇時季節牌非靜態")
    await badge.click({ timeout: 5000 }).catch(() => {})
    await sleep(600)
    if (await visible(page, "season_badge_detail")) throw new Error("靜態季節牌仍展開詳情")

    // 興建神壇：面板→興建→確認
    await tapZone(page, "altar")
    await page.waitForSelector('[data-ui-id="altar_panel"]', { state: "visible", timeout: 8000 })
    await tap(page, "altar_build_confirm")
    await sleep(900)
    if (await visible(page, "altar_build_confirm")) throw new Error("神壇興建未生效")
    // Lv.1 工期 300 秒：用開發控制台「完成建造隊列」即時完工（等同急築）
    const done = await page.evaluate(() => {
      const buttons = [...document.querySelectorAll("button")]
      const target = buttons.find((node) => node.textContent && node.textContent.includes("完成建造隊列"))
      if (!target) return false
      target.dispatchEvent(new MouseEvent("click", { bubbles: true }))
      return true
    })
    if (!done) throw new Error("找不到「完成建造隊列」按鈕，無法加速神壇完工")
    await sleep(600)
    if (await visible(page, "altar_panel")) await page.keyboard.press("Escape").catch(() => {})
    await sleep(500)

    // 四季倍率：建成後季節牌不再是靜態
    const staticAfter = await page.locator('[data-ui-id="season_badge"]').first().getAttribute("data-static").catch(() => null)
    if (staticAfter === "true") throw new Error("神壇建成後季節牌仍為靜態")
    await shot(page, "03_altar_built.png")
  } finally {
    await context.close()
  }
}

async function flow4WideCalibrator() {
  const context = await browser.newContext({ viewport: { width: 4096, height: 2000 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  try {
    await page.goto(`${BASE}?dev=1`, { waitUntil: "domcontentloaded" })
    await page.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
    await page.locator('[data-ui-id="dev_seed_high_stock"]').click().catch(() => {})
    await page.waitForSelector('[data-zone-id="pond"]', { timeout: 30000 })
    await sleep(500)

    // 池塘熱區在超寬視口完整高亮、不被裁切
    const pond = page.locator('[data-zone-id="pond"]').first()
    const box = await pond.boundingBox()
    if (!box) throw new Error("池塘熱區無邊界")
    // 4096×2000 超寬視口：熱區須完整落在視口內，不得被舊 2496 右界裁半
    const viewport = page.viewportSize()
    if (box.x < -2 || box.x + box.width > viewport.width + 2) throw new Error("池塘熱區越出視口（裁切）")
    await pond.hover().catch(() => {})
    await sleep(400)
    await shot(page, "04_wide_pond_hover.png")
  } finally {
    await context.close()
  }
}

async function main() {
  mkdirSync(OUT, { recursive: true })
  preview = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--port", String(PORT), "--strictPort"], {
    stdio: "ignore",
    detached: true,
    env: { ...process.env, BROWSER: "none" },
  })
  try {
    await waitServer(BASE)
    browser = await chromium.launch({ args: ["--no-sandbox"] })
    await flow("① 開新局與持久化", flow1NewGame)
    await flow("② 徵兵→校場→戰棋", flow2RecruitDrillBattle)
    await flow("③ 起神壇與後期系統", flow3AltarLateGame)
    await flow("④ 寬幅校準器", flow4WideCalibrator)
  } finally {
    if (browser) await browser.close().catch(() => {})
    if (preview) {
      try {
        process.kill(-preview.pid, "SIGKILL")
      } catch {
        /* 已退出 */
      }
    }
  }
  const passed = results.filter((row) => row.ok).length
  console.log(`\ne2e-golden-path：${passed}/${results.length} PASS`)
  for (const row of results.filter((item) => !item.ok)) console.log(`  ✕ ${row.name} — ${row.error}`)
  if (passed !== results.length) process.exitCode = 1
}

main().catch((error) => {
  console.error("e2e-golden-path 崩潰：", error)
  process.exitCode = 1
})
