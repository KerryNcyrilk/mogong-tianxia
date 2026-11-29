import { useMemo, useState } from "react"
import { STYLE } from "../city/tokens.ts"
import { ExpeditionBoard } from "../BattleView.tsx"
import type { FieldId } from "../../art/manifest.ts"
import { fieldSprites } from "../../art/manifest.ts"
import { InvasionCurtain, curtainTotal } from "../battle/InvasionCurtain.tsx"
import type { BoardState } from "../../combat/board.ts"
import { addPrestige, facilityLevel } from "../../config/facilities.ts"
import {
  LEGACY_CLEARED_KEY,
  firstClearPrestigeOf,
  markStageCleared,
  mergeLegacyCleared,
  stagePrestigeGain,
} from "../../city/prestigeTrack.ts"
import { towerAura } from "../../config/scenic.ts"
import { GENERAL_CONFIG } from "../../general/config.ts"
import { INTERNAL_CONFIG } from "../../internal/config.ts"
import { troopRows } from "../../general/engine.ts"
import { buildSquads } from "../../demo/squads.ts"
import { settleBattle } from "../../demo/settle.ts"
import type { SettleReport, Stage, StageFile } from "../../demo/types.ts"
import { addDrops, dropRateMultOf, lootOf, pityLabel, rollStageDrops, seedOf } from "../../engine/lootTable.ts"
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
  onLog,
}: {
  stage: Stage
  file: StageFile
  roster: RosterState
  internal: InternalState
  onApply: (result: Settled) => void
  /** HOTFIX：未編隊時回城開校場（一鍵自動編隊）。 */
  onGoDrill?: () => void
  onClose: () => void
  onLog: (message: string) => void
}) {
  // 出征一開始就把陣容與內政快照凍結：戰後回寫會清空校場，
  // 若用即時 props 重算 buildSquads，結算畫面會誤判 empty-formation。
  const [entry] = useState(() => ({ roster, internal }))
  // WP-21：寶塔（墨家鎮城塔）全軍光環——防禦按級加成、暴擊交棋盤擲骰。
  const aura = useMemo(() => towerAura(facilityLevel(entry.internal.levels, "shrine")), [entry])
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
  // WP-26 第 0 項：入場 1 秒黑幕（?dev=1 快轉）。只擋視覺，棋盤照樣預載。
  const [curtain, setCurtain] = useState(true)

  function finish(board: BoardState) {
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
    // 舊 localStorage 紀錄先併入，老玩家唔會因換存檔格式而重複領首通。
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
      patched = { ...patched, roster: marked.roster, firstClear: marked.first }
      try {
        window.localStorage.setItem(LEGACY_CLEARED_KEY, JSON.stringify(marked.roster.clearedStages ?? []))
      } catch {
        // 私隱模式失敗時以存檔為準，唔阻撓結算。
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
  }

  return (
    <div
      data-ui-id="expedition_view"
      data-battle-fullscreen="1"
      style={{
        position: "absolute",
        inset: 0,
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
        padding: 4,
        boxSizing: "border-box",
        gap: 4,
        overflow: "hidden",
      }}
    >
      {curtain ? (
        <InvasionCurtain stageName={stage.name} totalMs={curtainTotal(window.location.search)} onDone={() => setCurtain(false)} />
      ) : null}
      <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        <span
          style={{
            color: STYLE.gold,
            fontSize: 14,
            background: "#1A120C",
            padding: "4px 10px",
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
            padding: "3px 8px",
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
          onClick={onClose}
          style={{
            marginLeft: "auto",
            minWidth: 88,
            minHeight: 32,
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
            出征條件不足：{built.reason === "empty-formation" ? "校場三格全空，未派兵。" : built.reason === "unknown-unit" ? "編隊內有未知兵種。" : built.reason}
          </p>
          <button
            type="button"
            data-ui-id="expedition_go_drill"
            onClick={() => onGoDrill?.()}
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
            回城去校場編隊（一鍵自動編隊）
          </button>
        </div>
      ) : settled ? (
        <SettlementPanel before={before} settled={settled} stage={stage} onClose={onClose} />
      ) : (
        <>
        {(stage.briefing?.length ?? 0) > 0 ? (
          <div
            data-ui-id="stage_briefing"
            style={{
              background: "#1A120C",
              padding: "6px 10px",
              boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
              color: STYLE.textMuted,
              fontSize: 12,
              lineHeight: 1.7,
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
          <ExpeditionBoard squads={built.squads} onFinish={finish} field={FIELD_OF_STAGE[stage.id] ?? "yecun"} />
        </div>
        </>
      )}
    </div>
  )
}

function SettlementPanel({
  before,
  settled,
  stage,
  onClose,
}: {
  before: { rows: { name: string; count: number }[]; coin: number; levels: { id: string; name: string; level: number }[] }
  settled: Settled
  stage: Stage
  onClose: () => void
}) {
  const report = settled.report
  const after = troopRows(settled.roster, GENERAL_CONFIG)
  const title = report.outcome === "win" ? "大勝" : report.outcome === "retreat" ? "撤退" : "敗退"
  return (
    <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "flex-start" }}>
      <div style={{ minWidth: 320 }}>
        <p style={{ margin: 0, color: report.outcome === "win" ? STYLE.complete : STYLE.cinnabar, fontSize: 16 }}>
          {stage.name}　{title}
        </p>
        <p style={{ margin: "6px 0 0", fontSize: 12, lineHeight: 1.8 }}>
          殲敵 {report.enemyKilled}／{report.enemyDeployed}　經驗 {report.expPerGeneral}×{report.levels.length}　戰利品{" "}
          {report.lootCoin} 刀幣
          <br />
          回兵 {report.returned}　損失 {report.lost}　民心 {Math.round(report.moraleFrom)} → {report.moraleTo}
        </p>
        <p style={{ margin: "6px 0 0", fontSize: 12 }}>刀幣：{before.coin} → {Math.floor(settled.internal.resources.coin)}</p>
        <p data-ui-id="settle_prestige" style={{ margin: "2px 0 0", fontSize: 12, color: settled.firstClear ? STYLE.gold : STYLE.textMuted }}>
          {settled.firstClear ? `首通聲望 +${firstClearPrestigeOf(stage)}（已入帳）` : "重複通關：只計保底聲望 +30"}
        </p>
      </div>
      <div data-ui-id="settle_drops" style={{ minWidth: 300 }}>
        <p style={{ margin: 0, color: STYLE.gold, fontSize: 12 }}>
          本場掉落（保底 {pityLabel(settled.pityAfter ?? 0)}）
          {settled.pityTriggered ? "　·　保底觸發" : ""}
        </p>
        {settled.drops && settled.drops.length > 0 ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 4 }}>
            {settled.drops.map((eid, index) => {
              const gear = gearOf(eid)
              if (!gear) return null
              const frame = frameOf(gear.tier)
              return (
                <div
                  key={`${eid}-${index}`}
                  data-ui-id={`settle_drop_${eid}`}
                  title={`${gear.name}　${TIER_LABEL[gear.tier]}·${SLOT_LABEL[gear.slot]}`}
                  style={{ position: "relative", width: 48, height: 48 }}
                >
                  <img src={gear.art.src} width={48} height={48} alt={gear.name} style={{ display: "block", position: "absolute", inset: 0 }} />
                  <img src={frame.src} width={48} height={48} alt="" style={{ display: "block", position: "absolute", inset: 0 }} />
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
      <div style={{ minWidth: 240 }}>
        <p style={{ margin: 0, color: STYLE.gold, fontSize: 12 }}>武將經驗</p>
        {report.levels.map((entry) => (
          <p key={entry.generalId} style={{ margin: "2px 0 0", fontSize: 12 }}>
            {entry.name}　Lv.{entry.from} → Lv.{entry.to}
          </p>
        ))}
      </div>
      <div style={{ minWidth: 240 }}>
        <p style={{ margin: 0, color: STYLE.gold, fontSize: 12 }}>兵力七行（前 → 後）</p>
        {after.map((row, index) => (
          <p key={row.name} style={{ margin: "2px 0 0", fontSize: 12, fontFamily: STYLE.fontValue }}>
            {row.name}　{before.rows[index]?.count ?? 0} → {row.count}
          </p>
        ))}
      </div>
      <button
        type="button"
        data-ui-id="settle-back"
        onClick={onClose}
        style={{
          minWidth: 96,
          minHeight: 32,
          background: STYLE.gold,
          color: STYLE.border,
          border: 0,
          fontFamily: STYLE.fontValue,
          fontSize: 12,
          cursor: "pointer",
        }}
      >
        回城
      </button>
    </div>
  )
}
