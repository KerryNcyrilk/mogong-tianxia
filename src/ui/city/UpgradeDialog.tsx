import { SKIN, STYLE } from "./tokens.ts"
import { HUD } from "./hudAssets.ts"
import { buildingArt } from "../../art/buildings.ts"
import { canPay, duration } from "../../internal/engine.ts"
import type { BuildingDef, InternalState, ResourceKey } from "../../internal/types.ts"
import { buildCostForLevel } from "../../balance/wp13.ts"
import { FACILITIES, capFor, capTiersOf, facilityLevel, popCapacity, productionDelta, productionPerHour, upgradeBlock } from "../../config/facilities.ts"
import { INFIRMARY, infirmaryBedCap, infirmaryLevelOf, infirmaryLockNotice, infirmarySpeedReduction, infirmaryUnlocked, infirmaryUpgradeSpec } from "../../config/infirmary.ts"
import { coinCapFor, taxPerBatch, wallDurability, wallReduction, type PeerageRow } from "../../config/economy.ts"
import { SEASON_META, type Season } from "../../config/seasons.ts"
import { troopCapFor } from "../../config/troopCaps.ts"
import { GENERAL_CONFIG } from "../../general/config.ts"
import { nextGeneralSlotText } from "../../config/generalSlots.ts"
import { tutorialBuildSpec } from "../../config/tutorial.ts"
import { applyBuildSeconds, applyWoodCost, loadMonarch, loadMonarchBonus } from "../../config/monarch.ts"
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

/** 全建築共用升級卷宗：統一骨架與視覺，各建築保留自己的真實收益、成本與鎖定規則。 */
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
  season,
  eventCoinTaxMult = 1,
  guideText,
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
  season?: Season | null
  /** 新手引導期間的用途說明：顯示在彈窗頂部，取代被防遮擋收起的女俠卡。 */
  guideText?: string
  eventCoinTaxMult?: number
}) {
  const facility = FACILITIES.find((item) => item.id === building.kind || (building.kind === "gate" && item.id === "gate_n"))
  const isInfirmary = building.kind === INFIRMARY.id
  const gov = facilityLevel(internal.levels, "gov")
  const barrackLv = facilityLevel(internal.levels, "barrack")
  const cap = isInfirmary ? INFIRMARY.maxLevel : facility ? capFor(facility.id, gov) : Number.POSITIVE_INFINITY
  const infUnlocked = isInfirmary ? infirmaryUnlocked(progression, barrackLv) : true
  const capped = isInfirmary
    ? (!infUnlocked ? infirmaryLockNotice(barrackLv) : infirmaryLevelOf(internal) >= INFIRMARY.maxLevel ? "已達最高等級" : "")
    : facility ? upgradeBlock(facility.id, internal.levels, progression) : ""
  const lockInfo = facility && progression ? facilityUnlockInfo(facility.id, progression) : null
  const locked = isInfirmary ? !infUnlocked : lockInfo !== null && !lockInfo.unlocked
  // WP-76：未建＝Lv.0，由空地建起；舊存檔已有等級者照舊遞升。
  const level = isInfirmary ? infirmaryLevelOf(internal) : (internal.levels[building.kind] ?? 0)
  const next = level + 1
  const founding = level <= 0
  // 新手引導：目標建築升 Lv.2 時採用特惠造價與快速建造（與 enqueue 同一真相）。
  const tutorialSpec = progression
    ? tutorialBuildSpec(facility?.id ?? building.kind, next, { step: progression.tutorialStep, completed: progression.tutorialCompleted })
    : null
  // 預覽同 enqueue 實扣同源：含主公加成（公輸般建造 +5%／木材 -3%），
  // 面板顯示建造工時／木材需求即實際值，資源不足判斷亦以折後價為準。
  const infSpec = isInfirmary ? infirmaryUpgradeSpec(next) : null
  const rawSeconds = isInfirmary ? (infSpec?.seconds ?? building.seconds) : (tutorialSpec?.seconds ?? duration(building, next))
  const seconds = applyBuildSeconds(rawSeconds)
  const monarchBonus = loadMonarchBonus()
  const monarchName = loadMonarch()?.name ?? "" 
  const rawCost = (isInfirmary
    ? (infSpec?.cost ?? building.cost)
    : (tutorialSpec?.cost ?? buildCostForLevel(building.cost as Record<string, number>, next, building.kind, facilityLevel(internal.levels, "gov")))) as Partial<Record<ResourceKey, number>>
  const cost: Partial<Record<ResourceKey, number>> = { ...rawCost }
  if (cost.wood) cost.wood = applyWoodCost(cost.wood)
  const affordable = canPay(internal, cost)
  const building2 = internal.slots.some((slot) => slot.kind === building.kind && slot.status !== "queued")
  const queueFull = !internal.slots.some((slot) => slot.kind === "" || slot.status === "queued")
  const computed = building2 ? "同一建築已在施工" : queueFull ? "營造隊列已滿" : affordable ? "" : "資源不足"
  const reason = forceReason ? forceReason : capped || computed
  const art = buildingArt(building.kind)
  const isGov = facility?.id === "gov"

  const nowTiers = capTiersOf(level)
  const nextGov = isGov ? Math.min(next, capFor("gov", gov)) : next
  const nextTiers = capTiersOf(nextGov)
  const houseLevel = facilityLevel(internal.levels, "house")
  const popNow = popCapacity(gov, houseLevel)
  const popNext = popCapacity(nextGov, houseLevel)
  const maxOther = Math.max(nowTiers.resource, nowTiers.population, nowTiers.military, nowTiers.special)
  const unlocked = FACILITIES.filter((item) => item.unlockGov === nextGov && item.id !== "gov").map((item) => item.label)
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
  const stage = progression ? currentStageOf(progression) : 0
  const nextDef = PROGRESSION_STAGES[stage]
  const stagePreview = nextDef
    ? nextDef.facilities.map((id) => FACILITIES.find((item) => item.id === id)?.label ?? id).join(" · ")
    : ""
  const hasSpecificGain = Boolean(isInfirmary || facility?.product || facility?.id === "house" || facility?.id === "barrack" || facility?.id === "gate_n")

  return (
    <section
      data-ui-id="upgrade_dialog"
      className="mg-upgrade-dialog"
      style={{
        // WP-56B：收窄至緊湊比例，避免寬屏被拉成過長橫條。
        width: Math.round(780 * Math.min(scale, 1)),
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
          <h3 data-ui-id={facility?.id === "gov" ? "gov_banner" : undefined}>
            {founding ? (isGov ? "營建官府" : `營建${building.label}`) : isGov ? "官府升級" : `${building.label}升級`}
          </h3>
          <span className="mg-upgrade-subtitle">
            {founding
              ? `${isGov ? "官府" : building.label} · 未建 → ${next}級`
              : isGov ? `官府 · ${level}級 → ${next}級` : `${building.label} · ${level}級 → ${next}級`}
          </span>
        </div>
        <div className="mg-upgrade-header-meta">
          <span data-ui-id={facility?.id === "gov" ? "gov_duration" : undefined} className="mg-upgrade-duration">
            {founding ? `未建 → Lv.${next}` : `Lv.${level} → Lv.${next}`}　建造工時 {fmt(seconds)}
            {monarchBonus.buildSpeedMul > 1 && seconds < rawSeconds
              ? `（主公${monarchName}建造加成 ${fmt(rawSeconds)} → ${fmt(seconds)}）`
              : monarchBonus.text
                ? `（主公${monarchName}：${monarchBonus.text}）`
                : ""}
          </span>
          <button type="button" data-ui-id="upgrade_close" aria-label="關閉" className="mg-upgrade-close" onClick={onClose}>關閉</button>
        </div>
      </header>

      {guideText ? (
        <div
          data-ui-id="upgrade_guide"
          style={{
            marginTop: Math.round(8 * Math.min(scale, 1)),
            padding: "7px 12px",
            background: SKIN.insetLight,
            borderLeft: `3px solid ${SKIN.valueInk}`,
            boxShadow: `inset 0 0 0 1px ${SKIN.bronzeEdge}`,
            color: SKIN.ink,
            fontFamily: STYLE.fontTitle,
            fontSize: 12,
            lineHeight: 1.75,
          }}
        >
          <strong style={{ color: SKIN.valueInk, letterSpacing: 1 }}>青禾　</strong>
          {guideText}
        </div>
      ) : null}

      {locked ? (
        <div data-ui-id="upgrade_lock_bar" className="mg-upgrade-lock" title={`🔒 ${lockInfo?.reason ?? ""}`}>
          <img src={HUD.status.lock} alt="未解鎖" width={34} height={34} />
          <div>
            <strong>🔒 {facility?.label ?? building.label}未解鎖：{isInfirmary ? `需徵兵營 Lv.${INFIRMARY.unlockBarrack}（現 Lv.${barrackLv}）` : lockInfo?.reason}</strong>
            <span>條件達成後方可興建與升級；未解鎖前不開放介面操作。</span>
          </div>
        </div>
      ) : null}

      {isGov && progression ? (
        <div data-ui-id="gov_stage_panel" className="mg-upgrade-stage">
          <span className="mg-stage-current">現在：{currentStageLabel(progression)}　（武將位 {unlockedGeneralSlots(progression)} 位）</span>
          <span className="mg-stage-line" aria-hidden="true" />
          {nextDef ? (
            <span className="mg-stage-next">
              下一階段 {nextDef.title}：需 {nextDef.requirement}
              <small>解鎖預覽：{stagePreview}</small>
            </span>
          ) : (
            <span className="mg-stage-next">已達最終階段（階段四・墨攻），全力備戰北門烽火。</span>
          )}
        </div>
      ) : null}

      <div className="mg-upgrade-main">
        <div className="mg-upgrade-primary">
          {isGov ? (
            <div data-ui-id="upgrade_gov_caps" className="mg-upgrade-card mg-gov-gain">
              <span className="mg-card-kicker">核心增益</span>
              <div data-ui-id="gov_pop_big" className="mg-gov-pop">
                <span>人口上限</span>
                <strong>+{60}／級</strong>
                <small data-ui-id="gov_pop_now">現 {popNow.toLocaleString()} → {popNext.toLocaleString()}</small>
              </div>
              <div className="mg-gov-cap-grid">
                {capRows.map((row, rowIndex) => (
                  <div key={`gov_cap_row_${rowIndex}`} className="mg-gov-cap-row">
                    {row.map((cell) => (
                      <div key={cell.id} data-ui-id={cell.id} className="mg-gov-cap-cell">
                        <span>{cell.label}</span>
                        <strong>{cell.a} <i>→</i> <b>{cell.b}</b></strong>
                      </div>
                    ))}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="mg-upgrade-card mg-building-visual">
              {art ? <img src={art} alt={building.label} /> : null}
              <span className="mg-card-kicker">{building.label}</span>
              <strong>{founding ? `未建 → Lv.${next}` : `Lv.${level} → Lv.${next}`}</strong>
              {facility ? (
                <p data-ui-id="upgrade_cap">
                  {facility.popPerLevel ? `人口上限 +${facility.popPerLevel}／級　` : ""}等級上限 Lv.{cap}（官府 Lv.{gov} 支撐）
                </p>
              ) : null}
            </div>
          )}
        </div>

        <div className="mg-upgrade-secondary">
          <div className="mg-upgrade-card mg-upgrade-benefits">
            <span className="mg-card-kicker">{founding ? "落成收益" : "升級收益"}</span>
            {isGov ? (
              <>
                <p data-ui-id="gov_cap_note" className="mg-benefit-lead">本級可將其他建築升至 Lv.{maxOther}</p>
                <p data-ui-id="gov_unlock_note" className="mg-benefit-unlock">升級後將解鎖　{unlocked.length > 0 ? unlocked.join(" · ") : "上限續升"}</p>
                <p data-ui-id="gov_general_slot" className="mg-benefit-note">麾下開將：{progression ? `四階段 ${unlockedGeneralSlots(progression)} 位（階段一 1 → 階段四 4）` : nextGeneralSlotText(prestige)}</p>
              </>
            ) : null}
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
            {isInfirmary ? (
              <div data-ui-id="upgrade_infirmary_gains" className="mg-wall-gains">
                <div>
                  <span>傷兵床位上限</span>
                  <strong>
                    {infirmaryBedCap(level).toLocaleString()} → {infirmaryBedCap(Math.min(INFIRMARY.maxLevel, next)).toLocaleString()}
                  </strong>
                </div>
                <div>
                  <span>治療耗時加速</span>
                  <strong>
                    -{Math.round(infirmarySpeedReduction(level) * 100)}% → -{Math.round(infirmarySpeedReduction(Math.min(INFIRMARY.maxLevel, next)) * 100)}%
                  </strong>
                </div>
                <p className="mg-benefit-note" style={{ gridColumn: "1 / -1" }}>
                  戰後陣亡 30% 轉傷兵（與守禦陣疊加合計救回 58%）；治療費固定為重徵糧幣 35%（免鐵／木／石／玉）。
                </p>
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
                  神獸維持 20；每升 1 級徵兵耗時再減 3%（最高加速 50%）
                </p>
              </div>
            ) : null}
            {facility?.id === "house" ? (
              <div data-ui-id="upgrade_house_tax" className="mg-house-tax">
                <span>
                  城稅 Lv.{level} × 350／4 時（可囤 12 時）{season === "autumn" ? "（秋收 +15%）" : ""}　刀幣上限 {coinCapFor(facilityLevel(internal.levels, "gov")).toLocaleString()}（官府擴倉）　刀幣產速 +10%／級
                </span>
                <button
                  type="button"
                  data-ui-id="house_collect_tax"
                  disabled={taxReady <= 0}
                  onClick={taxReady > 0 ? (event) => onCollectTax?.(event.currentTarget) : undefined}
                >
                  {taxReady > 0 ? `立即收稅 ${(taxReady * taxPerBatch(level, season, eventCoinTaxMult)).toLocaleString()}` : "城稅累積中"}
                </button>
              </div>
            ) : null}
            {!isGov && !hasSpecificGain ? (
              <div className="mg-generic-gain"><span>升級後等級</span><strong>Lv.{next}</strong><small>建造工時 {fmt(seconds)}</small></div>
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
            {season && facility && (
              (season === "spring" && (facility.id === "farm" || facility.id === "house")) ||
              (season === "summer" && facility.id === "barrack") ||
              (season === "autumn" && (facility.id === "market" || facility.id === "house")) ||
              (season === "winter" && (facility.id === "gate_n" || facility.id === "barrack"))
            ) ? (
              <p data-ui-id="upgrade_season" className="mg-benefit-note">
                天時（{SEASON_META[season].title}）：
                {facility.id === "farm" && season === "spring"
                  ? "糧食產出 +30%"
                  : facility.id === "house" && season === "spring"
                    ? "人口增速 +20%"
                    : facility.id === "barrack" && season === "summer"
                      ? "徵兵耗時 -15%"
                      : facility.id === "market" && season === "autumn"
                        ? "市集兌換優惠 +20%"
                        : facility.id === "house" && season === "autumn"
                          ? "收稅刀幣 +15%"
                          : facility.id === "gate_n" && season === "winter"
                            ? "城牆耐久與守城減傷 +20%"
                            : "徵兵耗糧 +15%"}
              </p>
            ) : null}
          </div>
        </div>
      </div>

      {isGov ? (
        <div data-ui-id="upgrade_gov_salary" className="mg-upgrade-salary">
          <span>{peerage ? `${peerage.name} · 第 ${peerage.rank} 階　今日俸祿 刀幣 ${peerage.coin}　玉石 ${peerage.jade}` : "九階俸祿"}</span>
          <button type="button" data-ui-id="gov_claim_salary" onClick={(event) => onClaimSalary?.(event.currentTarget)}>領取俸祿</button>
        </div>
      ) : null}

      <div className="mg-upgrade-costs">
        <div className="mg-cost-heading"><strong>{founding ? "營建成本" : "升級成本"}</strong><span>需求／庫存</span></div>
        <div className="mg-upgrade-cost-grid">
          {(isGov
            ? (["coin", "wood", "stone", "iron"] as ResourceKey[])
            : (Object.keys(cost) as ResourceKey[])
          ).map((key) => {
            const amount = cost[key]
            const have = Math.floor(internal.resources[key] ?? 0)
            const need = amount ?? 0
            const short = have < need
            return (
              <div key={key} data-ui-id={isGov ? `gov_cost_${key}` : undefined} className={short ? "mg-cost-item mg-cost-short" : "mg-cost-item"}>
                <span className="mg-cost-label">{LABEL[key]}</span>
                <span>需 {need.toLocaleString()}</span>
                <span>庫 {have.toLocaleString()}{short ? "　不足" : ""}</span>
              </div>
            )
          })}
        </div>
      </div>

      {!reason ? (
        <p className="mg-upgrade-note">
          {founding
            ? "確認後即扣資源並入營造隊列；隊列完成即落成 Lv.1，城內同步亮起。"
            : isGov
              ? "確認後會先扣除資源，並加入建造隊列，完成後自動升級。"
              : "確認後即時扣資源並入營造隊列；完成後自動升級。"}
        </p>
      ) : null}
      <button
        type="button"
        data-ui-id="upgrade_confirm"
        className={reason ? "mg-upgrade-confirm is-disabled" : "mg-upgrade-confirm"}
        style={{ backgroundImage: `url(${reason ? HUD.btnDisabled : HUD.btnPrimary})` }}
        disabled={Boolean(reason)}
        onClick={reason ? undefined : onConfirm}
      >
        <span>{reason || (founding ? `確認營造（扣 ${Object.values(cost).reduce((sum, value) => sum + (value ?? 0), 0)}）` : isGov ? "確認升級" : `確認升級（扣 ${Object.values(cost).reduce((sum, value) => sum + (value ?? 0), 0)}）`)}</span>
        {!reason && isGov ? (
          <small data-ui-id="gov_confirm_sub">扣 {Object.values(cost).reduce((sum, value) => sum + (value ?? 0), 0).toLocaleString()}</small>
        ) : null}
      </button>
      {isGov ? (
        <p data-ui-id="gov_confirm_sum" className="mg-upgrade-total">
          扣除總額：刀幣 {(cost.coin ?? 0).toLocaleString()} · 木材 {(cost.wood ?? 0).toLocaleString()} · 石頭 {(cost.stone ?? 0).toLocaleString()} · 生鐵 {(cost.iron ?? 0).toLocaleString()}
        </p>
      ) : null}
    </section>
  )
}
