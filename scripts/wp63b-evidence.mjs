#!/usr/bin/env node
/**
 * WP-63B：實機體檢六項修復的截圖證據腳本。
 *
 * 逐項以實機（vite preview + Playwright）重現玩家視角，截圖存 docs/evidence/WP63B/：
 *   01 醫館未解鎖完全隱藏　02 醫館 Lv.0 待興建　03 醫館 Lv.1 已建成
 *   04 酒館 Lv.0 待興建只開營建卷宗　05 建成 Lv.1 才開功能面板
 *   06 守禦陣醫館未建時鎖定　07 陣法選定態（已啟用朱砂印）
 *   08 引導徵兵步 Focus 框外鎖掣　09 零聲望酒館 Lv.1 即開第 2 出戰位
 *   10 徵兵營只列已解鎖兵種＋下一解鎖預告
 *
 * 用法：node scripts/wp63b-evidence.mjs
 * 環境變數：QA_WP63B_OUT（截圖輸出，預設 docs/evidence/WP63B）
 */
import { spawn } from "node:child_process"
import { mkdirSync, writeFileSync } from "node:fs"
import { chromium } from "playwright"

const PORT = 4176
const BASE = process.env.QA_WP63B_BASE ?? `http://127.0.0.1:${PORT}/`
const OUT = process.env.QA_WP63B_OUT ?? "docs/evidence/WP63B"
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

const results = []
function record(name, ok, note = "") {
  results.push({ name, ok, note })
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${note ? ` — ${note}` : ""}`)
}

async function waitServer(tries = 80) {
  for (let i = 0; i < tries; i += 1) {
    try {
      const res = await fetch(BASE)
      if (res.ok || res.status === 404) return
    } catch {
      /* 等預覽伺服器起身 */
    }
    await sleep(500)
  }
  throw new Error("preview 未起")
}

async function collapseDev(page) {
  const btn = page.locator('[data-ui-id="dev_console_collapse"]').first()
  if (await btn.isVisible().catch(() => false)) {
    await btn.click().catch(() => {})
    await sleep(220)
  }
}

async function shot(page, name) {
  // 收起開發控制台，免得遮住右半畫面，證據圖要見玩家真視角。
  await collapseDev(page)
  await page.screenshot({ path: `${OUT}/${name}` })
}

async function visible(page, id) {
  return page.locator(`[data-ui-id="${id}"]`).first().isVisible().catch(() => false)
}

async function tap(page, id) {
  const ok = await page.evaluate((uiId) => {
    const el = document.querySelector(`[data-ui-id="${uiId}"]`)
    if (!el) return false
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    return true
  }, id)
  await sleep(180)
  return ok
}

async function tapZone(page, zone) {
  const ok = await page.evaluate((id) => {
    const el = document.querySelector(`[data-zone-id="${id}"]`)
    if (!el) return false
    el.dispatchEvent(new MouseEvent("click", { bubbles: true }))
    return true
  }, zone)
  await sleep(260)
  return ok
}

/** 以最小侵入改寫存檔：只動本次要驗的欄位，其餘原樣保留。 */
async function patchSave(page, patch) {
  await page.evaluate((p) => {
    const box = (key) => {
      const raw = JSON.parse(localStorage.getItem(key) || "null")
      if (!raw) return null
      return raw.state ? raw : { version: 1, state: raw }
    }
    const ibox = box("mogong.internal.v1")
    if (ibox) {
      if (p.levels) Object.assign(ibox.state.levels, p.levels)
      if (p.infirmaryLevel !== undefined) ibox.state.infirmaryLevel = p.infirmaryLevel
      localStorage.setItem("mogong.internal.v1", JSON.stringify(ibox))
    }
    const rbox = box("mogong.general.v1")
    if (rbox) {
      if (p.formationPref) rbox.state.formationPref = p.formationPref
      if (p.tutorial) rbox.state.tutorial = p.tutorial
      if (p.troops) Object.assign(rbox.state.troops, p.troops)
      if (p.zeroTroops) {
        for (const key of Object.keys(rbox.state.troops ?? {})) rbox.state.troops[key] = 0
      }
      if (p.clearedStages) rbox.state.clearedStages = p.clearedStages
      localStorage.setItem("mogong.general.v1", JSON.stringify(rbox))
    }
    if (p.prestige !== undefined) localStorage.setItem("mogong.prestige.v1", JSON.stringify(p.prestige))
    if (p.clearTestUnlock) localStorage.removeItem("mogong.testUnlockAll.v1")
    if (p.clearRecruitQueue) localStorage.removeItem("mogong.recruit.v1")
  }, patch)
  await page.reload({ waitUntil: "domcontentloaded" })
  await page.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
  await page.keyboard.press("Escape").catch(() => {})
  await sleep(600)
}

async function seedHighStock(page) {
  await page.goto(`${BASE}?dev=1`, { waitUntil: "domcontentloaded" })
  await page.waitForSelector('[data-ui-id="game_start_panel"], [data-zone-id="gov"]', { timeout: 30000 }).catch(() => {})
  const skip = page.locator('[data-ui-id="game_start_skip"]').first()
  if (await skip.isVisible().catch(() => false)) await skip.click({ timeout: 5000 }).catch(() => {})
  await page.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
  await page.waitForSelector('[data-ui-id="dev_console"]', { timeout: 15000 }).catch(() => {})
  const seed = page.locator('[data-ui-id="dev_seed_high_stock"]').first()
  if (await seed.isVisible().catch(() => false)) {
    await Promise.all([
      page.waitForNavigation({ waitUntil: "domcontentloaded", timeout: 20000 }).catch(() => {}),
      seed.click({ timeout: 5000 }).catch(() => {}),
    ])
  }
  await page.waitForSelector('[data-zone-id="gov"]', { timeout: 30000 })
  await page.keyboard.press("Escape").catch(() => {})
  await sleep(600)
}

const infirmaryLabel = (page) =>
  page.evaluate(() => {
    const el = document.querySelector('[data-ui-id="v3_infirmary_hotspot"]')
    return el ? el.innerText.replace(/\s+/g, " ").trim() : ""
  })

async function main() {
  mkdirSync(OUT, { recursive: true })
  const preview = spawn(process.execPath, ["node_modules/vite/bin/vite.js", "preview", "--port", String(PORT), "--strictPort"], {
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, BROWSER: "none" },
  })
  let browser
  const pageErrors = []
  try {
    await waitServer()
    browser = await chromium.launch({ args: ["--no-sandbox"] })
    const context = await browser.newContext({ viewport: { width: 1440, height: 810 }, deviceScaleFactor: 1 })
    await context.addInitScript(() => {
      localStorage.setItem("mogong.uiSkin.v1", JSON.stringify("parchment"))
      // 證據圖只取主城本體：出征／終章卡片先標記已讀，不遮畫面。
      localStorage.setItem("mogong.epilogue.v1", "seen")
      localStorage.setItem("mogong.tutorial.outbound.v1", "armed")
      localStorage.setItem("mogong.sect.v1", "closed")
    })
    const page = await context.newPage()
    page.on("pageerror", (error) => pageErrors.push(String(error).slice(0, 160)))
    await seedHighStock(page)
    // 野村已清（記錄）——令「出城」整卡不再彈出，只留主城供截圖。
    await patchSave(page, { clearedStages: ["s_yecun"] })

    // ① 醫館未解鎖：徵兵營 Lv.2 → 熱區與名牌完全不出現
    await patchSave(page, { levels: { barrack: 2 }, infirmaryLevel: 0 })
    const hidden = !(await page.locator('[data-ui-id="v3_infirmary_hotspot"]').count())
    await shot(page, "01_infirmary_hidden.png")
    record("① 醫館未解鎖時熱區與名牌完全隱藏", hidden, hidden ? "徵兵營 Lv.2 無 v3_infirmary_hotspot" : "仍見到醫館熱區")

    // ② 達標（徵兵營 Lv.3）→ Lv.0 待興建
    await patchSave(page, { levels: { barrack: 3 }, infirmaryLevel: 0 })
    const pendingLabel = await infirmaryLabel(page)
    await shot(page, "02_infirmary_pending.png")
    record("② 醫館達標後為「待興建」名牌", pendingLabel.includes("待興建"), pendingLabel)

    // ③ 建成 Lv.1 → 正式名牌與等級
    await patchSave(page, { infirmaryLevel: 1 })
    const builtLabel = await infirmaryLabel(page)
    await shot(page, "03_infirmary_built.png")
    record("③ 醫館建成 Lv.1 後正式顯示", builtLabel.includes("Lv.1"), builtLabel)

    // ④ 酒館 Lv.0 待興建：點熱區只開營建卷宗
    await patchSave(page, { levels: { tavern: 0 } })
    if (await page.locator('[data-zone-id="tavern"]').count()) await tapZone(page, "tavern")
    const upgradeShown = await visible(page, "upgrade_modal")
    const tavernPanelLeak = await visible(page, "tavern_panel")
    await shot(page, "04_tavern_pending.png")
    record("④ 酒館 Lv.0 只開營建卷宗、不開功能面板", upgradeShown && !tavernPanelLeak, `upgrade=${upgradeShown} tavern=${tavernPanelLeak}`)

    // ⑤ 建成 Lv.1 → 才交回酒館功能面板
    await patchSave(page, { levels: { tavern: 2 } })
    if (await page.locator('[data-zone-id="tavern"]').count()) await tapZone(page, "tavern")
    const tavernOpen = await visible(page, "tavern_panel")
    await shot(page, "05_tavern_built.png")
    record("⑤ 酒館建成後開啟功能面板", tavernOpen, tavernOpen ? "tavern_panel 可見" : "面板未開")

    // ⑥ 守禦陣：醫館未建 → 陣勢卡鎖定並顯示書面語提示
    await page.keyboard.press("Escape").catch(() => {})
    await sleep(300)
    await patchSave(page, { infirmaryLevel: 0, formationPref: "balanced" })
    if (await page.locator('[data-zone-id="drill"]').count()) await tapZone(page, "drill")
    const guardLocked = await page.evaluate(() => {
      const card = document.querySelector('[data-pref="guard"], [data-formation-pref="guard"], [data-ui-id*="guard"]')
      const host = card ?? document.querySelector('[data-ui-id="drill_panel"]')
      return host ? host.outerHTML.includes("需先興建醫館") : false
    })
    // 左欄預設把當前陣法展開，守禦陣會被推到摺線下——先捲到守禦陣卡才截圖。
    await page
      .locator('[data-ui-id="drill_pref_guard"]')
      .first()
      .scrollIntoViewIfNeeded()
      .catch(() => {})
    await sleep(260)
    await shot(page, "06_guard_locked.png")
    record("⑥ 醫館未建時守禦陣鎖定並顯示「需先興建醫館（Lv.1）解鎖」", guardLocked, guardLocked ? "卡片顯示鎖定提示" : "未見鎖定提示")

    // ⑦ 醫館 Lv.1 → 守禦陣可套用，卡片帶「已啟用」朱砂印
    await patchSave(page, { infirmaryLevel: 1, formationPref: "guard" })
    if (await page.locator('[data-zone-id="drill"]').count()) await tapZone(page, "drill")
    const sealed = await visible(page, "drill_pref_sealed")
    await shot(page, "07_guard_selected.png")
    record("⑦ 陣法選定態：已啟用朱砂印 + 暗金亮框", sealed, sealed ? "drill_pref_sealed 可見" : "未見選定印")

    // ⑧ 引導徵兵步：Focus 框外控制項鎖定（點關閉掣亦無法關閉）
    await page.keyboard.press("Escape").catch(() => {})
    await sleep(300)
    await patchSave(page, {
      clearTestUnlock: true,
      clearRecruitQueue: true,
      levels: { barrack: 2 },
      tutorial: { step: 8, completed: false, skipped: false },
      zeroTroops: true,
    })
    await page.waitForSelector('[data-ui-id="tutorial_go"]', { state: "visible", timeout: 20000 }).catch(() => {})
    // 引導鎖掣生效後連開發控制台都攔，故先收起控制台，再按「明白」入徵兵營。
    await collapseDev(page)
    // 女俠對話卡（modi_tutorial_bar）在場時世界層一律攔截，需先按「明白」把卡收起，才能點徵兵營熱區。
    await tap(page, "tutorial_go")
    await page.waitForSelector('[data-ui-id="modi_tutorial_bar"]', { state: "hidden", timeout: 8000 }).catch(() => {})
    await sleep(500)
    if (await page.locator('[data-zone-id="barrack"]').count()) await tapZone(page, "barrack")
    if (!(await visible(page, "recruit_panel"))) {
      const box = await page.locator('[data-zone-id="barrack"]').first().boundingBox()
      if (box) await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2)
    }
    await page.waitForSelector('[data-ui-id="recruit_panel"]', { state: "visible", timeout: 15000 }).catch(() => {})
    await sleep(400)
    const recruitOpen = await visible(page, "recruit_panel")
    if (!recruitOpen) {
      const probe = await page.evaluate(() => ({
        ids: [...document.querySelectorAll("[data-ui-id]")]
          .filter((el) => {
            const r = el.getBoundingClientRect()
            return r.width > 0 && r.height > 0
          })
          .map((el) => el.getAttribute("data-ui-id"))
          .filter((id) => /tutorial|modi|lord|prologue|upgrade|recruit|start/i.test(id ?? "")),
        zone: !!document.querySelector('[data-zone-id="barrack"]'),
        tutorial: JSON.parse(localStorage.getItem("mogong.general.v1") ?? "null")?.state?.tutorial ?? null,
        testUnlock: localStorage.getItem("mogong.testUnlockAll.v1"),
      }))
      console.log("PROBE⑧", JSON.stringify(probe))
      await page.screenshot({ path: `${OUT}/_debug_08.png` })
    }
    const sealShown = await visible(page, "recruit_focus_seal")
    const closeDisabled = await page
      .locator('[data-ui-id="recruit_close"]')
      .first()
      .isDisabled()
      .catch(() => false)
    await tap(page, "recruit_close")
    const stillOpen = await visible(page, "recruit_panel")
    await shot(page, "08_tutorial_focus_lock.png")
    record(
      "⑧ 引導徵兵步：焦點朱砂印在、關閉掣被攔截",
      recruitOpen && sealShown && closeDisabled && stillOpen,
      `panel=${recruitOpen} seal=${sealShown} disabled=${closeDisabled} afterClose=${stillOpen}`,
    )

    // ⑨ 零聲望 + 酒館 Lv.2：第 2 出戰位已開（不再卡聲望）
    await patchSave(page, {
      clearTestUnlock: true,
      tutorial: { step: 10, completed: true, skipped: false },
      prestige: 0,
      levels: { tavern: 2, barrack: 3 },
    })
    if (await page.locator('[data-zone-id="tavern"]').count()) await tapZone(page, "tavern")
    const rosterBtn = await tap(page, "tavern_to_roster")
    const rosterOpen = await visible(page, "roster_panel")
    const slotText = await page
      .locator('[data-ui-id="roster_panel"]')
      .first()
      .innerText()
      .catch(() => "")
    await shot(page, "09_zero_prestige_slot2.png")
    record(
      "⑨ 零聲望酒館 Lv.2：第 2 出戰位開放",
      rosterOpen && !slotText.includes("需聲望"),
      `roster=${rosterOpen} 按鈕=${rosterBtn}`,
    )

    // ⑩ 徵兵營 Lv.1：只列刀兵，底部一行下一解鎖預告
    await page.keyboard.press("Escape").catch(() => {})
    await sleep(300)
    await patchSave(page, { levels: { barrack: 1 }, tutorial: { step: 10, completed: true, skipped: false } })
    if (await page.locator('[data-zone-id="barrack"]').count()) await tapZone(page, "barrack")
    const bladeRow = await page.locator('[data-ui-id="recruit-row-blade"]').count()
    const shieldRow = await page.locator('[data-ui-id="recruit-row-shield"]').count()
    const hint = await page
      .locator('[data-ui-id="recruit_next_unlock"]')
      .first()
      .innerText()
      .catch(() => "")
    await shot(page, "10_recruit_unlocked_only.png")
    record("⑩ 徵兵營只列已解鎖兵種＋下一解鎖預告", bladeRow > 0 && shieldRow === 0 && hint.includes("盾兵"), `刀=${bladeRow} 盾=${shieldRow} 預告=${hint.trim()}`)

    record("零 pageerror", pageErrors.length === 0, pageErrors.slice(0, 2).join(" | "))
  } finally {
    await browser?.close().catch(() => {})
    try {
      process.kill(-preview.pid)
    } catch {
      preview.kill()
    }
  }

  const passed = results.filter((row) => row.ok).length
  writeFileSync(
    `${OUT}/README.md`,
    [
      "# WP-63B 實機體檢六項修復 — 截圖證據",
      "",
      `- 產生時間：${new Date().toISOString()}`,
      `- 腳本：\`node scripts/wp63b-evidence.mjs\`（vite preview + Playwright，1440×810，宣紙皮膚）`,
      `- 結果：${passed}/${results.length} 通過`,
      "",
      "| 檢查項 | 結果 | 備註 |",
      "| --- | --- | --- |",
      ...results.map((row) => `| ${row.name} | ${row.ok ? "✅" : "❌"} | ${row.note || ""} |`),
      "",
    ].join("\n"),
    "utf8",
  )
  console.log(`\nWP-63B 證據：${passed}/${results.length} PASS → ${OUT}`)
  if (passed !== results.length) process.exitCode = 1
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
