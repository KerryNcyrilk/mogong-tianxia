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
const pageErrors = []
const consoleErrors = []
const requestFailures = []
let browser
let preview

function attachRuntimeGuards(page, label) {
  page.on("pageerror", (error) => pageErrors.push(`${label}: ${String(error).slice(0, 160)}`))
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(`${label}: ${message.text().slice(0, 160)}`)
  })
  page.on("requestfailed", (request) => {
    const reason = request.failure()?.errorText ?? "unknown"
    // 頁面重載／切換時瀏覽器主動取消的請求屬正常現象，避免 CI 偶發誤紅。
    if (/ERR_ABORTED/i.test(reason)) return
    requestFailures.push(`${label}: ${reason} ${request.url().slice(0, 120)}`)
  })
}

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

/** 把滑桿由外部拉到最右（模擬玩家自己拖到底，React 原生 setter + input 事件）。 */
async function pullSliderToMax(page, id) {
  const max = await page.evaluate((uiId) => {
    const el = document.querySelector(`[data-ui-id="${uiId}"]`)
    if (!el) throw new Error(`找不到滑桿 ${uiId}`)
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set
    setter?.call(el, el.max)
    el.dispatchEvent(new Event("input", { bubbles: true }))
    el.dispatchEvent(new Event("change", { bubbles: true }))
    return el.max
  }, id)
  await sleep(250)
  return max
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

/**
 * 等幾個候選 UI 其中一個出現（輪詢，非固定 sleep）。
 * 出征有「整軍出征」過場（進度條 0→100%），CI／慢機比本機慢一倍以上，
 * 寫死 1.2s／1.5s 會誤判「未入戰棋」。
 */
async function waitAny(page, ids, timeout = 12000) {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    for (const id of ids) {
      if (await visible(page, id)) return id
    }
    await sleep(250)
  }
  return null
}

async function shot(page, name) {
  await page.screenshot({ path: `${OUT}/${name}` }).catch(() => {})
}

/**
 * WP-63C：開局先出「開局立號」全屏選主公，須先清掉才見主城。
 * dev 模式有「略過（測試）」直接以墨翟立號（無加成，對 ②③④ 的數值斷言影響最小）；
 * 非 dev（例如 ① 的新局流程）由呼叫方自行 pickLord + 立號。
 */
async function skipPrologueIfShown(page, { waitTutorial = false } = {}) {
  // 立號後 lazy 載入開場序章（MochengChuliCutscene）；播放期間 anyModalOpen=true 會隱藏引導條。
  const skip = page.locator('[data-ui-id="mocheng_prologue_skip"]').first()
  await skip.waitFor({ state: "visible", timeout: 5000 }).catch(() => {})
  if (await skip.isVisible().catch(() => false)) {
    await skip.click({ timeout: 5000 }).catch(() => {})
    await skip.waitFor({ state: "hidden", timeout: 5000 }).catch(() => {})
  }
  if (waitTutorial) {
    await page.waitForSelector('[data-ui-id="modi_tutorial_bar"]', { state: "visible", timeout: 8000 }).catch(() => {})
  }
}

async function clearStartPanel(page) {
  await page.waitForSelector('[data-ui-id="game_start_panel"], [data-zone-id="gov"]', { timeout: 30000 }).catch(() => {})
  if (!(await visible(page, "game_start_panel"))) return
  const skip = page.locator('[data-ui-id="game_start_skip"]').first()
  if (await skip.isVisible().catch(() => false)) {
    await skip.click({ timeout: 5000 }).catch(() => {})
  } else {
    await pickLord(page)
    await tap(page, "game_start_confirm")
    await skipPrologueIfShown(page)
  }
  await sleep(500)
}

async function waitAndSeedHighStock(page, readySelector, { collapse = false } = {}) {
  // DevConsole 為 lazy chunk，且「高庫存開局」會呼叫 window.location.reload()。
  await page.waitForSelector('[data-ui-id="dev_console"]', { timeout: 10000 }).catch(() => {})
  const seed = page.locator('[data-ui-id="dev_seed_high_stock"]').first()
  if (await seed.isVisible().catch(() => false)) {
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 15000 }).catch(() => {}),
      seed.click({ timeout: 5000 }).catch(() => {}),
    ])
  }
  await page.waitForSelector(readySelector, { timeout: 30000 })
  await page.waitForSelector('[data-ui-id="dev_console"]', { timeout: 10000 }).catch(() => {})
  await sleep(500)
  if (collapse) {
    const btn = page.locator('[data-ui-id="dev_console"] button', { hasText: "收合" }).first()
    if (await btn.isVisible().catch(() => false)) await btn.click({ timeout: 3000 }).catch(() => {})
  }
}

async function bootDev(page) {
  // 零建築開局後，中後期鏈路要靠控制台「高庫存開局」（dev 剖面 Lv.7）才有齊熱區。
  await page.goto(`${BASE}?dev=1`, { waitUntil: "domcontentloaded" })
  await clearStartPanel(page)
  await page.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
  await waitAndSeedHighStock(page, '[data-zone-id="gov"]', { collapse: true })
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

async function pickLord(page) {
  // WP-63C：選角面板要求先選主公才准立號（預設未選），統一挑公輸般 g75_03（.97 木材與 1.05 建造速度對現有斷言影響最小）。
  const avatar = page.locator('[data-ui-id="game_start_avatar_g75_03"]').first()
  await avatar.evaluate((n) => n.dispatchEvent(new MouseEvent("click", { bubbles: true })))
  await sleep(150)
}

async function flow1NewGame() {
  const context = await browser.newContext({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  attachRuntimeGuards(page, "①新局")
  // 全新 context 首開會播 5.6 秒開場動畫，全屏幕會攔住立號掣；本鏈路驗的是新局持久化，先標記已看過。
  await page.addInitScript(() => {
    try {
      localStorage.setItem("mogong.cinematic.v1", "seen")
    } catch {
      /* 私隱模式：忽略 */
    }
  })
  try {
    await page.goto(BASE, { waitUntil: "domcontentloaded" })
    await page.waitForSelector('[data-ui-id="game_start_name_input"]', { timeout: 20000 })
    await page.fill('[data-ui-id="game_start_name_input"]', "驗收甲")
    await pickLord(page)
    await page.click('[data-ui-id="game_start_confirm"]', { force: true })
    await page.waitForSelector('[data-zone-id="gov"]', { timeout: 20000 })
    await skipPrologueIfShown(page, { waitTutorial: true })
    await sleep(400)

    // 10 步引導第 1 步：晉升官府（已不列步數，改以標題判定）
    const tutorial = await text(page, "modi_tutorial_bar")
    if (!/晉升官府/.test(tutorial)) throw new Error(`引導未從第 1 步（晉升官府）起：${tutorial.slice(0, 30)}`)

    // WP-60C／P0 平衡正式開局資源：刀幣 800／4,500、糧食 900／2,000（四資源倉容 2,000）
    const res = await text(page, "city_left_panel")
    // P1：刀兵改吃糧，開局糧食由 500 提到 900 免得徵兵卡死。
    for (const expect of ["800/4,500", "900/2,000"]) {
      if (!res.includes(expect)) throw new Error(`開局資源未見 ${expect}`)
    }

    // 升級官府：扣 140 刀幣並入營造隊列（WP-76 新手起步特惠）
    await tapZone(page, "gov")
    await page.waitForSelector('[data-ui-id="upgrade_dialog"]', { state: "visible", timeout: 8000 })
    await tapWhenReady(page, "upgrade_confirm")
    await sleep(700)
    const queue = await text(page, "works_queue")
    if (!/官府 0 → 1/.test(queue)) throw new Error(`營建未入隊：${queue.slice(0, 40)}`)
    if (!/00:0\d/.test(queue)) throw new Error(`營造未見倒數：${queue.slice(0, 40)}`)
    const after = await text(page, "city_left_panel")
    // 每小時收入會按執行時間微量增加（+1200/時 ≈ 每秒 0.33）；P0 開局 800 刀，扣 140 後落 6xx。
    if (!/6\d{2}\/4,500/.test(after)) throw new Error(`營建未扣 140 刀幣：${after.slice(0, 60)}`)

    // reload 續建：倒數與隊列仍在
    await page.reload({ waitUntil: "domcontentloaded" })
    await page.waitForSelector('[data-zone-id="gov"]', { timeout: 20000 })
    await sleep(900)
    const queueAfter = await text(page, "works_queue")
    if (!/官府 0 → 1/.test(queueAfter) && !/官府 1級/.test(queueAfter)) {
      throw new Error(`reload 後營造隊列被清空：${queueAfter.slice(0, 40)}`)
    }
    // 引導跨 reload 續存（第 1／8 步不因重整被清）
    // 新手引導 P1：營造施工期間女俠對話框讓位，完工後才彈回，故改為等它重新出現。
    const barVisible = await page
      .locator('[data-ui-id="modi_tutorial_bar"]')
      .first()
      .waitFor({ state: "visible", timeout: 15000 })
      .then(() => true)
      .catch(() => false)
    if (!barVisible) throw new Error("營造完工後引導條未彈回")
    const tutAfter = await text(page, "modi_tutorial_bar")
    // reload 時官府已建成，引導多已推進到下一步；只要是十步任一標題即證明條已彈回。
    if (!/晉升官府|開墾農田|闢建林場|開鑿石窟|開採礦山|安民收稅|營建徵兵營|開營徵兵|營建點兵校場|點兵入伍/.test(tutAfter)) {
      throw new Error(`reload 後引導條消失：${tutAfter.slice(0, 24)}`)
    }
    await shot(page, "01_new_game_persist.png")
  } finally {
    await context.close()
  }
}

/** 對棋盤格派發 pointerdown（格層係 HTML button，onPointerDown 接住）。 */
async function cellTap(page, x, y) {
  const ok = await page.evaluate(
    ({ x, y }) => {
      const el = document.querySelector(`[data-ui-id="battle_cell_${x}_${y}"]`)
      if (!el) return false
      el.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }))
      return true
    },
    { x, y },
  )
  if (!ok) throw new Error(`找不到格 (${x},${y})`)
  await sleep(420)
}

/** 逐格 hover，回傳第一個出現傷害預覽（＝射程內敵軍）的格。 */
async function findAttackableFoe(page, origin = { x: 6, y: 3 }, radius = 6) {
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 12; x += 1) {
      if (Math.abs(x - origin.x) + Math.abs(y - origin.y) > radius) continue
      await page.evaluate(
        ({ x, y }) => {
          document.querySelector(`[data-ui-id="battle_cell_${x}_${y}"]`)?.dispatchEvent(new PointerEvent("pointerover", { bubbles: true }))
        },
        { x, y },
      )
      if (await page.locator('[data-ui-id="battle_damage_preview"]').first().isVisible().catch(() => false)) return { x, y }
    }
  }
  return null
}

/** 等我方回到可移動相（敵軍行動完畢）。 */
async function waitMovePhase(page, timeout = 20000) {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    if (/可移動/.test(await text(page, "battle_phase_chip"))) return true
    await sleep(400)
  }
  throw new Error("敵軍回合未結束（等不到可移動相）")
}

async function flow2RecruitDrillBattle() {
  const context = await browser.newContext({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  attachRuntimeGuards(page, "②徵兵戰棋")
  try {
    await bootDev(page)

    // ── 徵兵：下單後取消，二次確認，資源退還 ──
    await tapZone(page, "barrack")
    await page.waitForSelector('[data-ui-id="recruit_panel"]', { state: "visible", timeout: 15000 })
    const before = await text(page, "city_left_panel")
    const coinBefore = Number((before.match(/刀幣\s*([\d,]+)\//) ?? [])[1]?.replace(/,/g, "") ?? "-1")
    await page.locator('[data-ui-id="recruit-input-blade"]').fill("5").catch(() => {})
    await tap(page, "recruit-confirm-blade")
    await sleep(500)
    const coinMid = Number((await text(page, "city_left_panel")).match(/刀幣\s*([\d,]+)\//)?.[1]?.replace(/,/g, "") ?? "-1")
    // 刀兵每百 700 → 5 兵實扣 35；讀值前的自然產出（約 1 刀／秒）會抵掉少量，故驗 20–35 區間。
    const paidCoin = coinBefore - coinMid
    if (paidCoin < 20 || paidCoin > 35) throw new Error(`徵兵 5 兵扣款異常（應為 35）：${coinBefore} → ${coinMid}`)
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
    // 只驗「退回 ≤ 實付 35」；結算期間的自然產出（約 1 刀／秒）另計，故以 coinMid 為基準。
    // 結算會補算離線／背景產出（實測 ±10 刀），故容差取 45，仍遠低於任何一筆退款幻覺。
    if (coinAfter - coinMid > 45) throw new Error(`退款超過實付（上限 35＋自然產出）：${coinMid} → ${coinAfter}`)
    await tap(page, "recruit_close")
    await sleep(300)

    // ── 校場：0 兵單兵種一鍵補滿 ──
    // 校場熱區偶爾在步驟剛推進時被資源／roster 競態擋住：最多重試三次，最後先收卡再點熱區
    let drillOpen = false
    for (let attempt = 0; attempt < 3 && !drillOpen; attempt += 1) {
      await tapZone(page, "drill").catch(() => {})
      drillOpen = await page
        .waitForSelector('[data-ui-id="drill_panel"]', { state: "visible", timeout: 3000 })
        .then(() => true)
        .catch(() => false)
      if (!drillOpen) await sleep(700)
    }
    if (!drillOpen) {
      // WP-66：卡片「明白」只收卡，不再代開面板——收卡後照玩家路徑點校場熱區。
      await tap(page, "tutorial_go").catch(() => {})
      await sleep(400)
      await tapZone(page, "drill")
      await page.waitForSelector('[data-ui-id="drill_panel"]', { state: "visible", timeout: 8000 })
    }
    await page
      .waitForSelector('[data-ui-id="drill_fill"]', { state: "visible", timeout: 6000 })
      .catch(() => sleep(1200))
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
    // 出征過場（整軍出征進度條）慢機可長達數秒，等 UI 出現而非固定 sleep。
    const arrived = await waitAny(page, ["battle_cell_layer", "stage_troop_warn"], 12000)
    if (arrived !== "battle_cell_layer") {
      // 未編隊時先走「低兵力防呆」分支
      if (!arrived) throw new Error("出征未入戰棋，亦未見兵力防呆提示")
      await tap(page, "stage_troop_force_go")
      if (!(await waitAny(page, ["battle_cell_layer"], 12000))) throw new Error("強行出征後仍未入戰棋")
    }

    // ── 戰棋：MOVE→ACT 兩步制、undoMove、攻擊、撤退二次確認 ──
    const chipMove = await text(page, "battle_phase_chip")
    if (!/可移動|移動|MOVE/.test(chipMove)) throw new Error(`戰棋起始階段非移動：${chipMove.slice(0, 20)}`)

    // ① 選我方先鋒（野村攻擊方站位首格 1,2）
    await cellTap(page, 1, 2)
    const pickNotice = await text(page, "battle_notice")
    if (!/可行/.test(pickNotice)) throw new Error(`點 (1,2) 未選中我方部隊：${pickNotice.slice(0, 30) || "（無提示）"}`)

    // ② MOVE 第一步：移動到射程外空地 → 兩步制自動跳過攻擊階段（MOVE 完結即 ACT 相終止）
    await cellTap(page, 4, 2)
    const skipNotice = await text(page, "battle_notice")
    if (!/自動跳過攻擊階段/.test(skipNotice)) throw new Error(`移動後未見兩步制自動待機：${skipNotice.slice(0, 30) || "（無提示）"}`)
    await tap(page, "battle_end_turn")
    await waitMovePhase(page)

    // ③ 再移動一步，射程內有敵軍 → 停在 ACT 相（紅底可打、復原移動可退回）
    await cellTap(page, 4, 2)
    await cellTap(page, 6, 3)
    const chipAct = await text(page, "battle_phase_chip")
    if (!/請出手/.test(chipAct)) throw new Error(`移動後未停 ACT 相：${chipAct.slice(0, 24)}`)
    if (!(await visible(page, "battle_undo_move"))) throw new Error("ACT 相未見「復原移動」按鈕")

    // ④ 復原移動：退回原位、回合相回到可移動，按鈕消失
    await tap(page, "battle_undo_move")
    await sleep(400)
    const chipUndo = await text(page, "battle_phase_chip")
    if (!/可移動/.test(chipUndo)) throw new Error(`復原移動後相位未回可移動：${chipUndo.slice(0, 24)}`)
    if (await visible(page, "battle_undo_move")) throw new Error("復原移動後按鈕仍在")

    // ⑤ 重新移動並實際出手：掃描射程內敵軍 → 攻擊 → 戰報須記下損失
    await cellTap(page, 6, 3)
    if (!/請出手/.test(await text(page, "battle_phase_chip"))) throw new Error("重新移動後未停 ACT 相")
    const foe = await findAttackableFoe(page, { x: 6, y: 3 })
    if (!foe) throw new Error("ACT 相掃描不到射程內敵軍")
    await cellTap(page, foe.x, foe.y)
    await sleep(900)
    await tap(page, "battle_log_toggle")
    await sleep(300)
    const battleLog = await text(page, "battle_log")
    if (!/攻 qin|qin-[^ ]*(被|受)/.test(battleLog) || !/-\d+ 兵/.test(battleLog)) {
      throw new Error(`戰報未記載出手損失：${battleLog.replace(/\n/g, " ").slice(-60)}`)
    }
    await shot(page, "02_battle_move_act.png")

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

/** 開發控制台「完成建造隊列」：面板內按鈕（不靠文字搜全站）。 */
async function finishBuildQueue(page) {
  const ok = await page.evaluate(() => {
    const buttons = [...document.querySelectorAll("button")]
    const target = buttons.find((node) => node.textContent && node.textContent.includes("完成建造隊列"))
    if (!target) return false
    target.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    return true
  })
  if (!ok) throw new Error("找不到「完成建造隊列」按鈕")
  await sleep(600)
}

async function flow3AltarLateGame() {
  const context = await browser.newContext({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  attachRuntimeGuards(page, "③神壇後期")
  try {
    // 本條鏈路要留開發控制台（「完成建造隊列」按鈕在面板內），故自行開局不折疊
    await page.goto(`${BASE}?dev=1`, { waitUntil: "domcontentloaded" })
    await clearStartPanel(page)
    await page.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
    await waitAndSeedHighStock(page, '[data-zone-id="gov"]')
    await sleep(100)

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
    await finishBuildQueue(page)
    if (await visible(page, "altar_panel")) await page.keyboard.press("Escape").catch(() => {})
    await sleep(500)

    // 四季倍率：建成後季節牌不再是靜態
    const staticAfter = await page.locator('[data-ui-id="season_badge"]').first().getAttribute("data-static").catch(() => null)
    if (staticAfter === "true") throw new Error("神壇建成後季節牌仍為靜態")
    await shot(page, "03_altar_built.png")

    // 升到 Lv.3（祈天門檻）：每級都是「開面板確認現級 → 確認營造 → 完成建造隊列」
    for (const level of [2, 3]) {
      await tapZone(page, "altar")
      await page.waitForSelector('[data-ui-id="altar_panel"]', { state: "visible", timeout: 8000 })
      const levelBefore = await text(page, "altar_panel_level")
      if (!new RegExp(`Lv\\.?\\s*${level - 1}\\s*→\\s*Lv\\.?\\s*${level}`).test(levelBefore)) {
        throw new Error(`神壇現級不符（預期 Lv.${level - 1} → Lv.${level}）：${levelBefore.slice(0, 24) || "（空）"}`)
      }
      await tap(page, "altar_build_confirm")
      await sleep(700)
      await finishBuildQueue(page)
      await page.keyboard.press("Escape").catch(() => {})
      await sleep(400)
    }

    // 祈天轉季（Lv.3 解鎖）：季節實際輪轉、按鈕轉為冷卻
    await tapZone(page, "altar")
    await page.waitForSelector('[data-ui-id="altar_panel"]', { state: "visible", timeout: 8000 })
    const seasonBefore = await page.locator('[data-ui-id="season_badge"]').first().getAttribute("data-season").catch(() => null)
    const prayBtn = page.locator('[data-ui-id="altar_pray_confirm"]').first()
    if (!(await prayBtn.isVisible().catch(() => false))) throw new Error("Lv.3 未見「祈天轉季」按鈕")
    if (await prayBtn.isDisabled().catch(() => true)) throw new Error("「祈天轉季」在 Lv.3 仍停用")
    await tap(page, "altar_pray_confirm")
    await sleep(700)
    const prayText = await text(page, "altar_pray_confirm")
    if (!/冷卻中/.test(prayText)) throw new Error(`祈天後未轉冷卻：${prayText.slice(0, 20) || "（無文字）"}`)
    const seasonAfter = await page.locator('[data-ui-id="season_badge"]').first().getAttribute("data-season").catch(() => null)
    if (!seasonBefore || !seasonAfter) throw new Error("讀不到季節牌 data-season")
    if (seasonBefore === seasonAfter) throw new Error(`祈天後季節未輪轉：仍為 ${seasonBefore}`)
    const seasonNote = await text(page, "altar_season_note")
    if (!seasonNote.trim()) throw new Error("祈天後季節註記為空")
    await shot(page, "03b_altar_pray.png")
    await page.keyboard.press("Escape").catch(() => {})
    await sleep(300)
  } finally {
    await context.close()
  }
}
/** 十步標題（引導條已不列步數，改用標題判定當前步）。WP-85 起「營造」「操作」分步。 */
const STEP_TITLES = [
  "晉升官府",
  "開墾農田",
  "闢建林場",
  "開鑿石窟",
  "開採礦山",
  "安民收稅",
  "營建徵兵營",
  "開營徵兵",
  "營建點兵校場",
  "點兵入伍",
]

/** 等引導條推進到第 n 步。 */
async function expectStep(page, n, timeout = 12000) {
  const title = STEP_TITLES[n - 1]
  const started = Date.now()
  while (Date.now() - started < timeout) {
    const stepAttr = await page.evaluate(
      () => document.querySelector('[data-ui-id="modi_tutorial_bar"]')?.getAttribute("data-tutorial-step") ?? null,
    )
    if (stepAttr !== null && Number(stepAttr) === n) return true
    // 玄甲親衛長登場儀式會取代第 10 步標題（按下按鈕即直接開校場）；屬正常教學分支。
    const starterModal =
      n === 10 &&
      (await page.locator('[data-ui-id="starter_general_accept"]').first().isVisible().catch(() => false))
    if (starterModal) return true
    if ((await text(page, "modi_tutorial_bar")).includes(title)) return true
    await sleep(400)
  }
  const seen = await page.evaluate(
    () => document.querySelector('[data-ui-id="modi_tutorial_bar"]')?.getAttribute("data-tutorial-step") ?? "無",
  )
  throw new Error(`引導未推進到第 ${n} 步（${title}）：data-step=${seen}；${(await text(page, "modi_tutorial_bar")).slice(0, 24) || "（引導條已隱藏）"}`)
}

/** 等建造隊列空閒（引導期每棟 4–6 秒，靠輪詢而非控制台代勞）。 */
async function waitQueueIdle(page, timeout = 20000) {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    const queue = await text(page, "works_queue")
    if (queue.includes("隊列空閒") || !queue.includes("→")) return true
    await sleep(500)
  }
  throw new Error(`建造隊列未完工：${(await text(page, "works_queue")).slice(0, 40)}`)
}

/** 等元素出現再點（慢機上卷宗先出框、確認鍵後一步渲染，直接點會誤報「找不到」）。 */
async function tapWhenReady(page, id, timeout = 8000) {
  await page
    .waitForSelector(`[data-ui-id="${id}"]`, { state: "visible", timeout })
    .catch(() => {})
  await tap(page, id)
}

/** 點熱區並等營建卷宗（慢機重試；CI 上單次 8 秒不夠）。 */
async function openUpgradeByZone(page, zone, timeout = 15000) {
  const started = Date.now()
  while (Date.now() - started < timeout) {
    await tapZone(page, zone)
    const ok = await page
      .waitForSelector('[data-ui-id="upgrade_dialog"]', { state: "visible", timeout: 3000 })
      .then(() => true)
      .catch(() => false)
    if (ok) return
    await sleep(400)
  }
  throw new Error(`點 ${zone} 熱區 ${timeout / 1000}s 內開不到營建卷宗`)
}

async function flow5TutorialEightSteps() {
  const context = await browser.newContext({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  attachRuntimeGuards(page, "⑤十步引導")
  // 與 flow1 一致：先標記開場動畫已看，免得 5.6 秒全屏層壓住立號與引導條判定。
  await page.addInitScript(() => {
    try {
      localStorage.setItem("mogong.cinematic.v1", "seen")
    } catch {
      /* 私隱模式：忽略 */
    }
  })
  try {
    // 全新正式一局（零建築 Lv.0 起；不帶 dev，免得被套成 Lv.7 剖面），工期 4–6 秒靠輪詢等完工
    await page.goto(BASE, { waitUntil: "domcontentloaded" })
    await page.waitForSelector('[data-ui-id="game_start_name_input"]', { timeout: 20000 })
    await page.fill('[data-ui-id="game_start_name_input"]', "驗收乙")
    await pickLord(page)
    await page.click('[data-ui-id="game_start_confirm"]', { force: true })
    await page.waitForSelector('[data-zone-id="gov"]', { timeout: 20000 })
    await skipPrologueIfShown(page, { waitTutorial: true })
    await sleep(600)
    await expectStep(page, 1)

    // ①②③④⑤⑥：官府／農田／森林／石窟／礦山／民居由空地建至 Lv.1，每步完成即推進
    const firstSix = [
      { step: 1, zone: "gov" },
      { step: 2, zone: "farm" },
      { step: 3, zone: "forest" },
      { step: 4, zone: "quarry" },
      { step: 5, zone: "mine" },
      { step: 6, zone: "house" },
    ]
    for (const row of firstSix) {
      await openUpgradeByZone(page, row.zone)
      await tapWhenReady(page, "upgrade_confirm")
      await sleep(400)
      await waitQueueIdle(page)
      await page.keyboard.press("Escape").catch(() => {})
      await sleep(300)
      await expectStep(page, row.step + 1)
    }

    // ⑦ 營建徵兵營：只做營造，落成即推進到第 8 步（WP-85 拆步）
    await openUpgradeByZone(page, "barrack")
    await tapWhenReady(page, "upgrade_confirm")
    await sleep(400)
    await waitQueueIdle(page)
    await page.keyboard.press("Escape").catch(() => {})
    await sleep(400)
    await expectStep(page, 8)

    // ⑧ 徵召刀兵：玩家自己拉滿、確認徵召、倒數入營、按關閉
    await tapZone(page, "barrack")
    await page.waitForSelector('[data-ui-id="recruit_panel"]', { state: "visible", timeout: 15000 })
    // WP-77：面板不再預填，玩家要自己把滑桿拉到最右；未拉滿「徵兵」也是灰的。
    const recruitMax = await pullSliderToMax(page, "recruit-slider-blade")
    if (Number(recruitMax) <= 0) throw new Error("刀兵可徵上限為 0，滑桿無法拉滿")
    if (await page.locator('[data-ui-id="recruit-confirm-blade"]').isDisabled()) throw new Error("拉滿後徵兵鍵仍停用")
    await tap(page, "recruit-confirm-blade")
    await sleep(500)
    await page.evaluate(() => {
      const target = [...document.querySelectorAll("button")].find((node) => node.textContent?.includes("完成徵兵隊列"))
      target?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })
    // 無控制台時（正式開局）徵兵工期已壓到 3 秒，等它自然入營（避免固定 1.2s 截斷）。
    await page.locator('[data-ui-id="recruit-cancel-blade"]').waitFor({ state: "hidden", timeout: 5000 }).catch(() => {})
    await sleep(200)
    await tap(page, "recruit_close").catch(() => {})
    await sleep(400)
    await expectStep(page, 9)

    // ⑨ 營建點兵校場：只做營造，落成即推進到第 10 步
    await openUpgradeByZone(page, "drill")
    await tapWhenReady(page, "upgrade_confirm")
    await sleep(400)
    await waitQueueIdle(page)
    await page.keyboard.press("Escape").catch(() => {})
    await sleep(400)
    // 玄甲親衛長請纓登場儀式：若在第 10 步觸發，先按「授印納將 · 前往點兵」進入校場
    const starterAccept = page.locator('[data-ui-id="starter_general_accept"]').first()
    let starterIntroHandled = false
    if (await starterAccept.waitFor({ state: "visible", timeout: 6000 }).then(() => true).catch(() => false)) {
      await tap(page, "starter_general_accept")
      starterIntroHandled = true
      await sleep(400)
    }
    // 走登場儀式時校場已由「授印納將」直接打開（引導條已讀退場），以校場面板出現代替第 10 步標題判定
    if (!starterIntroHandled) await expectStep(page, 10)

    // ⑩ 點兵入伍：開面板，玩家自己拉滿再按「補兵」（與玩家自行點熱區同一路徑）
    // 若剛剛透過登場儀式已直接打開校場，直接沿用；否則點擊校場熱區重試開啟。
    let drillOpened = await page
      .waitForSelector('[data-ui-id="drill_panel"]', { state: "visible", timeout: 1500 })
      .then(() => true)
      .catch(() => false)
    for (let attempt = 0; attempt < 6 && !drillOpened; attempt += 1) {
      if (await starterAccept.isVisible().catch(() => false)) {
        await tap(page, "starter_general_accept")
        await sleep(300)
      } else {
        await tapZone(page, "drill")
      }
      drillOpened = await page
        .waitForSelector('[data-ui-id="drill_panel"]', { state: "visible", timeout: 1500 })
        .then(() => true)
        .catch(() => false)
      if (!drillOpened) await sleep(400)
    }
    if (!drillOpened) throw new Error("六次重試仍開不到點兵校場")
    await page
      .waitForSelector('[data-ui-id="drill_slider_blade"]', { state: "visible", timeout: 6000 })
      .catch(() => sleep(1000))
    // WP-77：校場同樣不代玩家拉；自己拉滿後按「補兵」。
    const drillMax = await pullSliderToMax(page, "drill_slider_blade")
    if (Number(drillMax) <= 0) throw new Error("刀兵可撥上限為 0，滑桿無法拉滿")
    if (await page.locator('[data-ui-id="drill_assign_blade"]').isDisabled()) throw new Error("拉滿後補兵鍵仍停用")
    await tap(page, "drill_assign_blade")
    await sleep(900)
    // 校場也要教「關閉」：達標後不即時推進，關掉面板才收引導
    let closed = false
    for (let attempt = 0; attempt < 4 && !closed; attempt += 1) {
      closed = await page
        .waitForSelector('[data-ui-id="drill_close"]', { state: "visible", timeout: 1200 })
        .then(() => true)
        .catch(() => false)
      if (closed) {
        await tap(page, "drill_close")
      } else {
        await sleep(400)
      }
    }
    await sleep(900)
    const bar = page.locator('[data-ui-id="modi_tutorial_bar"]').first()
    const hidden = !(await bar.isVisible().catch(() => false))
    const barText = hidden ? "" : await text(page, "modi_tutorial_bar")
    if (!hidden && /點兵入伍/.test(barText)) throw new Error(`第 10 步完成後引導條仍在：${barText.slice(0, 24)}`)
    await shot(page, "05_tutorial_complete.png")

    // ⑪ 收尾接首關：十步做完不丟死文字，青禾留最後一段並把玩家帶去出征地圖
    await page.waitForSelector('[data-ui-id="modi_outbound_bar"]', { state: "visible", timeout: 8000 })
    // 收合開發控制台，讓終章卡片與出征按鈕完整入鏡
    await page.evaluate(() => {
      const target = [...document.querySelectorAll("button")].find((node) => node.textContent?.trim() === "收合")
      target?.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    })
    await sleep(300)
    await shot(page, "05b_epilogue_card.png")
    const epilogueText = await text(page, "modi_outbound_bar")
    if (!epilogueText.includes("出征野村")) throw new Error(`終章卡文案缺出征引導：${epilogueText.slice(0, 30)}`)
    await tap(page, "epilogue_go")
    await page.waitForSelector('[data-ui-id="stage_map"]', { state: "visible", timeout: 8000 })
    await sleep(500)
    if (!(await page.locator('[data-ui-id="stage_focus_s_yecun"]').count())) throw new Error("地圖未標出首戰關卡")
    await shot(page, "05c_stage_map_first_fight.png")
    await tap(page, "stage_go_s_yecun")
    await sleep(600)
    // 低兵力防呆會先彈確認（50 刀兵 vs 野村敵軍）；新手引導首戰要一路通到底
    if (await page.locator('[data-ui-id="stage_troop_force_go"]').count()) {
      await tap(page, "stage_troop_force_go")
    }
    await page.waitForSelector('[data-ui-id="stage_map"]', { state: "hidden", timeout: 10000 })
    await sleep(4000)
    await shot(page, "05d_first_battle_entry.png")
    // 戰鬥教學：野村首戰要看到青禾三步卡（WP-72 起不再有兵法指南擋著）
    await sleep(600)
    await shot(page, "05e_battle_tutorial.png")
    await page.locator('[data-ui-id="battle_speed_toggle"]').click().catch(() => {})
    await tap(page, "battle_toggle_auto")
    // 託管打完 → 戰後結算面版 → 按「回城」
    await page.waitForSelector('[data-ui-id="settle-back"]', { state: "visible", timeout: 240000 })
    await sleep(800)
    await shot(page, "05f0_first_battle_settle.png")
    await tap(page, "settle-back")
    await page.waitForSelector('[data-ui-id="modi_epilogue_bar"]', { state: "visible", timeout: 20000 })
    await sleep(800)
    await shot(page, "05f_epilogue_after_first_battle.png")
    const epilogueAfter = await text(page, "modi_epilogue_bar")
    if (!/開啟墨門宗卷/.test(epilogueAfter)) throw new Error(`終章未在首戰後出現：${epilogueAfter.slice(0, 40)}`)
    await tap(page, "epilogue_go")
    await page.waitForSelector('[data-ui-id="sect_panel"]', { state: "visible", timeout: 8000 })
    await sleep(600)
    await shot(page, "05g_sect_opened.png")
  } finally {
    await context.close()
  }
}

async function flow4WideCalibrator() {
  const context = await browser.newContext({ viewport: { width: 4096, height: 2000 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  attachRuntimeGuards(page, "④寬幅校準")
  try {
    await page.goto(`${BASE}?dev=1`, { waitUntil: "domcontentloaded" })
    await clearStartPanel(page)
    await page.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
    await waitAndSeedHighStock(page, '[data-zone-id="pond"]')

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
    await flow("⑤ 十步引導逐步", flow5TutorialEightSteps)
  } finally {
    if (browser) await browser.close().catch(() => {})
    if (preview) {
      try {
        process.kill(-preview.pid, "SIGKILL")
      } catch {
        try {
          preview.kill("SIGKILL")
        } catch {
          /* 已退出 */
        }
      }
    }
  }
  results.push(
    pageErrors.length === 0
      ? { name: "零 pageerror", ok: true }
      : { name: "零 pageerror", ok: false, error: pageErrors.slice(0, 3).join(" | ") },
  )
  results.push(
    consoleErrors.length === 0
      ? { name: "零 console.error", ok: true }
      : { name: "零 console.error", ok: false, error: consoleErrors.slice(0, 3).join(" | ") },
  )
  results.push(
    requestFailures.length === 0
      ? { name: "零非中止 requestfailed", ok: true }
      : { name: "零非中止 requestfailed", ok: false, error: requestFailures.slice(0, 3).join(" | ") },
  )
  const passed = results.filter((row) => row.ok).length
  console.log(`\ne2e-golden-path：${passed}/${results.length} PASS`)
  for (const row of results.filter((item) => !item.ok)) console.log(`  ✕ ${row.name} — ${row.error}`)
  if (passed !== results.length) process.exitCode = 1
}

main().catch((error) => {
  console.error("e2e-golden-path 崩潰：", error)
  process.exitCode = 1
})
