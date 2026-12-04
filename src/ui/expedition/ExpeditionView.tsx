import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { STYLE } from "../city/tokens.ts"
import { PaneBoundary } from "../PaneBoundary.tsx"
import { playBgm } from "../../audio/audioManager.ts"
import { ExpeditionBoard } from "../BattleView.tsx"
import type { FieldId } from "../../art/manifest.ts"
import { fieldSprites } from "../../art/manifest.ts"
import { InvasionCurtain, curtainTotal } from "../battle/InvasionCurtain.tsx"
import { autoTurn, createBoard, type BoardState } from "../../combat/board.ts"
import { addPrestige, facilityLevel } from "../../config/facilities.ts"
import {
  LEGACY_CLEARED_KEY,
  firstClearPrestigeOf,
  markStageCleared,
  mergeLegacyCleared,
  stagePrestigeGain,
} from "../../city/prestigeTrack.ts"
import { towerAura } from "../../config/scenic.ts"
import { codexAuraOf } from "../../config/codexAura.ts"
import { grantItems } from "../../general/treasury.ts"
import { GENERAL_CONFIG } from "../../general/config.ts"
import { INTERNAL_CONFIG } from "../../internal/config.ts"
import { troopRows } from "../../general/engine.ts"
import { buildSquads } from "../../demo/squads.ts"
import { aggregateTech } from "../../config/techTree.ts"
import { settleBattle } from "../../demo/settle.ts"
import type { SettleReport, Stage, StageFile } from "../../demo/types.ts"
import { addDrops, dropRateMultOf, lootOf, pityLabel, rollStageDrops, seedOf } from "../../engine/lootTable.ts"
import { VictorySealOverlay } from "../battle/CinemaOverlay.tsx"
import { lootBeamOf } from "../../vfx/ritual.ts"
import { frameOf } from "../../art/items.ts"
import { gearOf, SLOT_LABEL, TIER_LABEL } from "../../config/equipment30.ts"
import type { RosterState } from "../../general/types.ts"
import type { InternalState } from "../../internal/types.ts"

type Settled = {
  roster: RosterState
  internal: InternalState
  report: SettleReport
  /** WP-21B：本場掉落（eid），只勝場結算。 */
  drops?: string[]
  pityAfter?: number
  pityTriggered?: boolean
  /** WP-27C：本場是否該關首通（首通聲望已入帳）。 */
  firstClear?: boolean
}

/** B7 §2.2–2.5：出征 → 12×8 手動棋盤 → 戰後結算 → 回城。全程不重整頁面。 */
/** WP-22／WP-25：五關對應戰場地貌；未知關卡退回野村。 */
const FIELD_OF_STAGE: Record<string, FieldId> = {
  s_yecun: "yecun",
  s_shankou: "shankou",
  s_qinying: "qinying",
  s_hangu: "hangu",
  s_xianyang: "xianyang",
  s_linzi: "linzi",
  s_chuishui: "chuishui",
  s_queu: "queu",
  s_julu: "julu",
  s_moshou: "moshou",
}

export function ExpeditionView({
  stage,
  file,
  roster,
  internal,
  onApply,
  onGoDrill,
  onClose,
  onRetry,
  autoResolve = false,
  onLog,
}: {
  stage: Stage
  file: StageFile
  roster: RosterState
  internal: InternalState
  onApply: (result: Settled) => void
  /** HOTFIX：未編隊時回城開點兵校場（一鍵自動編隊）。 */
  onGoDrill?: () => void
  onClose: () => void
  /** P0：結算畫面「再戰此關」——父層用 key 重開同一關。 */
  onRetry?: () => void
  /** WP-37A：一鍵掃蕩——不進棋盤，headless 跑完整場後直接出戰報。 */
  autoResolve?: boolean
  onLog: (message: string) => void
}) {
  // 出征一開始就把陣容與內政快照凍結：戰後回寫會清空點兵校場，
  // 若用即時 props 重算 buildSquads，結算畫面會誤判 empty-formation。
  const [entry] = useState(() => ({ roster, internal }))
  // WP-21：寶塔（墨家鎮城塔）全軍光環——防禦按級加成、暴擊交棋盤擲骰。
  const aura = useMemo(() => {
    const tech = aggregateTech(entry.roster.tech)
    const tower = towerAura(facilityLevel(entry.internal.levels, "shrine"))
    // WP-35A-2-D：墨家典籍光環（每 10 將 +2% 攻、每齊一階裝備 +2% 防）與寶塔光環同路徑相乘／相加。
    const codex = codexAuraOf(entry.roster)
    return {
      crit: tower.crit,
      defBonus: tower.defBonus + codex.defBonus,
      atkBonus: codex.atkBonus,
      tech: { bowAtk: tech.bowAtk, cavalryAtk: tech.cavalryAtk, beastAtk: tech.beastAtk, shieldDef: tech.shieldDef },
    }
  }, [entry])
  const built = useMemo(() => buildSquads(entry.roster, GENERAL_CONFIG, stage, file, aura), [entry, stage, file, aura])
  const before = useMemo(
    () => ({
      rows: troopRows(entry.roster, GENERAL_CONFIG),
      coin: Math.floor(entry.internal.resources.coin),
      levels: entry.roster.generals.map((item) => ({ id: item.id, name: item.name, level: item.level })),
    }),
    [entry],
  )
  const [settled, setSettled] = useState<Settled | null>(null)
  const leaveToCity = () => {
    playBgm("city")
    onClose()
  }
  const leaveToDrill = () => {
    playBgm("strategy")
    onGoDrill?.()
  }
  /** WP-31：戰場場景由本層獨佔——出征即切 battle／boss_siege，離場回主城。 */
  useEffect(() => {
    // S9 巨鹿／S10 墨守（level 16／20）與北門烽火屬 boss 場；其餘一般戰鬥。
    playBgm(stage.id === "s_julu" || stage.id === "s_moshou" || stage.level >= 16 ? "boss_siege" : "battle")
    return () => {
      playBgm("city")
    }
  }, [stage.id, stage.level])
  useEffect(() => {
    if (!settled) return
    playBgm(settled.report.outcome === "win" ? "victory" : "defeat")
  }, [settled])
  // P0 白屏防護：結算計算本身若拋錯（空欄位／存檔壞），不可成頁死白，改為顯示可返回主城的告示。
  const [settleError, setSettleError] = useState<string | null>(null)
  // WP-26 第 0 項：入場 1 秒黑幕（?dev=1 快轉）。只擋視覺，棋盤照樣預載。
  // WP-37A：掃蕩無須黑幕，入了即算。
  const [curtain, setCurtain] = useState(() => !autoResolve)

  function finish(board: BoardState) {
    try {
    const result = settleBattle({
      board,
      roster: entry.roster,
      internal: entry.internal,
      config: GENERAL_CONFIG,
      internalConfig: INTERNAL_CONFIG,
      stage,
      file,
      deployed: built.deployed,
    })
    // WP-20c：戰後回寫武將精神力（技能消耗／戰魂光環每回合回 2 都記在棋盤上的 general）。
    const spirits: Record<string, number> = {}
    for (const unit of board.units) {
      if (unit.general) spirits[unit.general.id] = Math.max(0, Math.round(unit.general.spirit ?? 0))
    }
    let patched: Settled = { ...result, roster: { ...result.roster, spirit: { ...(result.roster.spirit ?? {}), ...spirits } } }

    // WP-21B：勝場結算掉寶（一般 0.65×倍率／Boss 必掉／20 場保底）。敗退與撤退不掉。
    if (result.report.outcome === "win") {
      const bag = lootOf(patched.roster)
      const roll = rollStageDrops({
        stageId: stage.id,
        boss: stage.enemy.some((draft) => draft.type === "beast"),
        pity: bag.pity,
        counter: bag.counter,
        seed: seedOf(stage.id, bag.counter, Date.now() % 1000),
        dropRateMult: dropRateMultOf(),
      })
      const nextLoot = addDrops({ ...bag, pity: roll.pity, counter: roll.counter }, roll.drops)
      patched = { ...patched, roster: { ...patched.roster, loot: nextLoot }, drops: roll.drops, pityAfter: roll.pity, pityTriggered: roll.pityTriggered }
    }

    // WP-27C：首通聲望入帳——存檔記 clearedStages，首通領 stage.prestige 一次（重複只領保底 +30）。
    // 舊 localStorage 紀錄先併入，老玩家不會因換存檔格式而重複領首通。
    if (result.report.outcome === "win") {
      let legacy: string[] = []
      try {
        const parsed: unknown = JSON.parse(window.localStorage.getItem(LEGACY_CLEARED_KEY) ?? "[]")
        legacy = Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === "string") : []
      } catch {
        legacy = []
      }
      const merged = mergeLegacyCleared(patched.roster, legacy)
      const marked = markStageCleared(merged, stage.id)
      // WP-35A-C：關卡首通賞急築令 ×1（重複通關不再發，避免刷道具）。
      const withRush = marked.first ? grantItems(marked.roster, "item_rush_order", 1) : marked.roster
      patched = { ...patched, roster: withRush, firstClear: marked.first }
      try {
        window.localStorage.setItem(LEGACY_CLEARED_KEY, JSON.stringify(withRush.clearedStages ?? []))
      } catch {
        // 私隱模式失敗時以存檔為準，不阻撓結算。
      }
      const gained = stagePrestigeGain(stage, marked.first)
      setSettled(patched)
      onApply(patched)
      addPrestige(gained)
      onLog(`聲望 +${gained}${marked.first ? "（首通）" : ""}`)
    } else {
      setSettled(patched)
      onApply(patched)
    }
    onLog(`出征 ${stage.name}：${result.report.outcome === "win" ? "大勝" : result.report.outcome === "retreat" ? "撤退" : "敗退"}`)
    } catch (error) {
      // 任何一步（結算／掉寶／首通入帳）拋錯都不會白屏：顯示告示，資源以存檔為準。
      setSettleError(error instanceof Error ? error.message : String(error))
    }
  }

  /**
   * WP-37A 一鍵掃蕩：用同一套 12×8 引擎 headless 跑完（戰力、兵種克制、地形照計），
   * 再把終局盤交回 {@link finish}——戰損、經驗、資源、掉寶、20 場保底與首通判定全部照舊。
   * 已通關關卡才可掃蕩，故不會用來偷首通聲望。
   */
  function sweep() {
    try {
      let board = createBoard(built.squads)
      for (let step = 0; step < 240 && !board.over; step += 1) {
        const next = autoTurn(board)
        if (next.commands.length === 0 && !next.state.over) break
        board = next.state
      }
      // 240 回合仍未收束（理論上不會）：判為久攻不下，按敗退結算，避免卡死。
      const finalBoard: BoardState = board.over ? board : { ...board, over: "defender" }
      finish(finalBoard)
    } catch (error) {
      setSettleError(error instanceof Error ? error.message : String(error))
    }
  }

  // 掃蕩只在首次掛載觸發一次（StrictMode 重覆渲染不重打）。
  const sweptRef = useRef(false)
  useEffect(() => {
    if (!autoResolve || sweptRef.current || settled) return
    if (!built.ok) return
    sweptRef.current = true
    sweep()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoResolve, built.ok])

  return (
    <PaneBoundary
      title="戰鬥畫面異常"
      hint="這局的人力與戰果已寫入存檔，返回主城即可繼續；如重複出現，請把下面那行訊息回報。"
      actionText="返 回 主 城"
      onAction={leaveToCity}
    >
    <div
      data-ui-id="expedition_view"
      data-battle-fullscreen="1"
      style={{
        position: "absolute",
        inset: 0,
        width: "100%",
        height: "100%",
        // 第 5 項：全屏鋪滿對應關卡大底圖（cover），不留白、不露黑邊。
        background: "#1A120C",
        backgroundImage: `url(${fieldSprites[FIELD_OF_STAGE[stage.id] ?? "yecun"].src})`,
        backgroundSize: "cover",
        backgroundPosition: "center",
        backgroundRepeat: "no-repeat",
        color: STYLE.text,
        fontFamily: STYLE.fontTitle,
        // 第 1 項：壓過主城所有 HUD（left_toggle z60／DevConsole z80），入場即全屏接管。
        zIndex: 100,
        display: "flex",
        flexDirection: "column",
        padding: "6px 10px 4px",
        boxSizing: "border-box",
        gap: 4,
        overflow: "hidden",
      }}
    >
      {curtain ? (
        <InvasionCurtain stageName={stage.name} totalMs={curtainTotal(window.location.search)} onDone={() => setCurtain(false)} />
      ) : null}
      <div
        data-ui-id="expedition_header"
        style={{
          flex: "0 0 auto",
          minHeight: 34,
          display: "flex",
          alignItems: "center",
          gap: 8,
          flexWrap: "wrap",
          padding: "3px 8px",
          background: "#1A120C",
          boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
          zIndex: 40,
        }}
      >
        <span
          style={{
            color: STYLE.gold,
            fontSize: 14,
            background: "#241A12",
            padding: "3px 10px",
            boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
          }}
        >
          {stage.name}　Lv.{stage.level}
        </span>
        <span
          data-ui-id="stage_prestige"
          style={{
            color: STYLE.text,
            fontSize: 12,
            background: "#241A12",
            padding: "2px 8px",
            boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
          }}
        >
          首通聲望 +{firstClearPrestigeOf(stage)}
        </span>
        <span style={{ color: STYLE.textMuted, fontSize: 12 }}>
          出戰 {built.deployed.map((slot) => `${slot.unit} ${slot.count}`).join("｜") || "無"}　敵兵{" "}
          {stage.enemy.reduce((sum, draft) => sum + draft.count, 0)}
        </span>
        <button
          type="button"
          data-ui-id="expedition_retreat_btn"
          onClick={leaveToCity}
          style={{
            marginLeft: "auto",
            minWidth: 84,
            minHeight: 28,
            background: STYLE.panelRaise,
            color: STYLE.text,
            border: 0,
            boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
            fontFamily: STYLE.fontValue,
            fontSize: 12,
            cursor: "pointer",
          }}
        >
          撤退回城
        </button>
      </div>

      {!built.ok ? (
        <div data-ui-id="expedition_blocked" style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-start" }}>
          <p style={{ margin: 0, color: STYLE.cinnabar }}>
            出征條件不足：{built.reason === "empty-formation" ? "點兵校場三格全空，未派兵。" : built.reason === "unknown-unit" ? "編隊內有未知兵種。" : built.reason}
          </p>
          <button
            type="button"
            data-ui-id="expedition_go_drill"
            onClick={leaveToDrill}
            style={{
              minHeight: 34,
              padding: "0 14px",
              background: STYLE.gold,
              color: STYLE.border,
              border: 0,
              boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
              fontFamily: STYLE.fontTitle,
              fontSize: 13,
              cursor: "pointer",
            }}
          >
            回城去點兵校場編隊（一鍵自動編隊）
          </button>
        </div>
      ) : settleError ? (
        <div
          data-ui-id="settle_error"
          style={{
            position: "absolute",
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 120,
            padding: "14px 18px",
            background: "#1A120C",
            borderTop: `2px solid ${STYLE.gold}`,
            color: STYLE.text,
            fontFamily: STYLE.fontTitle,
          }}
        >
          <p style={{ margin: "0 0 6px", color: STYLE.gold, fontSize: 15 }}>結算資料異常，已保底處理</p>
          <p style={{ margin: "0 0 10px", color: STYLE.textMuted, fontSize: 12 }}>
            戰果已以存檔為準回寫；如數值有出入，請返回主城重新查看。訊息：{settleError}
          </p>
          <button
            type="button"
            data-ui-id="settle_error_back"
            onClick={leaveToCity}
            style={{
              minHeight: 32,
              padding: "0 16px",
              background: "#3A2A1C",
              color: "#E8DCC0",
              border: `1px solid ${STYLE.gold}`,
              fontFamily: STYLE.fontTitle,
              fontSize: 13,
              cursor: "pointer",
            }}
          >
            返 回 主 城
          </button>
        </div>
      ) : settled ? (
        <SettleBoundary onClose={leaveToCity}>
          <SettlementPanel before={before} settled={settled} stage={stage} onClose={leaveToCity} onRetry={onRetry} />
        </SettleBoundary>
      ) : (
        <>
        {(stage.briefing?.length ?? 0) > 0 ? (
          <div
            data-ui-id="stage_briefing"
            style={{
              flex: "0 0 auto",
              background: "#1A120C",
              padding: "3px 10px",
              boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
              color: STYLE.textMuted,
              fontSize: 11,
              lineHeight: 1.45,
              fontFamily: STYLE.fontTitle,
            }}
          >
            {(stage.briefing ?? []).map((line, index) => (
              <p key={index} style={{ margin: 0 }}>
                {line}
              </p>
            ))}
          </div>
        ) : null}
        <div
          data-ui-id="expedition-board"
          style={{
            background: "transparent",
            padding: 0,
            boxSizing: "border-box",
            flex: 1,
            minHeight: 0,
            overflow: "hidden",
            display: "flex",
            alignItems: "stretch",
          }}
        >
          <ExpeditionBoard squads={built.squads} onFinish={finish} field={FIELD_OF_STAGE[stage.id] ?? "yecun"} stageId={stage.id} />
        </div>
        </>
      )}
    </div>
    </PaneBoundary>
  )
}

/** P0 安全防護：結算面板資料異常時重試一次，仍失敗就畀「返回主城」，絕不連主城一齊白屏。 */
class SettleBoundary extends Component<{ onClose: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true }
  }

  render() {
    if (this.state.failed) {
      return (
        <div
          data-ui-id="settle_fallback"
          style={{
            margin: "24px auto",
            maxWidth: 520,
            padding: "18px 22px",
            background: "#1A120C",
            boxShadow: `inset 0 0 0 2px ${STYLE.gold}, inset 0 0 0 3px ${STYLE.border}`,
            color: STYLE.text,
            fontFamily: STYLE.fontTitle,
            fontSize: 13,
            lineHeight: 1.9,
            textAlign: "center",
          }}
        >
          <p style={{ margin: "0 0 10px", color: STYLE.gold, fontSize: 16 }}>戰報顯示異常</p>
          <p style={{ margin: "0 0 12px", color: STYLE.textMuted }}>戰鬥結果已入帳（經驗／刀幣／掉寶／聲望皆已記錄），可直接返回主城。</p>
          <button
            type="button"
            data-ui-id="settle_fallback_back"
            onClick={this.props.onClose}
            style={{
              minWidth: 132,
              minHeight: 36,
              background: STYLE.gold,
              color: STYLE.border,
              border: 0,
              fontFamily: STYLE.fontTitle,
              fontSize: 14,
              cursor: "pointer",
            }}
          >
            返回主城
          </button>
        </div>
      )
    }
    return this.props.children
  }
}

function SettlementPanel({
  before,
  settled,
  stage,
  onClose,
  onRetry,
}: {
  before: { rows: { name: string; count: number }[]; coin: number; levels: { id: string; name: string; level: number }[] }
  settled: Settled
  stage: Stage
  onClose: () => void
  onRetry?: () => void
}) {
  const report = settled.report
  const win = report.outcome === "win"
  const retreat = report.outcome === "retreat"
  const title = win ? "大捷" : retreat ? "全軍撤退" : "惜敗"
  const coinAfter = Math.floor(settled.internal?.resources?.coin ?? 0)
  const levels = report.levels ?? []
  const drops = settled.drops ?? []
  const card = {
    background: "#241A12",
    boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
    padding: "8px 12px",
    minWidth: 150,
    flex: "1 1 150px",
  } as const
  const label = { margin: 0, color: STYLE.textMuted, fontSize: 11, letterSpacing: "0.08em" } as const
  const value = { margin: "2px 0 0", color: STYLE.text, fontFamily: STYLE.fontValue, fontSize: 14 } as const

  return (
    <div
      data-ui-id="settle_screen"
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 130,
        background: "#1A120C",
        overflow: "auto",
        padding: "10px 0",
        boxSizing: "border-box",
      }}
    >
    <VictorySealOverlay
      outcome={report.outcome}
      beam={lootBeamOf(drops.map((eid) => gearOf(eid)?.tier ?? ""))}
    />
    <div
      data-ui-id="settle_panel"
      style={{
        margin: "0 auto",
        width: "min(780px, 96%)",
        minHeight: 320,
        overflow: "visible",
        padding: "16px 18px",
        background: "#1A120C",
        boxShadow: `inset 0 0 0 2px ${STYLE.gold}, inset 0 0 0 3px ${STYLE.border}`,
        color: STYLE.text,
        fontFamily: STYLE.fontTitle,
        boxSizing: "border-box",
      }}
    >
      <div style={{ display: "flex", alignItems: "baseline", gap: 12, borderBottom: `1px solid ${STYLE.border}`, paddingBottom: 8, marginBottom: 10 }}>
        <p
          data-ui-id="settle_title"
          style={{ margin: 0, fontSize: 26, letterSpacing: "0.16em", color: win ? STYLE.gold : STYLE.cinnabar, textShadow: `0 0 1px ${STYLE.border}` }}
        >
          {title}
        </p>
        <span style={{ color: STYLE.textMuted, fontSize: 13 }}>
          {stage.name}　Lv.{stage.level}　·　{settled.firstClear ? "首通" : "再戰"}
        </span>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
        <div style={card}>
          <p style={label}>殲敵</p>
          <p style={value}>{report.enemyKilled} / {report.enemyDeployed}</p>
        </div>
        <div style={card}>
          <p style={label}>經驗（每位／共 {levels.length} 人）</p>
          <p style={value}>{report.expPerGeneral} × {levels.length}</p>
        </div>
        <div style={card}>
          <p style={label}>刀幣</p>
          <p style={value}>{before.coin} → {coinAfter}（+{report.lootCoin}）</p>
        </div>
        <div style={card}>
          <p style={label}>兵力</p>
          <p style={value}>回兵 {report.returned}　損失 {report.lost}</p>
        </div>
        <div style={card}>
          <p style={label}>民心</p>
          <p style={value}>{Math.round(report.moraleFrom)} → {Math.round(report.moraleTo)}</p>
        </div>
        <div style={{ ...card, borderLeft: `3px solid ${STYLE.gold}` }}>
          <p style={label}>首通聲望</p>
          <p data-ui-id="settle_prestige" style={{ ...value, color: settled.firstClear ? STYLE.gold : STYLE.textMuted }}>
            {settled.firstClear ? `+${firstClearPrestigeOf(stage)}（已入帳）` : "已領過 · 只計保底 +30"}
          </p>
        </div>
      </div>

      {levels.length > 0 ? (
        <div style={{ marginTop: 10, ...card, minWidth: 260 }}>
          <p style={label}>武將經驗</p>
          {levels.map((entry) => (
            <p key={entry.generalId} style={{ margin: "2px 0 0", fontSize: 12 }}>
              {entry.name}　Lv.{entry.from} → Lv.{entry.to}
            </p>
          ))}
        </div>
      ) : null}

      <div data-ui-id="settle_drops" style={{ marginTop: 10, ...card, minWidth: 260 }}>
        <p style={{ margin: 0, color: STYLE.gold, fontSize: 12 }}>
          本場掉落 · 金階保底 {pityLabel(settled.pityAfter ?? 0)}
          {settled.pityTriggered ? "　·　保底觸發" : ""}
        </p>
        {drops.length > 0 ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 6 }}>
            {drops.map((eid, index) => {
              const gear = gearOf(eid)
              if (!gear) return null
              const frame = frameOf(gear.tier)
              const tierLabel = TIER_LABEL[gear.tier] ?? String(gear.tier)
              const slotLabel = SLOT_LABEL[gear.slot] ?? String(gear.slot)
              return (
                <div
                  key={`${eid}-${index}`}
                  data-ui-id={`settle_drop_${eid}`}
                  title={`${gear.name}　${tierLabel}·${slotLabel}`}
                  style={{ position: "relative", width: 52, height: 52 }}
                >
                  <img src={gear.art.src} width={52} height={52} alt={gear.name} style={{ display: "block", position: "absolute", inset: 0 }} />
                  <img src={frame.src} width={52} height={52} alt="" style={{ display: "block", position: "absolute", inset: 0 }} />
                </div>
              )
            })}
          </div>
        ) : (
          <p style={{ margin: "4px 0 0", fontSize: 12, color: STYLE.textMuted }}>
            {settled.drops ? "本場無掉落，保底進度照計。" : "敗退／撤退不掉寶。"}
          </p>
        )}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 10, marginTop: 14 }}>
        <button
          type="button"
          data-ui-id="settle-back"
          onClick={onClose}
          style={{
            flex: "1 1 220px",
            minHeight: 44,
            background: STYLE.gold,
            color: STYLE.border,
            border: 0,
            boxShadow: `inset 0 0 0 2px ${STYLE.border}`,
            fontFamily: STYLE.fontTitle,
            fontSize: 15,
            letterSpacing: "0.12em",
            cursor: "pointer",
          }}
        >
          返 回 主 城
        </button>
        {onRetry ? (
          <button
            type="button"
            data-ui-id="settle-retry"
            onClick={onRetry}
            style={{
              flex: "1 1 180px",
              minHeight: 44,
              background: STYLE.panelRaise,
              color: STYLE.text,
              border: 0,
              boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
              fontFamily: STYLE.fontTitle,
              fontSize: 15,
              letterSpacing: "0.12em",
              cursor: "pointer",
            }}
          >
            再 戰 此 關
          </button>
        ) : null}
      </div>
    </div>
    </div>
  )
}
