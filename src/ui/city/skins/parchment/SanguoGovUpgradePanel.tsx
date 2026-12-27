import type { CSSProperties } from "react"
import { buildingArt } from "../../../../art/buildings.ts"
import { canPay, duration } from "../../../../internal/engine.ts"
import type { BuildingDef, InternalState, ResourceKey } from "../../../../internal/types.ts"
import { buildCostForLevel } from "../../../../balance/wp13.ts"
import { FACILITIES, capFor, capTiersOf, facilityLevel, govFieldPrereqRows, popCapacity, upgradeBlock, upgradePrestige } from "../../../../config/facilities.ts"
import { type PeerageRow } from "../../../../config/economy.ts"
import { nextGeneralSlotText } from "../../../../config/generalSlots.ts"
import { tutorialBuildSpec } from "../../../../config/tutorial.ts"
import { applyBuildSeconds, applyWoodCost } from "../../../../config/monarch.ts"
import {
  PROGRESSION_STAGES,
  currentStageOf,
  facilityUnlockInfo,
  unlockedGeneralSlots,
  type ProgressionInput,
} from "../../../../config/progression.ts"
import { HUD } from "../../hudAssets.ts"
import brushStrokeUrl from "./assets/sanguo-brush-stroke.webp"
import scrollLightUrl from "./assets/sanguo-ink-scroll-light.webp"

function fmt(seconds: number): string {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = seconds % 60
  return [h, m, s].map((part) => String(part).padStart(2, "0")).join(":")
}

const GOV_COST_KEYS: readonly ResourceKey[] = ["coin", "wood", "stone", "iron"]

const LABEL: Record<ResourceKey, string> = {
  pop: "人口",
  jade: "玉石",
  coin: "刀幣",
  food: "糧食",
  wood: "木材",
  iron: "生鐵",
  stone: "石頭",
}

const RES_ICON: Partial<Record<ResourceKey, string>> = {
  coin: HUD.res.res_coin,
  wood: HUD.res.res_wood,
  stone: HUD.res.res_stone,
  iron: HUD.res.res_iron,
}

const STAGE_ORDINALS = ["壹", "貳", "參", "肆"] as const

/**
 * 官府升級「三國水墨宣紙卷」（白日淡墨版）：
 * 直用實繪雙龍橫額／雕鈕／城樓原畫與飛白筆觸，所有數值、減免與鎖定規則皆與原 UpgradeDialog 同源。
 */
export function SanguoGovUpgradePanel({
  building,
  internal,
  scale = 1,
  progression,
  onConfirm,
  onClose,
  forceReason = null,
  onClaimSalary,
  onFocusFacility,
  peerage,
  prestige = 0,
}: {
  building: BuildingDef
  internal: InternalState
  scale?: number
  progression?: ProgressionInput
  onConfirm: () => void
  onClose?: () => void
  forceReason?: string | null
  onClaimSalary?: (origin?: HTMLElement | null) => void
  /** WP-62C：四田軟前置未達標時，一鍵跳轉／聚焦對應資源田。 */
  onFocusFacility?: (id: string) => void
  peerage?: PeerageRow
  prestige?: number
}) {
  const s = Math.min(scale, 1)
  const facility = FACILITIES.find((item) => item.id === "gov")
  const gov = facilityLevel(internal.levels, "gov")
  // WP-76：官府未建＝Lv.0，由空地營建。
  const level = internal.levels[building.kind] ?? 0
  const next = level + 1
  const founding = level <= 0
  const cap = capFor("gov", gov)
  const nextGov = Math.min(next, cap)

  const capped = facility ? upgradeBlock("gov", internal.levels, progression) : ""
  const lockInfo = facility && progression ? facilityUnlockInfo("gov", progression) : null
  const locked = lockInfo !== null && !lockInfo.unlocked

  const tutorialSpec = progression
    ? tutorialBuildSpec("gov", next, { step: progression.tutorialStep, completed: progression.tutorialCompleted })
    : null
  const seconds = applyBuildSeconds(tutorialSpec?.seconds ?? duration(building, next))
  const rawCost = (tutorialSpec?.cost ?? buildCostForLevel(building.cost as Record<string, number>, next, building.kind, gov)) as Partial<Record<ResourceKey, number>>
  const cost: Partial<Record<ResourceKey, number>> = { ...rawCost }
  if (cost.wood) cost.wood = applyWoodCost(cost.wood)

  const affordable = canPay(internal, cost)
  const building2 = internal.slots.some((slot) => slot.kind === building.kind && slot.status !== "queued")
  const queueFull = !internal.slots.some((slot) => slot.kind === "" || slot.status === "queued")
  const computed = building2 ? "同一建築已在施工" : queueFull ? "營造隊列已滿" : affordable ? "" : "資源不足"
  // WP-62C：官府 Lv.2→3 需四田皆 Lv.2、Lv.3→4 需四田皆 Lv.3；Lv.1→2 無前置（保 S1→S2 零空窗）。
  const prereqRows = nextGov >= 3 ? govFieldPrereqRows(internal.levels, nextGov) : []
  const prereqRequired = prereqRows[0]?.required ?? 0
  const prereqUnmet = prereqRows.filter((row) => !row.met)
  const prereqBlock =
    prereqUnmet.length > 0 ? `四田未達 Lv.${prereqRequired}：${prereqUnmet.map((row) => row.label).join("、")}` : ""
  const reason = forceReason ? forceReason : capped || prereqBlock || computed

  const nowTiers = capTiersOf(level)
  const nextTiers = capTiersOf(nextGov)
  const houseLevel = facilityLevel(internal.levels, "house")
  const popNow = popCapacity(gov, houseLevel)
  const popNext = popCapacity(nextGov, houseLevel)
  const popPerLevel = facility?.popPerLevel ?? 60
  const maxOther = Math.max(nextTiers.resource, nextTiers.population, nextTiers.military, nextTiers.special)
  const prestigeGain = level >= cap ? 0 : upgradePrestige(nextGov)

  // WP-76：官府本身唔列「解鎖官府」，只列其餘設施。
  const unlocked = level >= cap ? [] : FACILITIES.filter((item) => item.unlockGov === nextGov && item.id !== "gov").map((item) => item.label)
  const capCells = [
    { id: "gov_cap_resource", label: "資源農礦", a: nowTiers.resource, b: nextTiers.resource },
    { id: "gov_cap_pop", label: "民居／徵兵營", a: nowTiers.population, b: nextTiers.population },
    { id: "gov_cap_military", label: "軍事／城牆", a: nowTiers.military, b: nextTiers.military },
    { id: "gov_cap_special", label: "市集等特建", a: nowTiers.special, b: nextTiers.special },
  ] as const

  const stage = progression ? currentStageOf(progression) : 1
  const curDef = PROGRESSION_STAGES[Math.max(0, stage - 1)] ?? PROGRESSION_STAGES[0]
  const nextDef = PROGRESSION_STAGES[stage]
  const art = buildingArt(building.kind)

  const costEntries = GOV_COST_KEYS.map((key) => {
    const need = cost[key] ?? 0
    const have = Math.floor(internal.resources[key] ?? 0)
    const short = have < need
    return { key, label: LABEL[key], need, have, short, deficit: Math.max(0, need - have) }
  })
  const shortSummary = costEntries
    .filter((entry) => entry.short)
    .map((entry) => `${entry.label} ${entry.deficit.toLocaleString()}`)
    .join("、")
  const coinShort = costEntries.some((entry) => entry.key === "coin" && entry.short)
  const readyDeductList = costEntries
    .filter((entry) => entry.need > 0)
    .map((entry) => `${entry.label} ${entry.need.toLocaleString()}`)
    .join("、")

  return (
    <section
      data-ui-id="upgrade_dialog"
      data-skin="sanguo-ink"
      className="sg-gov-dialog"
      style={{
        width: scale >= 1 ? "min(1160px, 94vw)" : Math.round(940 * s),
        maxWidth: "100%",
        boxSizing: "border-box",
      }}
    >
      {/* 頂部：三國銅龍古戰場長卷橫額 */}
      <header className="sg-dragon-banner">
        <div
          className="sg-banner-center-bg"
          style={HUD.stageBanner ? { backgroundImage: `url(${HUD.stageBanner})` } : undefined}
          aria-hidden="true"
        />
        <div
          className="sg-banner-cap-left"
          style={HUD.stageBanner ? { backgroundImage: `url(${HUD.stageBanner})` } : undefined}
          aria-hidden="true"
        />
        <div
          className="sg-banner-cap-right"
          style={HUD.stageBanner ? { backgroundImage: `url(${HUD.stageBanner})` } : undefined}
          aria-hidden="true"
        />
        <div className="sg-banner-content">
          <div className="sg-banner-title-wrap">
            <div className="sg-banner-seal" aria-hidden="true">
              <span>墨</span>
              <span>署</span>
            </div>
            <h3 data-ui-id="gov_banner" className="sg-banner-h1">{founding ? "營建官府" : "官府升級"}</h3>
          </div>
          <div className="sg-banner-meta">
            <span data-ui-id="gov_duration" className="sg-banner-level-pill">
              {curDef.title} |{" "}
              <strong>
                {level >= cap
                  ? `Lv.${level} 滿級`
                  : founding
                    ? `未建 ➔ Lv.${nextGov}`
                    : `Lv.${level} ➔ Lv.${nextGov}`}
              </strong>
              {level >= cap ? "" : ` · 建造工時 ${fmt(seconds)}`}
            </span>
            {onClose ? (
              <button
                type="button"
                data-ui-id="upgrade_modal_close"
                aria-label="關閉官府升級"
                className="sg-banner-close-btn"
                onClick={onClose}
              >
                關閉
              </button>
            ) : null}
          </div>
        </div>
      </header>

      {/* 水墨宣紙雙欄長卷 */}
      <div
        className="sg-scroll-body"
        style={{ backgroundImage: `url(${scrollLightUrl})` }}
      >
        {/* 左欄：水墨大堂 */}
        <aside className="sg-ink-left">
          <div className="sg-vertical-poem" aria-hidden="true">
            <span className="sg-poem-text">墨城中樞 政通人和</span>
            <span className="sg-poem-chop">墨</span>
          </div>
          <span className="sg-stage-seal-pill">
            {peerage ? `${peerage.name}管治` : "墨城總署"} · 第{STAGE_ORDINALS[stage - 1] ?? "壹"}階
          </span>

          <div className="sg-gov-ink-stage">
            {art ? <img data-ui-id="upgrade_art" className="sg-gov-hero-img" src={art} alt="官府" /> : null}
          </div>

          <div data-ui-id="gov_stage_panel" className="sg-brush-stage-wrap">
            <img className="sg-brush-track-img" src={brushStrokeUrl} alt="" aria-hidden="true" />
            <div className="sg-brush-nodes">
              {PROGRESSION_STAGES.map((item, idx) => {
                const stateClass =
                  item.stage === stage
                    ? "is-active"
                    : nextDef && item.stage === nextDef.stage
                      ? "is-next"
                      : item.stage < stage
                        ? "is-done"
                        : ""
                return (
                  <div key={item.stage} className={`sg-brush-node ${stateClass}`}>
                    <span className="sg-seal-dot" />
                    <span className="sg-brush-lbl">{STAGE_ORDINALS[idx]}·{item.short}</span>
                  </div>
                )
              })}
            </div>
            <div className="sg-brush-req">
              {nextDef ? `下階晉升：${nextDef.requirement}` : "已達最終階段（階段四・墨攻），全力備戰北門烽火"}
            </div>
          </div>

          <div
            data-ui-id="upgrade_gov_salary"
            className="sg-peerage-scroll-box"
            style={HUD.modalHeader ? { backgroundImage: `url(${HUD.modalHeader})` } : undefined}
          >
            <div className="sg-peerage-left">
              <div className="sg-peerage-title">
                {peerage ? `${peerage.name} · 第 ${peerage.rank} 階　今日俸祿` : "九階爵位　今日俸祿"}
              </div>
              <div className="sg-peerage-coins">
                <span className="sg-res-inline">
                  {HUD.res.res_coin ? <img src={HUD.res.res_coin} alt="刀幣" /> : null}
                  <span>{peerage ? peerage.coin.toLocaleString() : "—"}</span>
                </span>
                <span className="sg-res-inline">
                  {HUD.res.res_jade ? <img src={HUD.res.res_jade} alt="玉石" /> : null}
                  <span>{peerage ? peerage.jade.toLocaleString() : "—"}</span>
                </span>
              </div>
            </div>
            <button
              type="button"
              data-ui-id="gov_claim_salary"
              className="sg-mini-dragon-btn"
              style={HUD.btnPrimary ? ({ "--sg-btn-bg": `url(${HUD.btnPrimary})` } as CSSProperties) : undefined}
              onClick={(event) => onClaimSalary?.(event.currentTarget)}
            >
              領俸
            </button>
          </div>
        </aside>

        {/* 右欄：軍政營造卷宗 */}
        <div className="sg-ink-right">
          <div className="sg-ledger-kicker">
            <span>軍政營造卷宗</span>
            <small>{founding ? `官府 未建 ➔ ${nextGov} 級` : `官府 ${level} 級 ➔ ${nextGov} 級`}</small>
          </div>

          {locked ? (
            <div data-ui-id="upgrade_lock_bar" className="sg-lock-bar" title={`🔒 ${lockInfo?.reason ?? ""}`}>
              {HUD.status.lock ? <img src={HUD.status.lock} alt="未解鎖" width={26} height={26} /> : null}
              <div>
                <strong>🔒 官府未解鎖：{lockInfo?.reason}</strong>
                <span>條件達成後方可興建與升級；未解鎖前不開放介面操作。</span>
              </div>
            </div>
          ) : null}

          {/* WP-62C：官府 Lv.3／Lv.4 四田軟前置 */}
          {prereqRows.length > 0 ? (
            <div data-ui-id="gov_field_prereq" className="sg-field-prereq">
              <div className="sg-field-prereq-head">
                <span className="sg-field-prereq-title">四田前置 · 官府 Lv.{nextGov}</span>
                <span className={prereqUnmet.length === 0 ? "sg-field-prereq-state is-met" : "sg-field-prereq-state"}>
                  {prereqUnmet.length === 0 ? "四田皆已達標" : `尚有 ${prereqUnmet.length} 項未達標`}
                </span>
              </div>
              <div className="sg-field-prereq-grid">
                {prereqRows.map((row) => (
                  <div
                    key={row.id}
                    data-ui-id={`gov_prereq_${row.id}`}
                    className={row.met ? "sg-field-prereq-cell is-met" : "sg-field-prereq-cell"}
                  >
                    <span className="sg-field-prereq-name">{row.label}</span>
                    <span className="sg-field-prereq-lv">
                      現 Lv.{row.current} ／ 需 Lv.{row.required}
                    </span>
                    <span className="sg-field-prereq-flag">{row.met ? "已達標" : "未達標"}</span>
                    {row.met ? null : (
                      <button
                        type="button"
                        data-ui-id={`gov_prereq_jump_${row.id}`}
                        className="sg-field-prereq-jump"
                        onClick={() => onFocusFacility?.(row.id)}
                      >
                        前往{row.label}
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <p className="sg-field-prereq-note">
                官府 Lv.1→2 無前置；升至 Lv.3 起須四田同步跟上。四田升級完工即時收成新等級 15 分鐘產量。
              </p>
            </div>
          ) : null}

          <div data-ui-id="upgrade_gov_caps" className="sg-gain-ledger">
            <div className="sg-pop-col">
              <div className="sg-pop-label">
                {HUD.res.res_pop ? <img src={HUD.res.res_pop} alt="人口" /> : null}
                <span>城池人口上限</span>
              </div>
              <div data-ui-id="gov_pop_big" className="sg-pop-figure">
                +{popPerLevel}
                <small>／級</small>
              </div>
              <div data-ui-id="gov_pop_now" className="sg-pop-sub">
                現 {popNow.toLocaleString()} ➔ {popNext.toLocaleString()}
              </div>
            </div>

            <div className="sg-perks-col">
              <div data-ui-id="gov_cap_note" className="sg-perk-line">
                <span>其他建築上限</span>
                <strong>{level >= cap ? `滿級上限 Lv.${maxOther}` : `升至 Lv.${maxOther}`}</strong>
              </div>
              <div data-ui-id="gov_general_slot" className="sg-perk-line">
                <span>麾下開將編制</span>
                <strong>
                  {progression
                    ? `${unlockedGeneralSlots(progression)} 位（四階至 4 位）`
                    : nextGeneralSlotText(prestige)}
                </strong>
              </div>
              <div className="sg-perk-line">
                <span>升階聲望獎勵</span>
                <strong>{prestigeGain > 0 ? `+${prestigeGain} 聲望` : "已滿級"}</strong>
              </div>
            </div>
          </div>

          <div className="sg-sec-row">
            <span className="sg-sec-title">統轄諸築上限</span>
            <span className="sg-sec-note">官府每升一級同步擴充</span>
          </div>
          <div className="sg-cap-table">
            {capCells.map((cell) => {
              const delta = cell.b - cell.a
              return (
                <div key={cell.id} data-ui-id={cell.id} className="sg-cap-box">
                  <span className="sg-cap-lbl">{cell.label}</span>
                  <span className="sg-cap-val-group">
                    <span className="sg-cap-nums">{cell.a} ➔ {cell.b}</span>
                    {delta > 0 ? <span className="sg-cap-plus">+{delta}</span> : null}
                  </span>
                </div>
              )
            })}
          </div>

          <p data-ui-id="gov_unlock_note" className="sg-unlock-row">
            {unlocked.length > 0 ? (
              <>
                <strong>{founding ? "營建後開放：" : `升 Lv.${nextGov} 解鎖：`}</strong>
                {unlocked.map((name) => (
                  <span key={name}>〔{name}〕</span>
                ))}
              </>
            ) : nextDef ? (
              <>
                <strong>{nextDef.short}預覽：</strong>
                {nextDef.facilities.map((id) => (
                  <span key={id}>〔{FACILITIES.find((f) => f.id === id)?.label ?? id}〕</span>
                ))}
              </>
            ) : (
              <>
                <strong>全城解鎖：</strong>
                <span>全部 17 棟營造設施與高階職位皆已開放</span>
              </>
            )}
          </p>

          <div className="sg-sec-row">
            <span className="sg-sec-title">營造資材核算</span>
            <span className="sg-sec-note">需量 ／ 庫存</span>
          </div>
          <div className="sg-mat-grid">
            {costEntries.map((entry) => {
              const icon = RES_ICON[entry.key]
              return (
                <div
                  key={entry.key}
                  data-ui-id={`gov_cost_${entry.key}`}
                  className={entry.short ? "sg-mat-cell is-short" : "sg-mat-cell"}
                >
                  <div className="sg-mat-head">
                    <span className="sg-mat-name">
                      {icon ? <img src={icon} alt={entry.label} /> : null}
                      <span>{entry.label}</span>
                    </span>
                    <span className="sg-mat-stamp">{entry.short ? "不足" : "足"}</span>
                  </div>
                  <div className="sg-mat-need">需 {entry.need.toLocaleString()}</div>
                  <div className="sg-mat-have">庫 {entry.have.toLocaleString()}</div>
                </div>
              )
            })}
          </div>

          <footer className="sg-bottom-action">
            <div className={reason ? "sg-action-hint" : "sg-action-hint is-ready"}>
              {reason ? (
                <>
                  <strong>{shortSummary ? `尚缺${shortSummary}` : reason}</strong>
                  {coinShort ? " · 可於左下領取俸祿或先收城稅" : null}
                </>
              ) : (
                <>
                  <strong>資材齊備</strong> · 扣{readyDeductList || "無資源"}並入建造隊列
                </>
              )}
            </div>

            <button
              type="button"
              data-ui-id="upgrade_confirm"
              className={reason ? "sg-btn-sculpt is-disabled" : "sg-btn-sculpt is-ready"}
              style={
                reason
                  ? (HUD.btnDisabled ? { backgroundImage: `url(${HUD.btnDisabled})` } : undefined)
                  : (HUD.btnPrimary ? { backgroundImage: `url(${HUD.btnPrimary})` } : undefined)
              }
              disabled={Boolean(reason)}
              onClick={reason ? undefined : onConfirm}
            >
              {reason || (level >= cap ? `已滿級（Lv.${cap}）` : founding ? `確認營造 · Lv.${nextGov}` : `確認升級 · Lv.${nextGov}`)}
            </button>
          </footer>
        </div>
      </div>
    </section>
  )
}
