import { Component, lazy, Suspense, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { STYLE } from "../city/tokens.ts"
import { PaneBoundary } from "../PaneBoundary.tsx"
import { playBgm } from "../../audio/audioManager.ts"
const ExpeditionBoard = lazy(() =>
  import("../BattleView.tsx").then((mod) => ({ default: mod.ExpeditionBoard })),
)
import type { FieldId } from "../../art/manifest.ts"
import { fieldSprites } from "../../art/manifest.ts"
import { InvasionCurtain, curtainTotal } from "../battle/InvasionCurtain.tsx"
import { autoTurn, createBoard, type BoardState, type SiegeBoardInit } from "../../combat/board.ts"
import { addPrestige, facilityLevel } from "../../config/facilities.ts"
import { normalizeSiegeState, siegeDefeatFoodLoss, type NorthGateSiegeBattlePlan } from "../../config/northGateSiege.ts"
import type { QuestReward } from "../../config/questsAndSiege.ts"
import { withResource } from "../../dev/devOverrides.ts"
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
import { DEFAULT_FORMATION_PREF, formationEffectsOf } from "../../general/formationPref.ts"
import { INTERNAL_CONFIG } from "../../internal/config.ts"
import { troopRows } from "../../general/engine.ts"
import { buildSquads } from "../../demo/squads.ts"
import { aggregateTech } from "../../config/techTree.ts"
import { fieldTroopsOf, settleBattle } from "../../demo/settle.ts"
import {
  canLaunchAfterRefill,
  deficitsText,
  forceReadoutOf,
  refillLineup,
  type LineupOrder,
  type RefillResult,
} from "../../general/refill.ts"
import type { SettleReport, Stage, StageFile } from "../../demo/types.ts"
import { addDrops, dropRateMultOf, lootOf, pityLabel, rollStageDrops, seedOf } from "../../engine/lootTable.ts"
import { frameOf } from "../../art/items.ts"
import { gearOf, SLOT_LABEL, TIER_LABEL } from "../../config/equipment30.ts"
import type { RosterState } from "../../general/types.ts"
import type { Season } from "../../config/seasons.ts"
import type { InternalState } from "../../internal/types.ts"
import { blessingOf } from "../../config/altar.ts"
import type { UnitType } from "../../combat/types.ts"

type Settled = {
  roster: RosterState
  internal: InternalState
  report: SettleReport
  /** 戰績冊回合數：取自完成當下的真實棋盤，掃蕩亦由同一引擎提供。 */
  turn: number
  /** WP-21B：本場掉落（eid），只勝場結算。 */
  drops?: string[]
  pityAfter?: number
  pityTriggered?: boolean
  /** WP-27C：本場是否該關首通（首通聲望已入帳）。 */
  firstClear?: boolean
  /** 北門烽火：守城戰役結算摘要（含城防剩餘、糧損與波次戰利品）。 */
  siegeSummary?: {
    wave: number
    waveName: string
    tierLabel: string
    wallHp: number
    wallMaxHp: number
    wallPct: number
    foodLost: number
    reward?: QuestReward
  }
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
  onNextStage,
  onGoRecruit,
  autoResolve = false,
  onLog,
  siegePlan,
  wallReduce,
  season,
}: {
  stage: Stage
  file: StageFile
  roster: RosterState
  internal: InternalState
  onApply: (result: Settled) => void
  /** HOTFIX：未編隊時回城開點兵校場（一鍵自動編隊）。 */
  onGoDrill?: () => void
  onClose: () => void
  /** P0：結算畫面「再戰此關」——父層收到戰後真實殘兵 roster，重開同一關。 */
  onRetry?: (roster: RosterState) => void
  /** WP-63A：結算頁「補滿挑戰下一關」——父層收到已補滿的 roster 並切到下一關。 */
  onNextStage?: (roster: RosterState) => void
  /** WP-63A：庫存不足時「前往徵兵」——回主城開徵兵營。 */
  onGoRecruit?: () => void
  /** WP-37A：一鍵掃蕩——不進棋盤，headless 跑完整場後直接出戰報。 */
  autoResolve?: boolean
  onLog: (message: string) => void
  /** 北門烽火：守城戰役計畫（波次難度、城牆等級、箭塔射界、戰利品）。 */
  siegePlan?: NorthGateSiegeBattlePlan
  /** 北門烽火：城牆減傷（0–0.6），由城牆等級與書院科技合成。 */
  wallReduce?: number
  season?: Season | null
}) {
  // 出征一開始就把陣容與內政快照凍結：戰後回寫會清空點兵校場，
  // 若用即時 props 重算 buildSquads，結算畫面會誤判 empty-formation。
  const [entry] = useState(() => ({ roster, internal, season }))
  // WP-21：寶塔（墨家鎮城塔）全軍光環——防禦按級加成、暴擊交棋盤擲骰。
  const aura = useMemo(() => {
    const tech = aggregateTech(entry.roster.tech)
    const tower = towerAura(facilityLevel(entry.internal.levels, "shrine"))
    // WP-35A-2-D：墨家典籍光環（每 10 將 +2% 攻、每齊一階裝備 +2% 防）與寶塔光環同路徑相乘／相加。
    const codex = codexAuraOf(entry.roster)
    // WP-57B：神獸祝福（指定兵種攻防加成，時限內有效）。
    const blessing = blessingOf(entry.internal, Date.now())
    return {
      crit: tower.crit,
      defBonus: tower.defBonus + codex.defBonus,
      atkBonus: codex.atkBonus,
      tech: { bowAtk: tech.bowAtk, cavalryAtk: tech.cavalryAtk, beastAtk: tech.beastAtk, shieldDef: tech.shieldDef },
      blessing: blessing ? { unit: blessing.unit as UnitType, atk: blessing.atk, def: blessing.def } : undefined,
    }
  }, [entry])
  const built = useMemo(() => buildSquads(entry.roster, GENERAL_CONFIG, stage, file, aura, entry.season), [entry, stage, file, aura])
  /** 方向一：主戰套用出戰陣勢加成（北門烽火守城不疊加）。 */
  const battleFormationPref = siegePlan ? undefined : (entry.roster.formationPref ?? DEFAULT_FORMATION_PREF)
  const battleFormationFx = battleFormationPref ? formationEffectsOf(battleFormationPref) : null
  /** 北門烽火：棋盤開局注入的守城參數（無 siegePlan 即標準戰役）。 */
  const siegeInit: SiegeBoardInit | undefined = siegePlan
    ? {
        wave: siegePlan.wave.wave,
        waveName: siegePlan.wave.name,
        tierLabel: siegePlan.tier.label,
        wallLevel: siegePlan.wallLevel,
        wallMaxHp: siegePlan.wallMaxHp,
        wallReduce: wallReduce ?? 0,
        allyDamageReduce: siegePlan.allyDamageReduce,
        arrowZoneMaxX: siegePlan.arrowZoneMaxX,
        breachMaxX: siegePlan.breachMaxX,
        towerDamage: siegePlan.towerDamage,
        bossCell: siegePlan.bossCell,
      }
    : undefined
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
    playBgm("city")
    onGoDrill?.()
  }
  /** WP-31：戰場場景由本層獨佔——出征即切 battle／boss_siege，離場回主城。 */
  useEffect(() => {
    // S9 巨鹿／S10 墨守（level 16／20）與北門烽火屬 boss 場；其餘一般戰鬥。
    if (siegePlan) {
      // 北門烽火：第 5 波起「boss_siege」鼓角，第 1–4 波沿用 battle（由 stage.id / stage.level 唯一決定）。
      playBgm(siegePlan.bgm)
    } else {
      playBgm(stage.id === "s_julu" || stage.id === "s_moshou" || stage.level >= 16 ? "boss_siege" : "battle")
    }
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
  // WP-26 第 0 項：入場黑幕（?dev=1 快轉）。只擋視覺，棋盤照樣預載。
  // WP-37A：掃蕩無須黑幕，入了即算。
  // P0-BATTLE-PRELOAD：黑幕改為「閘門」——畫布與全部貼圖就緒才揭，期間顯示真實載入比例。
  const [curtain, setCurtain] = useState(() => !autoResolve)
  const [boardReady, setBoardReady] = useState(() => autoResolve)
  const [boardProgress, setBoardProgress] = useState(0)
  const [boardFail, setBoardFail] = useState<string | null>(null)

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
      formationPref: battleFormationPref,
      applyFormation: !siegePlan,
    })
    // WP-20c：戰後回寫武將精神力（技能消耗／戰魂光環每回合回 2 都記在棋盤上的 general）。
    const spirits: Record<string, number> = {}
    for (const unit of board.units) {
      if (unit.general) spirits[unit.general.id] = Math.max(0, Math.round(unit.general.spirit ?? 0))
    }
    let patched: Settled = {
      ...result,
      turn: Math.max(1, Math.round(board.turn)),
      roster: { ...result.roster, spirit: { ...(result.roster.spirit ?? {}), ...spirits } },
    }

    // 北門烽火：守城戰役專屬結算——不寫 clearedStages、不發一般首通聲望與急築令。
    if (siegePlan) {
      const outcome = result.report.outcome
      const siegeState = board.siege
      const wallMaxHp = Math.max(1, Math.round(siegeState?.wallMaxHp ?? siegePlan.wallMaxHp))
      const wallHp = Math.max(0, Math.min(wallMaxHp, Math.round(siegeState?.wallHp ?? wallMaxHp)))
      const wallPct = Math.max(0, Math.min(100, Math.round((wallHp / Math.max(1, wallMaxHp)) * 100)))
      const waveNo = siegePlan.wave.wave
      const waveName = siegePlan.wave.name
      const tierLabel = siegePlan.tier.label
      let foodLost = 0
      let reward: QuestReward | undefined

      if (outcome === "win") {
        // 守城大捷：推進波次、發放該波戰利品，不動首通紀錄。
        reward = siegePlan.wave.reward
        const now = Date.now()
        let nextInternal = patched.internal
        const resKeys = ["coin", "food", "wood", "iron", "stone"] as const
        for (const key of resKeys) {
          const amount = reward[key]
          if (amount) nextInternal = withResource(nextInternal, INTERNAL_CONFIG, key, nextInternal.resources[key] + amount)
        }
        const prevSiege = normalizeSiegeState(patched.roster.siege, now)
        const lootBag = lootOf(patched.roster)
        const nextLoot = reward.gear ? addDrops(lootBag, [reward.gear]) : lootBag
        const troopsGain = reward.troops ?? 0
        const troopKey = Object.keys(patched.roster.troops ?? {})[0] ?? "blade"
        const nextTroops =
          troopsGain > 0
            ? { ...patched.roster.troops, [troopKey]: (patched.roster.troops[troopKey] ?? 0) + troopsGain }
            : patched.roster.troops
        patched = {
          ...patched,
          internal: nextInternal,
          roster: {
            ...patched.roster,
            siege: { clearedWaves: Math.max(prevSiege.clearedWaves, waveNo), lastAt: now },
            shards: (patched.roster.shards ?? 0) + (reward.shards ?? 0),
            troops: nextTroops,
            loot: nextLoot,
          },
          siegeSummary: { wave: waveNo, waveName, tierLabel, wallHp, wallMaxHp, wallPct, foodLost: 0, reward },
        }
        if (reward.prestige) addPrestige(reward.prestige)
      } else {
        // 守城敗北／撤退：絕不滅檔，波次進度不動，只損耗輕量糧草。
        foodLost = siegeDefeatFoodLoss(patched.internal.resources.food)
        const nextInternal = withResource(patched.internal, INTERNAL_CONFIG, "food", patched.internal.resources.food - foodLost)
        patched = {
          ...patched,
          internal: nextInternal,
          siegeSummary: { wave: waveNo, waveName, tierLabel, wallHp, wallMaxHp, wallPct, foodLost, reward: undefined },
        }
      }
      setSettled(patched)
      onApply(patched)
      onLog(`北門守城 第 ${waveNo} 波 ${waveName}：${outcome === "win" ? "守城大捷" : outcome === "retreat" ? "撤退" : "失守"}`)
      return
    }

    // WP-21B：勝場結算掉寶（一般 0.65×倍率／Boss 必掉／20 場保底）。敗退與撤退不掉。
    if (result.report.outcome === "win") {
      const bag = lootOf(patched.roster)
      const roll = rollStageDrops({
        stageId: stage.id,
        boss: stage.enemy.some((draft) => draft.type === "beast"),
        pity: bag.pity,
        counter: bag.counter,
        seed: seedOf(stage.id, bag.counter, Date.now() % 1000),
        dropRateMult: dropRateMultOf() * (battleFormationFx?.victoryLootMul ?? 1),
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
      let board = createBoard(built.squads, siegePlan ? stage.id : undefined, siegeInit, battleFormationPref)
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
        <InvasionCurtain
          stageName={stage.name}
          totalMs={curtainTotal(window.location.search)}
          ready={boardReady}
          progress={boardProgress}
          note={boardFail ? `畫布未能啟動：${boardFail}；可按「重試整備」或回城。` : undefined}
          onDone={() => setCurtain(false)}
        />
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
        {siegePlan ? (
          <span
            data-ui-id="siege_tier_badge"
            style={{
              color: STYLE.text,
              fontSize: 12,
              background: "#241A12",
              padding: "2px 8px",
              boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
            }}
          >
            第 {siegePlan.wave.wave} 波 · {siegePlan.tier.label} · 城牆 Lv.{siegePlan.wallLevel}
          </span>
        ) : (
          <>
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
          {battleFormationFx ? (
            <span
              data-ui-id="expedition_formation_badge"
              style={{
                color: STYLE.gold,
                fontSize: 12,
                background: "#241A12",
                padding: "2px 8px",
                boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
              }}
            >
              {battleFormationFx.name}
            </span>
          ) : null}
          </>
        )}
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
      ) : (
        <>
        {settleError ? (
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
        ) : null}
        {settled ? (
        <SettleBoundary onClose={leaveToCity}>
          <SettlementPanel
            before={before}
            settled={settled}
            stage={stage}
            deployed={built.deployed.reduce((sum, slot) => sum + Math.max(0, Math.round(slot.count)), 0)}
            orders={built.deployed.map((slot) => ({ generalId: slot.generalId, unit: slot.unit }))}
            hasNextStage={!siegePlan && !autoResolve}
            onClose={leaveToCity}
            onRetry={onRetry}
            onNextStage={onNextStage}
            onGoRecruit={onGoRecruit}
          />
        </SettleBoundary>
        ) : null}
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
          <Suspense fallback={<div style={{ flex: 1, display: "grid", placeItems: "center", color: STYLE.gold, fontFamily: STYLE.fontTitle }}>載入戰場棋盤中…</div>}>
            <ExpeditionBoard
              squads={built.squads}
              onFinish={finish}
              field={FIELD_OF_STAGE[stage.id] ?? "yecun"}
              stageId={stage.id}
              siege={siegeInit}
              formationPref={battleFormationPref}
              onBoardReady={() => {
                setBoardFail(null)
                setBoardReady(true)
              }}
              onBoardProgress={(ratio) => setBoardProgress((current) => (ratio > current ? ratio : current))}
              onBoardFail={(reason) => {
                // 畫布起唔到：收起黑幕，讓玩家見到原因與「重試整備」，唔會被困在黑幕。
                setBoardFail(reason)
                setBoardReady(true)
              }}
            />
          </Suspense>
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

/** 戰利品數字顯示：整數、不為負、三位逗號分隔。 */
function formatReward(value: number): string {
  return Math.max(0, Math.round(value)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",")
}

/** 北門守城獎勵一行化（刀幣／糧／木／鐵／石／精鐵碎片／裝備／兵力／聲望）。 */
function siegeRewardText(reward: QuestReward): string {
  const parts: string[] = []
  if (reward.coin) parts.push(`刀幣 ${formatReward(reward.coin)}`)
  if (reward.food) parts.push(`糧 ${formatReward(reward.food)}`)
  if (reward.wood) parts.push(`木 ${formatReward(reward.wood)}`)
  if (reward.iron) parts.push(`鐵 ${formatReward(reward.iron)}`)
  if (reward.stone) parts.push(`石 ${formatReward(reward.stone)}`)
  if (reward.shards) parts.push(`精鐵碎片 ${formatReward(reward.shards)}`)
  if (reward.gear) parts.push(`裝備 ${reward.gear}`)
  if (reward.troops) parts.push(`兵力 ${formatReward(reward.troops)}`)
  if (reward.prestige) parts.push(`聲望 ${formatReward(reward.prestige)}`)
  return parts.length > 0 ? parts.join("・") : "（無）"
}

function SettlementPanel({
  before,
  settled,
  stage,
  deployed,
  orders,
  hasNextStage = false,
  onClose,
  onRetry,
  onNextStage,
  onGoRecruit,
}: {
  before: { rows: { name: string; count: number }[]; coin: number; levels: { id: string; name: string; level: number }[] }
  settled: Settled
  stage: Stage
  deployed: number
  /** WP-63A：出征陣容（將 × 兵種），補滿以此為基準，唔靠已被清空的編隊格。 */
  orders: readonly LineupOrder[]
  /** WP-63A：勝利且尚有下一關時顯示「補滿挑戰下一關」。 */
  hasNextStage?: boolean
  onClose: () => void
  onRetry?: (roster: RosterState) => void
  onNextStage?: (roster: RosterState) => void
  onGoRecruit?: () => void
}) {
  const report = settled.report
  const win = report.outcome === "win"
  const retreat = report.outcome === "retreat"
  const title = win ? "大捷" : retreat ? "全軍撤退" : "惜敗"
  // P0：再戰只可讀戰後真實殘兵。麾下（編隊格）為 0 即禁用，禁止 0 兵或免費滿兵再戰。
  const remaining = fieldTroopsOf(settled.roster)
  const canRetry = remaining > 0 && Boolean(onRetry)
  // WP-63A：結算頁即時補兵——以兵營現有庫存按出征陣容缺口撥滿，補完即接戰。
  const [refill, setRefill] = useState<RefillResult | null>(null)
  const readout = refill?.after ?? forceReadoutOf(settled.roster, GENERAL_CONFIG, orders)
  const hasGap = readout.missing > 0
  const nextLabel = win && hasNextStage ? "補 滿 挑 戰 下 一 關" : "補 滿 再 戰"
  const refillThenFight = () => {
    const result = refillLineup(settled.roster, GENERAL_CONFIG, orders)
    setRefill(result)
    // 守衛：補完仍無兵（0 兵 0 庫存）絕不開戰，維持 WP-51 不變量。
    if (!canLaunchAfterRefill(result)) return
    if (win && hasNextStage && onNextStage) onNextStage(result.state)
    else onRetry?.(result.state)
  }
  const seal = win ? "大勝" : retreat ? "撤退" : "惜敗"
  const resultText = win ? (report.enemyKilled >= report.enemyDeployed ? "全殲敵軍" : "達成勝利條件") : retreat ? "保存實力" : "整軍再戰"
  const coinAfter = Math.floor(settled.internal?.resources?.coin ?? 0)
  const levels = report.levels ?? []
  const drops = settled.drops ?? []
  const summaryRows: Array<readonly [string, string]> = [
    ["戰果", resultText],
    ["回合", formatReward(settled.turn)],
    ["出戰兵力", formatReward(deployed)],
    ["存留兵力", formatReward(report.returned)],
    ["折損兵力", formatReward(report.lost)],
    ["陣容兵力", `${readout.pct}%`],
    ["武將經驗", `+${formatReward(report.expTotal)}`],
    ["繳獲刀幣", `+${formatReward(report.lootCoin)}`],
  ]
  if (report.formationBonusPct && report.formationBonusPct > 0) {
    summaryRows.push(["平衡陣加成", `+${report.formationBonusPct}%（戰利・經驗・掉率）`])
  }
  if (report.woundedReturned && report.woundedReturned > 0) {
    summaryRows.push(["守禦陣救回傷兵", `+${formatReward(report.woundedReturned)}（返營）`])
  }
  if (report.hospitalized && report.hospitalized > 0) {
    summaryRows.push(["醫館搶救傷兵", `+${formatReward(report.hospitalized)}（入床）`])
  }
  if (report.retreatPenaltyLost && report.retreatPenaltyLost > 0) {
    summaryRows.push(["鋒矢陣撤退折損", `-${formatReward(report.retreatPenaltyLost)}`])
  }
  // WP-62A：S1–S3 首通軍餉／重打掠獲資源一併列於戰績冊。
  const bonus = report.bonusResources
  if (bonus) {
    const parts: string[] = []
    if (bonus.coin) parts.push(`刀幣 ${formatReward(bonus.coin)}`)
    if (bonus.food) parts.push(`糧 ${formatReward(bonus.food)}`)
    if (bonus.wood) parts.push(`木 ${formatReward(bonus.wood)}`)
    if (bonus.iron) parts.push(`鐵 ${formatReward(bonus.iron)}`)
    if (bonus.stone) parts.push(`石 ${formatReward(bonus.stone)}`)
    if (parts.length > 0) summaryRows.push([report.firstClearReward ? "首通軍餉" : "重打掠獲", parts.join("・")])
  }
  const card = {
    background: "rgba(255,252,238,0.32)",
    boxShadow: "inset 0 0 0 1px rgba(116,86,44,0.38)",
    padding: "8px 12px",
    minWidth: 150,
    flex: "1 1 150px",
  } as const
  const label = { margin: 0, color: "#6C5A43", fontSize: 11, letterSpacing: "0.08em" } as const
  const value = { margin: "2px 0 0", color: "#2D241A", fontFamily: STYLE.fontValue, fontSize: 14 } as const

  return (
    <div
      data-ui-id="settle_screen"
      data-settlement-overlay="same-battle"
      style={{
        position: "absolute",
        inset: 0,
        zIndex: 180,
        background: "rgba(16,12,8,0.68)",
        backdropFilter: "blur(1.5px)",
        overflow: "auto",
        padding: 24,
        boxSizing: "border-box",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
    <div
      data-ui-id="settle_panel"
      className="mg-settle-paper"
      role="dialog"
      aria-modal="true"
      aria-label={`${stage.name}戰績冊`}
      style={{
        position: "relative",
        margin: "auto",
        width: "min(680px, 94vw)",
        maxHeight: "calc(100vh - 48px)",
        overflow: "auto",
        padding: "24px 34px 20px",
        color: "#2D241A",
        fontFamily: STYLE.fontTitle,
        boxSizing: "border-box",
      }}
    >
      <div className="mg-settle-heading" style={{ textAlign: "center", borderBottom: "1px solid rgba(116,86,44,0.42)", paddingBottom: 10, marginBottom: 4 }}>
        <p style={{ margin: 0, color: "#4B3B29", fontSize: 20, letterSpacing: "0.12em" }}>{stage.name}戰役</p>
        <p data-ui-id="settle_title" style={{ margin: "2px 0 0", fontSize: 38, lineHeight: 1.2, letterSpacing: "0.16em", color: "#211A13" }}>
          戰績冊
        </p>
        <span style={{ color: "#6C5A43", fontSize: 12 }}>
          {settled.siegeSummary
            ? `${title} · ${settled.siegeSummary.waveName} · ${settled.siegeSummary.tierLabel}`
            : `${title} · Lv.${stage.level} · ${settled.firstClear ? "首通" : "再戰"}`}
        </span>
      </div>
      <div data-ui-id="settle_seal" className="mg-settlement-stamp" aria-label={title}>
        <span>{[...seal].map((character) => <span key={character}>{character}</span>)}</span>
      </div>

      <div data-ui-id="settle_summary" style={{ marginTop: 14 }}>
        {summaryRows.map(([name, text]) => (
          <div
            key={name}
            data-settle-row={name}
            style={{
              display: "grid",
              gridTemplateColumns: "1fr auto",
              gap: 20,
              alignItems: "baseline",
              padding: "5px 8px",
              borderBottom: "1px solid rgba(116,86,44,0.16)",
            }}
          >
            <span style={{ color: "#4B3B29", fontSize: 15, letterSpacing: "0.08em" }}>{name}</span>
            <strong style={{ color: "#2D241A", fontFamily: STYLE.fontValue, fontSize: 16, fontWeight: 500 }}>{text}</strong>
          </div>
        ))}
      </div>
      {report.guardPct ? (
        <p data-ui-id="settle_defeat_guard" style={{ margin: "5px 8px 0", color: "#7C5A1E", fontSize: 12, lineHeight: 1.6 }}>
          戰敗保護　返還 {Math.round(report.guardPct * 100)}% 兵力：折損 {formatReward(report.lost)} 人，{formatReward(report.returned)} 人歸營
          <span style={{ color: "#6C5A43", fontSize: 11 }}>（此關未通關方有保護，通關後按真實戰損結算）</span>
        </p>
      ) : null}
      {report.woundedReturned && report.woundedReturned > 0 ? (
        <p data-ui-id="settle_formation_bonus" style={{ margin: "5px 8px 0", color: "#2E4A36", fontSize: 12, lineHeight: 1.6 }}>
          守禦陣救回傷兵 +{formatReward(report.woundedReturned)}（已歸入兵營，永久陣亡 {formatReward(report.lost)} 人）
        </p>
      ) : report.formationBonusPct && report.formationBonusPct > 0 ? (
        <p data-ui-id="settle_formation_bonus" style={{ margin: "5px 8px 0", color: "#7C5A1E", fontSize: 12, lineHeight: 1.6 }}>
          平衡陣加成 +{report.formationBonusPct}%：勝場刀幣、糧草資源、裝備掉率與出戰武將經驗同步提升
        </p>
      ) : report.retreatPenaltyLost && report.retreatPenaltyLost > 0 ? (
        <p data-ui-id="settle_formation_bonus" style={{ margin: "5px 8px 0", color: STYLE.cinnabar, fontSize: 12, lineHeight: 1.6 }}>
          鋒矢陣撤退折損：額外損失 {formatReward(report.retreatPenaltyLost)} 人（出戰兵數 +5%）
        </p>
      ) : null}
      {(report.hospitalized && report.hospitalized > 0) || (report.infirmaryOverflow && report.infirmaryOverflow > 0) ? (
        <p data-ui-id="settle_infirmary_rescue" style={{ margin: "4px 8px 0", color: "#1F5438", fontSize: 12, lineHeight: 1.6 }}>
          {report.hospitalized && report.hospitalized > 0
            ? `醫館搶救傷兵 +${formatReward(report.hospitalized)} 人入傷兵床（永久陣亡 ${formatReward(report.lost)} 人）`
            : ""}
          {report.infirmaryOverflow && report.infirmaryOverflow > 0
            ? `${report.hospitalized && report.hospitalized > 0 ? "；" : ""}病床已滿，溢出 ${formatReward(report.infirmaryOverflow)} 人轉永久陣亡`
            : ""}
        </p>
      ) : null}
      <p style={{ margin: "7px 8px 0", color: "#6C5A43", fontSize: 11, lineHeight: 1.6 }}>
        殲敵 {formatReward(report.enemyKilled)} / {formatReward(report.enemyDeployed)}　·　民心 {Math.round(report.moraleFrom)} → {Math.round(report.moraleTo)}　·　刀幣 {formatReward(before.coin)} → {formatReward(coinAfter)}
      </p>

      {/* WP-63A：出征陣容殘兵比例＋一鍵補滿再戰（由徵兵營庫存撥兵，免返城免開校場）。 */}
      <div data-ui-id="settle_refill" style={{ marginTop: 10, ...card, minWidth: 260 }}>
        <p style={label}>出征陣容</p>
        <p data-ui-id="settle_force_pct" style={{ ...value, color: hasGap ? STYLE.cinnabar : "#7C5A1E" }}>
          陣容兵力：{readout.pct}%（{readout.current}／{readout.full}）
        </p>
        <p data-ui-id="settle_force_hint" style={{ margin: "4px 0 0", color: "#6C5A43", fontSize: 11, lineHeight: 1.6 }}>
          {hasGap
            ? "補滿即接戰：直接由徵兵營現有庫存撥兵，免返城、免開點兵校場。"
            : "陣容已滿編，可直接接戰或返回主城。"}
        </p>
        {refill && refill.deficits.length > 0 ? (
          <>
            <p data-ui-id="settle_refill_deficits" style={{ margin: "4px 0 0", color: STYLE.cinnabar, fontSize: 11, lineHeight: 1.6 }}>
              徵兵營庫存不足，已盡補：{deficitsText(refill.deficits)}
            </p>
            <button
              type="button"
              data-ui-id="settle_go_recruit"
              onClick={() => onGoRecruit?.()}
              style={{
                marginTop: 6,
                minHeight: 26,
                padding: "0 12px",
                background: "#3A2A1C",
                color: STYLE.gold,
                border: `1px solid ${STYLE.gold}`,
                fontFamily: STYLE.fontTitle,
                fontSize: 12,
                letterSpacing: "0.08em",
                cursor: onGoRecruit ? "pointer" : "default",
              }}
            >
              前往徵兵
            </button>
          </>
        ) : null}
      </div>

      <div data-ui-id="settle_primary" style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 18, marginTop: 12 }}>
{hasGap && (onNextStage || onRetry) ? (
          <button
            type="button"
            data-ui-id={win && hasNextStage ? "settle-refill-next" : "settle-refill"}
            aria-label={nextLabel}
            title="由徵兵營庫存按出征陣容補滿，補完即開戰"
            onClick={refillThenFight}
            style={{
              flex: "0 1 240px",
              minWidth: 168,
              minHeight: 42,
              background: "linear-gradient(180deg, #C8A96B 0%, #9A7B3F 100%)",
              color: "#20180F",
              border: "1px solid #8F8057",
              boxShadow: "inset 0 0 0 2px rgba(60,44,24,0.55), 0 2px 4px rgba(42,31,18,0.35)",
              fontFamily: STYLE.fontTitle,
              fontSize: 16,
              letterSpacing: "0.12em",
              cursor: "pointer",
            }}
          >
            {nextLabel}
          </button>
        ) : null}
        {!hasGap && win && hasNextStage && onNextStage ? (
          <button
            type="button"
            data-ui-id="settle-next-stage"
            onClick={() => onNextStage(settled.roster)}
            style={{
              flex: "0 1 240px",
              minWidth: 168,
              minHeight: 42,
              background: "linear-gradient(180deg, #C8A96B 0%, #9A7B3F 100%)",
              color: "#20180F",
              border: "1px solid #8F8057",
              boxShadow: "inset 0 0 0 2px rgba(60,44,24,0.55), 0 2px 4px rgba(42,31,18,0.35)",
              fontFamily: STYLE.fontTitle,
              fontSize: 16,
              letterSpacing: "0.12em",
              cursor: "pointer",
            }}
          >
            挑 戰 下 一 關
          </button>
        ) : null}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
        {settled.siegeSummary ? (
          <div style={{ ...card, borderLeft: "3px solid #8F6B24" }}>
            <p style={label}>北門城防</p>
            <p data-ui-id="settle_siege_wall" style={{ ...value, color: settled.siegeSummary.wallPct > 0 ? "#7C5A1E" : STYLE.cinnabar }}>
              剩餘 {settled.siegeSummary.wallPct}%（{settled.siegeSummary.wallHp}/{settled.siegeSummary.wallMaxHp}）
            </p>
          </div>
        ) : (
          <div style={{ ...card, borderLeft: "3px solid #8F6B24" }}>
            <p style={label}>首通聲望</p>
            <p data-ui-id="settle_prestige" style={{ ...value, color: settled.firstClear ? "#7C5A1E" : "#6C5A43" }}>
              {settled.firstClear ? `+${firstClearPrestigeOf(stage)}（已入帳）` : "已領過 · 只計保底 +30"}
            </p>
          </div>
        )}
      </div>

      {settled.siegeSummary ? (
        <div
          data-ui-id="siege_settle_summary"
          style={{ marginTop: 10, ...card, minWidth: 260, borderLeft: `3px solid ${win ? "#8F6B24" : STYLE.cinnabar}` }}
        >
          <p style={label}>
            北門守城 · 第 {settled.siegeSummary.wave} 波 {settled.siegeSummary.waveName}
          </p>
          <p style={{ ...value, margin: "2px 0 0" }}>難度段位　{settled.siegeSummary.tierLabel}</p>
          <p style={{ ...value, margin: "2px 0 0" }}>
            城防剩餘 {settled.siegeSummary.wallPct}%（{settled.siegeSummary.wallHp}/{settled.siegeSummary.wallMaxHp}）
          </p>
          {settled.siegeSummary.reward ? (
            <p data-ui-id="siege_reward_line" style={{ margin: "6px 0 0", color: "#7C5A1E", fontSize: 12 }}>
              擊退波次戰利品（已入庫）：{siegeRewardText(settled.siegeSummary.reward)}
            </p>
          ) : (
            <div data-ui-id="siege_defeat_tip" style={{ margin: "6px 0 0" }}>
              <p style={{ margin: 0, color: STYLE.cinnabar, fontSize: 12 }}>
                敗北／撤退不滅檔：烽火雖熄，城池仍存——建築、武將、裝備與傷兵全部保留。
              </p>
              <p style={{ margin: "2px 0 0", color: "#6C5A43", fontSize: 12 }}>
                本場僅損耗糧草 {settled.siegeSummary.foodLost} 與部分傷兵（{report.lost} 人），波次進度不倒退。
              </p>
              <p style={{ margin: "2px 0 0", color: "#6C5A43", fontSize: 12 }}>
                {settled.siegeSummary.wallHp <= 0 ? "城防耐久歸零失守；" : ""}
                建議升級「北門城牆」強化箭塔與城防耐久，或至點兵校場整頓兵馬後再戰。
              </p>
            </div>
          )}
        </div>
      ) : null}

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
        <p style={{ margin: 0, color: "#7C5A1E", fontSize: 12 }}>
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
          <p style={{ margin: "4px 0 0", fontSize: 12, color: "#6C5A43" }}>
            {settled.drops ? "本場無掉落，保底進度照計。" : "敗退／撤退不掉寶。"}
          </p>
        )}
      </div>

      {!win && !retreat ? (
        <div
          data-ui-id="settle_defeat_guide"
          style={{ marginTop: 10, ...card, minWidth: 260, borderLeft: `3px solid ${STYLE.cinnabar}` }}
        >
          <p style={label}>惜敗・整軍</p>
          <p style={{ margin: "3px 0 0", color: "#2D241A", fontSize: 14, lineHeight: 1.7 }}>
            不是兵不勇，是底子薄：糧草撐不住第二輪，兵種又只有一種。
          </p>
          <p style={{ margin: "4px 0 0", color: "#6C5A43", fontSize: 12, lineHeight: 1.75 }}>
            ① 資源建築先升一級——糧田、木場、礦山，產量才跟得上徵兵。
            <br />
            ② 徵兵營往上推：Lv.2 解鎖盾兵、Lv.3 解鎖弓兵，陣才立得住。
          </p>
          <p style={{ margin: "5px 0 0", color: STYLE.cinnabar, fontSize: 11 }}>
            回城後青禾會指你去該升的地方。
          </p>
        </div>
      ) : null}

      {/* WP-63A：出征陣容殘兵比例＋一鍵補滿再戰（由徵兵營庫存撥兵，免返城免開校場）。 */}
      <div data-ui-id="settle_refill" style={{ marginTop: 10, ...card, minWidth: 260 }}>
        <p style={label}>出征陣容</p>
        <p data-ui-id="settle_force_pct" style={{ ...value, color: hasGap ? STYLE.cinnabar : "#7C5A1E" }}>
          陣容兵力：{readout.pct}%（{readout.current}／{readout.full}）
        </p>
        <p data-ui-id="settle_force_hint" style={{ margin: "4px 0 0", color: "#6C5A43", fontSize: 11, lineHeight: 1.6 }}>
          {hasGap
            ? "補滿即接戰：直接由徵兵營現有庫存撥兵，免返城、免開點兵校場。"
            : "陣容已滿編，可直接接戰或返回主城。"}
        </p>
        {refill && refill.deficits.length > 0 ? (
          <>
            <p data-ui-id="settle_refill_deficits" style={{ margin: "4px 0 0", color: STYLE.cinnabar, fontSize: 11, lineHeight: 1.6 }}>
              徵兵營庫存不足，已盡補：{deficitsText(refill.deficits)}
            </p>
            <button
              type="button"
              data-ui-id="settle_go_recruit"
              onClick={() => onGoRecruit?.()}
              style={{
                marginTop: 6,
                minHeight: 26,
                padding: "0 12px",
                background: "#3A2A1C",
                color: STYLE.gold,
                border: `1px solid ${STYLE.gold}`,
                fontFamily: STYLE.fontTitle,
                fontSize: 12,
                letterSpacing: "0.08em",
                cursor: onGoRecruit ? "pointer" : "default",
              }}
            >
              前往徵兵
            </button>
          </>
        ) : null}
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", gap: 18, marginTop: 14 }}>
        {hasGap && (onNextStage || onRetry) ? (
          <button
            type="button"
            data-ui-id={win && hasNextStage ? "settle-refill-next" : "settle-refill"}
            aria-label={nextLabel}
            title="由徵兵營庫存按出征陣容補滿，補完即開戰"
            onClick={refillThenFight}
            style={{
              flex: "0 1 240px",
              minWidth: 168,
              minHeight: 42,
              background: "linear-gradient(180deg, #C8A96B 0%, #9A7B3F 100%)",
              color: "#20180F",
              border: "1px solid #8F8057",
              boxShadow: "inset 0 0 0 2px rgba(60,44,24,0.55), 0 2px 4px rgba(42,31,18,0.35)",
              fontFamily: STYLE.fontTitle,
              fontSize: 16,
              letterSpacing: "0.12em",
              cursor: "pointer",
            }}
          >
            {nextLabel}
          </button>
        ) : null}
        {!hasGap && win && hasNextStage && onNextStage ? (
          <button
            type="button"
            data-ui-id="settle-next-stage"
            onClick={() => onNextStage(settled.roster)}
            style={{
              flex: "0 1 240px",
              minWidth: 168,
              minHeight: 42,
              background: "linear-gradient(180deg, #C8A96B 0%, #9A7B3F 100%)",
              color: "#20180F",
              border: "1px solid #8F8057",
              boxShadow: "inset 0 0 0 2px rgba(60,44,24,0.55), 0 2px 4px rgba(42,31,18,0.35)",
              fontFamily: STYLE.fontTitle,
              fontSize: 16,
              letterSpacing: "0.12em",
              cursor: "pointer",
            }}
          >
            挑 戰 下 一 關
          </button>
        ) : null}
        {onRetry ? (
          <button
            type="button"
            data-ui-id="settle-retry"
            aria-label="再 戰 此 關"
            title={canRetry ? `以戰後殘兵 ${remaining} 再戰此關` : "麾下已無餘兵，請回城點兵補兵"}
            disabled={!canRetry}
            onClick={() => {
              if (!canRetry) return
              // P0：只把戰後真實殘兵交回父層重開，絕不沿用開戰前滿編快照。
              onRetry(settled.roster)
            }}
            style={{
              flex: "0 1 210px",
              minWidth: 150,
              minHeight: 42,
              background: canRetry
                ? "linear-gradient(180deg, #7B8061 0%, #4F5842 100%)"
                : "linear-gradient(180deg, #8A8578 0%, #5A564C 100%)",
              color: canRetry ? "#F3E8CA" : "#C9C2B0",
              border: "1px solid #8F8057",
              boxShadow: "inset 0 0 0 2px rgba(36,39,28,0.72), 0 2px 4px rgba(42,31,18,0.35)",
              fontFamily: STYLE.fontTitle,
              fontSize: 16,
              letterSpacing: "0.12em",
              cursor: canRetry ? "pointer" : "not-allowed",
              opacity: canRetry ? 1 : 0.6,
            }}
          >
            {canRetry ? "再 整 兵 馬" : "麾下已無餘兵"}
          </button>
        ) : null}
        <button
          type="button"
          data-ui-id="settle-back"
          onClick={() => {
            // 戰敗回城：留一枚整軍待辦，主城由青禾接住（勝／撤退不彈）。
            if (!win && !retreat) {
              try {
                window.localStorage.setItem("mogong.defeatGuide.v1", "pending")
              } catch { /* 忽略 */ }
            }
            onClose()
          }}
          style={{
            flex: "0 1 210px",
            minWidth: 150,
            minHeight: 42,
            background: "linear-gradient(180deg, #7B8061 0%, #4F5842 100%)",
            color: "#F3E8CA",
            border: "1px solid #8F8057",
            boxShadow: "inset 0 0 0 2px rgba(36,39,28,0.72), 0 2px 4px rgba(42,31,18,0.35)",
            fontFamily: STYLE.fontTitle,
            fontSize: 16,
            letterSpacing: "0.12em",
            cursor: "pointer",
          }}
        >
          {win || retreat ? "返 回 主 城" : "回 城 整 軍"}
        </button>
      </div>
    </div>
    </div>
  )
}
