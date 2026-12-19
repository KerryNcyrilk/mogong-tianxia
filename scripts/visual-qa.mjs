#!/usr/bin/env node
/**
 * WP-45：GitHub Actions 實機視覺驗收（Playwright Chromium 無頭）。
 *
 * 目的：雲主機無瀏覽器，多輪視覺／版面改動只能靠源碼斷言；本腳本在 CI 的 Ubuntu runner
 * 起 `vite preview`，用真瀏覽器開 `?dev=1`，全程監聽 `pageerror` 與 `console.error`，
 * 順序截 7 張圖上傳 artifact，並把檢查表寫入 Job Summary。
 *
 * 任何未捕獲 JS 錯誤、白屏（城市根節點唔出現）、或任一截圖步驟失敗 → exit 1 報紅。
 */

import { spawn } from "node:child_process"
import { mkdirSync, writeFileSync, appendFileSync, readdirSync } from "node:fs"
import { chromium } from "playwright"

const BASE = process.env.QA_BASE ?? "http://127.0.0.1:4173/"
const OUT = process.env.QA_OUT ?? "visual-qa-out"
const VIEWPORT = { width: 1440, height: 810 }

const results = []
const pageErrors = []
const consoleErrors = []

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function waitServer(url, tries = 60) {
  for (let index = 0; index < tries; index += 1) {
    try {
      const response = await fetch(url)
      if (response.ok || response.status === 404) return true
    } catch {
      /* 未起好，繼續等 */
    }
    await sleep(500)
  }
  throw new Error(`preview server 未能在時限內啟動：${url}`)
}

function record(name, ok, note = "") {
  results.push({ name, ok, note })
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${note ? ` — ${note}` : ""}`)
}

async function shot(page, file, name) {
  await page.screenshot({ path: `${OUT}/${file}`, animations: "disabled" })
  record(name, true, file)
}

async function checkBrokenImages(page, label) {
  const broken = await page.evaluate(() =>
    Array.from(document.querySelectorAll("img"))
      .filter((img) => {
        const src = img.getAttribute("src")
        return Boolean(src && src.trim()) && img.complete && img.naturalWidth === 0
      })
      .map((img) => img.getAttribute("src") || "(empty)")
      .slice(0, 5),
  )
  if (broken.length > 0) {
    record(label, false, `破圖 ${broken.length} 張：${broken.slice(0, 3).join(" | ")}`)
    return false
  }
  record(label, true, "img.naturalWidth > 0")
  return true
}

/** 透過 canvas.screenshot() 採樣實際合成像素，避免 PixiJS preserveDrawingBuffer:false 誤讀空白。 */
async function checkBattleCanvasLiveness(page, selector = '[data-ui-id="expedition-board"] canvas') {
  const canvas = page.locator(selector).first()
  await canvas.waitFor({ state: "visible", timeout: 5000 })
  const box = await canvas.boundingBox()
  if (!box || box.width < 100 || box.height < 100) {
    return { ok: false, note: `canvas 尺寸異常：${Math.round(box?.width ?? 0)}×${Math.round(box?.height ?? 0)}` }
  }
  const buf = await canvas.screenshot({ animations: "disabled" })
  const b64 = buf.toString("base64")
  const stats = await page.evaluate(async (pngB64) => {
    const img = new Image()
    img.src = `data:image/png;base64,${pngB64}`
    await img.decode()
    const c = document.createElement("canvas")
    const sw = Math.min(128, img.naturalWidth || 1)
    const sh = Math.min(96, img.naturalHeight || 1)
    c.width = sw
    c.height = sh
    const ctx = c.getContext("2d")
    ctx.drawImage(img, 0, 0, sw, sh)
    const data = ctx.getImageData(0, 0, sw, sh).data
    let opaque = 0
    let rMin = 255, rMax = 0, gMin = 255, gMax = 0, bMin = 255, bMax = 0
    const buckets = new Set()
    for (let i = 0; i < data.length; i += 4) {
      const r = data[i], g = data[i + 1], b = data[i + 2], a = data[i + 3]
      if (a > 10) opaque += 1
      if (r < rMin) rMin = r
      if (r > rMax) rMax = r
      if (g < gMin) gMin = g
      if (g > gMax) gMax = g
      if (b < bMin) bMin = b
      if (b > bMax) bMax = b
      if (i % 16 === 0) buckets.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4))
    }
    const total = sw * sh
    const spread = Math.max(rMax - rMin, gMax - gMin, bMax - bMin)
    return {
      ok: opaque >= total * 0.25 && spread >= 12 && buckets.size >= 4,
      opaquePct: Math.round((opaque / total) * 100),
      spread,
      buckets: buckets.size,
    }
  }, b64)
  return {
    ok: stats.ok,
    note: `${Math.round(box.width)}×${Math.round(box.height)} · 不透明 ${stats.opaquePct}% · 色差 ${stats.spread} · 色桶 ${stats.buckets}`,
  }
}

async function openVia(page, panelSelector, attempts) {
  for (const attempt of attempts) {
    try {
      await attempt()
    } catch {
      /* 下一個入口 */
    }
    const panel = page.locator(panelSelector).first()
    if (await panel.isVisible().catch(() => false)) return true
    await sleep(250)
    if (await panel.isVisible().catch(() => false)) return true
  }
  return false
}

/**
 * 關面板：先 Esc（CityModal 統一掛 Esc），仍開才 force click 關閉鈕。
 * 直接點關閉鈕實測會被暖光層／backdrop 擋住（CI 兩次 timeout），Esc 最穩。
 */
/** 清乾淨所有彈窗（開場任務卷宗等）：Esc 逐層收，直到再無 backdrop。 */
async function clearModals(page) {
  for (let index = 0; index < 4; index += 1) {
    const backdrops = page.locator('[data-ui-id$="_backdrop"]')
    let open = 0
    for (let i = 0; i < (await backdrops.count()); i += 1) {
      if (await backdrops.nth(i).isVisible().catch(() => false)) open += 1
    }
    if (open === 0) return true
    await page.keyboard.press("Escape").catch(() => {})
    await sleep(220)
  }
  return false
}

async function closePanel(page, panelSelector, closeSelector) {
  const panel = page.locator(panelSelector).first()
  await page.keyboard.press("Escape").catch(() => {})
  await panel.waitFor({ state: "hidden", timeout: 1500 }).catch(() => {})
  if (await panel.isVisible().catch(() => false)) {
    await page.locator(closeSelector).first().click({ force: true, timeout: 2000 }).catch(() => {})
    await panel.waitFor({ state: "hidden", timeout: 2000 }).catch(() => {})
  }
  return !(await panel.isVisible().catch(() => false))
}

async function openMock(page, command) {
  const input = page.locator('input[placeholder="輸入訊息…"]').first()
  await input.waitFor({ state: "visible", timeout: 10000 })
  await input.fill(command)
  await input.press("Enter")
}

/**
 * 正式局立號：全新 context 先標記開場動畫已看過（否則 5.6 秒全屏幕壓住立號欄），
 * 再填名、選公輸般、立號，並等引導卷宗說明卡收乾淨。
 * 舊腳本在未立號的狀態下改 localStorage 再重載，結果永遠停在選角畫面，世界熱區只剩 gov。
 */
async function enterFormalCity(page, name) {
  await skipCinematic(page)
  await page.goto(BASE, { waitUntil: "domcontentloaded" })
  await page.waitForSelector('[data-ui-id="game_start_name_input"], [data-zone-id="gov"]', { timeout: 20000 })
  if (await page.locator('[data-ui-id="game_start_name_input"]').count()) {
    await page.fill('[data-ui-id="game_start_name_input"]', name)
    await page.locator('[data-ui-id="game_start_avatar_g75_03"]').first()
      .evaluate((n) => n.dispatchEvent(new MouseEvent("click", { bubbles: true })))
    await page.click('[data-ui-id="game_start_confirm"]', { force: true })
  }
  await page.waitForSelector('[data-zone-id="gov"]', { timeout: 20000 })
  await sleep(800)
  for (let i = 0; i < 3; i += 1) {
    const card = page.locator('button', { hasText: "繼續" }).first()
    if (!(await card.isVisible().catch(() => false))) break
    await card.click({ force: true }).catch(() => {})
    await sleep(250)
  }
  await page.keyboard.press("Escape").catch(() => {})
  await sleep(250)
  await clearModals(page)
  await sleep(400)
}

/** 開場動畫／序章會蓋住立號欄；所有全新 context 的驗收頁都先標記已看過。 */
async function skipCinematic(page) {
  await page.addInitScript(() => {
    try {
      localStorage.setItem("mogong.cinematic.v1", "seen")
      localStorage.setItem("mogong.prologue.v1", "seen")
    } catch {
      /* 私隱模式：忽略 */
    }
  })
}

async function main() {
  mkdirSync(OUT, { recursive: true })

  // 直接跑 vite 的 bin（唔經 npx）：npx 會再開一層 child，SIGTERM 唔一定傳落去，
  // 結果 node 主程序等 child 收 pipe 而永遠唔退出（實測 CI 卡 13 分鐘）。
  // detached 令整個 process group 可以一次殺清。
  const preview = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--port", "4173", "--strictPort"], {
    stdio: ["ignore", "pipe", "pipe"],
    detached: true,
    env: { ...process.env, BROWSER: "none" },
  })
  const previewLog = []
  preview.stdout.on("data", (chunk) => previewLog.push(String(chunk)))
  preview.stderr.on("data", (chunk) => previewLog.push(String(chunk)))

  let browser
  try {
    await waitServer(BASE)
    browser = await chromium.launch({ args: ["--no-sandbox"] })
    const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 })
    const page = await context.newPage()
    page.on("pageerror", (error) => pageErrors.push(String(error)))
    page.on("console", (message) => {
      if (message.type() === "error") consoleErrors.push(message.text())
    })

    // ── 0. 開主城（?dev=1），必要時先套高庫存 dev 開局（七兵種齊、建築跳級）──
    await page.goto(`${BASE}?dev=1`, { waitUntil: "domcontentloaded" })
    // WP-63C：開局先出「立號選主公」全屏面板（蓋住世界層），dev 模式先按「略過（測試）」以墨翟入局。
    await page.waitForSelector('[data-ui-id="game_start_panel"], [data-zone-id="gov"]', { timeout: 30000 }).catch(() => {})
    const startSkip = page.locator('[data-ui-id="game_start_skip"]').first()
    if (await startSkip.isVisible().catch(() => false)) {
      await startSkip.click({ timeout: 5000 }).catch(() => {})
      await sleep(600)
    }
    await page.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
    const seed = page.locator('[data-ui-id="dev_seed_high_stock"]')
    if (await seed.count()) {
      await seed.first().click({ timeout: 5000 }).catch(() => {})
      await page.waitForLoadState("domcontentloaded")
      await page.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
    }
    // 收起任務卷宗浮窗（可拖曳面板，非 modal，Esc 關不掉）。
    const sectCollapse = page.locator('[data-ui-id="sect_collapse"]').first()
    if (await sectCollapse.isVisible().catch(() => false)) await sectCollapse.click({ force: true }).catch(() => {})

    // 收起開發控制台（?dev=1 會展開右側面板，遮住世界層與底欄）＋清走開場任務卷宗。
    const collapse = page.locator('[data-ui-id="dev_console"] button', { hasText: "收合" }).first()
    if (await collapse.isVisible().catch(() => false)) await collapse.click({ timeout: 4000 }).catch(() => {})
    await clearModals(page)
    await sleep(600)

    // ── ① 主城全景：天時節氣牌展開確認＋左欄資源列／兵力帶與底欄對位 ──
    try {
      const badge = page.locator('[data-ui-id="season_badge"]').first()
      await badge.waitFor({ state: "visible", timeout: 5000 })
      // WP-56A：未建神壇時季節牌為極簡靜態牌，只顯季節名；點擊／懸停都不展開詳情。
      const staticBadge = await badge.getAttribute("data-static").catch(() => null)
      await badge.click({ timeout: 5000 })
      await page.waitForTimeout(900)
      const detailShown = await page
        .waitForSelector('[data-ui-id="season_badge_detail"]', { state: "visible", timeout: 1200 })
        .then(() => true)
        .catch(() => false)
      const countdownShown = await page.locator('[data-ui-id="season_countdown"]').first().isVisible().catch(() => false)
      if (staticBadge === "true") {
        if (detailShown) throw new Error("極簡季節牌仍展開詳情")
        if (countdownShown) throw new Error("未建神壇仍顯倒數")
      } else if (!detailShown) {
        throw new Error("已建神壇但季節牌未展開詳情")
      }
      await page.mouse.move(720, 405)
      await page.waitForSelector('[data-ui-id="season_badge_detail"]', { state: "hidden", timeout: 3000 }).catch(() => {})
      record("① 天時節氣牌", true)
    } catch (error) {
      record("① 天時節氣牌", false, String(error).slice(0, 160))
    }
    await shot(page, "01_city_main.png", "① 主城全景（左欄／兵力帶／底欄）")
    await checkBrokenImages(page, "① 主城圖片載入（naturalWidth > 0）")

    // ── ② 徵兵營彈窗 ──
    try {
      await clearModals(page)
      const ok = await openVia(page, '[data-ui-id="recruit_panel"]', [
        () => page.locator('[data-zone-id="barrack"]').first().click({ force: true, timeout: 5000 }),
        () => openMock(page, "MOCK_徵兵營"),
      ])
      if (!ok) throw new Error("徵兵營面板未開（barrack 熱區／MOCK 指令皆無效）")
      await sleep(250)
      await shot(page, "02_recruit_panel.png", "② 徵兵營彈窗")
      await closePanel(page, '[data-ui-id="recruit_panel"]', '[data-ui-id="recruit_close"]')
      await sleep(200)
    } catch (error) {
      record("② 徵兵營彈窗", false, String(error).slice(0, 160))
    }

    // ── ⑩ WP-56B：升級彈窗收窄並置中於主城底圖可視區 ──
    // 高庫存測試局所有建築已滿級，故另開一個乾淨存檔的新頁量測實際升級彈窗。
    let wp56bPage
    try {
      const fresh = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 })
      wp56bPage = await fresh.newPage()
      // 全新 context 首開會播 5.6 秒開場動畫，全屏幕會壓住立號欄與引導 CTA；驗收要量的是版面，不是動畫，先標記已看過。
      await wp56bPage.addInitScript(() => {
        try {
          localStorage.setItem("mogong.cinematic.v1", "seen")
      localStorage.setItem("mogong.prologue.v1", "seen")
        } catch {
          /* 私隱模式：忽略 */
        }
      })
      const measure = async (page) => {
        await page.waitForSelector('[data-ui-id="upgrade_modal"]', { state: "visible", timeout: 8000 })
        await sleep(320)
        return page.evaluate(() => {
          const rect = (id) => {
            const el = document.querySelector(`[data-ui-id="${id}"]`)
            return el ? el.getBoundingClientRect().toJSON() : null
          }
          const left = rect("city_left_panel")
          const bar = rect("city_bottom_bar")
          return {
            modal: rect("upgrade_modal"),
            dialog: rect("upgrade_dialog") || rect("parchment_northgate"),
            left: left ? left.width : 0,
            bar: bar ? bar.height : 0,
            viewW: innerWidth,
            viewH: innerHeight,
          }
        })
      }
      const assertBox = (name, box) => {
        if (!box.dialog) throw new Error(`${name} 升級彈窗未渲染內層`)
        if (box.dialog.width > 980) throw new Error(`${name} 彈窗過寬：${Math.round(box.dialog.width)}px`)
        const area = { left: box.left, right: box.viewW, bottom: box.viewH - box.bar }
        if (
          box.modal.x < area.left - 0.5 ||
          box.modal.y < -0.5 ||
          box.modal.right > area.right + 0.5 ||
          box.modal.bottom > area.bottom + 0.5
        ) {
          throw new Error(`${name} 彈窗越出主城可視區（左 ${Math.round(box.modal.x)}／底 ${Math.round(box.modal.bottom)}）`)
        }
        const cx = box.modal.x + box.modal.width / 2
        const cy = box.modal.y + box.modal.height / 2
        const mapCx = (area.left + area.right) / 2
        const mapCy = area.bottom / 2
        if (Math.abs(cx - mapCx) > 3 || Math.abs(cy - mapCy) > 3) {
          throw new Error(`${name} 彈窗未對齊可視區中心（${Math.round(cx)},${Math.round(cy)} ≠ ${Math.round(mapCx)},${Math.round(mapCy)}）`)
        }
        return `${Math.round(box.dialog.width)}px · 中心 ${Math.round(cx)},${Math.round(cy)}`
      }

      await wp56bPage.goto(BASE, { waitUntil: "domcontentloaded" })
      await wp56bPage.waitForSelector('[data-ui-id="game_start_name_input"], [data-zone-id="gov"]', { timeout: 20000 })
      if (await wp56bPage.locator('[data-ui-id="game_start_name_input"]').count()) {
        await wp56bPage.fill('[data-ui-id="game_start_name_input"]', "彈窗驗收")
        await wp56bPage.locator('[data-ui-id="game_start_avatar_g75_03"]').first()
          .evaluate((n) => n.dispatchEvent(new MouseEvent("click", { bubbles: true })))
        await wp56bPage.click('[data-ui-id="game_start_confirm"]', { force: true })
      }
      await wp56bPage.waitForSelector('[data-zone-id="gov"]', { timeout: 20000 })
      await sleep(900)
      // 開場卷宗說明卡（非 backdrop）會壓住引導 CTA，先逐張按「繼續」收掉，再等引導條掛好才點。
      for (let i = 0; i < 3; i += 1) {
        const guide = wp56bPage.locator('button', { hasText: "繼續" }).first()
        if (!(await guide.isVisible().catch(() => false))) break
        await guide.click({ force: true }).catch(() => {})
        await sleep(250)
      }
      await wp56bPage.waitForSelector('[data-ui-id="modi_tutorial_bar"]', { state: "visible", timeout: 12000 }).catch(() => {})
      await wp56bPage.locator('[data-ui-id="tutorial_go"]').first().click({ force: true, timeout: 12000 })
      // WP-66：按「明白」只收卡，開面板改由玩家點建築——這裡照玩家路徑點官府熱區。
      await sleep(400)
      await wp56bPage.locator('[data-zone-id="gov"]').first().dispatchEvent("click", {}, { timeout: 6000 })
      await wp56bPage.waitForSelector('[data-ui-id="upgrade_dialog"]', { state: "visible", timeout: 8000 })
      const govNote = assertBox("官府", await measure(wp56bPage))
      await shot(wp56bPage, "08_upgrade_modal.png", "⑩ 官府升級彈窗收窄並置中")
      await wp56bPage.keyboard.press("Escape").catch(() => {})
      await sleep(300)

      await wp56bPage.evaluate(() => {
        const data = JSON.parse(localStorage.getItem("mogong.general.v1") || "{}")
        if (!data.state?.tutorial) return
        data.state.tutorial = { ...data.state.tutorial, step: 2 }
        localStorage.setItem("mogong.general.v1", JSON.stringify(data))
      })
      await wp56bPage.reload({ waitUntil: "domcontentloaded" })
      await wp56bPage.waitForSelector('[data-zone-id="gov"]', { timeout: 20000 })
      await sleep(900)
      // 重載後卷宗說明卡會再彈一次，先關掉才點得到引導「前往」。
      for (let i = 0; i < 3; i += 1) {
        const card = wp56bPage.locator('button', { hasText: "繼續" }).first()
        if (!(await card.isVisible().catch(() => false))) break
        await card.click({ force: true }).catch(() => {})
        await sleep(250)
      }
      await wp56bPage.keyboard.press("Escape").catch(() => {})
      await sleep(250)
      await wp56bPage.waitForSelector('[data-ui-id="modi_tutorial_bar"]', { state: "visible", timeout: 12000 }).catch(() => {})
      await wp56bPage.locator('[data-ui-id="tutorial_go"]').first().click({ force: true, timeout: 12000 })
      await sleep(400)
      await wp56bPage.locator('[data-zone-id="farm"]').first().dispatchEvent("click", {}, { timeout: 6000 })
      await wp56bPage.waitForSelector('[data-ui-id="upgrade_dialog"]', { state: "visible", timeout: 8000 })
      const farmNote = assertBox("農田", await measure(wp56bPage))
      record("⑩ 升級彈窗寬度與居中對位", true, `官府 ${govNote}；農田 ${farmNote}`)
    } catch (error) {
      record("⑩ 升級彈窗寬度與居中對位", false, String(error).slice(0, 160))
    } finally {
      if (wp56bPage) await wp56bPage.context().close().catch(() => {})
    }

    // ── ③ 墨城寶庫＋玉石珍寶兌換分頁 ──
    try {
      await clearModals(page)
      const ok = await openVia(page, '[data-ui-id="treasury_panel"]', [
        () => page.locator('[data-ui-id="treasury"]').first().click({ timeout: 5000 }),
        () => openMock(page, "MOCK_寶庫"),
      ])
      if (!ok) throw new Error("寶庫面板未開（寶庫鍵／MOCK 指令皆無效）")
      const speedTab = page.locator('[data-ui-id="treasury_tab_speed"]')
      await speedTab.first().waitFor({ state: "visible", timeout: 5000 })
      await speedTab.first().click({ timeout: 5000 })
      const tab = page.locator('[data-ui-id="treasury_tab_treasure"]')
      await tab.first().waitFor({ state: "visible", timeout: 5000 })
      await tab.first().click({ timeout: 5000 })
      await page.waitForFunction(
        () =>
          Boolean(document.querySelector('[data-ui-id="treasury_treasure"]')) ||
          Boolean(document.querySelector('[data-ui-id="toast"]')?.textContent?.includes("高階寶庫未解鎖")),
        { timeout: 5000 },
      )
      await sleep(250)
      await shot(page, "03_treasury_panel.png", "③ 墨城寶庫（珍寶兌換）")
      await closePanel(page, '[data-ui-id="treasury_panel"]', '[data-ui-id="treasury_close"]')
      await sleep(200)
    } catch (error) {
      record("③ 墨城寶庫", false, String(error).slice(0, 160))
    }

    // ── ④ 武將裝備／技能／名冊 ──
    try {
      await clearModals(page)
      const ok = await openVia(page, '[data-ui-id="equip_panel"]', [
        () => page.locator('[data-ui-id="left_btn_equip"]').first().click({ timeout: 5000 }),
        () => openMock(page, "MOCK_裝備"),
      ])
      if (!ok) throw new Error("裝備面板未開（裝備鍵／MOCK 指令皆無效）")
      await sleep(250)
      await shot(page, "04_general_equip_panel.png", "④ 武將裝備面板")
      await closePanel(page, '[data-ui-id="equip_panel"]', '[data-ui-id="equip_close"]')
      await sleep(200)
    } catch (error) {
      record("④ 武將裝備", false, String(error).slice(0, 160))
    }

    // ── ⑤ 北門塔選關情報（地形／詞綴／勝利／掉落預覽）──
    let battleReady = false
    try {
      await page.locator('[data-zone-id="gate_n"]').first().click({ force: true, timeout: 6000 })
      await page.waitForSelector('[data-ui-id="stage_map"]', { timeout: 8000 })
      await sleep(250)
      await shot(page, "05_stage_select.png", "⑤ 出征選關情報")

      // 未編隊時先去點兵校場「全部補兵」，再回選關。
      const go = page.locator('[data-ui-id="stage_go_s_yecun"]')
      if (await go.count()) {
        const disabled = await go.first().isDisabled()
        if (disabled) {
          const toDrill = page.locator('[data-ui-id="stage_go_drill"]')
          if (await toDrill.count()) {
            await toDrill.first().click({ timeout: 5000 })
            await page.waitForSelector('[data-ui-id="drill_panel"]', { timeout: 8000 })
            const fill = page.locator('[data-ui-id="drill_fill"]')
            if (await fill.count()) await fill.first().click({ timeout: 5000 })
            await sleep(300)
            await page.keyboard.press("Escape").catch(() => {})
            const close = page.locator('[data-ui-id="drill_panel"] button', { hasText: "關閉" }).first()
            if (await close.count()) await close.click({ timeout: 4000 })
            await sleep(300)
            await page.locator('[data-zone-id="gate_n"]').first().click({ force: true, timeout: 6000 })
            await page.waitForSelector('[data-ui-id="stage_map"]', { timeout: 8000 })
            await sleep(200)
          }
        }
        const nowDisabled = await page.locator('[data-ui-id="stage_go_s_yecun"]').first().isDisabled()
        battleReady = !nowDisabled
      }
    } catch (error) {
      record("⑤ 出征選關情報", false, String(error).slice(0, 160))
    }

    // ── ⑥ 大勝同頁戰績冊：原棋盤保留、朱砂印與真實結算資料 ──
    try {
      if (!battleReady) throw new Error("編隊未準備好，無法驗收掃蕩結算")
      await page.evaluate(() => {
        const key = "mogong.general.v1"
        const raw = localStorage.getItem(key)
        if (!raw) throw new Error("找不到名冊存檔")
        const data = JSON.parse(raw)
        data.state.clearedStages = [...new Set([...(data.state.clearedStages || []), "s_yecun"])]
        localStorage.setItem(key, JSON.stringify(data))
      })
      await page.reload({ waitUntil: "domcontentloaded" })
      await page.waitForSelector('[data-zone-id="gov"]', { timeout: 15000 })
      await clearModals(page)
      const collapseAgain = page.locator('[data-ui-id="dev_console"] button', { hasText: "收合" }).first()
      if (await collapseAgain.isVisible().catch(() => false)) await collapseAgain.click({ force: true }).catch(() => {})
      await page.locator('[data-zone-id="gate_n"]').first().click({ force: true, timeout: 6000 })
      await page.waitForSelector('[data-ui-id="stage_sweep_s_yecun"]', { timeout: 10000 })
      await page.locator('[data-ui-id="stage_sweep_s_yecun"]').first().click({ force: true, timeout: 5000 })
      await page.waitForSelector('[data-ui-id="settle_screen"]', { timeout: 20000 })
      await sleep(900)
      const boardVisible = await page.locator('[data-ui-id="expedition-board"]').isVisible()
      if (!boardVisible) throw new Error("結算出現後原棋盤被卸走")
      const stamp = (await page.locator('[data-ui-id="settle_seal"]').innerText()).replace(/\s/g, "")
      if (stamp !== "大勝") throw new Error(`勝場印文錯誤：${stamp}`)
      const summary = await page.locator('[data-ui-id="settle_summary"]').innerText()
      for (const label of ["戰果", "回合", "出戰兵力", "存留兵力", "折損兵力", "武將經驗", "繳獲刀幣"]) {
        if (!summary.includes(label)) throw new Error(`戰績冊缺少欄位：${label}`)
      }
      await shot(page, "06_settlement_seal.png", "⑥ 大勝同頁宣紙戰績冊＋朱砂蓋印")
      await page.locator('[data-ui-id="settle-back"]').click({ timeout: 5000 })
      await page.waitForSelector('[data-zone-id="gov"]', { timeout: 8000 })
      await page.locator('[data-zone-id="gate_n"]').first().click({ force: true, timeout: 6000 })
      await page.waitForSelector('[data-ui-id="stage_go_s_yecun"]', { timeout: 8000 })
    } catch (error) {
      record("⑥ 大勝同頁蓋印", false, String(error).slice(0, 160))
      const back = page.locator('[data-ui-id="settle-back"]').first()
      if (await back.isVisible().catch(() => false)) await back.click({ force: true }).catch(() => {})
      await page.locator('[data-zone-id="gate_n"]').first().click({ force: true, timeout: 5000 }).catch(() => {})
    }

    // ── ⑦ 進入第 1 關：入戰黑幕收起、12×8 地形格、目標橫幅 ──
    try {
      if (!battleReady) throw new Error("選關按鈕仍 disabled（編隊／兵力不足）")
      await page.locator('[data-ui-id="stage_go_s_yecun"]').first().click({ timeout: 6000 })
      // WP-59B：兵力不足三成會先出防呆框，這裡按「仍要出戰」照入棋盤。
      const troopAsk = page.locator('[data-ui-id="stage_troop_force_go"]').first()
      await troopAsk.waitFor({ state: "visible", timeout: 2500 }).catch(() => {})
      if (await troopAsk.isVisible().catch(() => false)) await troopAsk.click({ timeout: 4000 })
      await page.waitForSelector('[data-ui-id="battle_objective"]', { timeout: 20000 })
      // 黑幕必須自行收起：等 battle_curtain 消失。
      await page
        .locator('[data-ui-id="battle_curtain"]')
        .first()
        .waitFor({ state: "detached", timeout: 30000 })
        .catch(() => {})
      await page.waitForSelector('[data-ui-id="battle_cell_layer"]', { timeout: 15000 })
      await sleep(700)
      await sleep(300)
      await shot(page, "07_battle_board.png", "⑦ 第 1 關戰場棋盤")
      await checkBrokenImages(page, "⑦ 戰場圖片載入（naturalWidth > 0）")
      const canvasLive = await checkBattleCanvasLiveness(page)
      record("⑦ 戰場畫布像素存活（非空白／非單色）", canvasLive.ok, canvasLive.note)

      // 技能未選目標：點空格不得誤移動；再按同一技能可取消。
      const skill = page.locator('[data-ui-id^="skill_"]:not([disabled])').first()
      if (!(await skill.isVisible().catch(() => false))) throw new Error("沒有可施放技能供無目標回歸測試")
      await skill.click({ timeout: 4000 })
      await page.locator('[data-ui-id="battle_cell_11_7"]').first().click({ force: true, timeout: 4000 })
      const targetNotice = (await page.locator('[data-ui-id="battle_notice"]').innerText()).trim()
      if (!targetNotice.includes("再按一次技能鍵可取消")) throw new Error(`空格提示不正確：${targetNotice}`)
      await page.locator('[data-ui-id="battle_log_toggle"]').first().click({ timeout: 4000 })
      const emptyLog = (await page.locator('[data-ui-id="battle_log"]').innerText()).includes("尚未交手")
      if (!emptyLog) throw new Error("技能未選目標後點空格仍產生移動／攻擊戰報")
      await page.locator('[data-ui-id="battle_log_toggle"]').first().click({ timeout: 4000 })
      await skill.click({ timeout: 4000 })
      const cancelNotice = (await page.locator('[data-ui-id="battle_notice"]').innerText()).trim()
      if (!cancelNotice.includes("已取消施放")) throw new Error(`技能再按取消失敗：${cancelNotice}`)
      record("⑧ 技能無目標不誤移動、再按可取消", true)
    } catch (error) {
      record("⑦ 戰場棋盤", false, String(error).slice(0, 160))
    }

    // ── ⑨ WP-55A：page.reload() 後營造佇列與倒數仍在（不得清空歸零） ──
    try {
      await page.evaluate(() => {
        const key = "mogong.internal.v1"
        const raw = localStorage.getItem(key)
        if (!raw) throw new Error("找不到內政存檔")
        const data = JSON.parse(raw)
        const slots = data.state.slots || []
        if (!slots.length) throw new Error("存檔沒有營造槽")
        slots[0] = {
          ...slots[0],
          kind: "farm",
          label: "農田",
          levelAtStart: 1,
          seconds: 600,
          remaining: 600,
          elapsed: 0,
          status: "building",
          paid: {},
          endsAt: Date.now() + 600_000,
        }
        data.state.slots = slots
        localStorage.setItem(key, JSON.stringify(data))
      })
      await page.reload({ waitUntil: "domcontentloaded" })
      await page.waitForSelector('[data-zone-id="gov"]', { timeout: 15000 })
      await sleep(1200)
      const kept = await page.evaluate(() => {
        const data = JSON.parse(localStorage.getItem("mogong.internal.v1") || "{}")
        const slot = (data.state?.slots || [])[0]
        return slot ? { kind: slot.kind, status: slot.status, remaining: slot.remaining } : null
      })
      if (!kept || kept.kind !== "farm") throw new Error("重新載入後營造佇列被清空")
      if (!(kept.remaining > 0)) throw new Error(`重新載入後剩餘倒數歸零：${kept.remaining}`)
      record("⑨ 刷新後營造佇列與倒數保留", true, `farm · ${kept.status} · 剩 ${kept.remaining}s`)
    } catch (error) {
      record("⑨ 刷新後營造佇列與倒數保留", false, String(error).slice(0, 160))
    }

    // ── ⑪ WP-57A：寶塔／墨家書院版面零橫向溢出（1440×810 與 1512×982 兩個 viewport）──
    let wp57Page
    try {
      const measurePanel = async (page, zoneId) => {
        // 世界熱區是凹多邊形 SVG，force click 會打在外框中心而落空；改用 dispatchEvent 直接觸發 onClick。
        await page.locator(`[data-zone-id="${zoneId}"]`).first().dispatchEvent("click", {}, { timeout: 6000 })
        await page.waitForSelector('[data-ui-id$="_modal"]', { state: "visible", timeout: 10000 }).catch(() => {})
        await sleep(900)
        return page.evaluate(() => {
          const modal = [...document.querySelectorAll('[data-ui-id$="_modal"]')].filter((el) => el.offsetParent !== null)[0]
          if (!modal) return null
          const mr = modal.getBoundingClientRect()
          const frame = modal.querySelector("section[data-ui-id]")
          const offenders = [...modal.querySelectorAll("*")]
            .filter((el) => {
              const r = el.getBoundingClientRect()
              return r.width > 0 && (r.right > mr.right + 1 || r.left < mr.left - 1)
            })
            .slice(0, 5)
            .map((el) => el.getAttribute("data-ui-id") || el.tagName)
          return {
            modalW: Math.round(mr.width),
            scrollW: modal.scrollWidth,
            clientW: modal.clientWidth,
            frameScrollW: frame ? frame.scrollWidth : 0,
            frameClientW: frame ? frame.clientWidth : 0,
            offenders,
          }
        })
      }
      const assertNoOverflow = (name, box) => {
        if (!box) throw new Error(`${name} 面板未開`)
        if (box.scrollW > box.clientW + 1) throw new Error(`${name} 彈窗橫向溢出：${box.scrollW} > ${box.clientW}`)
        if (box.frameScrollW > box.frameClientW + 1) throw new Error(`${name} 內容橫向溢出：${box.frameScrollW} > ${box.frameClientW}`)
        if (box.offenders.length) throw new Error(`${name} 有元件越出彈窗：${box.offenders.join("、")}`)
        return `${box.modalW}px · 內容 ${box.frameScrollW}/${box.frameClientW}`
      }

      const notes = []
      for (const [label, viewport] of [
        ["1440×810", { width: 1440, height: 810 }],
        ["1512×982", { width: 1512, height: 982 }],
      ]) {
        const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 })
        wp57Page = await ctx.newPage()
        await wp57Page.addInitScript(() => {
          try {
            localStorage.setItem("mogong.testUnlockAll.v1", "1")
            localStorage.setItem("mogong.cinematic.v1", "seen")
      localStorage.setItem("mogong.prologue.v1", "seen")
          } catch {
            /* 私隱模式：忽略 */
          }
        })
        await wp57Page.goto(`${BASE}?dev=1`, { waitUntil: "domcontentloaded" })
        await wp57Page.waitForSelector('[data-ui-id="game_start_panel"], [data-zone-id="gov"]', { timeout: 30000 }).catch(() => {})
        const p57skip = wp57Page.locator('[data-ui-id="game_start_skip"]').first()
        if (await p57skip.isVisible().catch(() => false)) {
          await p57skip.click({ timeout: 5000 }).catch(() => {})
          await sleep(600)
        }
        await wp57Page.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
        const seed = wp57Page.locator('[data-ui-id="dev_seed_high_stock"]')
        if (await seed.count()) {
          await seed.first().click({ timeout: 5000 }).catch(() => {})
          await wp57Page.waitForLoadState("domcontentloaded")
          await wp57Page.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
        }
        // DEV_START 沒有 shrine（寶塔）等級，世界熱區會判未解鎖而完全不掛；補上等級後重載，才量得到寶塔面板。
        await wp57Page.evaluate(() => {
          const key = "mogong.internal.v1"
          const data = JSON.parse(localStorage.getItem(key) || "{}")
          if (!data.state) return
          data.state.levels = { ...(data.state.levels ?? {}), shrine: 5, academy: Math.max(3, data.state.levels?.academy ?? 0) }
          localStorage.setItem(key, JSON.stringify(data))
        })
        await wp57Page.reload({ waitUntil: "domcontentloaded" })
        await wp57Page.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
        await sleep(700)
        const collapse = wp57Page.locator('[data-ui-id="dev_console"] button', { hasText: "收合" }).first()
        if (await collapse.isVisible().catch(() => false)) await collapse.click({ timeout: 4000 }).catch(() => {})
        await clearModals(wp57Page)
        await sleep(500)

        const pagodaNote = assertNoOverflow("寶塔", await measurePanel(wp57Page, "shrine"))
        if (label === "1440×810") await shot(wp57Page, "09_pagoda_panel.png", "⑪ 寶塔面板（1440×810）")
        await wp57Page.keyboard.press("Escape").catch(() => {})
        await sleep(400)
        const academyNote = assertNoOverflow("墨家書院", await measurePanel(wp57Page, "academy"))
        if (label === "1440×810") await shot(wp57Page, "10_academy_panel.png", "⑪ 墨家書院面板（1440×810）")
        notes.push(`${label}：寶塔 ${pagodaNote}；書院 ${academyNote}`)
        await wp57Page.context().close().catch(() => {})
        wp57Page = null
      }
      record("⑪ 寶塔／墨家書院版面零橫向溢出", true, notes.join("｜"))
    } catch (error) {
      record("⑪ 寶塔／墨家書院版面零橫向溢出", false, String(error).slice(0, 200))
    } finally {
      if (wp57Page) await wp57Page.context().close().catch(() => {})
    }

    // ── ⑫ WP-57A：開新局初始資源（刀幣 10,000／四項各 5,000）與 Lv.1 倉容上限（12,000／25,000）──
    let wp57bPage
    try {
      const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 })
      wp57bPage = await ctx.newPage()
      // 全新 context 首開的 5.6 秒開場動畫會蓋住立號欄，驗再看的是開局資源，先標記已看過。
      await wp57bPage.addInitScript(() => {
        try {
          localStorage.setItem("mogong.cinematic.v1", "seen")
      localStorage.setItem("mogong.prologue.v1", "seen")
        } catch {
          /* 私隱模式：忽略 */
        }
      })
      await wp57bPage.goto(BASE, { waitUntil: "domcontentloaded" })
      await wp57bPage.waitForSelector('[data-ui-id="game_start_name_input"], [data-zone-id="gov"]', { timeout: 20000 })
      if (await wp57bPage.locator('[data-ui-id="game_start_name_input"]').count()) {
        await wp57bPage.fill('[data-ui-id="game_start_name_input"]', "倉容驗收")
        // WP-63C：選角面板未選主公時立號掣為 disabled，須先點一位（與 ① 一致用公輸般）。
        await wp57bPage.locator('[data-ui-id="game_start_avatar_g75_03"]').first()
          .evaluate((n) => n.dispatchEvent(new MouseEvent("click", { bubbles: true })))
        await wp57bPage.click('[data-ui-id="game_start_confirm"]', { force: true })
      }
      await wp57bPage.waitForSelector('[data-zone-id="gov"]', { timeout: 20000 })
      await sleep(900)
      const snapshot = await wp57bPage.evaluate(() => {
        const data = JSON.parse(localStorage.getItem("mogong.internal.v1") || "{}")
        return { resources: data.state?.resources ?? null, levels: data.state?.levels ?? null }
      })
      const res = snapshot.resources ?? {}
      // 對齊 src/general/startProfile.ts 的 FORMAL_START（P0 平衡後定稿值）。
      const want = { coin: 800, food: 900, wood: 600, stone: 300, iron: 200 }
      for (const [key, value] of Object.entries(want)) {
        if (res[key] !== value) throw new Error(`開局 ${key} 應為 ${value}，實得 ${res[key]}`)
      }
      const leftText = await wp57bPage.locator('[data-ui-id="city_left_panel"]').first().innerText().catch(() => "")
      if (leftText.includes("63,002") || leftText.includes("63002")) throw new Error("左欄仍顯示 63,002 舊上限")
      if (!leftText.includes("2,000") && !leftText.includes("2000")) throw new Error("左欄未顯示 Lv.1 倉容 2,000")
      record("⑫ 開新局初始資源與 Lv.1 倉容上限", true, `刀幣 ${res.coin}／糧 ${res.food}／四項倉容 2,000`)
    } catch (error) {
      record("⑫ 開新局初始資源與 Lv.1 倉容上限", false, String(error).slice(0, 200))
    } finally {
      if (wp57bPage) await wp57bPage.context().close().catch(() => {})
    }

    // ── ⑬ WP-57B：起神壇熱區對位與羊皮紙面板（Lv.5 全功能）──
    let wp57cPage
    try {
      const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 })
      wp57cPage = await ctx.newPage()
      await wp57cPage.addInitScript(() => {
        try {
          localStorage.setItem("mogong.testUnlockAll.v1", "1")
        } catch {
          /* 私隱模式：忽略 */
        }
      })
      await wp57cPage.goto(`${BASE}?dev=1`, { waitUntil: "domcontentloaded" })
      await wp57cPage.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
      const seed = wp57cPage.locator('[data-ui-id="dev_seed_high_stock"]')
      if (await seed.count()) {
        await seed.first().click({ timeout: 5000 }).catch(() => {})
        await wp57cPage.waitForLoadState("domcontentloaded")
        await wp57cPage.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
      }
      // 直接把存檔改成「神壇 Lv.5＋香火滿格」，驗收三段玩法齊備。
      await wp57cPage.evaluate(() => {
        const key = "mogong.internal.v1"
        const data = JSON.parse(localStorage.getItem(key) || "{}")
        if (!data.state) return
        data.state.altarBuilt = true
        data.state.altarLevel = 5
        data.state.altarIncense = 1000
        data.state.levels = { ...(data.state.levels ?? {}), gov: 20 }
        localStorage.setItem(key, JSON.stringify(data))
        // 神壇解鎖亦需新手引導完成（buildProgressionInput 讀 roster.tutorial）。
        const rosterKey = "mogong.general.v1"
        const roster = JSON.parse(localStorage.getItem(rosterKey) || "{}")
        if (roster.state) {
          roster.state.tutorial = { ...(roster.state.tutorial ?? {}), step: 5, completed: true, skipped: false }
          localStorage.setItem(rosterKey, JSON.stringify(roster))
        }
      })
      await wp57cPage.reload({ waitUntil: "domcontentloaded" })
      await wp57cPage.waitForSelector('[data-zone-id="altar"]', { timeout: 30000 })
      await sleep(900)
      await clearModals(wp57cPage)
      // 開發主控台（?dev=1）會蓋住地圖右上角，收合後才驗收熱區可點。
      const collapse57 = wp57cPage.locator('[data-ui-id="dev_console"] button', { hasText: "收合" }).first()
      if (await collapse57.isVisible().catch(() => false)) await collapse57.click({ timeout: 4000 }).catch(() => {})
      await sleep(400)
      const hotspotText = await wp57cPage.locator('[data-ui-id="v3_altar_hotspot"]').first().innerText()
      if (!hotspotText.includes("起神壇 Lv.5")) throw new Error(`熱區名牌未顯示等級：${hotspotText}`)
      const box = await wp57cPage.locator('[data-ui-id="v3_altar_hotspot"]').first().boundingBox()
      if (!box || box.width < 40 || box.height < 24) throw new Error("神壇熱區框異常")
      // 命中測試：熱區中心不得被其他元件覆蓋（真實點擊可達）。
      const covered = await wp57cPage.evaluate(() => {
        const el = document.querySelector('[data-ui-id="v3_altar_hotspot"]')
        if (!el) return "no-hotspot"
        const r = el.getBoundingClientRect()
        const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)
        return el.contains(top) ? null : top?.getAttribute("data-ui-id") || top?.tagName || "unknown"
      })
      if (covered) throw new Error(`神壇熱區被覆蓋：${covered}`)
      await wp57cPage.locator('[data-ui-id="v3_altar_hotspot"]').first().click({ force: true, timeout: 6000 })
      await wp57cPage.waitForSelector('[data-ui-id="altar_panel"]', { state: "visible", timeout: 8000 })
      await sleep(400)
      const panel = await wp57cPage.evaluate(() => {
        const el = document.querySelector('[data-ui-id="altar_panel"]')
        if (!el) return null
        const r = el.getBoundingClientRect()
        return { w: Math.round(r.width), sw: el.scrollWidth, cw: el.clientWidth }
      })
      if (!panel) throw new Error("神壇面板未渲染")
      if (panel.w > 800) throw new Error(`神壇面板過寬：${panel.w}px`)
      if (panel.sw > panel.cw + 1) throw new Error(`神壇面板橫向溢出：${panel.sw} > ${panel.cw}`)
      for (const id of ["altar_pray_confirm", "altar_offer_food", "altar_redeem_rush", "altar_bless_cavalry"]) {
        if (!(await wp57cPage.locator(`[data-ui-id="${id}"]`).count())) throw new Error(`面板缺 ${id}`)
      }
      const incense = await wp57cPage.locator('[data-ui-id="altar_incense_value"]').first().innerText()
      if (!incense.includes("1000")) throw new Error(`香火值未顯示滿格：${incense}`)
      await shot(wp57cPage, "11_altar_panel.png", "⑬ 起神壇面板（Lv.5）")
      record("⑬ 起神壇熱區對位與羊皮紙面板", true, `熱區 ${Math.round(box.width)}×${Math.round(box.height)} · 面板 ${panel.w}px · ${incense.replace(/\s+/g, " ")}`)
    } catch (error) {
      record("⑬ 起神壇熱區對位與羊皮紙面板", false, String(error).slice(0, 200))
    } finally {
      if (wp57cPage) await wp57cPage.context().close().catch(() => {})
    }

    // ── ⑭ WP-59A：測試全開見起神壇＋寬幅 hover 零裁切＋校準器零殘點＋控制台玉石 ──
    let wp59aPage
    try {
      const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 })
      wp59aPage = await ctx.newPage()
      await wp59aPage.addInitScript(() => {
        try {
          localStorage.setItem("mogong.testUnlockAll.v1", "1")
        } catch {
          /* 私隱模式：忽略 */
        }
      })
      await wp59aPage.goto(`${BASE}?dev=1`, { waitUntil: "domcontentloaded" })
      await wp59aPage.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
      // 官府 Lv.3、未建神壇、引導完成：派單截圖同款存檔。
      await wp59aPage.evaluate(() => {
        const key = "mogong.internal.v1"
        const data = JSON.parse(localStorage.getItem(key) || "{}")
        if (!data.state) return
        data.state.levels = { ...(data.state.levels ?? {}), gov: 3 }
        data.state.altarBuilt = false
        data.state.altarLevel = 0
        localStorage.setItem(key, JSON.stringify(data))
        const rosterKey = "mogong.general.v1"
        const roster = JSON.parse(localStorage.getItem(rosterKey) || "{}")
        if (roster.state) {
          roster.state.tutorial = { ...(roster.state.tutorial ?? {}), step: 5, completed: true, skipped: false }
          localStorage.setItem(rosterKey, JSON.stringify(roster))
        }
      })
      await wp59aPage.reload({ waitUntil: "domcontentloaded" })
      await wp59aPage.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
      await sleep(900)
      await clearModals(wp59aPage)
      const collapse59 = wp59aPage.locator('[data-ui-id="dev_console"] button', { hasText: "收合" }).first()
      if (await collapse59.isVisible().catch(() => false)) await collapse59.click({ timeout: 4000 }).catch(() => {})
      await sleep(400)
      // ① 官府 Lv.3＋測試全開：熱區必須亮出「可興建」並可開面板。
      const hotspot = wp59aPage.locator('[data-ui-id="v3_altar_hotspot"]').first()
      if (!(await hotspot.count())) throw new Error("官府 Lv.3＋測試全開下仍無神壇熱區")
      const label = await hotspot.innerText()
      if (!label.includes("起神壇")) throw new Error(`神壇名牌異常：${label}`)
      await shot(wp59aPage, "12_altar_testunlock_gov3.png", "⑭ 測試全開＋官府 Lv.3 見起神壇")
      await hotspot.click({ force: true, timeout: 6000 })
      await wp59aPage.waitForSelector('[data-ui-id="altar_build_confirm"]', { state: "visible", timeout: 8000 })
      await clearModals(wp59aPage)
      record("⑭-A 測試全開見起神壇（官府 Lv.3）", true, `名牌「${label.replace(/\s+/g, " ")}」可點開興建確認`)
    } catch (error) {
      record("⑭-A 測試全開見起神壇（官府 Lv.3）", false, String(error).slice(0, 200))
    }

    try {
      // ② 寬幅 hover：提亮圖必須用 4096×2000 pano 並向左上偏移 800／280，唔再被核心右界切半。
      const pond = wp59aPage.locator('polygon[data-zone-id="pond"]').first()
      const pondBox0 = await pond.boundingBox()
      if (!pondBox0) throw new Error("池塘熱區未渲染")
      // force hover 唔會真正移動滑鼠（會被上層 canvas 攔），要用 mouse.move 走位。
      const hx = pondBox0.x + pondBox0.width * 0.6
      const hy = pondBox0.y + pondBox0.height * 0.6
      await wp59aPage.mouse.move(hx - 24, hy - 16)
      await wp59aPage.mouse.move(hx, hy, { steps: 6 })
      await sleep(400)
      const hoverArt = await wp59aPage.evaluate(() => {
        const clip = document.querySelector("#v3-hover-clip")
        const image = clip?.closest("svg")?.querySelector("image")
        if (!image) return null
        const r = image.getBoundingClientRect()
        return {
          x: image.getAttribute("x"),
          y: image.getAttribute("y"),
          w: image.getAttribute("width"),
          h: image.getAttribute("height"),
          screenW: Math.round(r.width),
        }
      })
      if (!hoverArt) throw new Error("hover 提亮圖未渲染")
      if (hoverArt.x !== "-800" || hoverArt.y !== "-280") throw new Error(`hover 圖偏移錯：${hoverArt.x}, ${hoverArt.y}`)
      if (hoverArt.w !== "4096" || hoverArt.h !== "2000") throw new Error(`hover 圖尺寸錯：${hoverArt.w}×${hoverArt.h}`)
      const pondBox = await pond.boundingBox()
      if (!pondBox || pondBox.width < 60) throw new Error("池塘熱區框異常")
      await shot(wp59aPage, "13_pond_hover_wide.png", "⑭ 池塘寬幅 hover 完整高亮")
      record("⑭-B 寬幅 hover 零裁切", true, `提亮圖 ${hoverArt.w}×${hoverArt.h} @ (${hoverArt.x}, ${hoverArt.y}) · 池塘框 ${Math.round(pondBox.width)}px`)
    } catch (error) {
      record("⑭-B 寬幅 hover 零裁切", false, String(error).slice(0, 200))
    }

    try {
      // ③ 校準器：開手繪後畫面上不得殘留任何舊控制點。
      await wp59aPage.goto(`${BASE}?dev=1&v2tab=calibrator`, { waitUntil: "domcontentloaded" })
      await wp59aPage.waitForSelector('[data-ui-id="dev_v2b_calibrator"]', { timeout: 30000 })
      await sleep(600)
      const before = await wp59aPage.evaluate(() => document.querySelectorAll('[data-ui-id="dev_v2b_overlay"] svg circle').length)
      const drawBtn = wp59aPage.locator('[data-ui-id="dev_v2b_calibrator"] button', { hasText: "開手繪模式" }).first()
      if (!(await drawBtn.count())) throw new Error("校準器未見手繪開關")
      await drawBtn.click({ timeout: 5000 })
      await sleep(500)
      const after = await wp59aPage.evaluate(() => document.querySelectorAll('[data-ui-id="dev_v2b_overlay"] svg circle').length)
      if (after !== 0) throw new Error(`開手繪後仍有 ${after} 個殘留控制點`)
      if (before <= after) throw new Error(`未見清點效果：before ${before}／after ${after}`)
      await shot(wp59aPage, "14_calibrator_draw_clean.png", "⑭ 校準器手繪零殘點")
      record("⑭-C 校準器手繪零殘點", true, `開手繪前 ${before} 點 → 之後 ${after} 點`)
    } catch (error) {
      record("⑭-C 校準器手繪零殘點", false, String(error).slice(0, 200))
    }

    try {
      // ④ 開發控制台玉石快捷鍵。
      await wp59aPage.goto(`${BASE}?dev=1`, { waitUntil: "domcontentloaded" })
      await wp59aPage.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
      await sleep(700)
      const jade = wp59aPage.locator('[data-ui-id="dev_jade_quick"] button', { hasText: "+100 玉" }).first()
      if (!(await jade.count())) throw new Error("控制台未見 +100 玉 按鈕")
      const before = await wp59aPage.evaluate(() => {
        const data = JSON.parse(localStorage.getItem("mogong.internal.v1") || "{}")
        return Number(data?.state?.resources?.jade ?? 0)
      })
      await jade.click({ timeout: 5000 })
      await sleep(500)
      const after = await wp59aPage.evaluate(() => {
        const data = JSON.parse(localStorage.getItem("mogong.internal.v1") || "{}")
        return Number(data?.state?.resources?.jade ?? 0)
      })
      if (after !== before + 100) throw new Error(`玉石未 +100：${before} → ${after}`)
      record("⑭-D 控制台玉石快捷鍵", true, `玉石 ${before} → ${after}`)
    } catch (error) {
      record("⑭-D 控制台玉石快捷鍵", false, String(error).slice(0, 200))
    } finally {
      if (wp59aPage) await wp59aPage.context().close().catch(() => {})
    }

    // ── ⑮ WP-59B：格色圖例＋撤退二次確認＋出戰低兵力防呆 ──
    let wp59bPage
    try {
      const ctx = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: 1 })
      wp59bPage = await ctx.newPage()
      const prep = async () => {
        await wp59bPage.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
        await wp59bPage.evaluate(() => {
          const roster = JSON.parse(localStorage.getItem("mogong.general.v1") || "{}")
          if (roster.state) {
            roster.state.tutorial = { ...(roster.state.tutorial ?? {}), step: 5, completed: true, skipped: false }
            localStorage.setItem("mogong.general.v1", JSON.stringify(roster))
          }
        })
        await wp59bPage.reload({ waitUntil: "domcontentloaded" })
        await wp59bPage.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
        await sleep(800)
        await clearModals(wp59bPage)
        const collapse = wp59bPage.locator('[data-ui-id="dev_console"] button', { hasText: "收合" }).first()
        if (await collapse.isVisible().catch(() => false)) await collapse.click({ timeout: 4000 }).catch(() => {})
        await sleep(300)
      }
      await wp59bPage.goto(`${BASE}?dev=1`, { waitUntil: "domcontentloaded" })
      await prep()
      // 先入校場一鍵補兵，令編隊成形（否則立即出戰一直 disabled，測不到防呆）。
      await wp59bPage.locator('[data-zone-id="gate_n"]').first().click({ force: true, timeout: 6000 })
      await wp59bPage.waitForSelector('[data-ui-id="stage_map"]', { timeout: 8000 })
      const goBtn = wp59bPage.locator('[data-ui-id="stage_go_s_yecun"]').first()
      if (await goBtn.isDisabled()) {
        await wp59bPage.locator('[data-ui-id="stage_go_drill"]').first().click({ timeout: 5000 })
        await wp59bPage.waitForSelector('[data-ui-id="drill_panel"]', { timeout: 8000 })
        await wp59bPage.locator('[data-ui-id="drill_fill"]').first().click({ timeout: 5000 })
        await sleep(400)
        await wp59bPage.keyboard.press("Escape").catch(() => {})
        await sleep(300)
      }
      // 把三名上陣武將的帶兵壓到 1：總兵力遠低於上限三成，且一兵不倒，剛好觸發低兵力防呆。
      await wp59bPage.evaluate(() => {
        const roster = JSON.parse(localStorage.getItem("mogong.general.v1") || "{}")
        const state = roster.state
        if (!state) return
        // 直接排三人出征、每人一兵：總兵力遠低於上限三成，但每個位都仍有兵（觸發「不足三成」）。
        const units = ["blade", "bow", "shield"]
        const slots = Math.max(4, state.formation?.length ?? 4)
        state.formation = Array.from({ length: slots }, (_, index) => {
          const general = state.generals?.[index]
          if (!general || index >= units.length) return { generalId: null, unit: null, count: 0 }
          return { generalId: general.id, unit: units[index], count: 1 }
        })
        for (const unit of units) state.troops = { ...(state.troops ?? {}), [unit]: Math.max(1, state.troops?.[unit] ?? 0) }
        localStorage.setItem("mogong.general.v1", JSON.stringify(roster))
      })
      await wp59bPage.reload({ waitUntil: "domcontentloaded" })
      await prep()
      await wp59bPage.locator('[data-zone-id="gate_n"]').first().click({ force: true, timeout: 6000 })
      await wp59bPage.waitForSelector('[data-ui-id="stage_map"]', { timeout: 8000 })
      await wp59bPage.locator('[data-ui-id="stage_go_s_yecun"]').first().click({ timeout: 5000 })
      await wp59bPage.waitForSelector('[data-ui-id="stage_troop_warn"]', { state: "visible", timeout: 6000 })
      const warnText = (await wp59bPage.locator('[data-ui-id="stage_troop_warn"]').innerText()).replace(/\s+/g, "")
      // WP-60B：門檻改為「我方總帶兵 < 該關敵軍總兵量」，數字行已移除，只驗勸補兵文案與雙鈕。
      if (!warnText.includes("兵少則陣虛")) throw new Error(`防呆文案未見勸補兵：${warnText.slice(0, 60)}`)
      if (warnText.includes("不足三成") || warnText.includes("上限")) throw new Error(`防呆文案仍含舊數字行：${warnText.slice(0, 60)}`)
      await shot(wp59bPage, "15_stage_troop_warn.png", "⑮ 出戰低兵力防呆")
      await wp59bPage.locator('[data-ui-id="stage_troop_go_drill"]').first().click({ timeout: 5000 })
      await wp59bPage.waitForSelector('[data-ui-id="drill_panel"]', { timeout: 8000 })
      record("⑮-A 出戰低兵力防呆", true, "點立即出戰先出「兵馬未足」，前往補兵可直達點兵校場")
      await wp59bPage.keyboard.press("Escape").catch(() => {})
      await sleep(300)
      await wp59bPage.locator('[data-zone-id="gate_n"]').first().click({ force: true, timeout: 6000 })
      await wp59bPage.waitForSelector('[data-ui-id="stage_go_s_yecun"]', { timeout: 8000 })
      await wp59bPage.locator('[data-ui-id="stage_go_s_yecun"]').first().click({ timeout: 5000 })
      await wp59bPage.waitForSelector('[data-ui-id="stage_troop_force_go"]', { state: "visible", timeout: 6000 })
      await wp59bPage.locator('[data-ui-id="stage_troop_force_go"]').first().click({ timeout: 5000 })
      await wp59bPage.waitForSelector('[data-ui-id="battle_objective"]', { timeout: 20000 })
      // 黑幕要等全部貼圖載完（軟體渲染環境可達 6–8 秒）才揭，未揭前按鈕會被 curtain 遮住。
      await wp59bPage
        .locator('[data-ui-id="battle_curtain"]')
        .first()
        .waitFor({ state: "detached", timeout: 30000 })
        .catch(() => {})
      await sleep(700)
      await sleep(300)
      const legendMove = await wp59bPage.locator('[data-ui-id="battle_legend_move"]').first().isVisible()
      const legendAttack = await wp59bPage.locator('[data-ui-id="battle_legend_attack"]').first().isVisible()
      if (!legendMove || !legendAttack) throw new Error("戰場未見可行／可打格圖例")
      record("⑮-B 格色圖例可讀", true, "可行格（青藍）／可打格（朱紅）圖例常駐棋盤右上方")
      // 撤退：一按只出二次確認，取消後仍在棋盤。
      const retreatBtn = wp59bPage.locator('[data-ui-id="board-retreat"]').first()
      if (!(await retreatBtn.count())) throw new Error("未見撤退鍵")
      await retreatBtn.click({ timeout: 5000 })
      await wp59bPage.waitForSelector('[data-ui-id="battle_retreat_confirm"]', { state: "visible", timeout: 6000 })
      await shot(wp59bPage, "16_battle_retreat_confirm.png", "⑮ 撤退二次確認")
      await wp59bPage.locator('[data-ui-id="battle_retreat_cancel"]').first().click({ timeout: 5000 })
      await wp59bPage.locator('[data-ui-id="battle_retreat_confirm"]').first().waitFor({ state: "hidden", timeout: 5000 })
      const stillBoard = await wp59bPage.locator('[data-ui-id="expedition-board"]').isVisible().catch(() => false)
      if (!stillBoard) throw new Error("按「繼續作戰」後棋盤消失")
      record("⑮-C 撤退二次確認", true, "一按只開確認框；「繼續作戰」可返回棋盤繼續打")
    } catch (error) {
      record("⑮ WP-59B 戰棋手感與出戰防呆", false, String(error).slice(0, 200))
    } finally {
      if (wp59bPage) await wp59bPage.context().close().catch(() => {})
    }

    // ⑯ WP-59C：校場 0 兵「補滿」直呼、官府門檻解鎖節奏。
    let wp59cPage = null
    try {
      wp59cPage = await browser.newContext({ viewport: { width: 1440, height: 810 } }).then((ctx) => ctx.newPage())
      wp59cPage.on("pageerror", (error) => pageErrors.push(String(error)))
      wp59cPage.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()) })
      await enterFormalCity(wp59cPage, "解鎖驗收")
      await wp59cPage.evaluate(() => {
        const rosterKey = "mogong.general.v1"
        const roster = JSON.parse(localStorage.getItem(rosterKey) || "{}")
        if (roster.state) {
          roster.state.tutorial = { ...(roster.state.tutorial ?? {}), step: 5, completed: true, skipped: true }
          roster.state.formation = (roster.state.formation ?? []).map(() => ({ generalId: null, unit: null, count: 0 }))
          roster.state.troops = { ...(roster.state.troops ?? {}), blade: 800 }
          localStorage.setItem(rosterKey, JSON.stringify(roster))
        }
        const key = "mogong.internal.v1"
        const data = JSON.parse(localStorage.getItem(key) || "{}")
        if (data.state) {
          // WP-76：正式開局八棟為 Lv.0，本項要驗校場面板，故補建 drill／barrack 至 Lv.1。
          data.state.levels = { ...(data.state.levels ?? {}), gov: 1, drill: 1, barrack: 1, gate_n: 0, market: 0, academy: 0 }
          localStorage.setItem(key, JSON.stringify(data))
        }
      })
      await wp59cPage.reload({ waitUntil: "domcontentloaded" })
      await wp59cPage.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
      await sleep(600)
      await clearModals(wp59cPage)
      // Lv.1 未建北門塔：頂部告急入口嚴格不存在。
      const gateEntry = wp59cPage.locator('[data-ui-id="northgate_siege_entry"]').first()
      if (await gateEntry.isVisible().catch(() => false)) throw new Error("北門塔未建（Lv.1）仍見告急入口")
      record("⑯-A 北門告急綁 Lv.2", true, "北門塔未達 Lv.2 時頂部告急入口與事件均不出現")
      await wp59cPage.locator('[data-zone-id="drill"]').first().dispatchEvent("click", {}, { timeout: 6000 })
      await wp59cPage.waitForSelector('[data-ui-id="drill_panel"]', { timeout: 10000 })
      await sleep(300)
      const ownBefore = (await wp59cPage.locator('[data-ui-id="drill_own_blade"]').first().innerText()).trim()
      if (ownBefore !== "0") throw new Error(`初始刀兵應為 0，實得 ${ownBefore}`)
      const maxBtn = wp59cPage.locator('[data-ui-id="drill_max_blade"]').first()
      if ((await maxBtn.innerText()).trim() !== "補滿") throw new Error("按鈕文案不是「補滿」")
      await maxBtn.click({ timeout: 5000 })
      await sleep(400)
      const ownAfter = (await wp59cPage.locator('[data-ui-id="drill_own_blade"]').first().innerText()).trim()
      if (!(Number(ownAfter) > 0)) throw new Error(`按「補滿」後刀兵仍為 ${ownAfter}`)
      await shot(wp59cPage, "17_drill_fill_full.png", "⑯ 校場 0 兵一鍵補滿")
      record("⑯-B 校場 0 兵補滿", true, `刀兵 0 → ${ownAfter}，單按一下即補滿，無需草稿兩步`)
    } catch (error) {
      record("⑯ WP-59C 解鎖節奏與校場補滿", false, String(error).slice(0, 200))
    } finally {
      if (wp59cPage) await wp59cPage.context().close().catch(() => {})
    }

    // ⑰ WP-59D：徵兵營／校場 Lv.1 曲線（百兵起步、單將 120）。
    let wp59dPage = null
    try {
      wp59dPage = await browser.newContext({ viewport: { width: 1440, height: 810 } }).then((ctx) => ctx.newPage())
      wp59dPage.on("pageerror", (error) => pageErrors.push(String(error)))
      wp59dPage.on("console", (message) => { if (message.type() === "error") consoleErrors.push(message.text()) })
      await enterFormalCity(wp59dPage, "曲線驗收")
      await wp59dPage.evaluate(() => {
        const rosterKey = "mogong.general.v1"
        const roster = JSON.parse(localStorage.getItem(rosterKey) || "{}")
        if (roster.state) {
          roster.state.tutorial = { ...(roster.state.tutorial ?? {}), step: 5, completed: true, skipped: true }
          roster.state.formation = (roster.state.formation ?? []).map(() => ({ generalId: null, unit: null, count: 0 }))
          roster.state.troops = {}
          localStorage.setItem(rosterKey, JSON.stringify(roster))
        }
        const key = "mogong.internal.v1"
        const data = JSON.parse(localStorage.getItem(key) || "{}")
        if (data.state) {
          data.state.levels = { ...(data.state.levels ?? {}), gov: 2, barrack: 1, drill: 1, stable: 0, academy: 0 }
          data.state.resources = { ...(data.state.resources ?? {}), pop: 0, coin: 50000, food: 20000, wood: 20000, stone: 20000, iron: 20000 }
          localStorage.setItem(key, JSON.stringify(data))
        }
      })
      await wp59dPage.reload({ waitUntil: "domcontentloaded" })
      await wp59dPage.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
      await sleep(600)
      await clearModals(wp59dPage)
      await wp59dPage.locator('[data-zone-id="barrack"]').first().click({ force: true, timeout: 6000 })
      await wp59dPage.waitForSelector('[data-ui-id="recruit_panel"]', { timeout: 8000 })
      const haveBlade = (await wp59dPage.locator('[data-ui-id="recruit-have-blade"]').first().innerText()).replace(/\s+/g, "")
      if (!haveBlade.includes("1,200")) throw new Error(`舊存檔刀兵存量應原樣顯示：${haveBlade}`)
      // 舊存檔 1,200 刀兵高於 Lv.1 新上限 100：只能顯示 0 額度，不得出現負數或溢出。
      const roomBlade = (await wp59dPage.locator('[data-ui-id="recruit-unlock-blade"]').first().innerText()).replace(/\s+/g, "")
      if (roomBlade !== "可徵0") throw new Error(`徵兵營 Lv.1 刀兵額度應為 0：${roomBlade}`)
      await shot(wp59dPage, "18_recruit_caps_lv1.png", "⑰ 徵兵營 Lv.1 曲線（舊兵超上限不溢出）")
      await wp59dPage.locator('[data-ui-id="recruit_close"]').first().click({ timeout: 5000 })
      await wp59dPage.waitForSelector('[data-ui-id="recruit_panel"]', { state: "hidden", timeout: 5000 })
      await wp59dPage.locator('[data-zone-id="drill"]').first().dispatchEvent("click", {}, { timeout: 6000 })
      await wp59dPage.waitForSelector('[data-ui-id="drill_panel"]', { timeout: 10000 })
      const bladeRow = (await wp59dPage.locator('[data-ui-id="drill_row_blade"]').first().innerText()).replace(/\s+/g, "")
      if (!bladeRow.includes("上限120")) throw new Error(`校場 Lv.1 刀兵上限應為 120：${bladeRow.slice(0, 80)}`)
      await shot(wp59dPage, "19_drill_cap_lv1.png", "⑰ 校場 Lv.1 單將帶兵 120")
      record("⑰ WP-59D 前期曲線", true, "徵兵營 Lv.1 舊存檔 1,200 兵以上限 100 截斷為 0 額度；校場 Lv.1 單將 120")
    } catch (error) {
      record("⑰ WP-59D 前期曲線", false, String(error).slice(0, 200))
    } finally {
      if (wp59dPage) await wp59dPage.context().close().catch(() => {})
    }

    // ── ⑱ 引導期背景不引導：卡在時零聚光燈、只亮已解鎖熱區（回歸守衛）──
    let wp62Page
    try {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 })
      wp62Page = await ctx.newPage()
      await enterFormalCity(wp62Page, "驗收引導")
      if (!(await wp62Page.locator('[data-ui-id="modi_tutorial_bar"]').isVisible().catch(() => false))) {
        throw new Error("第 1 步青禾卡未顯示，無法驗引導期背景")
      }
      const spotlights = await wp62Page.locator('[data-ui-id="tutorial_spotlight"]').count()
      if (spotlights !== 0) throw new Error(`卡顯示時仍有 ${spotlights} 層背景聚光燈`)
      const zoneIds = await wp62Page.evaluate(() =>
        [...document.querySelectorAll("[data-zone-id]")].map((el) => el.getAttribute("data-zone-id")),
      )
      const shouldBeLocked = ["market", "drill", "academy", "stable", "altar", "shrine", "tavern", "workshop"]
      const leaked = shouldBeLocked.filter((id) => zoneIds.includes(id))
      if (leaked.length) throw new Error(`官府 Lv.1 時熱區漏出未解鎖建築：${leaked.join("、")}`)
      // WP-85：第 1 步只開放官府（民居第 6 步「安民收稅」才解鎖）。
      if (!zoneIds.includes("gov") || zoneIds.includes("house")) {
        throw new Error(`第 1 步熱區異常（應僅開 gov、未開 house）：${zoneIds.join("/")}`)
      }
      const guided = await wp62Page.locator('[data-ui-id^="tutorial_zone_"]').count()
      if (guided !== 1) throw new Error(`引導金框應只標 1 個目標，實得 ${guided}`)
      await shot(wp62Page, "20_tutorial_no_spotlight.png", "⑱ 引導卡在時：背景零聚光燈、只亮已解鎖熱區")

      // WP-66：按「明白」——卡退場，聚光燈接手把視線帶到官府；世界層金框同步收起，不留兩層框。
      await wp62Page.locator('[data-ui-id="tutorial_go"]').first().click({ force: true, timeout: 6000 })
      await wp62Page.waitForSelector('[data-ui-id="modi_tutorial_bar"]', { state: "hidden", timeout: 8000 })
      const ackSpot = await wp62Page.locator('[data-ui-id="tutorial_spotlight"]').count()
      if (ackSpot !== 1) throw new Error(`按「明白」後聚光燈層數 ${ackSpot}（應為 1 層指向官府）`)
      const ackZone = await wp62Page.locator('[data-ui-id^="tutorial_zone_"]').count()
      if (ackZone !== 0) throw new Error(`按「明白」後世界層金框仍畫 ${ackZone} 個（與聚光燈重疊）`)
      await shot(wp62Page, "21a_ack_focus_gov.png", "⑱ 按「明白」後：卡退場、聚光燈指官府、世界層金框收起")

      // 第 2 步反向守衛：升完官府就換步，此時卡仍應收起聚光燈、熱區仍全亮（不是只亮當前目標）。
      await wp62Page.locator('[data-zone-id="gov"]').first().dispatchEvent("click", {}, { timeout: 6000 })
      await wp62Page.waitForSelector('[data-ui-id="upgrade_dialog"]', { state: "visible", timeout: 8000 })
      // WP-66：面板開着時，世界層建築金框不得殘留在面板底下。
      const panelZone = await wp62Page.locator('[data-ui-id^="tutorial_zone_"]').count()
      if (panelZone !== 0) throw new Error(`升級面板開着時世界層金框仍殘留 ${panelZone} 個`)
      await shot(wp62Page, "21b_panel_no_world_frame.png", "⑱ 升級面板開着：世界層建築金框收起，只留面板內「確認升級」框")
      await wp62Page.locator('[data-ui-id="upgrade_confirm"]').first().click({ force: true, timeout: 6000 })
      // WP-70：工程進行中，聚光燈不得再催玩家點建築（等完工卡彈回才繼續）。
      const buildingSpot = await wp62Page.locator('[data-ui-id="tutorial_spotlight"]').count()
      if (buildingSpot !== 0) throw new Error(`施工中仍有 ${buildingSpot} 層聚光燈催點建築`)
      const buildingZone = await wp62Page.locator('[data-ui-id^="tutorial_zone_"]').count()
      if (buildingZone !== 0) throw new Error(`施工中世界層仍有 ${buildingZone} 個「★ 指引」金框`)
      // 先把游標移離官府，免得 hover 高亮被誤讀成「仍在引導」。
      await wp62Page.mouse.move(8, 8)
      await sleep(300)
      await shot(wp62Page, "21c_building_no_guide.png", "⑱ 施工中：聚光燈與提示標籤收起，不再催玩家點建築")
      await wp62Page.waitForSelector('[data-ui-id="modi_tutorial_bar"]', { state: "visible", timeout: 12000 })
      await sleep(1200)
      if (await wp62Page.locator('[data-ui-id="tutorial_spotlight"]').count()) throw new Error("第 2 步仍見背景聚光燈")
      const step2Zones = await wp62Page.evaluate(() =>
        [...document.querySelectorAll("[data-zone-id]")].map((el) => el.getAttribute("data-zone-id")),
      )
      // WP-85：第 2 步解鎖官府與農田（2 個熱區）；若日後把 revealedIds 改回「只亮當前目標」，這裡只會剩 farm。
      if (step2Zones.length < 2 || !step2Zones.includes("gov") || !step2Zones.includes("farm")) {
        throw new Error(`第 2 步熱區異常（應含 gov 與 farm，實得 ${step2Zones.length} 個）：${step2Zones.join("/")}`)
      }
      await shot(wp62Page, "21_tutorial_step2_all_unlocked.png", "⑱ 第 2 步：卡在、熱區仍全亮、零聚光燈")
      record("⑱ 引導期背景不引導", true, `第 1 步熱區 ${zoneIds.join("／")}；聚光燈 0；金框 ${guided}；施工中聚光燈 0；第 2 步熱區 ${step2Zones.length} 個仍全亮`)
    } catch (error) {
      record("⑱ 引導期背景不引導", false, String(error).slice(0, 200))
    } finally {
      if (wp62Page) await wp62Page.context().close().catch(() => {})
    }

    // 白屏守衛：城市根節點仍在。
    const cityAlive = await page.locator('[data-zone-id="gov"]').count()
    record("零白屏（城市根節點存活）", cityAlive > 0, `${cityAlive} 個 gov 熱區`)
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

  const shots = readdirSync(OUT).filter((name) => name.endsWith(".png")).sort()
  const passed = results.filter((row) => row.ok).length
  const summary = [
    "## Visual QA（Playwright · 1440×810 · Chromium headless）",
    "",
    `- 截圖：**${shots.length} 張**（artifact \`visual-qa-screenshots\`）`,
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

  // 強制結束：即使 preview／browser 有殘留 handle，都唔會卡住 CI step。
  process.exit(results.some((row) => !row.ok) ? 1 : 0)
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
