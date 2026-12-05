import { STYLE } from "./tokens.ts"
import { HUD, PANEL } from "./hudAssets.ts"
import { textureButton, woodFrameStyle } from "./panelChrome.tsx"
import { buildingArt } from "../../art/buildings.ts"
import { canPay, duration } from "../../internal/engine.ts"
import type { BuildingDef, InternalState, ResourceKey } from "../../internal/types.ts"
import { buildCostForLevel } from "../../balance/wp13.ts"
import { FACILITIES, capFor, capTiersOf, facilityLevel, popCapacity, productionDelta, productionPerHour, upgradeBlock } from "../../config/facilities.ts"
import { coinCapFor, taxPerBatch, wallDurability, wallReduction, type PeerageRow } from "../../config/economy.ts"
import { troopCapFor } from "../../config/troopCaps.ts"
import { GENERAL_CONFIG } from "../../general/config.ts"
import { nextGeneralSlotText } from "../../config/generalSlots.ts"
import {
  PROGRESSION_STAGES,
  currentStageLabel,
  currentStageOf,
  facilityUnlockInfo,
  unlockedGeneralSlots,
  type ProgressionInput,
} from "../../config/progression.ts"

function fmt(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  return [h, m, s].map((part) => String(part).padStart(2, "0")).join(":")
}

const LABEL: Record<ResourceKey, string> = {
  pop: "人口",
  jade: "玉石",
  coin: "刀幣",
  food: "糧食",
  wood: "木材",
  iron: "生鐵",
  stone: "石頭",
}

const GOV_COST_KEYS = ["coin", "wood", "stone", "iron"] as const
const STAGE_CN = ["", "一", "二", "三", "四"] as const

function firstGap(
  internal: InternalState,
  cost: Partial<Record<ResourceKey, number>>,
): { key: ResourceKey; gap: number } | null {
  for (const key of GOV_COST_KEYS) {
    const need = cost[key] ?? 0
    const have = Math.floor(internal.resources[key] ?? 0)
    if (have < need) return { key, gap: need - have }
  }
  return null
}

/** 官府升級：木框羊皮紙。其他建築繼續走下方共用卷宗。 */
function GovUpgradeSheet({
  facility,
  building,
  internal,
  scale,
  progression,
  peerage,
  prestige,
  level,
  next,
  seconds,
  cost,
  reason,
  locked,
  lockReason,
  onConfirm,
  onClose,
  onClaimSalary,
}: {
  facility: (typeof FACILITIES)[number]
  building: BuildingDef
  internal: InternalState
  scale: number
  progression?: ProgressionInput
  peerage?: PeerageRow
  prestige: number
  level: number
  next: number
  seconds: number
  cost: Partial<Record<ResourceKey, number>>
  reason: string
  locked: boolean
  lockReason: string
  onConfirm: () => void
  onClose: () => void
  onClaimSalary?: (origin?: HTMLElement | null) => void
}) {
  const govLevel = facilityLevel(internal.levels, "gov")
  const nowTiers = capTiersOf(govLevel)
  const nextGov = Math.min(next, capFor("gov", govLevel))
  const nextTiers = capTiersOf(nextGov)
  const houseLevel = facilityLevel(internal.levels, "house")
  const popNow = popCapacity(govLevel, houseLevel)
  const popNext = popCapacity(nextGov, houseLevel)
  // 沿用現行「本級」四檔最高值（官府 Lv.1 為 4）。左側格子才是升一級後的 a→b。
  const maxOther = Math.max(nowTiers.resource, nowTiers.population, nowTiers.military, nowTiers.special)
  const unlocked = FACILITIES.filter((item) => item.unlockGov === nextGov).map((item) => item.label)
  const progressInput = progression ?? { govLevel }
  const stageNow = currentStageOf(progressInput)
  const nextDef = stageNow < 4 ? PROGRESSION_STAGES[stageNow] : undefined
  const stageNames = nextDef
    ? nextDef.facilities.map((id) => FACILITIES.find((item) => item.id === id)?.label ?? id).join("、")
    : ""
  const capRows: { id: string; label: string; a: number; b: number }[][] = [
    [
      { id: "gov_cap_resource", label: "資源", a: nowTiers.resource, b: nextTiers.resource },
      { id: "gov_cap_pop", label: "民居／徵兵營", a: nowTiers.population, b: nextTiers.population },
    ],
    [
      { id: "gov_cap_military", label: "軍事／城牆", a: nowTiers.military, b: nextTiers.military },
      { id: "gov_cap_special", label: "市集等", a: nowTiers.special, b: nextTiers.special },
    ],
  ]
  const gap = firstGap(internal, cost)
  const shortLine = reason === "資源不足" && gap ? `尚缺${LABEL[gap.key]} ${gap.gap.toLocaleString()}` : ""
  const art = buildingArt(building.kind)
  const blocked = Boolean(reason)
  const px = (n: number) => Math.round(n * scale)

  return (
    <section
      data-ui-id="upgrade_dialog"
      className="mg-gov-sheet"
      style={{
        ...woodFrameStyle(px(22)),
        width: px(880),
        maxWidth: "100%",
        position: "relative",
        color: STYLE.border,
        fontFamily: STYLE.fontTitle,
      }}
    >
      <div className="mg-gov-plaque">
        <div className="mg-gov-plaque-face" style={{ backgroundImage: `url(${PANEL.btnWood})` }}>
          <h3 data-ui-id="gov_banner">官府升級</h3>
          <button type="button" data-ui-id="gov_close" className="mg-gov-close" aria-label="關閉" onClick={onClose}>
            ×
          </button>
        </div>
      </div>
      <div className="mg-gov-paper">
        <span className="mg-gov-corner is-tl" />
        <span className="mg-gov-corner is-tr" />
        <span className="mg-gov-corner is-bl" />
        <span className="mg-gov-corner is-br" />
        {locked ? (
          <div data-ui-id="upgrade_lock_bar" className="mg-upgrade-lock" title={`🔒 ${lockReason}`}>
            <img src={HUD.status.lock} alt="未解鎖" width={34} height={34} />
            <div>
              <strong>未解鎖：{lockReason}</strong>
              <span>仍可預覽升級收益與成本，條件達成後方可操作。</span>
            </div>
          </div>
        ) : null}
        <div className="mg-gov-head">
          <span className="mg-gov-eyebrow">墨城政務</span>
          <div className="mg-gov-level">
            {art ? <img data-ui-id="upgrade_art" src={art} alt="" /> : null}
            <strong>
              Lv.{level} → Lv.{next}
            </strong>
            <em data-ui-id="gov_duration">工期 {fmt(seconds)}</em>
          </div>
          <button
            type="button"
            data-ui-id="gov_start"
            className="mg-gov-start"
            disabled={blocked}
            onClick={blocked ? undefined : onConfirm}
            style={{
              ...textureButton(PANEL.btnWood, blocked ? STYLE.textMuted : STYLE.gold),
              cursor: blocked ? "not-allowed" : "pointer",
            }}
          >
            開工
          </button>
        </div>
        <div data-ui-id="gov_stage_panel" className="mg-gov-track">
          <span className="mg-gov-pill is-on">{currentStageLabel(progressInput)}</span>
          {nextDef ? <span className="mg-gov-track-line" aria-hidden="true" /> : null}
          {nextDef ? <span className="mg-gov-pill is-off">{nextDef.title}</span> : null}
          <span className="mg-gov-next">
            {nextDef ? `下一階段：${nextDef.requirement}` : "已達最終階段（階段四・墨攻），全力備戰北門烽火。"}
          </span>
        </div>
        <div className="mg-gov-cols">
          <div data-ui-id="upgrade_gov_caps">
            <div data-ui-id="gov_pop_big" className="mg-gov-pop">
              <span>人口上限</span>
              <strong>+{facility.popPerLevel ?? 150}／級</strong>
              <small data-ui-id="gov_pop_now">
                {popNow.toLocaleString()} → {popNext.toLocaleString()}
              </small>
            </div>
            <div className="mg-gov-caps">
              {capRows.map((row, rowIndex) => (
                <div key={`gov_cap_row_${rowIndex}`} className="mg-gov-cap-row">
                  {row.map((cell) => (
                    <div key={cell.id} data-ui-id={cell.id} className="mg-gov-cap-cell">
                      <span>{cell.label}</span>
                      <strong>
                        {cell.a} <i>→</i> <b>{cell.b}</b>
                      </strong>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
          <div className="mg-gov-after">
            <h4>升級後</h4>
            <p data-ui-id="gov_cap_note">其他建築可升至 Lv.{maxOther}</p>
            <p data-ui-id="gov_general_slot">
              {progression ? `武將位 ${unlockedGeneralSlots(progression)} 位` : nextGeneralSlotText(prestige)}
            </p>
            <p data-ui-id="gov_unlock_note">{unlocked.length > 0 ? unlocked.join("、") : "上限續升"}</p>
            {nextDef ? (
              <p className="mg-gov-preview">
                階段{STAGE_CN[nextDef.stage]}解鎖預覽：{stageNames}
              </p>
            ) : null}
          </div>
        </div>
        <div data-ui-id="upgrade_gov_salary" className="mg-gov-salary">
          <span>
            {peerage
              ? `${peerage.name}・第 ${peerage.rank} 階　今日俸祿 刀幣 ${peerage.coin.toLocaleString()}・玉石 ${peerage.jade.toLocaleString()}`
              : "九階俸祿"}
          </span>
          <button
            type="button"
            data-ui-id="gov_claim_salary"
            onClick={(event) => onClaimSalary?.(event.currentTarget)}
            style={textureButton(PANEL.btnGoldChip, STYLE.border)}
          >
            領取俸祿
          </button>
        </div>
        <div className="mg-gov-costs">
          {GOV_COST_KEYS.map((key) => {
            const need = cost[key] ?? 0
            const have = Math.floor(internal.resources[key] ?? 0)
            const short = have < need
            return (
              <div key={key} data-ui-id={`gov_cost_${key}`} className={short ? "mg-gov-cost is-short" : "mg-gov-cost"}>
                <span>{LABEL[key]}</span>
                {`　需 ${need.toLocaleString()}／庫 ${have.toLocaleString()}`}
                {short ? "・不足" : ""}
              </div>
            )
          })}
        </div>
        <button
          type="button"
          data-ui-id="upgrade_confirm"
          className={blocked ? "mg-gov-confirm is-disabled" : "mg-gov-confirm"}
          disabled={blocked}
          onClick={blocked ? undefined : onConfirm}
          style={
            blocked
              ? {
                  backgroundColor: STYLE.panel,
                  backgroundImage: "none",
                  color: STYLE.text,
                  border: `1px solid ${STYLE.gold}`,
                  fontFamily: STYLE.fontTitle,
                  cursor: "not-allowed",
                }
              : {
                  ...textureButton(PANEL.btnGoldPlaque, STYLE.border),
                  backgroundColor: STYLE.gold,
                  cursor: "pointer",
                }
          }
        >
          <span>{reason || "確認升級"}</span>
          {shortLine ? <small data-ui-id="gov_confirm_sub">{shortLine}</small> : null}
        </button>
      </div>
    </section>
  )
}

/** 全建築共用升級卷宗：統一骨架與視覺，各建築保留自己的真實收益、成本與鎖定規則。官府另走木框羊皮紙。 */
export function UpgradeDialog({
  building,
  internal,
  scale,
  progression,
  onConfirm,
  onClose,
  forceReason = null,
  onCollectTax,
  onClaimSalary,
  taxReady = 0,
  peerage,
  tech,
  prestige = 0,
}: {
  building: BuildingDef
  internal: InternalState
  scale: number
  progression?: ProgressionInput
  onConfirm: () => void
  onClose: () => void
  forceReason?: string | null
  onCollectTax?: (origin?: HTMLElement | null) => void
  onClaimSalary?: (origin?: HTMLElement | null) => void
  taxReady?: number
  peerage?: PeerageRow
  tech?: { farm: number; forest: number; mine: number; tax: number; command: number }
  prestige?: number
}) {
  const facility = FACILITIES.find((item) => item.id === building.kind || (building.kind === "gate" && item.id === "gate_n"))
  const gov = facilityLevel(internal.levels, "gov")
  const cap = facility ? capFor(facility.id, gov) : Number.POSITIVE_INFINITY
  const capped = facility ? upgradeBlock(facility.id, internal.levels, progression) : ""
  const lockInfo = facility && progression ? facilityUnlockInfo(facility.id, progression) : null
  const locked = lockInfo !== null && !lockInfo.unlocked
  const level = internal.levels[building.kind] ?? 1
  const next = level + 1
  const seconds = duration(building, next)
  const cost = buildCostForLevel(building.cost as Record<string, number>, next) as Partial<Record<ResourceKey, number>>
  const affordable = canPay(internal, cost)
  const building2 = internal.slots.some((slot) => slot.kind === building.kind && slot.status !== "queued")
  const queueFull = !internal.slots.some((slot) => slot.kind === "" || slot.status === "queued")
  const computed = building2 ? "同一建築已在施工" : queueFull ? "營造隊列已滿" : affordable ? "" : "資源不足"
  const reason = forceReason ? forceReason : capped || computed
  const art = buildingArt(building.kind)
  const hasSpecificGain = Boolean(facility?.product || facility?.id === "house" || facility?.id === "barrack" || facility?.id === "gate_n")

  if (facility && facility.id === "gov") {
    return (
      <GovUpgradeSheet
        facility={facility}
        building={building}
        internal={internal}
        scale={scale}
        progression={progression}
        peerage={peerage}
        prestige={prestige}
        level={level}
        next={next}
        seconds={seconds}
        cost={cost}
        reason={reason}
        locked={locked}
        lockReason={lockInfo?.reason ?? ""}
        onConfirm={onConfirm}
        onClose={onClose}
        onClaimSalary={onClaimSalary}
      />
    )
  }

  return (
    <section
      data-ui-id="upgrade_dialog"
      className="mg-upgrade-dialog"
      style={{
        width: Math.round(880 * scale),
        maxWidth: "100%",
        color: STYLE.text,
        fontFamily: STYLE.fontTitle,
        boxSizing: "border-box",
      }}
    >
      <header className="mg-upgrade-header">
        {art ? <img data-ui-id="upgrade_art" className="mg-upgrade-art" src={art} alt="" /> : null}
        <div className="mg-upgrade-heading">
          <span className="mg-upgrade-eyebrow">墨城營造</span>
          <h3>{building.label}升級</h3>
          <span className="mg-upgrade-subtitle">
            {building.label} · {level}級 → {next}級
          </span>
        </div>
        <div className="mg-upgrade-header-meta">
          <span className="mg-upgrade-duration">
            Lv.{level} → Lv.{next}　工期 {fmt(seconds)}
          </span>
          <button type="button" className="mg-upgrade-close" onClick={onClose}>關閉</button>
        </div>
      </header>

      {locked ? (
        <div data-ui-id="upgrade_lock_bar" className="mg-upgrade-lock" title={`🔒 ${lockInfo?.reason ?? ""}`}>
          <img src={HUD.status.lock} alt="未解鎖" width={34} height={34} />
          <div>
            <strong>未解鎖：{lockInfo?.reason}</strong>
            <span>仍可預覽升級收益與成本，條件達成後方可操作。</span>
          </div>
        </div>
      ) : null}

      <div className="mg-upgrade-main">
        <div className="mg-upgrade-primary">
          <div className="mg-upgrade-card mg-building-visual">
            {art ? <img src={art} alt={building.label} /> : null}
            <span className="mg-card-kicker">{building.label}</span>
            <strong>Lv.{level} → Lv.{next}</strong>
            {facility ? (
              <p data-ui-id="upgrade_cap">
                {facility.popPerLevel ? `人口上限 +${facility.popPerLevel}／級　` : ""}等級上限 Lv.{cap}（官府 Lv.{gov} 支撐）
              </p>
            ) : null}
          </div>
        </div>

        <div className="mg-upgrade-secondary">
          <div className="mg-upgrade-card mg-upgrade-benefits">
            <span className="mg-card-kicker">升級收益</span>
            {facility?.product ? (
              <p data-ui-id="upgrade_product" className="mg-benefit-lead">
                {facility.label}產出：現 Lv.{level} +{productionPerHour(facility.id, level)}／時 → 下 Lv.{Math.min(next, cap)} +{productionPerHour(facility.id, Math.min(next, cap))}／時（+{productionDelta(facility.id, Math.min(next, cap))}/時）
              </p>
            ) : null}
            {facility?.id === "gate_n" ? (
              <div data-ui-id="upgrade_wall_defence" className="mg-wall-gains">
                <div><span>城牆耐久</span><strong>{wallDurability(level).toLocaleString()} → {wallDurability(next).toLocaleString()}</strong></div>
                <div><span>守城減傷</span><strong>{(wallReduction(level) * 100).toFixed(1)}% → {(wallReduction(next) * 100).toFixed(1)}%</strong></div>
              </div>
            ) : null}
            {facility?.id === "barrack" ? (
              <div data-ui-id="upgrade_barrack_storage" className="mg-wall-gains">
                {([
                  ["blade", "刀兵"],
                  ["halberd", "戟兵"],
                  ["cavalry", "騎兵"],
                  ["scholar", "學者"],
                ] as const).map(([unit, label]) => (
                  <div key={unit} data-ui-id={`upgrade_barrack_${unit}`}>
                    <span>{label}上限</span>
                    <strong>
                      {troopCapFor(GENERAL_CONFIG, unit, level).toLocaleString()} → {troopCapFor(GENERAL_CONFIG, unit, next).toLocaleString()}
                    </strong>
                  </div>
                ))}
                <p className="mg-benefit-note" style={{ gridColumn: "1 / -1" }}>
                  神獸維持 20；每升 1 級徵兵工期再減 3%（最高加速 50%）
                </p>
              </div>
            ) : null}
            {facility?.id === "house" ? (
              <div data-ui-id="upgrade_house_tax" className="mg-house-tax">
                <span>城稅 Lv.{level} × 350／4 時（可囤 12 時）　刀幣上限 {coinCapFor(level).toLocaleString()} → {coinCapFor(next).toLocaleString()}</span>
                <button
                  type="button"
                  data-ui-id="house_collect_tax"
                  disabled={taxReady <= 0}
                  onClick={taxReady > 0 ? (event) => onCollectTax?.(event.currentTarget) : undefined}
                >
                  {taxReady > 0 ? `立即收稅 ${(taxReady * taxPerBatch(level)).toLocaleString()}` : "城稅累積中"}
                </button>
              </div>
            ) : null}
            {!hasSpecificGain ? (
              <div className="mg-generic-gain"><span>升級後等級</span><strong>Lv.{next}</strong><small>工期 {fmt(seconds)}</small></div>
            ) : null}
            {facility && tech ? (
              <p data-ui-id="upgrade_tech" className="mg-benefit-note">
                科技加成：
                {facility.id === "farm"
                  ? `水利屯田 產量 +${Math.round((tech.farm - 1) * 100)}%`
                  : facility.id === "forest"
                    ? `伐木巧械 產量 +${Math.round((tech.forest - 1) * 100)}%`
                    : facility.id === "mine" || facility.id === "quarry"
                      ? `鼓風冶礦 產量 +${Math.round((tech.mine - 1) * 100)}%`
                      : facility.id === "house"
                        ? `均輸稅法 稅收 +${Math.round((tech.tax - 1) * 100)}%`
                        : facility.id === "drill" || facility.id === "barrack" || facility.id === "tavern"
                          ? `兵法統御 帶兵 +${Math.round((tech.command - 1) * 100)}%`
                          : "本建築無對應科技"}
              </p>
            ) : null}
          </div>
        </div>
      </div>

      <div className="mg-upgrade-costs">
        <div className="mg-cost-heading"><strong>升級成本</strong><span>需求／庫存</span></div>
        <div className="mg-upgrade-cost-grid">
          {(Object.keys(cost) as ResourceKey[]).map((key) => {
            const amount = cost[key]
            const have = Math.floor(internal.resources[key] ?? 0)
            const need = amount ?? 0
            const short = have < need
            return (
              <div key={key} className={short ? "mg-cost-item mg-cost-short" : "mg-cost-item"}>
                <span className="mg-cost-label">{LABEL[key]}</span>
                <span>需 {need.toLocaleString()}</span>
                <span>庫 {have.toLocaleString()}{short ? "　不足" : ""}</span>
              </div>
            )
          })}
        </div>
      </div>

      {!reason ? <p className="mg-upgrade-note">確認後即時扣資源並入營造隊列；完成後自動升級。</p> : null}
      <button
        type="button"
        data-ui-id="upgrade_confirm"
        className={reason ? "mg-upgrade-confirm is-disabled" : "mg-upgrade-confirm"}
        disabled={Boolean(reason)}
        onClick={reason ? undefined : onConfirm}
      >
        <span>{reason || `確認升級（扣 ${Object.values(cost).reduce((sum, value) => sum + (value ?? 0), 0)}）`}</span>
      </button>
    </section>
  )
}
