import { lazy, Suspense, useEffect, useState, useSyncExternalStore, type ReactNode } from "react"
import { STAGE_FILE } from "../../demo/stages.ts"
import {
  INTERNAL_CONFIG,
} from "../../internal/config.ts"
import type { ResourceKey } from "../../internal/types.ts"
import {
  IRON_PER_100,
  RESOURCE_KEYS,
  TROOP_IDS,
  balanceOverrideJson,
  cityBridge,
  consoleRequested,
  hotkeyAction,
  listRecruitJobs,
  overrideDiff,
  readCityRev,
  readOverrides,
  resetOverrides,
  setSeasonOverride,
  subscribeCity,
  subscribeOverrides,
  updateOverrides,
  type TroopId,
} from "../../dev/devOverrides.ts"
import { SEASON_META, SEASONS, getSeasonAt } from "../../config/seasons.ts"
import { STYLE } from "../city/tokens.ts"
import { DevBadFilePanel, DevBoard3DPanel, DevSandboxPanel, DevSimPanel } from "./DevLab.tsx"
import { FacilitiesView } from "./FacilitiesView.tsx"
import { DevSpriteRigPanel } from "./DevSpriteRigPanel.tsx"
import { seedStartProfile } from "../../general/startProfile.ts"
import { purgeRunProgress } from "../../dev/restart.ts"
import { introReplayHref } from "../city/lordIntro.ts"
import { GENERAL_CONFIG } from "../../general/config.ts"
import {
  VFX_FLAGS,
  VFX_FLAG_LABEL,
  getVfxFlags,
  isAllVfxOn,
  setAllVfx,
  setVfxFlag,
  subscribeVfxFlags,
} from "../../config/vfxFlags.ts"
import { isTestUnlockAll, subscribeTestUnlockAll, toggleTestUnlockAll } from "../../config/progression.ts"
import { toggleParchmentUpgradeUi, useUiSkinFlags } from "../../config/uiSkinFlags.ts"

const DevV2B = lazy(() => import("./DevV2B.tsx"))

type V2BTab = "calibrator" | "world" | "qa" | "bundle"
type Tab = "city" | "balance" | "sandbox" | "board3d" | "sim" | "badfile" | "facilities" | "vfx" | "sprite" | V2BTab

function isV2B(tab: Tab): tab is V2BTab {
  return tab === "calibrator" || tab === "world" || tab === "qa" || tab === "bundle"
}

function initialTab(): Tab {
  try {
    const want = new URLSearchParams(window.location.search).get("v2tab")
    if (
      want === "sandbox" ||
      want === "board3d" ||
      want === "sim" ||
      want === "badfile" ||
      want === "facilities" ||
      want === "calibrator" ||
      want === "world" ||
      want === "qa" ||
      want === "bundle"
    ) {
      return want
    }
    return "city"
  } catch {
    return "city"
  }
}

const LIVE: readonly { key: ResourceKey; label: string }[] = [
  { key: "coin", label: "刀幣" },
  { key: "food", label: "糧食" },
  { key: "wood", label: "木材" },
  { key: "iron", label: "生鐵" },
  { key: "stone", label: "石頭" },
  { key: "jade", label: "玉石" },
  { key: "pop", label: "人口" },
]

const TROOP_LABEL: Record<TroopId, string> = {
  blade: "刀兵",
  halberd: "戟兵",
  bow: "弓兵",
  shield: "盾兵",
  cavalry: "騎兵",
  scholar: "學者",
  beast: "神獸",
}

const START_LABEL: Record<ResourceKey, string> = {
  pop: "人口",
  jade: "玉石",
  coin: "刀幣",
  food: "糧食",
  wood: "木材",
  iron: "生鐵",
  stone: "石頭",
}

/** 預設不進 DOM。?dev=1、Ctrl+Shift+D、反引號才掛上。 */
export function DevConsoleGate() {
  const [open, setOpen] = useState(() => {
    try {
      return consoleRequested(window.location.search)
    } catch {
      return false
    }
  })
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target
      const tag = target instanceof HTMLElement ? target.tagName : ""
      if (hotkeyAction({ ctrlKey: event.ctrlKey, shiftKey: event.shiftKey, key: event.key, code: event.code, targetTag: tag }) !== "toggle") {
        return
      }
      event.preventDefault()
      setOpen((value) => !value)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])
  if (!open) return null
  return <DevConsole />
}

function DevConsole() {
  const skin = useUiSkinFlags()
  const bag = useSyncExternalStore(subscribeOverrides, readOverrides, readOverrides)
  const cityRev = useSyncExternalStore(subscribeCity, readCityRev, readCityRev)
  const [tab, setTab] = useState<Tab>(initialTab)
  const [collapsed, setCollapsed] = useState(false)
  const [drawFocus, setDrawFocus] = useState(false)
  const [note, setNote] = useState("")
  const vfxLive = useSyncExternalStore(subscribeVfxFlags, getVfxFlags)
  const unlockAll = useSyncExternalStore(subscribeTestUnlockAll, isTestUnlockAll, isTestUnlockAll)
  const [fallback, setFallback] = useState("")
  useEffect(() => {
    const onDraw = (event: Event) => {
      const detail = (event as CustomEvent<{ on?: boolean }>).detail
      setDrawFocus(Boolean(detail?.on))
    }
    window.addEventListener("mogong:calibrator-draw", onDraw)
    return () => window.removeEventListener("mogong:calibrator-draw", onDraw)
  }, [])
  const bridge = cityBridge()
  void cityRev

  async function copyDiff() {
    const text = JSON.stringify(overrideDiff(), null, 2)
    try {
      await navigator.clipboard.writeText(text)
      setFallback("")
      setNote(text === "{}" ? "沒有差異" : "已複製差異")
    } catch {
      setFallback(text)
      setNote("無法寫入剪貼簿，請選取下方文字")
    }
  }

  function downloadBalance() {
    const text = balanceOverrideJson()
    const blob = new Blob([text], { type: "application/json;charset=utf-8" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = "balance-override.json"
    link.click()
    URL.revokeObjectURL(url)
    setNote("已下載 balance-override.json")
  }

  if (collapsed && !drawFocus) {
    return (
      <button
        type="button"
        data-ui-id="dev_console_tab"
        onClick={() => setCollapsed(false)}
        style={{
          position: "fixed",
          right: 0,
          top: "40%",
          zIndex: 80,
          writingMode: "vertical-rl",
          background: STYLE.border,
          color: STYLE.gold,
          border: `1px solid ${STYLE.gold}`,
          padding: "12px 6px",
          cursor: "pointer",
          fontFamily: STYLE.fontTitle,
          fontSize: 13,
        }}
      >
        開發控制台
      </button>
    )
  }

  const timescale = bag?.timescale ?? 1
  const drillExp = bag?.drillExp ?? 12
  const winMult = bag?.winExpMultiplier ?? 1
  const morale = bag?.moraleThreshold ?? 0.5
  const ironOn = bag?.iron?.on ?? false
  const ironRatio = bag?.iron?.ratio ?? 1
  const jobs = listRecruitJobs()
  const slots = bridge ? bridge.slots().filter((slot) => slot.kind) : []

  return (
    <aside
      data-ui-id="dev_console"
      style={{
        position: "fixed",
        top: 0,
        right: 0,
        bottom: 0,
        width: drawFocus ? 0 : tab === "sandbox" || isV2B(tab) ? 460 : 380,
        zIndex: 80,
        overflowY: "auto",
        pointerEvents: drawFocus ? "none" : "auto",
        borderLeft: drawFocus ? "none" : `2px solid ${STYLE.gold}`,
        visibility: drawFocus ? "hidden" : "visible",
        background: STYLE.panel,
        color: STYLE.text,
        boxSizing: "border-box",
        fontFamily: STYLE.fontValue,
        fontSize: 12,
        lineHeight: 1.5,
      }}
    >
      <header
        style={{
          position: "sticky",
          top: 0,
          background: STYLE.border,
          padding: "10px 12px",
          display: "flex",
          flexWrap: "wrap",
          gap: 6,
          alignItems: "center",
          zIndex: 1,
        }}
      >
        <strong style={{ color: STYLE.gold, fontFamily: STYLE.fontTitle, fontSize: 14, marginRight: "auto" }}>
          開發控制台 · V1＋V2A＋V2B
        </strong>
        <button type="button" style={chip(true)} onClick={() => { resetOverrides(); setNote("係數已恢復預設") }}>
          恢復預設
        </button>
        <button type="button" style={chip(false)} onClick={() => void copyDiff()}>
          複製差異
        </button>
        <button
          type="button"
          data-ui-id="dev_seed_high_stock"
          style={chip(true)}
          title="資源各 60,000（刀幣 30,000）、七兵種齊 3,961、核心建築跳級；會覆寫現有存檔並重載"
          onClick={() => {
            seedStartProfile("dev", GENERAL_CONFIG, INTERNAL_CONFIG)
            window.location.reload()
          }}
        >
          高庫存開局
        </button>
        <button
          type="button"
          data-ui-id="dev_restart_run"
          style={chip(false)}
          title="清走本局進度（存檔、引導、卷宗、已破關卡、城池事件冷卻等）並重載到立號畫面；音量、戰速、特效、校準器、測試全開等偏好保留"
          onClick={() => {
            const removed = purgeRunProgress(localStorage)
            setNote(`已清 ${removed.length} 項本局進度，重開新局……`)
            // WP-69：重開局要重播開場燃燒轉場；帶 `?intro=1` 繞過 dev 不自動播的保護。
            window.location.assign(introReplayHref(window.location.href))
          }}
        >
          重開新局
        </button>
        <button
          type="button"
          data-ui-id="dev_test_unlock_all_toggle"
          style={chip(unlockAll)}
          title="四階段測試一鍵全開：與主城右上角按鈕共用同一狀態，關閉即恢復真實階段判定"
          onClick={() => {
            const next = toggleTestUnlockAll()
            setNote(next ? "測試全開：開（全設施／七兵種／4 武將位）" : "測試全開：關")
          }}
        >
          {unlockAll ? "解 · 測試全開：開" : "鎖 · 測試全開：關"}
        </button>
        <button
          type="button"
          data-ui-id="dev_parchment_skin_toggle"
          style={chip(skin.parchmentUpgradeUi)}
          title="WP-54A：建築升級面板羊皮紙新版／經典原版，一切即時生效"
          onClick={() => {
            const on = toggleParchmentUpgradeUi()
            setNote(on ? "建築升級介面：羊皮紙新版" : "建築升級介面：經典原版")
          }}
        >
          {skin.parchmentUpgradeUi ? "羊皮紙新版：開" : "羊皮紙新版：關"}
        </button>
        <button
          type="button"
          data-ui-id="dev_console_collapse"
          style={chip(false)}
          title="收起控制台（右側豎排「控制台」按回展開；亦可 Ctrl+Shift+D 或 ` 鍵）"
          onClick={() => setCollapsed(true)}
        >
          收合
        </button>
        <span style={{ flexBasis: "100%", color: STYLE.textMuted }}>?dev=1 · Ctrl+Shift+D · `　{note}</span>
        {fallback ? (
          <textarea readOnly value={fallback} style={{ flexBasis: "100%", minHeight: 72, background: STYLE.panelRaise, color: STYLE.text }} />
        ) : null}
      </header>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, padding: "8px 12px 0" }}>
        <button type="button" style={chip(tab === "city")} onClick={() => setTab("city")}>
          內政與時間
        </button>
        <button type="button" style={chip(tab === "balance")} onClick={() => setTab("balance")}>
          數值平衡係數
        </button>
        <button type="button" style={chip(tab === "sandbox")} onClick={() => setTab("sandbox")}>
          戰棋沙盒
        </button>
        <button type="button" style={chip(tab === "board3d")} onClick={() => setTab("board3d")}>
          2.5D
        </button>
        <button type="button" style={chip(tab === "sim")} onClick={() => setTab("sim")}>
          AI 壓測
        </button>
        <button type="button" data-ui-id="dev_tab_facilities" style={chip(tab === "facilities")} onClick={() => setTab("facilities")}>
          設施
        </button>
        <button type="button" style={chip(tab === "badfile")} onClick={() => setTab("badfile")}>
          壞檔
        </button>
        <button type="button" data-ui-id="dev_tab_vfx" style={chip(tab === "vfx")} onClick={() => setTab("vfx")}>
          演出特效
        </button>
        <button type="button" data-ui-id="dev_tab_sprite" style={chip(tab === "sprite")} onClick={() => setTab("sprite")}>
          兵種序列幀
        </button>
        <button type="button" style={chip(tab === "calibrator")} onClick={() => setTab("calibrator")}>
          主城校準
        </button>
        <button type="button" style={chip(tab === "world")} onClick={() => setTab("world")}>
          大地圖
        </button>
        <button type="button" style={chip(tab === "qa")} onClick={() => setTab("qa")}>
          音效與框
        </button>
        <button type="button" style={chip(tab === "bundle")} onClick={() => setTab("bundle")}>
          除錯包
        </button>
      </div>

      {tab === "sandbox" ? (
        <div style={{ padding: 12 }}>
          <DevSandboxPanel initialStage={(() => {
            try {
              return new URLSearchParams(window.location.search).get("sbx") ?? undefined
            } catch {
              return undefined
            }
          })()} />
        </div>
      ) : null}
      {tab === "board3d" ? (
        <div style={{ padding: 12 }}>
          <DevBoard3DPanel />
        </div>
      ) : null}
      {tab === "sim" ? (
        <div style={{ padding: 12 }}>
          <DevSimPanel />
        </div>
      ) : null}
      {tab === "vfx" ? (
        <div style={{ padding: 12, display: "flex", flexDirection: "column", gap: 8 }}>
          <p style={{ color: STYLE.textMuted, margin: 0 }}>
            五個開關互相獨立；全關即回到原版渲染（零殘留）。設定即時生效並持久保存。
          </p>
          <button
            type="button"
            data-ui-id="vfx_master_toggle"
            style={chip(!isAllVfxOn(vfxLive))}
            onClick={() => {
              setAllVfx(!isAllVfxOn(vfxLive))
              setNote(isAllVfxOn(getVfxFlags()) ? "演出：華麗" : "演出：經典原版")
            }}
          >
            {isAllVfxOn(vfxLive) ? "一鍵切換：經典原版（全關）" : "一鍵切換：華麗演出（全開）"}
          </button>
          {VFX_FLAGS.map((flag) => (
            <label key={flag} data-ui-id={`vfx_flag_${flag}`} style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <input
                type="checkbox"
                checked={vfxLive[flag] !== false}
                onChange={(event) => {
                  setVfxFlag(flag, event.target.checked)
                }}
              />
              <span>{VFX_FLAG_LABEL[flag]}</span>
              <span style={{ color: STYLE.textMuted }}>{flag}</span>
            </label>
          ))}
        </div>
      ) : null}
      {tab === "sprite" ? (
        <div style={{ padding: 12 }}>
          <DevSpriteRigPanel />
        </div>
      ) : null}
      {tab === "facilities" ? (
        <FacilitiesView />
      ) : tab === "badfile" ? (
        <div style={{ padding: 12 }}>
          <DevBadFilePanel />
        </div>
      ) : null}
      {isV2B(tab) ? (
        <div style={{ padding: 12 }}>
          <Suspense fallback={<p style={{ color: STYLE.textMuted }}>載入開發工具…</p>}>
            <DevV2B tab={tab} />
          </Suspense>
        </div>
      ) : null}

      {tab === "city" ? (
        <div style={{ padding: 12 }}>
          {!bridge ? <p style={{ color: STYLE.cinnabar }}>主城未開啟。資源、隊列與離線要在主城頁操作；係數仍可在另一頁改。</p> : null}
          {LIVE.map((row) => {
            const value = bridge ? Math.floor(bridge.resources()[row.key]) : 0
            return (
              <div key={row.key} style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 6 }}>
                <span style={{ width: 36 }}>{row.label}</span>
                <span style={{ width: 88, color: STYLE.gold }}>{bridge ? value : "—"}</span>
                <button type="button" style={chip(false)} disabled={!bridge} onClick={() => bridge?.addResource(row.key, 10000)}>
                  +10000
                </button>
                <button type="button" style={chip(false)} disabled={!bridge} onClick={() => bridge?.setResource(row.key, 0)}>
                  清空
                </button>
                <LiveSet disabled={!bridge} onCommit={(next) => bridge?.setResource(row.key, next)} />
              </div>
            )
          })}

          <div data-ui-id="dev_jade_quick" style={{ display: "flex", gap: 6, alignItems: "center", margin: "2px 0 8px" }}>
            <span style={{ width: 36 }}>玉石</span>
            <button type="button" style={chip(false)} disabled={!bridge} onClick={() => bridge?.addResource("jade", 100)}>
              +100 玉
            </button>
            <button type="button" style={chip(false)} disabled={!bridge} onClick={() => bridge?.addResource("jade", 1000)}>
              +1,000 玉
            </button>
            <button type="button" style={chip(false)} disabled={!bridge} onClick={() => bridge?.addResource("jade", 10000)}>
              +10,000 玉
            </button>
            <span style={{ color: STYLE.textMuted }}>測試秒完佇列／重金尋訪／寶庫兌換用</span>
          </div>

          <Row label="時間倍率" dirty={bag?.timescale !== undefined}>
            <input
              type="range"
              min={1}
              max={100}
              step={1}
              value={timescale}
              onChange={(event) => updateOverrides({ timescale: Number(event.target.value) })}
              style={{ width: "100%" }}
            />
            <span>{timescale}×</span>
            <span style={{ display: "flex", gap: 4 }}>
              {[1, 10, 60, 100].map((value) => (
                <button key={value} type="button" style={chip(timescale === value)} onClick={() => updateOverrides({ timescale: value })}>
                  {value}×
                </button>
              ))}
            </span>
          </Row>

          <p style={{ margin: "8px 0 4px", color: STYLE.textMuted }}>
            建造隊列 {slots.length}　徵兵隊列 {jobs.length}
            {jobs.length === 0 ? "（現行徵兵即時入帳）" : ""}
          </p>
          {slots.map((slot) => (
            <p key={slot.id} style={{ margin: 0 }}>
              {slot.label}　{slot.status === "building" ? "建造中" : slot.status}　剩 {Math.ceil(slot.remaining)} 秒
            </p>
          ))}
          <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
            <button type="button" style={chip(true)} disabled={!bridge} onClick={() => bridge?.finishBuild()}>
              完成建造隊列
            </button>
            <button type="button" style={chip(true)} disabled={!bridge} onClick={() => bridge?.finishRecruit()}>
              完成徵兵隊列
            </button>
          </div>

          <p style={{ margin: "12px 0 4px", color: STYLE.textMuted }}>模擬離線（直接結算產出，不受 120 秒門檻限制）</p>
          <div style={{ display: "flex", gap: 6 }}>
            <button type="button" style={chip(false)} disabled={!bridge} onClick={() => bridge?.simulateOffline(10 * 60)}>
              +10 分
            </button>
            <button type="button" style={chip(false)} disabled={!bridge} onClick={() => bridge?.simulateOffline(2 * 3600)}>
              +2 小時
            </button>
            <button type="button" style={chip(false)} disabled={!bridge} onClick={() => bridge?.simulateOffline(12 * 3600)}>
              +12 小時
            </button>
          </div>

          <p style={{ margin: "12px 0 4px", color: STYLE.textMuted }}>
            天時四季覆寫：{SEASON_META[getSeasonAt(Date.now(), bag?.season ?? null)].title}
            {bag?.season ? "（開發覆寫中）" : "（自動 6 小時輪換）"}
          </p>
          <div data-ui-id="dev_season_controls" style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
            <button
              type="button"
              data-ui-id="dev_season_auto"
              style={chip(!bag?.season)}
              onClick={() => {
                setSeasonOverride(null)
                setNote("天時已恢復自動輪換")
              }}
            >
              恢復自動輪換
            </button>
            {SEASONS.map((season) => (
              <button
                key={season}
                type="button"
                data-ui-id={`dev_season_${season}`}
                style={chip(bag?.season === season)}
                onClick={() => {
                  setSeasonOverride(season)
                  setNote(`天時已切換至 ${SEASON_META[season].title}`)
                }}
              >
                {SEASON_META[season].shortName}·{SEASON_META[season].subtitle}
              </button>
            ))}
          </div>

          {(() => {
            const evStatus = bridge?.cityEventStatus?.()
            const remainMin = evStatus ? Math.ceil(evStatus.cooldownRemainMs / 60000) : 0
            return (
              <div data-ui-id="dev_city_event_controls" style={{ marginTop: 12 }}>
                <p style={{ margin: "0 0 4px", color: STYLE.textMuted }}>
                  主城奇遇測試：
                  {evStatus
                    ? `${evStatus.pavilionReady ? `亭院 Lv.${evStatus.pavilionLevel}` : "亭院未建（須 Lv.1 開放）"} · ${remainMin > 0 ? `冷卻餘 ${remainMin} 分` : "冷卻就緒"} · 生效增益 ${evStatus.activeBuffCount}`
                    : "主城未掛載"}
                </p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  <button
                    type="button"
                    data-ui-id="dev_event_trigger"
                    style={chip(true)}
                    disabled={!bridge?.triggerCityEvent}
                    onClick={() => {
                      const res = bridge?.triggerCityEvent?.()
                      if (!res) return
                      setNote(res.ok ? `已觸發奇遇：${res.title ?? ""}` : res.reason ?? "無法觸發奇遇")
                    }}
                  >
                    強制觸發符合條件奇遇
                  </button>
                  <button
                    type="button"
                    data-ui-id="dev_event_reset_cd"
                    style={chip(false)}
                    disabled={!bridge?.resetCityEventCooldown}
                    onClick={() => {
                      bridge?.resetCityEventCooldown?.()
                      setNote("奇遇冷卻已重置（可立即觸發）")
                    }}
                  >
                    重置奇遇冷卻
                  </button>
                </div>
              </div>
            )
          })()}

          {(() => {
            const ngStatus = bridge?.northGateStatus?.()
            const remainMin = ngStatus ? Math.ceil(ngStatus.cooldownRemainMs / 60000) : 0
            return (
              <div data-ui-id="dev_northgate_controls" style={{ marginTop: 12 }}>
                <p style={{ margin: "0 0 4px", color: STYLE.textMuted }}>
                  北門駐防警戒測試：
                  {ngStatus
                    ? `${ngStatus.tierLabel}（駐兵 ${ngStatus.garrisonTotal} · 勳章 ${ngStatus.medals}）· ${remainMin > 0 ? `冷卻餘 ${remainMin} 分` : "冷卻就緒"}`
                    : "主城未掛載"}
                </p>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  <button
                    type="button"
                    data-ui-id="dev_northgate_trigger_siege"
                    style={chip(true)}
                    disabled={!bridge?.triggerNorthGateSiege}
                    onClick={() => {
                      const res = bridge?.triggerNorthGateSiege?.()
                      if (!res) return
                      setNote(res.ok ? "已強制觸發北門告急（即時守城戰）" : res.reason ?? "無法觸發北門告急")
                    }}
                  >
                    強制觸發北門告急
                  </button>
                  <button
                    type="button"
                    data-ui-id="dev_northgate_trigger_patrol"
                    style={chip(true)}
                    disabled={!bridge?.triggerNorthGatePatrol}
                    onClick={() => {
                      const res = bridge?.triggerNorthGatePatrol?.()
                      if (!res) return
                      setNote(res.ok ? `已強制觸發巡城攔截：${res.title ?? ""}` : res.reason ?? "無法觸發巡城攔截")
                    }}
                  >
                    強制觸發巡城攔截
                  </button>
                  <button
                    type="button"
                    data-ui-id="dev_northgate_reset_cd"
                    style={chip(false)}
                    disabled={!bridge?.resetNorthGateCooldown}
                    onClick={() => {
                      bridge?.resetNorthGateCooldown?.()
                      setNote("北門警戒冷卻已重置（120 分鐘已就緒）")
                    }}
                  >
                    重置北門冷卻
                  </button>
                </div>
              </div>
            )
          })()}
        </div>
      ) : tab === "balance" ? (
        <div style={{ padding: 12 }}>
          <p style={{ margin: "0 0 8px", color: STYLE.textMuted }}>六項係數。改起始資源後要按「開新局」才寫進存檔。</p>
          {RESOURCE_KEYS.map((key) => {
            const value = bag?.start?.[key] ?? INTERNAL_CONFIG.start[key]
            const dirty = bag?.start?.[key] !== undefined
            return (
              <Row key={key} label={`起始${START_LABEL[key]}`} dirty={dirty}>
                <input
                  type="number"
                  min={0}
                  value={value}
                  onChange={(event) => updateOverrides({ start: { [key]: Number(event.target.value) } })}
                  style={fieldStyle(dirty)}
                />
              </Row>
            )
          })}
          <button type="button" style={chip(true)} disabled={!bridge} onClick={() => bridge?.newGame()}>
            以此開新局
          </button>

          <Row label="生鐵消耗" dirty={bag?.iron !== undefined}>
            <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <input
                type="checkbox"
                checked={ironOn}
                onChange={(event) => updateOverrides({ iron: { on: event.target.checked, ratio: ironRatio } })}
              />
              <span>{ironOn ? "開啟" : "關閉"}</span>
            </label>
            <span>比例 {ironRatio}</span>
            <input
              type="range"
              min={0}
              max={3}
              step={0.1}
              value={ironRatio}
              onChange={(event) => updateOverrides({ iron: { on: ironOn, ratio: Number(event.target.value) } })}
              style={{ width: "100%" }}
            />
            <span>
              每 100 騎 {Math.round(IRON_PER_100.cavalry * ironRatio)}　每 100 盾 {Math.round(IRON_PER_100.shield * ironRatio)}
              {ironOn ? "" : "（未開啟，實扣 0）"}
            </span>
          </Row>

          <p style={{ margin: "8px 0 4px", color: STYLE.gold }}>七兵種費用倍率（刀幣與糧食，人口仍為 1）</p>
          {TROOP_IDS.map((id) => {
            const value = bag?.unitCost?.[id] ?? 1
            const dirty = bag?.unitCost?.[id] !== undefined
            return (
              <Row key={id} label={TROOP_LABEL[id]} dirty={dirty}>
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  value={value}
                  onChange={(event) => updateOverrides({ unitCost: { [id]: Number(event.target.value) } })}
                  style={fieldStyle(dirty)}
                />
              </Row>
            )
          })}

          <Row label="點兵校場經驗（每小時）" dirty={bag?.drillExp !== undefined}>
            <input
              type="number"
              min={0}
              step={0.1}
              value={drillExp}
              onChange={(event) => updateOverrides({ drillExp: Number(event.target.value) })}
              style={fieldStyle(bag?.drillExp !== undefined)}
            />
            <button type="button" style={chip(false)} onClick={() => updateOverrides({ drillExp: 12 })}>
              對齊規格（每小時 12）
            </button>
          </Row>

          <Row label="勝場經驗倍率" dirty={bag?.winExpMultiplier !== undefined}>
            <input
              type="number"
              min={0}
              step={0.1}
              value={winMult}
              onChange={(event) => updateOverrides({ winExpMultiplier: Number(event.target.value) })}
              style={fieldStyle(bag?.winExpMultiplier !== undefined)}
            />
            <span>
              有效 winExpPerEnemy {trimNumber(STAGE_FILE.settle.winExpPerEnemy * winMult)}（基礎 {STAGE_FILE.settle.winExpPerEnemy}）
            </span>
            <button
              type="button"
              style={chip(false)}
              onClick={() => updateOverrides({ winExpMultiplier: 4 / STAGE_FILE.settle.winExpPerEnemy })}
            >
              建議係數 4
            </button>
          </Row>

          <Row label="棋盤人數傷害權重（已停用）" dirty={false}>
            <input type="range" min={0} max={0} step={1} value={0} disabled style={{ width: "100%" }} />
            <span>
              P0 起固定 1：傷害公式本身已按攻擊方人數縮放，再乘一次會變成「人數 × 人數」。舊存檔值一律忽略。
            </span>
          </Row>

          <Row label="士氣懲罰門檻（≤50%）" dirty={bag?.moraleThreshold !== undefined}>
            <input
              type="range"
              min={0}
              max={0.5}
              step={0.05}
              value={morale}
              onChange={(event) => updateOverrides({ moraleThreshold: Number(event.target.value) })}
              style={{ width: "100%" }}
            />
            <span>
              {Math.round(morale * 100)}%　存活比例低於此值才降為 0.9。50% 等於棋盤現況；調低則較晚懲罰。回合 5 以內仍不懲罰。
            </span>
          </Row>

          <button type="button" style={{ ...chip(true), marginTop: 8 }} onClick={downloadBalance}>
            匯出 balance-override.json
          </button>
        </div>
      ) : null}
    </aside>
  )
}

function LiveSet({ disabled, onCommit }: { disabled: boolean; onCommit: (value: number) => void }) {
  const [draft, setDraft] = useState("")
  return (
    <form
      style={{ display: "flex", gap: 4 }}
      onSubmit={(event) => {
        event.preventDefault()
        const next = Number(draft)
        if (!Number.isFinite(next)) return
        onCommit(next)
        setDraft("")
      }}
    >
      <input
        aria-label="設定為"
        inputMode="numeric"
        placeholder="設定"
        disabled={disabled}
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        style={{ width: 64, background: STYLE.panelRaise, color: STYLE.text, border: `1px solid ${STYLE.queued}` }}
      />
      <button type="submit" style={{ background: STYLE.panelRaise, color: STYLE.text, border: `1px solid ${STYLE.gold}`, cursor: "pointer" }} disabled={disabled}>
        設定
      </button>
    </form>
  )
}

function Row({ label, dirty, children }: { label: string; dirty?: boolean; children: ReactNode }) {
  return (
    <div
      style={{
        display: "block",
        margin: "8px 0",
        padding: "4px 6px",
        background: dirty ? STYLE.panelRaise : "transparent",
        boxShadow: dirty ? `inset 3px 0 0 ${STYLE.complete}` : "none",
      }}
    >
      <span style={{ display: "flex", justifyContent: "space-between", color: dirty ? STYLE.complete : STYLE.textMuted }}>
        <span>{label}</span>
        {dirty ? <span>已改</span> : null}
      </span>
      {children}
    </div>
  )
}

function chip(active: boolean) {
  return {
    background: active ? STYLE.gold : STYLE.panelRaise,
    color: active ? STYLE.border : STYLE.text,
    border: `1px solid ${STYLE.gold}`,
    padding: "3px 8px",
    fontSize: 12,
    cursor: "pointer" as const,
  }
}

function fieldStyle(dirty: boolean) {
  return {
    width: "100%",
    boxSizing: "border-box" as const,
    background: STYLE.panel,
    color: dirty ? STYLE.complete : STYLE.text,
    border: `1px solid ${dirty ? STYLE.complete : STYLE.queued}`,
  }
}

function trimNumber(value: number): string {
  return String(Math.round(value * 1000) / 1000)
}
