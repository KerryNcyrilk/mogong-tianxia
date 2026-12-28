import { useState } from "react"
import { STYLE } from "../city/tokens.ts"
import { HUD } from "../city/hudAssets.ts"
import { deficitsText, forceReadoutOf, lineupOrdersOf, type RefillDeficit } from "../../general/refill.ts"
import { WIN_EXP_PER_ENEMY_BY_STAGE } from "../../balance/wp13.ts"
import { bossSprites, type FieldId } from "../../art/manifest.ts"
import { winExpPerEnemyOf } from "../../dev/devOverrides.ts"
import type { Stage, StageFile } from "../../demo/types.ts"
import type { GeneralConfig, RosterState } from "../../general/types.ts"
import { isArmyUnderstrength, recommendedTroops, stageCompare } from "../../config/battleCompare.ts"
import { firstClearPrestigeOf, isStageCleared } from "../../city/prestigeTrack.ts"
import { STAGE_TIER_CAP, poolFor } from "../../engine/lootTable.ts"
import { SLOT_LABEL, TIER_LABEL, type GearDef, type GearTier } from "../../config/equipment30.ts"
import { modifierOf, victoryLine, TERRAIN } from "../../config/stageModifiers.ts"
import { isTestUnlockAll } from "../../config/progression.ts"

/**
 * WP-15 第 1 項：出城入口的「出征選關」彈窗內容。
 * 由 CityScreen 包在 CityModal 內置中顯示（大地圖 40×40 ｜ 關卡），
 * 每關列出敵兵、建議等級、獎勵經驗與「立即出戰」，點即帶點兵校場陣容入 12×8 棋盤。
 */
/** 關卡→戰場地貌（與 ExpeditionView 同口徑）；S4／S5 已接 Boss 立繪。 */
const FIELD_OF_STAGE: Record<string, FieldId> = {
  s_yecun: "yecun",
  s_shankou: "shankou",
  s_qinying: "qinying",
  s_hangu: "hangu",
  s_xianyang: "xianyang",
}

export function StageMap({
  file,
  formation,
  ready,
  blocker,
  roster,
  config,
  onPick,
  onSweep,
  onGoDrill,
  onClose,
  unlockedUnits,
  focusStage,
  onFillAll,
  onGoRecruit,
  drillLevel,
}: {
  file: StageFile
  formation: readonly string[]
  ready: boolean
  /** HOTFIX：未編隊時講清楚差咩（缺武將／0 兵／三格全空）。 */
  blocker?: string
  /** WP-35A：我方編隊（算戰力用）；缺項即顯示 0。 */
  roster?: RosterState | null
  config?: GeneralConfig | null
  onPick: (id: string) => void
  /** WP-37A：已通關關卡一鍵掃蕩（headless 自動戰鬥，直接出戰報）。 */
  onSweep?: (id: string) => void
  onGoDrill: () => void
  onClose: () => void
  /** WP-60B：當前已解鎖兵種（canonical id），克制建議只推可用的兵。 */
  unlockedUnits?: readonly string[]
  /** 引導收尾帶入的首戰關卡：卡面加「首戰」金標，玩家一眼認得打哪一關。 */
  focusStage?: string
  /** WP-63A：全軍一鍵補滿（由兵營庫存撥兵），回傳實補與缺口供就地顯示。 */
  onFillAll?: () => { added: number; deficits: RefillDeficit[] }
  /** WP-63A：缺口時的「前往徵兵」入口。 */
  onGoRecruit?: () => void
  /** 點兵校場實際等級（對齊點兵校場統率上限曲線）。 */
  drillLevel?: number
}) {
  /** WP-59B 第 5 項：低兵力防呆——確認框留住待出征關卡 id。 */
  const [askStage, setAskStage] = useState<string | null>(null)
  /** 出征陣容現況：總帶兵、帶兵上限，以及 0 兵武將。 */
  const army = (() => {
    if (!roster || !config) return null
    const slots = roster.formation.filter((slot) => slot?.generalId)
    if (!slots.length) return null
    let total = 0
    const idle: string[] = []
    for (const slot of slots) {
      const record = roster.generals.find((item) => item.id === slot.generalId)
      total += Math.max(0, Math.round(slot.count ?? 0))
      if (record && Math.max(0, Math.round(slot.count ?? 0)) <= 0) idle.push(record.name)
    }
    if (total <= 0 && idle.length === 0) return null
    return { total, idle }
  })()

  /** 僅在無兵、有 0 兵空將、或低於推薦兵力且戰力低於敵軍時提醒補兵。 */
  const unlockedSet = unlockedUnits ? new Set(unlockedUnits) : undefined
  const pickOrAsk = (id: string) => {
    const stage = file.stages.find((row) => row.id === id)
    if (!stage) {
      onPick(id)
      return
    }
    const enemyTotal = stage.enemy.reduce((sum, draft) => sum + draft.count, 0)
    const ours = army?.total ?? 0
    const cmp = stageCompare(stage, roster ?? null, config ?? null, unlockedSet)
    const rec = recommendedTroops(stage, roster ?? null, config ?? null)
    if (
      isArmyUnderstrength({
        ours,
        idleCount: army?.idle.length ?? 0,
        recTroops: rec,
        enemyTotal,
        ourPower: cmp.ours,
        enemyPower: cmp.theirs,
      })
    ) {
      setAskStage(id)
      return
    }
    onPick(id)
  }
  // WP-63A：補滿結果就地回饋（實補幾兵、尚欠幾兵），不用全局提示蓋住戰力對比。
  const [fillNote, setFillNote] = useState<{ added: number; deficits: RefillDeficit[] } | null>(null)
  const orders = roster && config ? lineupOrdersOf(roster) : []
  const readout = roster && config ? forceReadoutOf(roster, config, orders, drillLevel) : null
  const full = readout ? readout.missing === 0 : true
  const canFill = Boolean(onFillAll) && ready && !full

  return (
    <div
      data-ui-id="stage_map"
      style={{
        width: "100%",
        maxWidth: "96vw",
        fontFamily: STYLE.fontTitle,
        color: STYLE.text,
        padding: 14,
        boxSizing: "border-box",
      }}
    >
      <div
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          backgroundImage: `url(${HUD.modalHeader})`,
          backgroundSize: "100% 100%",
          backgroundRepeat: "no-repeat",
          padding: "2px 10px",
        }}
      >
        <span style={{ color: STYLE.border, fontSize: 16 }}>出征選關</span>
        <span style={{ color: STYLE.border, fontSize: 12 }}>大地圖 40×40 ｜ 關卡</span>
        <button
          type="button"
          data-ui-id="stage_close"
          onClick={onClose}
          style={{
            marginLeft: "auto",
            minWidth: 60,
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
          回城
        </button>
      </div>
      <p data-ui-id="stage_formation_line" style={{ margin: "6px 0 10px", color: ready ? STYLE.textMuted : STYLE.cinnabar, fontSize: 12 }}>
        點兵校場陣容：{formation.join("／") || "空"}
        {ready ? "" : `　（${blocker ?? "未編隊"}）`}
      </p>
      {/* WP-63A：全軍一鍵補滿——出征前一次補齊，免回城開徵兵營。 */}
      <div
        data-ui-id="stage_fill_row"
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: 8,
          marginBottom: 10,
          padding: "6px 8px",
          background: STYLE.panel,
          boxShadow: `inset 0 0 0 1px ${STYLE.gold}, inset 0 0 0 2px ${STYLE.border}`,
        }}
      >
        <button
          type="button"
          data-ui-id="stage_fill_all"
          data-fill-state={full ? "full" : canFill ? "ready" : "blocked"}
          disabled={!canFill}
          onClick={() => {
            if (!onFillAll) return
            setFillNote(onFillAll())
          }}
          style={{
            minHeight: 30,
            padding: "0 14px",
            background: canFill ? STYLE.panelRaise : STYLE.panel,
            color: canFill ? STYLE.gold : STYLE.textMuted,
            border: 0,
            boxShadow: `inset 0 0 0 1px ${canFill ? STYLE.gold : STYLE.queued}`,
            fontFamily: STYLE.fontTitle,
            fontSize: 13,
            letterSpacing: 1,
            cursor: canFill ? "pointer" : "default",
            whiteSpace: "nowrap",
          }}
        >
          {full ? "兵員已滿" : "全 軍 補 滿"}
        </button>
        {readout ? (
          <span data-ui-id="stage_fill_readout" style={{ color: STYLE.textMuted, fontSize: 11, fontFamily: STYLE.fontValue }}>
            陣容兵力 {readout.pct}%（{readout.current}／{readout.full}）· 尚缺 {readout.missing}
          </span>
        ) : null}
        {fillNote && fillNote.added > 0 ? (
          <span data-ui-id="stage_fill_added" style={{ color: STYLE.complete, fontSize: 11, fontFamily: STYLE.fontValue }}>
            已由徵兵營撥補 {fillNote.added} 兵
          </span>
        ) : null}
        {fillNote && fillNote.deficits.length > 0 ? (
          <>
            <span data-ui-id="stage_fill_deficits" style={{ color: STYLE.cinnabar, fontSize: 11, fontFamily: STYLE.fontValue }}>
              徵兵營庫存不足，已盡補：{deficitsText(fillNote.deficits)}
            </span>
            <button
              type="button"
              data-ui-id="stage_fill_go_recruit"
              onClick={() => onGoRecruit?.()}
              style={{
                minHeight: 24,
                padding: "0 10px",
                background: STYLE.panelRaise,
                color: STYLE.gold,
                border: 0,
                boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
                fontFamily: STYLE.fontTitle,
                fontSize: 11,
                cursor: "pointer",
                whiteSpace: "nowrap",
              }}
            >
              前往徵兵
            </button>
          </>
        ) : null}
      </div>
      {ready ? null : (
        <div style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 10 }}>
          <button
            type="button"
            data-ui-id="stage_go_drill"
            onClick={onGoDrill}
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
            前往點兵校場編隊（有「一鍵自動編隊」）
          </button>
          <span style={{ color: STYLE.textMuted, fontSize: 11 }}>編好即刻回到此頁，各關「立即出戰」會自動解鎖</span>
        </div>
      )}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 8 }}>
        {file.stages.map((stage, stageIndex) => {
          const total = stage.enemy.reduce((sum, draft) => sum + draft.count, 0)
          const kinds = stage.enemy.map((draft) => `${UNIT_NAME[draft.type]}${draft.count}`).join("　")
          const per = stageWinExp(stage)
          // WP-35A-A：戰前敵我戰力對比＋兵種克制。
          const cmp = stageCompare(stage, roster ?? null, config ?? null, unlockedSet)
          // WP-37A：已首通關卡才可掃蕩（避免用掃蕩偷首通聲望與首通賞）。
          const cleared = roster ? isStageCleared(roster, stage.id) : false
          // WP-25：每關卡片顯示自家敵將立繪，Boss 圖不再只做素材存貨。
          const boss = bossSprites[FIELD_OF_STAGE[stage.id] ?? "yecun"]
          // WP-40 ①：戰前情報＋掉落預覽（增量資料，不改 data/*.json）。
          const mod = modifierOf(stage.id)
          // WP-60B：S1–S10 嚴格逐關解鎖——首關恆開，其後必須先通關前一關（測試全開可任意跳關）。
          const unlockAll = isTestUnlockAll()
          const prev = file.stages[stageIndex - 1]
          const unlocked = unlockAll || stageIndex === 0 || Boolean(roster?.clearedStages?.includes(prev?.id ?? ""))
          const lockText = prev ? `通關〈${prev.name}〉後解鎖` : ""
          return (
            <div
              key={stage.id}
              data-stage-id={stage.id}
              data-stage-locked={unlocked ? "0" : "1"}
              style={{
                position: "relative",
                background: STYLE.panelRaise,
                boxShadow: `inset 0 0 0 1px ${STYLE.border}, inset 0 0 0 2px ${!unlocked ? STYLE.queued : ready ? STYLE.gold : STYLE.queued}`,
                filter: unlocked ? undefined : "grayscale(0.45)",
                padding: 10,
                display: "flex",
                flexDirection: "column",
                gap: 4,
                boxSizing: "border-box",
              }}
            >
              {focusStage === stage.id ? (
                <span
                  data-ui-id={`stage_focus_${stage.id}`}
                  style={{
                    position: "absolute",
                    top: 4,
                    right: 4,
                    background: STYLE.panelRaise,
                    color: STYLE.gold,
                    border: `1px solid ${STYLE.gold}`,
                    padding: "2px 8px",
                    fontSize: 11,
                    fontWeight: 700,
                    letterSpacing: 2,
                    zIndex: 2,
                  }}
                >
                  首戰・教學
                </span>
              ) : null}
              <img
                src={boss.src}
                width={46}
                height={61}
                alt={boss.label}
                title={`敵將：${boss.label}`}
                data-ui-id={`stage_boss_${stage.id}`}
                loading="lazy"
                style={{
                  display: "block",
                  alignSelf: "flex-start",
                  objectFit: "cover",
                  background: STYLE.panel,
                  boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
                }}
              />
              <span
                style={{
                  display: "block",
                  color: STYLE.border,
                  fontSize: 13,
                  lineHeight: 1.4,
                  padding: "3px 8px",
                  backgroundImage: `url(${HUD.stageBanner})`,
                  backgroundSize: "auto 320%",
                  backgroundPosition: "center",
                  backgroundRepeat: "no-repeat",
                }}
              >
                {stage.name}　建議 Lv.{stage.level}
              </span>
              <span style={{ color: STYLE.textMuted, fontSize: 11, lineHeight: 1.6 }}>{stage.note}</span>
              <span style={{ fontSize: 11 }}>敵兵 {total}　{kinds}</span>
              <span
                data-ui-id={`stage_compare_${stage.id}`}
                style={{
                  fontSize: 11,
                  color:
                    cmp.verdict.tone === "win" ? STYLE.building : cmp.verdict.tone === "even" ? STYLE.gold : STYLE.cinnabar,
                }}
              >
                我方 {cmp.ours} · 敵軍 {cmp.theirs} · <b>{ready ? cmp.verdict.label : "尚未編隊"}</b>
                {` · 推薦兵力 ${recommendedTroops(stage, roster ?? null, config ?? null)}（現有 ${army?.total ?? 0}）`}
              </span>
              <span
                data-ui-id={`stage_power_bar_${stage.id}`}
                style={{ display: "block", height: 6, background: STYLE.panel, boxShadow: `inset 0 0 0 1px ${STYLE.border}` }}
              >
                <span
                  style={{
                    display: "block",
                    height: "100%",
                    width: `${Math.min(100, Math.round((cmp.ours / Math.max(1, cmp.ours + cmp.theirs)) * 100))}%`,
                    background: cmp.verdict.tone === "win" ? STYLE.building : cmp.verdict.tone === "even" ? STYLE.gold : STYLE.cinnabar,
                  }}
                />
              </span>
              {cmp.hint ? (
                <span data-ui-id={`stage_counter_${stage.id}`} style={{ color: STYLE.textMuted, fontSize: 11, lineHeight: 1.5 }}>
                  {cmp.hint.note}
                </span>
              ) : null}
              <span style={{ color: STYLE.complete, fontSize: 11 }}>
                獎勵經驗 {per * total}（{per}／敵）· 戰利品 {total * 6} 刀幣
              </span>
              {mod ? (
                <div
                  data-ui-id={`stage_intel_${stage.id}`}
                  style={{ display: "flex", flexDirection: "column", gap: 1, fontSize: 11, lineHeight: 1.55, color: STYLE.textMuted }}
                >
                  <span data-ui-id={`stage_victory_${stage.id}`} style={{ color: STYLE.complete }}>
                    勝利：{victoryLine(mod.victory)}
                  </span>
                  <span>地形：{[...new Set(mod.terrain.map((cell) => TERRAIN[cell.kind].label))].join("、")}</span>
                  <span title={mod.affix.note}>詞綴：{mod.affix.label}</span>
                  <span>推薦：{mod.recommend}</span>
                </div>
              ) : null}
              <div
                data-ui-id={`stage_loot_${stage.id}`}
                style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: 11, lineHeight: 1.5 }}
              >
                <span data-ui-id={`stage_first_${stage.id}`} style={{ color: cleared ? STYLE.textMuted : STYLE.gold }}>
                  {cleared ? "首通已領 · 再戰只計保底 +30 聲望" : `首通：聲望 +${firstClearPrestigeOf(stage)}`}
                </span>
                <span style={{ color: STYLE.textMuted }}>
                  常駐：{(mod?.dropFocus.resources ?? []).join("・")}
                  {mod ? ` · ${mod.dropFocus.slots.join("／")}` : ""}
                </span>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                  {previewGears(stage.id).map((gear) => (
                    <span
                      key={gear.eid}
                      data-ui-id={`stage_drop_${stage.id}_${gear.eid}`}
                      title={gearTitle(gear)}
                      style={{
                        display: "inline-block",
                        padding: "1px 5px",
                        color: TIER_COLOR[gear.tier],
                        boxShadow: `inset 0 0 0 1px ${TIER_COLOR[gear.tier]}`,
                        cursor: "help",
                      }}
                    >
                      {gear.name}
                    </span>
                  ))}
                </div>
              </div>
              <button
                type="button"
                data-ui-id={`stage_go_${stage.id}`}
                disabled={!ready || !unlocked}
                onClick={() => (unlocked ? pickOrAsk(stage.id) : undefined)}
                title={!unlocked ? lockText : ready ? `立即出戰 ${stage.name}` : "先到點兵校場編隊"}
                style={{
                  marginTop: 4,
                  width: "100%",
                  minHeight: 34,
                  background: unlocked && ready ? STYLE.gold : STYLE.queued,
                  backgroundImage: `url(${unlocked && ready ? HUD.btnPrimary : HUD.btnDisabled})`,
                  backgroundSize: "100% 100%",
                  backgroundRepeat: "no-repeat",
                  color: unlocked && ready ? STYLE.border : STYLE.textMuted,
                  border: 0,
                  fontFamily: STYLE.fontTitle,
                  fontSize: 13,
                  cursor: unlocked && ready ? "pointer" : "not-allowed",
                }}
              >
                {unlocked ? "立即出戰" : lockText}
              </button>
              {cleared ? (
                <button
                  type="button"
                  data-ui-id={`stage_sweep_${stage.id}`}
                  disabled={!ready || !unlocked}
                  onClick={() => (unlocked ? onSweep?.(stage.id) : undefined)}
                  title={ready ? `一鍵掃蕩 ${stage.name}（無須入棋盤，直接結算）` : "先到點兵校場編隊"}
                  style={{
                    width: "100%",
                    minHeight: 30,
                    background: ready ? "rgb(110,74,34)" : STYLE.queued,
                    color: ready ? "rgb(244,231,200)" : STYLE.textMuted,
                    border: 0,
                    boxShadow: `inset 0 0 0 1px ${ready ? STYLE.gold : STYLE.border}`,
                    fontFamily: STYLE.fontTitle,
                    fontSize: 12,
                    letterSpacing: "0.14em",
                    cursor: ready ? "pointer" : "not-allowed",
                  }}
                >
                  一鍵掃蕩
                </button>
              ) : null}
            </div>
          )
        })}
      </div>
      {askStage ? (
        <div
          data-ui-id="stage_troop_warn"
          style={{
            position: "fixed",
            left: "50%",
            top: "50%",
            transform: "translate(-50%, -50%)",
            zIndex: 120,
            width: 360,
            padding: "16px 18px",
            textAlign: "center",
            background: "#1A120C",
            boxShadow: "inset 0 0 0 1px #C9A227, inset 0 0 0 3px #1A120C, inset 0 0 0 4px #6E8B4F",
            color: STYLE.text,
          }}
        >
          <div style={{ color: "#E8C868", fontSize: 15, letterSpacing: "0.12em" }}>兵馬未足</div>
          <div style={{ margin: "10px 0 12px", fontSize: 12, lineHeight: 1.9, color: "#C8BFA8" }}>
            {army?.idle.length ? `陣中有武將未帶一兵：${army.idle.join("、")}。` : ""}
            兵少則陣虛，先行補兵較穩妥；仍要出戰亦可，惟傷亡自負。
          </div>
          <div style={{ display: "flex", gap: 8, justifyContent: "center" }}>
            <button
              type="button"
              data-ui-id="stage_troop_go_drill"
              onClick={() => {
                setAskStage(null)
                onGoDrill()
              }}
              style={{
                minWidth: 116,
                minHeight: 32,
                background: "#3C4A34",
                color: "#F3E3C6",
                border: 0,
                boxShadow: "inset 0 0 0 1px #6E8B4F",
                fontFamily: STYLE.fontTitle,
                fontSize: 13,
                cursor: "pointer",
              }}
            >
              前往補兵
            </button>
            <button
              type="button"
              data-ui-id="stage_troop_force_go"
              onClick={() => {
                const id = askStage
                setAskStage(null)
                onPick(id)
              }}
              style={{
                minWidth: 116,
                minHeight: 32,
                background: "#8A2E22",
                color: "#F3E3C6",
                border: 0,
                boxShadow: "inset 0 0 0 1px #C9A227",
                fontFamily: STYLE.fontTitle,
                fontSize: 13,
                cursor: "pointer",
              }}
            >
              仍要出戰
            </button>
          </div>
        </div>
      ) : null}
      <p style={{ margin: "10px 0 0", color: STYLE.textMuted, fontSize: 11, lineHeight: 1.7 }}>
        12×8 手動棋盤。勝：經驗＝敵兵×獎勵倍率、戰利品＝敵兵×6 刀幣；第一、二關首敗保護：敗傷兵不逾 10%、撤退保留 100%（通關後回復一般結算：敗傷兵 40%、撤退保留 70%）。戰後一鍵回城結算。
      </p>
    </div>
  )
}

/** 每一敵兵經驗：按關卡表（WP-13），再疊開發者覆寫乘數。 */
function stageWinExp(stage: Stage): number {
  return winExpPerEnemyOf(WIN_EXP_PER_ENEMY_BY_STAGE[stage.id] ?? 4)
}

const UNIT_NAME: Record<Stage["enemy"][number]["type"], string> = {
  cavalry: "騎",
  blade: "刀",
  beast: "獸",
  bow: "弓",
  scholar: "學",
  halberd: "戟",
  shield: "盾",
}

/** 品階色標：沿用城市 11 色 token，不另開新 hex。 */
const TIER_COLOR: Record<GearTier, string> = {
  white: STYLE.textMuted,
  green: STYLE.building,
  red: STYLE.cinnabar,
  gold: STYLE.complete,
  darkgold: STYLE.gold,
}

/** 掉率檔位（口語，不對外報未校準的小數）。 */
const TIER_ODDS: Record<GearTier, string> = {
  white: "常見",
  green: "少見",
  red: "稀有",
  gold: "史詩",
  darkgold: "傳說",
}

const TIER_RANK: readonly GearTier[] = ["white", "green", "red", "gold", "darkgold"]

/**
 * WP-40 ①：本關常駐掉落裝備預覽——取實際掉落池（與 `rollStageDrops` 同一口徑），
 * 按品階由高到低取前三件，避免卡片列滿三十件。
 */
export function previewGears(stageId: string, limit = 3): GearDef[] {
  const pool = poolFor(stageId)
  return pool
    .slice()
    .sort((a, b) => TIER_RANK.indexOf(b.tier) - TIER_RANK.indexOf(a.tier) || (a.eid < b.eid ? -1 : 1))
    .slice(0, limit)
}

/** 懸停：部位、品階、六維加成、掉率檔位。 */
export function gearTitle(gear: GearDef): string {
  const bonus = Object.entries(gear.bonus)
    .map(([key, value]) => `${STAT_LABEL[key] ?? key}+${value}`)
    .join("　")
  const cap = STAGE_TIER_CAP[gear.stages[0] ?? ""] ?? gear.tier
  return `${gear.name}（${TIER_LABEL[gear.tier]}·${SLOT_LABEL[gear.slot]}）\n${bonus || "無屬性加成"}\n掉率檔位：${TIER_ODDS[gear.tier]}（本關上限 ${TIER_LABEL[cap]}）`
}

const STAT_LABEL: Record<string, string> = {
  atk: "攻",
  def: "防",
  int: "智",
  spi: "精神",
  spd: "速",
  cmd: "統",
}
