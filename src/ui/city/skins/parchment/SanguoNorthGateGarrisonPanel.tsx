import type { CSSProperties } from "react"
import type { GeneralConfig, RosterState } from "../../../../general/types.ts"
import { unitUnlockInfo, type ProgressionInput } from "../../../../config/progression.ts"
import type { Season } from "../../../../config/seasons.ts"
import { stats2009 } from "../../../../config/generals2009.ts"
import { orderedTroops } from "../../../../config/troopOrder.ts"
import { nextUnitUnlockHint } from "../../../../config/unitUnlock.ts"
import {
  NORTH_GATE_UNIT_LABELS,
  calcGarrisonPower,
  getNorthGateAlertTier,
  northGateCooldownRemainMs,
  northGateDefenseOf,
} from "../../../../config/northGateDefense.ts"
import { lineupIds, lineupLimit } from "../../../../general/lineup.ts"
import { HUD } from "../../hudAssets.ts"
import { Portrait } from "../../Portrait.tsx"
import { garrisonCssVars } from "../../gateNav.ts"

export interface SanguoNorthGateGarrisonPanelProps {
  roster: RosterState
  config: GeneralConfig
  prestige: number
  progression: ProgressionInput
  /** WP-63C：與 WP-63B 酒館解鎖口徑一致；未傳時 lineupLimit 會退回既有規則。 */
  tavernLevel?: number
  levels: Readonly<Record<string, number>>
  wallLevel: number
  season: Season | null
  eventDefenseBonus: number
  nowMs: number
  onAssignGeneral: (generalId: string) => void
  onWithdrawGeneral: () => void
  onReturnGeneralToLineup?: () => void
  onSetTroop: (unit: string, targetCount: number) => void
  onFillAllTroops: (unlockedUnits: readonly string[]) => void
  onRecallAllTroops: () => void
  onGoMoshouForge: () => void
  onOpenRoster?: () => void
  onOpenTavern?: () => void
}

/**
 * 北門「城防駐守」雙欄滑桿排版（深木外框＋溫潤宣紙內卡＋青銅滑桿部署）：
 * - 上層：單行深木青銅戰備狀態橫幅（三態古風印章＋警戒機率＋城防綜合戰力）
 * - 中層：左 40% 駐防將領三態切換（調離並駐守／指派駐守／撤回閒置／調回出戰），右 60% 已解鎖兵種滑桿調配
 * - 底層：墨守勳章餘額與【工坊 · 墨守鍛造】主按鈕
 * - 關閉 `parchmentUpgradeUi`（?skin=classic）時自動回退至經典 `NorthGateGarrisonPanel`。
 */
export function SanguoNorthGateGarrisonPanel({
  roster,
  config,
  prestige,
  progression,
  tavernLevel,
  levels,
  wallLevel,
  season,
  eventDefenseBonus,
  nowMs,
  onAssignGeneral,
  onWithdrawGeneral,
  onReturnGeneralToLineup,
  onSetTroop,
  onFillAllTroops,
  onRecallAllTroops,
  onGoMoshouForge,
  onOpenRoster,
  onOpenTavern,
}: SanguoNorthGateGarrisonPanelProps) {
  const defense = northGateDefenseOf(roster)
  const tier = getNorthGateAlertTier(defense.garrisonGeneralId, defense.garrisonTroops)
  const remainMs = northGateCooldownRemainMs(defense, nowMs)
  const remainMin = remainMs > 0 ? Math.ceil(remainMs / 60_000) : 0
  const power = calcGarrisonPower(roster, config, wallLevel, season, eventDefenseBonus)

  const garrisonGeneral = defense.garrisonGeneralId
    ? (roster.generals.find((g) => g.id === defense.garrisonGeneralId) ?? null)
    : null
  const garrisonSix = garrisonGeneral ? stats2009(garrisonGeneral, config) : null
  const garrisonGenPower = garrisonSix
    ? Math.round(garrisonSix.atk * 1.4 + garrisonSix.def * 1.4 + garrisonSix.cmd * 2.5)
    : 0
  // WP-63C 單一真相：依顯式 lineupIds / lineupLimit 判定出戰位狀態與空位。
  const limit = lineupLimit(prestige, progression, tavernLevel)
  const activeSlots = lineupIds(roster, prestige, progression, tavernLevel).slice(0, limit)
  const activeIds = new Set(activeSlots.filter((id): id is string => Boolean(id)))
  const hasOpenLineupSlot = activeSlots.some((id) => !id)
  const canReturnExpedition = Boolean(garrisonGeneral) && Boolean(onReturnGeneralToLineup) && hasOpenLineupSlot

  // 嚴格沿用 WP-63B / WP-63C 單一真相：僅渲染目前已解鎖兵種，禁止顯示 0 / 0 未開放空卡。
  const unlockedTroops = orderedTroops(config.troops).filter(
    (troupe) => unitUnlockInfo(troupe.id, progression).unlocked,
  )
  const unlockedUnitIds = unlockedTroops.map((troupe) => troupe.id)
  const unlockedBarrackTotal = unlockedUnitIds.reduce(
    (sum, id) => sum + Math.max(0, Math.floor(roster.troops[id] ?? 0)),
    0,
  )
  const nextUnlockHint = nextUnitUnlockHint(levels, progression, progression.altarLevel ?? 0)

  const sealTone =
    tier.id === "empty" ? "empty" : tier.id === "fortified" ? "fortified" : "steady"
  const sealLabel =
    sealTone === "empty" ? "空虛告警" : sealTone === "fortified" ? "城防嚴密" : "尚可固守"
  const cooldownText = defense.pendingAlert
    ? "尚有軍情待處置"
    : remainMin > 0
      ? `距下次檢定約 ${remainMin} 分鐘`
      : "警戒檢定已就緒"

  return (
    <section
      data-ui-id="northgate_garrison_panel"
      data-skin="sanguo-ink"
      className="sg-gar-root"
      style={garrisonCssVars()}
    >
      {/* 上層：城防戰備狀態橫幅（單行深木青銅條，40–44px） */}
      <div data-ui-id="garrison_alert_tier" className="sg-gar-status-bar">
        <div className="sg-gar-status-left">
          <span
            data-ui-id="garrison_status_seal"
            data-tier={sealTone}
            className={`sg-gar-status-seal is-${sealTone}`}
          >
            {sealLabel}
          </span>
          <span data-ui-id="garrison_tier_probs" className="sg-gar-status-probs">
            北門告急 {tier.siegePct}% · 巡城攔截 {tier.patrolPct}% · 平安無事 {tier.peacePct}% ·{" "}
            {cooldownText}
          </span>
        </div>
        <div data-ui-id="garrison_power_badge" className="sg-gar-status-power">
          城防綜合戰力 <strong>{power.toLocaleString()}</strong> · 駐守{" "}
          <strong>{tier.garrisonTotal.toLocaleString()}</strong> 兵
        </div>
      </div>

      {/* 中層：左將（40%）右兵（60%）黃金雙欄 */}
      <div className="sg-gar-grid">
        {/* 左欄：駐防將領（深木頂欄＋溫潤宣紙內卡） */}
        <div data-ui-id="garrison_general_section" className="sg-gar-card sg-gar-col-left">
          <div className="sg-gar-card-head">
            <h4 className="sg-gar-card-title">駐防將領</h4>
            <span className="sg-gar-card-sub">麾下 {roster.generals.length} 將</span>
          </div>

          <div className="sg-gar-card-body">
            {/* 當前守城主將槽位（固定於左欄頂部） */}
            {garrisonGeneral && garrisonSix ? (
              <div data-ui-id="garrison_current_general" className="sg-gar-commander-slot is-filled">
                <div className="sg-gar-portrait-box">
                  <Portrait
                    id={garrisonGeneral.id}
                    system={garrisonGeneral.archetype}
                    tier={garrisonGeneral.tier75 ?? null}
                    size={44}
                  />
                </div>
                <div className="sg-gar-commander-meta">
                  <div className="sg-gar-commander-name">
                    <span>{garrisonGeneral.name}</span>
                    <small>Lv.{garrisonGeneral.level}</small>
                  </div>
                  <div className="sg-gar-commander-stat">
                    統率 {garrisonSix.cmd} · 守城加成 +{garrisonGenPower.toLocaleString()}
                  </div>
                </div>
                <div className="sg-gar-commander-actions">
                  <button
                    type="button"
                    data-ui-id="garrison_withdraw_general"
                    className="sg-gar-btn sg-gar-btn-danger"
                    onClick={onWithdrawGeneral}
                  >
                    撤回閒置
                  </button>
                  <button
                    type="button"
                    data-ui-id="garrison_return_expedition"
                    className="sg-gar-btn sg-gar-btn-light"
                    disabled={!canReturnExpedition}
                    title={canReturnExpedition ? "調回出戰格（保留現有駐軍）" : "出戰格已滿，無空位可調回"}
                    onClick={() => {
                      if (canReturnExpedition && onReturnGeneralToLineup) onReturnGeneralToLineup()
                    }}
                  >
                    調回出戰
                  </button>
                </div>
              </div>
            ) : (
              <div data-ui-id="garrison_no_general" className="sg-gar-commander-slot is-empty">
                <span className="sg-gar-empty-text">目前未指派守城將領</span>
              </div>
            )}

            {/* 麾下將領清單（捲動列表，三態一鍵切換） */}
            <div className="sg-gar-gen-list">
              {roster.generals.map((gen) => {
                const isStationed = gen.id === defense.garrisonGeneralId
                const isWorldMarch = roster.busyReasons?.[gen.id] === "world_march"
                const inTraining = Boolean(roster.training?.[gen.id])
                const inExpedition = !isStationed && !isWorldMarch && activeIds.has(gen.id)

                const badgeTone = isStationed
                  ? "garrison"
                  : isWorldMarch || inTraining
                    ? "busy"
                    : inExpedition
                      ? "expedition"
                      : "idle"
                const badgeText = isStationed
                  ? "駐防中"
                  : isWorldMarch
                    ? "遠征山河"
                    : inTraining
                      ? "修煉中"
                      : inExpedition
                        ? "出戰中"
                        : "閒置"

                let btnLabel = "指派駐守"
                let btnTone = "sg-gar-btn-dark"
                let btnDisabled = false
                let btnTitle: string | undefined
                let handleClick = () => onAssignGeneral(gen.id)

                if (isStationed) {
                  btnLabel = "撤回閒置"
                  btnTone = "sg-gar-btn-danger"
                  handleClick = onWithdrawGeneral
                } else if (isWorldMarch) {
                  btnLabel = "遠征中"
                  btnTone = "sg-gar-btn-light"
                  btnDisabled = true
                  btnTitle = "該將正奉命遠征山河卷，請先鳴金召回"
                  handleClick = () => {}
                } else if (inTraining) {
                  btnLabel = "修煉中"
                  btnTone = "sg-gar-btn-light"
                  btnDisabled = true
                  btnTitle = "修煉中之武將不可派駐北門"
                  handleClick = () => {}
                } else if (inExpedition) {
                  btnLabel = "調離並駐守"
                  btnTone = "sg-gar-btn-light"
                  btnTitle = "移出出戰格、殘兵無損歸營並上任北門守將"
                  handleClick = () => onAssignGeneral(gen.id)
                }

                return (
                  <div
                    key={gen.id}
                    data-ui-id={`garrison_general_row_${gen.id}`}
                    data-state={badgeTone}
                    className={isStationed ? "sg-gar-gen-card is-stationed" : "sg-gar-gen-card"}
                  >
                    <div className="sg-gar-portrait-box">
                      <Portrait
                        id={gen.id}
                        system={gen.archetype}
                        tier={gen.tier75 ?? null}
                        size={44}
                      />
                    </div>
                    <div className="sg-gar-gen-info">
                      <div className="sg-gar-gen-top">
                        <span className="sg-gar-gen-name">{gen.name}</span>
                        <small className="sg-gar-gen-lv">Lv.{gen.level}</small>
                      </div>
                      <span className={`sg-gar-state-badge is-${badgeTone}`}>{badgeText}</span>
                    </div>
                    <button
                      type="button"
                      data-ui-id={`garrison_action_${gen.id}`}
                      className={`sg-gar-btn ${btnTone}`}
                      disabled={btnDisabled}
                      title={btnTitle}
                      onClick={handleClick}
                    >
                      {btnLabel}
                    </button>
                  </div>
                )
              })}
            </div>

            {/* 底部快捷入口 */}
            <div className="sg-gar-gen-foot">
              {onOpenRoster ? (
                <button
                  type="button"
                  data-ui-id="garrison_goto_roster"
                  className="sg-gar-btn sg-gar-btn-light"
                  onClick={onOpenRoster}
                >
                  前往麾下名冊
                </button>
              ) : null}
              {onOpenTavern ? (
                <button
                  type="button"
                  data-ui-id="garrison_goto_tavern"
                  className="sg-gar-btn sg-gar-btn-light"
                  onClick={onOpenTavern}
                >
                  前往酒館招募
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {/* 右欄：駐軍兵力調配（青銅滑桿部署，僅顯已解鎖兵種） */}
        <div data-ui-id="garrison_troops_section" className="sg-gar-card sg-gar-col-right">
          <div className="sg-gar-card-head">
            <h4 className="sg-gar-card-title">駐軍兵力調配</h4>
            <div className="sg-gar-head-actions">
              <button
                type="button"
                data-ui-id="garrison_fill_all"
                className="sg-gar-btn sg-gar-btn-dark"
                disabled={unlockedBarrackTotal <= 0}
                onClick={() => onFillAllTroops(unlockedUnitIds)}
              >
                一鍵滿配
              </button>
              <button
                type="button"
                data-ui-id="garrison_recall_all"
                className="sg-gar-btn sg-gar-btn-dark"
                disabled={tier.garrisonTotal <= 0}
                onClick={onRecallAllTroops}
              >
                全部撤回兵營
              </button>
            </div>
          </div>

          <div className="sg-gar-card-body">
            <div className="sg-gar-unit-list">
              {unlockedTroops.map((troupe) => {
                const unit = troupe.id
                const label = NORTH_GATE_UNIT_LABELS[unit] ?? troupe.name
                const garrisonCount = Math.max(0, Math.floor(defense.garrisonTroops[unit] ?? 0))
                const barrackCount = Math.max(0, Math.floor(roster.troops[unit] ?? 0))
                const total = garrisonCount + barrackCount
                const isFull = total > 0 && barrackCount === 0
                const pct = total > 0 ? Math.round((garrisonCount / total) * 100) : 0
                const unitIcon = HUD.unit[unit] ?? ""

                return (
                  <div
                    key={unit}
                    data-ui-id={`garrison_troop_row_${unit}`}
                    className={total === 0 ? "sg-gar-unit-card is-empty" : "sg-gar-unit-card"}
                  >
                    <div className="sg-gar-unit-lead">
                      {unitIcon ? (
                        <img
                          className="sg-gar-unit-icon"
                          src={unitIcon}
                          alt={label}
                          width={34}
                          height={34}
                        />
                      ) : null}
                      <span className="sg-gar-unit-name">{label}</span>
                    </div>

                    <div className="sg-gar-slider-wrap">
                      <input
                        type="range"
                        data-ui-id={`garrison_slider_${unit}`}
                        className="sg-gar-slider"
                        min={0}
                        max={total}
                        step={1}
                        value={garrisonCount}
                        disabled={total === 0}
                        aria-label={`${label}駐防兵力`}
                        style={{ "--sg-slider-pct": `${pct}%` } as CSSProperties}
                        onChange={(event) => onSetTroop(unit, Number(event.target.value))}
                      />
                    </div>

                    <div className="sg-gar-unit-tail">
                      <span data-ui-id={`garrison_readout_${unit}`} className="sg-gar-unit-readout">
                        駐防 <strong>{garrisonCount.toLocaleString()}</strong> / 營存{" "}
                        {barrackCount.toLocaleString()}
                      </span>
                      <button
                        type="button"
                        data-ui-id={`garrison_toggle_${unit}`}
                        className={isFull ? "sg-gar-btn sg-gar-btn-light" : "sg-gar-btn sg-gar-btn-dark"}
                        disabled={total === 0}
                        onClick={() => onSetTroop(unit, isFull ? 0 : total)}
                      >
                        {isFull ? "清零" : "全調"}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>

            {nextUnlockHint ? (
              <div data-ui-id="garrison_next_unlock" className="sg-gar-unlock-hint">
                {nextUnlockHint}
              </div>
            ) : null}
          </div>
        </div>
      </div>

      {/* 底層：墨守勳章收口條 */}
      <footer data-ui-id="garrison_medal_footer" className="sg-gar-medal-bar">
        <div className="sg-gar-medal-left">
          <svg
            className="sg-gar-medal-icon"
            viewBox="0 0 24 24"
            width="22"
            height="22"
            aria-hidden="true"
          >
            <polygon
              points="12,2 20,7 20,17 12,22 4,17 4,7"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            />
            <circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" strokeWidth="1.6" />
            <circle cx="12" cy="12" r="1.4" fill="currentColor" />
          </svg>
          <span data-ui-id="garrison_medal_count" className="sg-gar-medal-text">
            持有墨守勳章：<strong>{defense.defenseMedals.toLocaleString()}</strong> 枚 ·
            可於【工坊 · 墨守鍛造】兌換專屬防禦裝備與道具。
          </span>
        </div>
        <button
          type="button"
          data-ui-id="garrison_goto_moshou_forge"
          className="sg-gar-cta-btn"
          onClick={onGoMoshouForge}
        >
          前往【工坊 · 墨守鍛造】
        </button>
      </footer>
    </section>
  )
}
