import { useState } from "react"
import { HUD } from "../city/hudAssets.ts"
import { WIN_EXP_PER_ENEMY_BY_STAGE } from "../../balance/wp13.ts"
import { bossSprites, type FieldId } from "../../art/manifest.ts"
import { winExpPerEnemyOf } from "../../dev/devOverrides.ts"
import { asset } from "../../lib/asset.ts"
import type { Stage, StageFile } from "../../demo/types.ts"
import type { GeneralConfig, RosterState } from "../../general/types.ts"
import { isArmyUnderstrength, recommendedTroops, stageCompare, type CompareTone } from "../../config/battleCompare.ts"
import { firstClearPrestigeOf, isStageCleared } from "../../city/prestigeTrack.ts"
import { modifierOf, victoryLine, TERRAIN } from "../../config/stageModifiers.ts"
import { isTestUnlockAll } from "../../config/progression.ts"
import { deficitsText, forceReadoutOf, lineupOrdersOf, type RefillDeficit } from "../../general/refill.ts"
import { gearTitle, previewGears } from "./StageMap.tsx"
import brushStrokeUrl from "../city/skins/parchment/assets/sanguo-brush-stroke.webp"
import scrollLightUrl from "../city/skins/parchment/assets/sanguo-ink-scroll-light.webp"

/** 全十關（S1–S10）對應戰場地貌；未知關卡退回野村。 */
const FIELD_OF_STAGE: Readonly<Record<string, FieldId>> = {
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

const FIELD_BG_KNOWN: ReadonlySet<FieldId> = new Set([
  "yecun",
  "shankou",
  "qinying",
  "hangu",
  "xianyang",
  "linzi",
  "chuishui",
  "queu",
  "julu",
  "moshou",
])

const STAGE_ORDINALS = ["壹", "貳", "參", "肆", "伍", "陸", "柒", "捌", "玖", "拾"] as const

const UNIT_NAME: Readonly<Record<Stage["enemy"][number]["type"], string>> = {
  cavalry: "騎",
  blade: "刀",
  beast: "獸",
  bow: "弓",
  scholar: "學",
  halberd: "戟",
  shield: "盾",
}

function stageWinExp(stage: Stage): number {
  return winExpPerEnemyOf(WIN_EXP_PER_ENEMY_BY_STAGE[stage.id] ?? 4)
}

function fmt(value: number): string {
  return Math.max(0, Math.floor(value)).toLocaleString("en-US")
}

function fieldBgUrl(fieldId: FieldId): string {
  return FIELD_BG_KNOWN.has(fieldId)
    ? asset(`/art/fields/${fieldId}_bg.jpg`)
    : asset("/art/fields/sand_field_1536x1024.webp")
}

function toneClassOf(tone: CompareTone): "win" | "even" | "hard" {
  if (tone === "win") return "win"
  if (tone === "even") return "even"
  return "hard"
}

function shortVerdictOf(tone: CompareTone): string {
  if (tone === "win") return "勝券"
  if (tone === "even") return "勢均"
  return "敵強"
}

/**
 * 北門出征選關「三國寫實水墨宣紙卷」（白日淡墨版）：
 * 主從雙欄（左欄 S1–S10 征戰名錄 ⇄ 右欄單關戰前軍情與置底出師令），
 * 100% 直連真實戰力、解鎖、地形詞綴與掉落池資料；
 * 關閉 `uiSkin.parchmentUpgradeUi` 時自動回退原版 `StageMap`。
 */
export function SanguoStageMap({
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
  scale = 1,
}: {
  file: StageFile
  formation: readonly string[]
  ready: boolean
  blocker?: string
  roster?: RosterState | null
  config?: GeneralConfig | null
  onPick: (id: string) => void
  onSweep?: (id: string) => void
  onGoDrill: () => void
  onClose?: () => void
  unlockedUnits?: readonly string[]
  focusStage?: string
  /** WP-63A：全軍一鍵補滿（由徵兵營庫存按出征陣容缺口撥兵）。 */
  onFillAll?: () => { added: number; deficits: RefillDeficit[] }
  /** WP-63A：缺口時的「前往徵兵」入口。 */
  onGoRecruit?: () => void
  /** 點兵校場實際等級（對齊點兵校場統率上限曲線）。 */
  drillLevel?: number
  scale?: number
}) {
  void onClose
  const s = Math.min(scale, 1)
  const defaultStageId =
    focusStage && file.stages.some((stage) => stage.id === focusStage)
      ? focusStage
      : (file.stages[0]?.id ?? "s_yecun")
  const [selectedId, setSelectedId] = useState<string>(defaultStageId)
  const [askStage, setAskStage] = useState<string | null>(null)
  /** WP-63A：補滿結果就地回饋（實補幾兵、尚欠幾兵），不用全局提示蓋住戰力對比。 */
  const [fillNote, setFillNote] = useState<{ added: number; deficits: RefillDeficit[] } | null>(null)
  const fillOrders = roster && config ? lineupOrdersOf(roster) : []
  const fillReadout = roster && config ? forceReadoutOf(roster, config, fillOrders, drillLevel) : null
  const forceFull = fillReadout ? fillReadout.missing === 0 : true
  const canFill = Boolean(onFillAll) && ready && !forceFull

  const army = (() => {
    if (!roster || !config) return null
    const slots = roster.formation.filter((slot) => slot?.generalId)
    if (!slots.length) return null
    let total = 0
    const idle: string[] = []
    for (const slot of slots) {
      const record = roster.generals.find((item) => item.id === slot.generalId)
      const count = Math.max(0, Math.round(slot.count ?? 0))
      total += count
      if (record && count <= 0) idle.push(record.name)
    }
    if (total <= 0 && idle.length === 0) return null
    return { total, idle }
  })()

  const unlockedSet = unlockedUnits ? new Set(unlockedUnits) : undefined
  const unlockAll = isTestUnlockAll()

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

  const resolvedIndex = Math.max(
    0,
    file.stages.findIndex((stage) => stage.id === selectedId),
  )
  const activeStage = file.stages[resolvedIndex] ?? file.stages[0]
  if (!activeStage) return null

  const activeField: FieldId = FIELD_OF_STAGE[activeStage.id] ?? "yecun"
  const activeBoss = bossSprites[activeField]
  const activeTotal = activeStage.enemy.reduce((sum, draft) => sum + draft.count, 0)
  const activePer = stageWinExp(activeStage)
  const activeCmp = stageCompare(activeStage, roster ?? null, config ?? null, unlockedSet)
  const activeRecTroops = recommendedTroops(activeStage, roster ?? null, config ?? null)
  const activeCleared = roster ? isStageCleared(roster, activeStage.id) : false
  const activeMod = modifierOf(activeStage.id)
  const activePrev = resolvedIndex > 0 ? file.stages[resolvedIndex - 1] : undefined
  const activeUnlocked =
    unlockAll ||
    resolvedIndex === 0 ||
    Boolean(roster?.clearedStages?.includes(activePrev?.id ?? ""))
  const activeLockText = activePrev ? `通關〈${activePrev.name}〉解鎖` : "尚未解鎖"
  const activeToneClass = ready ? toneClassOf(activeCmp.verdict.tone) : "hard"
  const activeUsPct = Math.min(
    100,
    Math.max(0, Math.round((activeCmp.ours / Math.max(1, activeCmp.ours + activeCmp.theirs)) * 100)),
  )
  const activeDrops = previewGears(activeStage.id)
  const attackerCap = file.attacker.positions.length

  const slotChips = (() => {
    if (roster && config) {
      return Array.from({ length: attackerCap }, (_, index) => {
        const slot = roster.formation[index]
        if (!slot?.generalId) {
          return { key: `slot_${index}`, empty: true, zero: false, icon: "", label: `${index + 1} 格 · 空` }
        }
        const general = roster.generals.find((item) => item.id === slot.generalId)
        const troop = config.troops.find((row) => row.id === slot.unit)
        const count = Math.max(0, Math.round(slot.count ?? 0))
        const icon = slot.unit ? (HUD.unit[slot.unit] ?? "") : ""
        return {
          key: `slot_${index}`,
          empty: false,
          zero: count <= 0,
          icon,
          label: `${index + 1} 格 · ${general?.name ?? slot.generalId}（${troop?.name ?? "?"} ${count}）`,
        }
      })
    }
    if (formation.length > 0) {
      return formation.map((line, index) => ({
        key: `line_${index}`,
        empty: line.includes("空"),
        zero: false,
        icon: "",
        label: line,
      }))
    }
    return [{ key: "empty_all", empty: true, zero: false, icon: "", label: "尚未編隊" }]
  })()

  return (
    <div
      data-ui-id="stage_map"
      data-skin="sanguo-ink"
      className="sg-stage-map"
      style={{
        width: "100%",
        maxWidth: scale >= 1 ? "min(1160px, 94vw)" : Math.round(940 * s),
        boxSizing: "border-box",
      }}
    >
      {/* 點兵陣容簡報條 */}
      <div
        className="sg-formation-ribbon"
        style={HUD.modalHeader ? { backgroundImage: `url(${HUD.modalHeader})` } : undefined}
      >
        <div data-ui-id="stage_formation_line" className="sg-formation-info">
          <span className="sg-formation-lbl">點兵校場陣容：</span>
          {slotChips.map((chip) => (
            <span
              key={chip.key}
              className={
                chip.empty
                  ? "sg-slot-chip is-empty"
                  : chip.zero
                    ? "sg-slot-chip is-zero"
                    : "sg-slot-chip"
              }
            >
              {chip.icon ? <img src={chip.icon} alt="" aria-hidden="true" /> : null}
              <span>{chip.label}</span>
            </span>
          ))}
          {ready ? null : (
            <span className="sg-formation-warn">（{blocker ?? "未編隊"}）</span>
          )}
        </div>
        <button
          type="button"
          data-ui-id="stage_go_drill"
          className={ready ? "sg-btn-go-drill" : "sg-btn-go-drill is-urgent"}
          onClick={onGoDrill}
        >
          {ready ? "點兵調陣" : "前往點兵編隊"}
        </button>
      </div>

      {/* 主控雙欄水墨戰卷（白日淡墨宣紙底） */}
      <div
        className="sg-stage-scroll-body"
        style={{ backgroundImage: `url(${scrollLightUrl})` }}
      >
        {/* 左欄：征戰關卡名錄 */}
        <aside className="sg-stage-left" aria-label="征戰關卡名錄">
          <div className="sg-rail-kicker">
            <span>征戰關卡名錄</span>
            <small>S1–S{file.stages.length} 逐關推進</small>
          </div>
          <img className="sg-brush-divider" src={brushStrokeUrl} alt="" aria-hidden="true" />

          <div className="sg-stage-list">
            {file.stages.map((stage, stageIndex) => {
              const fieldId: FieldId = FIELD_OF_STAGE[stage.id] ?? "yecun"
              const boss = bossSprites[fieldId]
              const total = stage.enemy.reduce((sum, draft) => sum + draft.count, 0)
              const cmp = stageCompare(stage, roster ?? null, config ?? null, unlockedSet)
              const cleared = roster ? isStageCleared(roster, stage.id) : false
              const prev = stageIndex > 0 ? file.stages[stageIndex - 1] : undefined
              const unlocked =
                unlockAll ||
                stageIndex === 0 ||
                Boolean(roster?.clearedStages?.includes(prev?.id ?? ""))
              const selected = stage.id === activeStage.id
              const badgeTone = !unlocked ? "lock" : ready ? toneClassOf(cmp.verdict.tone) : "lock"
              const badgeText = !unlocked ? "🔒 未開" : ready ? shortVerdictOf(cmp.verdict.tone) : "待編"
              const rowClass = [
                "sg-stage-nav-item",
                selected ? "is-selected" : "",
                !unlocked ? "is-locked-row" : "",
              ]
                .filter(Boolean)
                .join(" ")

              return (
                <button
                  key={stage.id}
                  type="button"
                  data-ui-id={`stage_nav_${stage.id}`}
                  data-stage-id={stage.id}
                  data-stage-locked={unlocked ? "0" : "1"}
                  aria-pressed={selected}
                  className={rowClass}
                  onClick={() => setSelectedId(stage.id)}
                >
                  <img
                    className="sg-nav-thumb"
                    src={boss.src}
                    alt={boss.label}
                    width={34}
                    height={40}
                    loading="lazy"
                  />
                  <div className="sg-nav-meta">
                    <div className="sg-nav-title">
                      <span className="sg-nav-name">
                        S{stageIndex + 1} {stage.name}
                        {focusStage === stage.id ? <em className="sg-nav-focus">首戰</em> : null}
                      </span>
                      <small>Lv.{stage.level}</small>
                    </div>
                    <div className="sg-nav-sub">
                      <span className="sg-nav-sub-text">
                        {unlocked
                          ? `敵 ${total} · ${cleared ? "首通已領" : `首通+${firstClearPrestigeOf(stage)}`}`
                          : prev
                            ? `待破${prev.name}`
                            : "尚未解鎖"}
                      </span>
                      <span className={`sg-nav-badge is-${badgeTone}`}>{badgeText}</span>
                    </div>
                  </div>
                </button>
              )
            })}
          </div>

          <div className="sg-rail-foot-note">
            共 {file.stages.length} 關逐關推進；點擊左列即覽戰前軍情。
          </div>
        </aside>

        {/* 右欄：單關戰前軍情與出師令 */}
        <div
          className="sg-stage-right"
          data-ui-id={`stage_detail_${activeStage.id}`}
          data-stage-locked={activeUnlocked ? "0" : "1"}
        >
          {/* 1. 戰區橫幅卡 */}
          <div
            className="sg-stage-hero-card"
            style={{ backgroundImage: `url(${fieldBgUrl(activeField)})` }}
          >
            <img
              className="sg-hero-boss-img"
              src={activeBoss.src}
              width={64}
              height={80}
              alt={activeBoss.label}
              title={`敵將：${activeBoss.label}`}
              data-ui-id={`stage_boss_${activeStage.id}`}
            />
            <div className="sg-hero-info">
              <div className="sg-hero-top-row">
                <h2 className="sg-hero-title">
                  第{STAGE_ORDINALS[resolvedIndex] ?? resolvedIndex + 1}關 · {activeStage.name}
                  <small>建議 Lv.{activeStage.level}</small>
                </h2>
                <div className="sg-hero-stamps">
                  {focusStage === activeStage.id ? (
                    <span data-ui-id={`stage_focus_${activeStage.id}`} className="sg-focus-stamp">
                      首戰・教學
                    </span>
                  ) : null}
                  <span className={`sg-verdict-stamp is-${activeToneClass}`}>
                    {ready ? activeCmp.verdict.label : "尚未編隊"}
                  </span>
                </div>
              </div>
              <div className="sg-hero-lore">
                {activeStage.note} · 敵將：{activeBoss.label}
              </div>
              <div className="sg-hero-boss-meta">
                <span>
                  獎勵經驗 <strong>{fmt(activePer * activeTotal)}</strong>（{activePer}／敵）
                </span>
                <span>
                  戰利品 <strong>{fmt(activeTotal * 6)} 刀幣</strong>
                </span>
                <span>
                  敵軍總數 <strong>{fmt(activeTotal)}</strong>
                </span>
              </div>
            </div>
          </div>

          {/* 2. 戰力對比與敵軍編制卡 */}
          <div className="sg-power-panel">
            <div className="sg-power-top">
              <div data-ui-id={`stage_compare_${activeStage.id}`} className="sg-power-nums">
                <span className="sg-pw-us">我方戰力 {fmt(activeCmp.ours)}</span>
                <span className="sg-pw-vs">vs</span>
                <span
                  className={
                    activeCmp.verdict.tone === "lose" ? "sg-pw-them-hard" : "sg-pw-them-win"
                  }
                >
                  敵軍 {fmt(activeCmp.theirs)}
                </span>
              </div>
              <span className="sg-pw-rec">
                推薦兵力 {fmt(activeRecTroops)}（現有 {fmt(army?.total ?? 0)}）
              </span>
            </div>
            <div
              data-ui-id={`stage_power_bar_${activeStage.id}`}
              className="sg-power-bar"
              aria-hidden="true"
            >
              <div className="sg-pb-us" style={{ width: `${activeUsPct}%` }} />
              <div className="sg-pb-them" style={{ width: `${100 - activeUsPct}%` }} />
            </div>
            <div className="sg-enemy-row">
              <div className="sg-enemy-pills">
                {activeStage.enemy.map((draft, idx) => {
                  const icon = HUD.unit[draft.type]
                  const label = UNIT_NAME[draft.type]
                  return (
                    <span key={`${draft.type}_${idx}`} className="sg-enemy-tag">
                      {icon ? <img src={icon} alt={label} width={14} height={14} /> : null}
                      <span>
                        {label} {draft.count}
                      </span>
                    </span>
                  )
                })}
              </div>
              {activeCmp.hint ? (
                <span data-ui-id={`stage_counter_${activeStage.id}`} className="sg-counter-tip">
                  {activeCmp.hint.note}
                </span>
              ) : null}
            </div>
          </div>

          {/* 3. 雙欄情報卡（戰場軍情 ／ 戰利與掉落） */}
          <div className="sg-intel-grid">
            <div data-ui-id={`stage_intel_${activeStage.id}`} className="sg-intel-box">
              <div className="sg-intel-box-title">戰場軍情</div>
              {activeMod ? (
                <>
                  <div data-ui-id={`stage_victory_${activeStage.id}`} className="sg-intel-victory">
                    勝利：{victoryLine(activeMod.victory)}
                  </div>
                  <div className="sg-intel-line">
                    <strong>地形：</strong>
                    {[...new Set(activeMod.terrain.map((cell) => TERRAIN[cell.kind].label))].join("、")}
                  </div>
                  <div className="sg-intel-line" title={activeMod.affix.note}>
                    <strong>詞綴：</strong>
                    {activeMod.affix.label}
                  </div>
                  <div className="sg-intel-line">
                    <strong>推薦：</strong>
                    {activeMod.recommend}
                  </div>
                </>
              ) : (
                <div className="sg-intel-line">標準 12×8 沙場會戰，全殲敵軍即勝。</div>
              )}
            </div>

            <div data-ui-id={`stage_loot_${activeStage.id}`} className="sg-intel-box">
              <div className="sg-intel-box-title">戰利與掉落</div>
              <div data-ui-id={`stage_first_${activeStage.id}`} className="sg-intel-line">
                <strong>{activeCleared ? "聲望：" : "首通獎勵："}</strong>
                {activeCleared
                  ? "首通已領 · 再戰只計保底 +30 聲望"
                  : `聲望 +${firstClearPrestigeOf(activeStage)}`}
              </div>
              <div className="sg-intel-line">
                <strong>常駐：</strong>
                {(activeMod?.dropFocus.resources ?? []).join("・")}
                {activeMod ? ` · ${activeMod.dropFocus.slots.join("／")}` : ""}
              </div>
              <div className="sg-drop-chips">
                {activeDrops.map((gear) => (
                  <span
                    key={gear.eid}
                    data-ui-id={`stage_drop_${activeStage.id}_${gear.eid}`}
                    title={gearTitle(gear)}
                    className={`sg-gear-chip is-${gear.tier}`}
                  >
                    {gear.name}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* 3.5 WP-63A：全軍一鍵補滿——由徵兵營現有庫存按出征陣容缺口撥兵 */}
          <div data-ui-id="stage_fill_row" className="sg-fill-row">
            <span data-ui-id="stage_fill_readout" className="sg-fill-readout">
              {fillReadout
                ? `陣容兵力 ${fillReadout.pct}%（${fillReadout.current}／${fillReadout.full}）· 尚缺 ${fillReadout.missing}`
                : "尚未編隊，先至點兵校場列陣"}
            </span>
            {fillNote && fillNote.added > 0 ? (
              <span data-ui-id="stage_fill_added" className="sg-fill-added">
                已由徵兵營撥補 {fillNote.added} 兵
              </span>
            ) : null}
            {fillNote && fillNote.deficits.length > 0 ? (
              <span data-ui-id="stage_fill_deficits" className="sg-fill-deficits">
                庫存不足，已盡補：{deficitsText(fillNote.deficits)}
              </span>
            ) : null}
            {fillNote && fillNote.deficits.length > 0 && onGoRecruit ? (
              <button
                type="button"
                data-ui-id="stage_fill_go_recruit"
                className="sg-btn-fill-ghost"
                onClick={() => onGoRecruit()}
              >
                前往徵兵
              </button>
            ) : null}
            <button
              type="button"
              data-ui-id="stage_fill_all"
              className={canFill ? "sg-btn-fill" : "sg-btn-fill is-disabled"}
              disabled={!canFill}
              title={canFill ? "由徵兵營現有庫存一次補滿出征陣容，補完即可出戰" : forceFull ? "陣容已滿編" : "先到點兵校場編隊"}
              onClick={() => {
                if (!canFill || !onFillAll) return
                setFillNote(onFillAll())
              }}
            >
              {forceFull ? "兵員已滿" : "全 軍 補 滿"}
            </button>
          </div>
          {/* 4. 置底出師令操作列 */}
          <footer className="sg-bottom-command">
            <span className="sg-cmd-note">
              {!activeUnlocked ? (
                <>
                  <strong>尚未解鎖：</strong>須先通關〈{activePrev?.name}〉後方可進攻{activeStage.name}。
                </>
              ) : !ready ? (
                <>
                  <strong>尚未編隊：</strong>
                  {blocker ?? "請先至點兵校場編隊"}，編妥即刻解鎖出戰。
                </>
              ) : activeCleared ? (
                "12×8 手動棋盤；已首通關卡可直接一鍵掃蕩結算。"
              ) : isArmyUnderstrength({
                  ours: army?.total ?? 0,
                  idleCount: army?.idle.length ?? 0,
                  recTroops: activeRecTroops,
                  enemyTotal: activeTotal,
                  ourPower: activeCmp.ours,
                  enemyPower: activeCmp.theirs,
                }) ? (
                `敗傷兵${resolvedIndex < 2 ? "首敗保護不逾 10%" : " 40%"}；現有 ${fmt(army?.total ?? 0)} 兵低於推薦 ${fmt(activeRecTroops)} 兵且戰力處弱，出戰將彈補兵提醒。`
              ) : resolvedIndex < 2 ? (
                "12×8 手動棋盤；一、二關首敗保護：敗傷兵不逾 10%、撤退保留 100%。"
              ) : (
                "12×8 手動棋盤；敗傷兵 40%、撤退保留 70%，戰後一鍵回城結算。"
              )}
            </span>
            <div className="sg-cmd-btns">
              {activeCleared && activeUnlocked ? (
                <button
                  type="button"
                  data-ui-id={`stage_sweep_${activeStage.id}`}
                  className={ready ? "sg-btn-sub-bronze" : "sg-btn-sub-bronze is-disabled"}
                  disabled={!ready || !activeUnlocked}
                  onClick={() => (activeUnlocked && ready ? onSweep?.(activeStage.id) : undefined)}
                  title={ready ? `一鍵掃蕩 ${activeStage.name}（無須入棋盤，直接結算）` : "先到點兵校場編隊"}
                >
                  一鍵掃蕩
                </button>
              ) : null}
              <button
                type="button"
                data-ui-id={`stage_go_${activeStage.id}`}
                className={activeUnlocked && ready ? "sg-btn-dragon-go" : "sg-btn-iron-lock"}
                style={
                  activeUnlocked && ready
                    ? (HUD.btnPrimary ? { backgroundImage: `url(${HUD.btnPrimary})` } : undefined)
                    : (HUD.btnDisabled ? { backgroundImage: `url(${HUD.btnDisabled})` } : undefined)
                }
                disabled={!ready || !activeUnlocked}
                onClick={() => (activeUnlocked && ready ? pickOrAsk(activeStage.id) : undefined)}
                title={
                  !activeUnlocked
                    ? activeLockText
                    : ready
                      ? `立即出戰 ${activeStage.name}`
                      : "先到點兵校場編隊"
                }
              >
                {activeUnlocked
                  ? ready
                    ? `立即出戰 · ${activeStage.name}`
                    : "先至校場編隊"
                  : activeLockText}
              </button>
            </div>
          </footer>
        </div>
      </div>

      {/* 低兵力防呆確認彈窗（沿用既有規則與 data-ui-id） */}
      {askStage ? (
        <div data-ui-id="stage_troop_warn" className="sg-troop-warn">
          <div className="sg-troop-warn-title">兵馬未足</div>
          <div className="sg-troop-warn-body">
            {army?.idle.length ? `陣中有武將未帶一兵：${army.idle.join("、")}。` : ""}
            兵少則陣虛，先行補兵較穩妥；仍要出戰亦可，惟傷亡自負。
          </div>
          <div className="sg-troop-warn-actions">
            <button
              type="button"
              data-ui-id="stage_troop_go_drill"
              className="sg-troop-btn-drill"
              onClick={() => {
                setAskStage(null)
                onGoDrill()
              }}
            >
              前往補兵
            </button>
            <button
              type="button"
              data-ui-id="stage_troop_force_go"
              className="sg-troop-btn-force"
              onClick={() => {
                const id = askStage
                setAskStage(null)
                onPick(id)
              }}
            >
              仍要出戰
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
