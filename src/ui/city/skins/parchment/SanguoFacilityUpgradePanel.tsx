import type { CSSProperties } from "react"
import { buildingArt } from "../../../../art/buildings.ts"
import { buildCostForLevel } from "../../../../balance/wp13.ts"
import { coinCapFor, taxPerBatch } from "../../../../config/economy.ts"
import { fullHours, resourceCapAt } from "../../../../config/economyCurves.ts"
import {
  FACILITIES,
  capFor,
  facilityLevel,
  instantHarvestFor,
  popCapacity,
  productionDelta,
  productionPerHour,
  upgradeBlock,
  upgradePrestige,
} from "../../../../config/facilities.ts"
import { applyBuildSeconds, applyWoodCost, loadMonarch, monarchBonusFor } from "../../../../config/monarch.ts"
import { facilityUnlockInfo, type ProgressionInput } from "../../../../config/progression.ts"
import { SEASON_META, getSeasonModifiers, type Season } from "../../../../config/seasons.ts"
import { tutorialBuildSpec } from "../../../../config/tutorial.ts"
import { canPay, duration } from "../../../../internal/engine.ts"
import type { BuildingDef, InternalState, ResourceKey } from "../../../../internal/types.ts"
import { HUD } from "../../hudAssets.ts"
import { BronzeHammerIcon } from "../../BronzeHammerIcon.tsx"
import brushStrokeUrl from "./assets/sanguo-brush-stroke.webp"
import scrollLightUrl from "./assets/sanguo-ink-scroll-light.webp"

export const SANGUO_FACILITY_KINDS = ["house", "farm", "forest", "mine", "quarry"] as const

export type SanguoFacilityKind = (typeof SANGUO_FACILITY_KINDS)[number]

export function isSanguoFacilityKind(kind: string): kind is SanguoFacilityKind {
  return (SANGUO_FACILITY_KINDS as readonly string[]).includes(kind)
}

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

const RES_ICON: Partial<Record<ResourceKey, string>> = {
  pop: HUD.res.res_pop,
  jade: HUD.res.res_jade,
  coin: HUD.res.res_coin,
  food: HUD.res.res_food,
  wood: HUD.res.res_wood,
  iron: HUD.res.res_iron,
  stone: HUD.res.res_stone,
}

const COST_ORDER: readonly ResourceKey[] = ["coin", "food", "wood", "stone", "iron", "jade", "pop"]

interface FacilityEditorial {
  readonly seal: readonly [string, string]
  readonly poem: readonly [string, string]
  readonly subtitle: string
  readonly chop: string
  readonly pillPrefix: string
  readonly storageTitle: string
  readonly roleLabel: string
  readonly roleValue: string
  readonly brushNote: string
}

const FACILITY_EDITORIAL: Readonly<Record<SanguoFacilityKind, FacilityEditorial>> = {
  house: {
    seal: ["墨", "居"],
    poem: ["廣廈萬間安黎庶", "煙火千家聚民心"],
    subtitle: "居舍戶籍 · 稅課民心",
    chop: "居",
    pillPrefix: "民生戶口",
    storageTitle: "城稅徵收",
    roleLabel: "刀幣產速加成",
    roleValue: "+10%／級",
    brushNote: "每升一級：人口上限 +80 ／ 城稅每筆 +350",
  },
  farm: {
    seal: ["墨", "農"],
    poem: ["春播一粟秋萬斛", "倉廩豐實軍馬壯"],
    subtitle: "良田農政 · 軍糧根本",
    chop: "農",
    pillPrefix: "糧草根本",
    storageTitle: "糧倉儲量監察",
    roleLabel: "供軍徵兵儲備",
    roleValue: "穩定增長",
    brushNote: "共階產速曲線 · 升官府擴倉、升農田提速",
  },
  forest: {
    seal: ["墨", "林"],
    poem: ["深林採木築高壘", "棟樑千尋營百工"],
    subtitle: "山林伐採 · 營造棟樑",
    chop: "林",
    pillPrefix: "土木之源",
    storageTitle: "木倉儲量監察",
    roleLabel: "城內基礎棟樑",
    roleValue: "全建築需求",
    brushNote: "共階產速曲線 · 木材用於絕大部分營造",
  },
  mine: {
    seal: ["墨", "礦"],
    poem: ["爐火千錘鑄利刃", "精鐵百鍊成堅甲"],
    subtitle: "冶煉礦務 · 兵甲精鐵",
    chop: "礦",
    pillPrefix: "鑄兵冶礦",
    storageTitle: "鐵倉儲量監察",
    roleLabel: "鍛造與高階築材",
    roleValue: "必備礦料",
    brushNote: "官府 Lv.2 開放 · 冶煉兵器與工坊鍛造關鍵",
  },
  quarry: {
    seal: ["墨", "石"],
    poem: ["鑿山採石固金湯", "磐石巍峨鎮四方"],
    subtitle: "採石匠作 · 城防磐石",
    chop: "石",
    pillPrefix: "城郭築石",
    storageTitle: "石倉儲量監察",
    roleLabel: "官府與北門築牆",
    roleValue: "核心石材",
    brushNote: "官府 Lv.2 開放 · 高階官府／北門城牆必備",
  },
}

interface GrowthNode {
  key: string
  lvText: string
  valText: string
  state: "" | "is-done" | "is-active" | "is-next"
}

function buildGrowthNodes(
  kind: SanguoFacilityKind,
  level: number,
  cap: number,
  maxLevel: number,
  season: Season | null | undefined,
  eventCoinTaxMult: number,
): GrowthNode[] {
  const valueOf = (lv: number) =>
    kind === "house"
      ? `${taxPerBatch(lv, season, eventCoinTaxMult).toLocaleString()} 稅`
      : `${productionPerHour(kind, lv).toLocaleString()}/時`

  const rawWindow: number[] =
    level <= 1
      ? [1, 2, 3]
      : level >= cap
        ? [Math.max(1, cap - 2), Math.max(1, cap - 1), cap]
        : [level - 1, level, Math.min(level + 1, cap)]

  const uniqueLevels = Array.from(new Set(rawWindow.map((lv) => Math.max(1, Math.min(maxLevel, lv)))))
  while (uniqueLevels.length < 3) {
    const nextCandidate = uniqueLevels[uniqueLevels.length - 1]! + 1
    if (nextCandidate <= maxLevel) uniqueLevels.push(nextCandidate)
    else break
  }

  const nodes: GrowthNode[] = uniqueLevels.slice(0, 3).map((lv) => ({
    key: `lv_${lv}`,
    lvText: `Lv.${lv}`,
    valText: valueOf(lv),
    state:
      lv === level
        ? "is-active"
        : lv === level + 1 && lv <= cap
          ? "is-next"
          : lv < level
            ? "is-done"
            : "",
  }))

  const lastWindowLv = uniqueLevels[uniqueLevels.length - 1] ?? level
  const milestoneLv = cap > lastWindowLv ? cap : Math.max(cap, Math.min(10, maxLevel))
  nodes.push({
    key: `cap_${milestoneLv}`,
    lvText: cap > lastWindowLv ? `上限 Lv.${cap}` : `滿階 Lv.${maxLevel}`,
    valText: cap > lastWindowLv ? valueOf(cap) : `上限 Lv.${cap}`,
    state: level >= cap && cap > lastWindowLv ? "is-active" : "",
  })

  return nodes
}

export interface SanguoFacilityUpgradePanelProps {
  building: BuildingDef
  internal: InternalState
  scale?: number
  progression?: ProgressionInput
  forceReason?: string | null
  onConfirm: () => void
  onCollectTax?: (origin?: HTMLElement | null) => void
  taxReady?: number
  tech?: { farm: number; forest: number; mine: number; tax: number; command: number }
  season?: Season | null
  eventCoinTaxMult?: number
  onClose?: () => void
}

/**
 * 第一批五棟基礎建築（民居／農田／森林／礦山／石窟）三國寫實水墨宣紙卷升級面板：
 * 直連遊戲真實產能、人口、城稅、倉容、科技、天時與主公減免公式，與原 UpgradeDialog 數值同源。
 */
export function SanguoFacilityUpgradePanel({
  building,
  internal,
  scale = 1,
  progression,
  forceReason = null,
  onConfirm,
  onCollectTax,
  taxReady = 0,
  tech,
  season,
  eventCoinTaxMult = 1,
  onClose,
}: SanguoFacilityUpgradePanelProps) {
  const s = Math.min(scale, 1)
  const kind: SanguoFacilityKind = isSanguoFacilityKind(building.kind) ? building.kind : "house"
  const meta = FACILITY_EDITORIAL[kind]
  const facility = FACILITIES.find((item) => item.id === kind)

  const gov = facilityLevel(internal.levels, "gov")
  const level = facilityLevel(internal.levels, kind)
  const cap = facility ? capFor(facility.id, gov) : 10
  const maxLevel = facility?.maxLevel ?? 30
  const next = level + 1
  const nextCapped = Math.min(next, cap)
  const founding = level <= 0
  const atCap = level >= cap

  const capped = facility ? upgradeBlock(facility.id, internal.levels, progression) : ""
  const lockInfo = facility && progression ? facilityUnlockInfo(facility.id, progression) : null
  const locked = lockInfo !== null && !lockInfo.unlocked

  const tutorialSpec = progression
    ? tutorialBuildSpec(facility?.id ?? building.kind, next, {
        step: progression.tutorialStep,
        completed: progression.tutorialCompleted,
      })
    : null
  const rawSeconds = tutorialSpec?.seconds ?? duration(building, next)
  const monarch = loadMonarch()
  const monarchName = monarch?.name ?? ""
  const monarchBonus = monarchBonusFor(monarch?.avatarId, gov)
  const seconds = applyBuildSeconds(rawSeconds, monarchBonus)

  const rawCost = (tutorialSpec?.cost ??
    buildCostForLevel(building.cost as Record<string, number>, next, building.kind, gov)) as Partial<
    Record<ResourceKey, number>
  >
  const cost: Partial<Record<ResourceKey, number>> = { ...rawCost }
  if (cost.wood) cost.wood = applyWoodCost(cost.wood, monarchBonus)

  const affordable = canPay(internal, cost)
  const isBuilding = internal.slots.some((slot) => slot.kind === building.kind && slot.status !== "queued")
  const queueFull = !internal.slots.some((slot) => slot.kind === "" || slot.status === "queued")
  const computed = isBuilding ? "同一建築已在施工" : queueFull ? "營造隊列已滿" : affordable ? "" : "資源不足"
  const reason = forceReason ? forceReason : capped || computed

  const blockReason = locked
    ? `🔒 ${facility?.label ?? building.label}未解鎖：${lockInfo?.reason ?? ""}`
    : forceReason || capped || (isBuilding ? "同一建築已在施工" : queueFull ? "營造隊列已滿" : "")
  const blockSubtext = locked
    ? "條件達成後方可興建與升級；未解鎖前不開放介面操作。"
    : isBuilding
      ? "該建築正在營造隊列中，待工程竣工後方可續升。"
      : queueFull
        ? "營造隊列已滿，請待現有工程完工或加速後再試。"
        : atCap
          ? cap >= maxLevel
            ? `已達該建築最高等級 Lv.${maxLevel}。`
            : `受官府 Lv.${gov} 等級約束，請先提升官府以解鎖更高上限。`
          : "當前暫不開放升級，請先滿足前置條件。"

  const art = buildingArt(building.kind)
  const isHouse = kind === "house"
  const productKey = facility?.product?.key

  // 人口與城稅（民居專用）
  const popPerLevel = facility?.popPerLevel ?? 80
  const popNow = popCapacity(gov, level, monarchBonus)
  const popNext = popCapacity(gov, nextCapped, monarchBonus)
  const batchTaxNow = taxPerBatch(level, season, eventCoinTaxMult)
  const batchTaxNext = taxPerBatch(nextCapped, season, eventCoinTaxMult)
  const claimableCoin = taxReady * batchTaxNow
  const coinCap = coinCapFor(gov)

  // 四資源產出與倉容監察
  const prodNow = productKey ? productionPerHour(kind, level) : 0
  const prodNext = productKey ? productionPerHour(kind, nextCapped) : 0
  const prodDelta = productKey && !atCap ? productionDelta(kind, nextCapped) : 0
  const techMul = !tech
    ? 1
    : kind === "farm"
      ? tech.farm
      : kind === "forest"
        ? tech.forest
        : kind === "mine" || kind === "quarry"
          ? tech.mine
          : kind === "house"
            ? tech.tax
            : 1
  const seasonProdMul = kind === "farm" && season ? getSeasonModifiers(season).foodProdMult : 1
  const effectiveProdNow = productKey ? Math.round(prodNow * techMul * seasonProdMul) : 0
  const effectiveProdNext = productKey ? Math.round(prodNext * techMul * seasonProdMul) : 0
  const storageCap = resourceCapAt(gov)
  const stockNow = productKey ? Math.floor(internal.resources[productKey] ?? 0) : 0
  const storagePct = storageCap > 0 ? Math.min(100, Math.max(0, Math.round((stockNow / storageCap) * 100))) : 0
  const fillHrs = productKey ? fullHours(storageCap, effectiveProdNow || prodNow) : 0

  const prestigeGain = atCap ? 0 : upgradePrestige(nextCapped)

  // WP-62C：四田升級完工即時收成預覽（新等級 15 分鐘產量；首次營建 Lv.0→1 不派）。
  const harvestGain = !isHouse && productKey && !atCap && !founding ? instantHarvestFor(kind, nextCapped) : 0

  // 科技與天時文案（與 UpgradeDialog 1:1 對齊）
  const techText = !tech
    ? null
    : kind === "farm"
      ? `水利屯田 產量 +${Math.round((tech.farm - 1) * 100)}%`
      : kind === "forest"
        ? `伐木巧械 產量 +${Math.round((tech.forest - 1) * 100)}%`
        : kind === "mine" || kind === "quarry"
          ? `鼓風冶礦 產量 +${Math.round((tech.mine - 1) * 100)}%`
          : `均輸稅法 稅收 +${Math.round((tech.tax - 1) * 100)}%`

  const seasonEffectText =
    season && kind === "farm" && season === "spring"
      ? "糧食產出 +30%"
      : season && kind === "house" && season === "spring"
        ? "人口增速 +20%"
        : season && kind === "house" && season === "autumn"
          ? "收稅刀幣 +15%"
          : null

  // 動態遍歷全部非零成本鍵（絕不寫死僅 2 或 3 項）
  const orderedKeys = COST_ORDER.filter((key) => {
    const amount = cost[key]
    return typeof amount === "number" && amount > 0
  })
  for (const key of Object.keys(cost) as ResourceKey[]) {
    if (!orderedKeys.includes(key) && (cost[key] ?? 0) > 0) orderedKeys.push(key)
  }
  const costEntries = orderedKeys.map((key) => {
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
  const costSummaryTokens = costEntries.map((entry) => `${entry.label} ${entry.need.toLocaleString()}`).join(" · ")
  const matGridClass =
    costEntries.length <= 2
      ? "sgf-mat-grid sgf-mat-grid-2"
      : costEntries.length === 3
        ? "sgf-mat-grid sgf-mat-grid-3"
        : "sgf-mat-grid sgf-mat-grid-4"

  const growthNodes = buildGrowthNodes(kind, level, cap, maxLevel, season, eventCoinTaxMult)
  const mainIcon = productKey ? RES_ICON[productKey] : HUD.res.res_pop

  return (
    <section
      data-ui-id="upgrade_dialog"
      data-skin="sanguo-ink"
      className="sgf-dialog"
      style={{
        width: scale >= 1 ? "min(1160px, 94vw)" : Math.round(940 * s),
        maxWidth: "100%",
        boxSizing: "border-box",
      }}
    >
      {/* 頂部：三國銅龍古戰場長卷橫額（卡內右上內建「關閉」專鈕） */}
      <header className="sgf-dragon-banner">
        <div
          className="sgf-banner-center-bg"
          style={HUD.stageBanner ? { backgroundImage: `url(${HUD.stageBanner})` } : undefined}
          aria-hidden="true"
        />
        <div
          className="sgf-banner-cap-left"
          style={HUD.stageBanner ? { backgroundImage: `url(${HUD.stageBanner})` } : undefined}
          aria-hidden="true"
        />
        <div
          className="sgf-banner-cap-right"
          style={HUD.stageBanner ? { backgroundImage: `url(${HUD.stageBanner})` } : undefined}
          aria-hidden="true"
        />
        <div className="sgf-banner-content">
          <div className="sgf-banner-title-wrap">
            <div className="sgf-banner-seal" aria-hidden="true">
              <span>{meta.seal[0]}</span>
              <span>{meta.seal[1]}</span>
            </div>
            <h3 className="sgf-banner-h1">{founding ? `營建${building.label}` : `${building.label}升級`}</h3>
          </div>
          <div className="sgf-banner-meta">
            <span className="sgf-banner-level-pill">
              <strong>{atCap ? `Lv.${level} 滿限` : founding ? `未建 ➔ Lv.${nextCapped}` : `Lv.${level} ➔ Lv.${nextCapped}`}</strong>
              {atCap ? ` · 上限 Lv.${cap}` : ` · 建造工時 ${fmt(seconds)}`}
            </span>
            {onClose ? (
              <button
                type="button"
                data-ui-id="upgrade_modal_close"
                aria-label={`關閉${building.label}升級`}
                className="sgf-banner-close-btn"
                onClick={onClose}
              >
                關閉
              </button>
            ) : null}
          </div>
        </div>
      </header>

      {/* 水墨宣紙雙欄長卷主體 */}
      <div className="sgf-scroll-body" style={{ backgroundImage: `url(${scrollLightUrl})` }}>
        {/* 左欄：水墨築庭＋飛白成長軌＋收稅／儲量畫軸 */}
        <aside className="sgf-ink-left">
          <div className="sgf-vertical-poem" aria-hidden="true">
            <div className="sgf-poem-cols">
              <span className="sgf-poem-text">{meta.poem[0]}</span>
              <span className="sgf-poem-text">{meta.poem[1]}</span>
            </div>
            <span className="sgf-poem-chop">{meta.chop}</span>
          </div>

          <div className="sgf-left-top-pills">
            <span className="sgf-stage-seal-pill">
              {meta.pillPrefix} · 上限 Lv.{cap}
            </span>
          </div>

          <div className="sgf-bldg-stage">
            {art ? <img data-ui-id="upgrade_art" className="sgf-bldg-hero-img" src={art} alt={building.label} /> : null}
          </div>

          <div className="sgf-brush-stage-wrap">
            <img className="sgf-brush-track-img" src={brushStrokeUrl} alt="" aria-hidden="true" />
            <div className="sgf-brush-nodes">
              {growthNodes.map((node) => (
                <div key={node.key} className={`sgf-brush-node ${node.state}`}>
                  <span className="sgf-seal-dot" />
                  <span className="sgf-brush-lbl">
                    <span>{node.lvText}</span>
                    <small>{node.valText}</small>
                  </span>
                </div>
              ))}
            </div>
            <div className="sgf-brush-req">{meta.brushNote}</div>
          </div>

          {isHouse ? (
            <div
              data-ui-id="upgrade_house_tax"
              className="sgf-scroll-bottom-box"
              style={HUD.modalHeader ? { backgroundImage: `url(${HUD.modalHeader})` } : undefined}
            >
              <div className="sgf-sb-left">
                <div className="sgf-sb-title">
                  城稅徵收 · Lv.{level}（每 4 時{season === "autumn" ? " · 秋收" : ""}）
                </div>
                <div className="sgf-sb-sub">
                  {HUD.res.res_coin ? <img src={HUD.res.res_coin} alt="刀幣" /> : null}
                  <span>
                    {taxReady > 0
                      ? `可收 ${claimableCoin.toLocaleString()} · 倉容 ${coinCap.toLocaleString()}`
                      : `每筆 ${batchTaxNow.toLocaleString()} · 倉容 ${coinCap.toLocaleString()}`}
                  </span>
                </div>
              </div>
              <button
                type="button"
                data-ui-id="house_collect_tax"
                className={taxReady > 0 ? "sgf-mini-dragon-btn is-ready" : "sgf-mini-dragon-btn is-disabled"}
                style={
                  taxReady > 0
                    ? (HUD.btnPrimary ? ({ "--sgf-btn-bg": `url(${HUD.btnPrimary})` } as CSSProperties) : undefined)
                    : (HUD.btnDisabled ? ({ "--sgf-btn-bg": `url(${HUD.btnDisabled})` } as CSSProperties) : undefined)
                }
                disabled={taxReady <= 0}
                onClick={taxReady > 0 ? (event) => onCollectTax?.(event.currentTarget) : undefined}
              >
                {taxReady > 0 ? "立即收稅" : "城稅累積中"}
              </button>
            </div>
          ) : (
            <div
              className="sgf-scroll-bottom-box"
              style={HUD.modalHeader ? { backgroundImage: `url(${HUD.modalHeader})` } : undefined}
            >
              <div className="sgf-sb-left">
                <div className="sgf-sb-title">
                  {meta.storageTitle} · 官府 Lv.{gov}
                </div>
                <div className="sgf-sb-sub">
                  {mainIcon ? <img src={mainIcon} alt={productKey ? LABEL[productKey] : building.label} /> : null}
                  <span>
                    {stockNow.toLocaleString()} / {storageCap.toLocaleString()}
                  </span>
                </div>
                <div className="sgf-cap-bar" aria-hidden="true">
                  <span className="sgf-cap-fill" style={{ width: `${storagePct}%` }} />
                </div>
              </div>
              <span className="sgf-sb-cap-tag">
                {Number.isFinite(fillHrs) ? `~${fillHrs.toFixed(1)} 時滿倉` : "—"}
              </span>
            </div>
          )}
        </aside>

        {/* 右欄：營造核算卷宗＋收益＋加成＋資材＋雕紋按鈕 */}
        <div className="sgf-ink-right">
          <div className="sgf-ledger-kicker">
            <span>營造核算卷宗</span>
            <small>{meta.subtitle}</small>
          </div>

          {blockReason ? (
            <div data-ui-id="upgrade_lock_bar" className="sgf-lock-bar" title={blockReason}>
              {isBuilding ? (
                <span style={{ display: "inline-flex", width: 30, height: 30, flex: "0 0 30px" }}>
                  <BronzeHammerIcon className="mg-hammer-svg" />
                </span>
              ) : HUD.status.lock ? (
                <img src={HUD.status.lock} alt="受限" width={24} height={24} />
              ) : null}
              <div>
                <strong>{blockReason}</strong>
                <span>{blockSubtext}</span>
              </div>
            </div>
          ) : null}

          <div data-ui-id="upgrade_product" className="sgf-gain-ledger">
            <div className="sgf-gain-main-col">
              <div className="sgf-gain-label">
                {mainIcon ? <img src={mainIcon} alt={isHouse ? "人口" : building.label} /> : null}
                <span>
                  {isHouse ? "城池人口上限" : `${building.label}${productKey ? LABEL[productKey] : ""}產出`}
                </span>
              </div>
              {isHouse ? (
                <>
                  <div className="sgf-gain-figure">
                    +{popPerLevel}
                    <small>／級</small>
                  </div>
                  <div className="sgf-gain-sub">
                    現 {popNow.toLocaleString()} ➔ {popNext.toLocaleString()}
                  </div>
                </>
              ) : (
                <>
                  <div className="sgf-gain-figure">
                    {atCap ? "已封頂" : `+${prodDelta.toLocaleString()}`}
                    {atCap ? null : <small>／時</small>}
                  </div>
                  <div className="sgf-gain-sub">
                    現 {prodNow.toLocaleString()} ➔ {prodNext.toLocaleString()}／時
                  </div>
                  {effectiveProdNow > prodNow ? (
                    <div className="sgf-gain-boost">
                      含加成 {effectiveProdNow.toLocaleString()} ➔ {effectiveProdNext.toLocaleString()}／時
                    </div>
                  ) : null}
                </>
              )}
            </div>

            <div className="sgf-perks-col">
              {isHouse ? (
                <div className="sgf-perk-line">
                  <span>城稅基數（4 時）</span>
                  <strong>
                    {batchTaxNow.toLocaleString()} ➔ {batchTaxNext.toLocaleString()}
                  </strong>
                </div>
              ) : (
                <div className="sgf-perk-line">
                  <span>官府 Lv.{gov} 上限</span>
                  <strong>升至 Lv.{cap}</strong>
                </div>
              )}
              <div className="sgf-perk-line">
                <span>{meta.roleLabel}</span>
                <strong>{meta.roleValue}</strong>
              </div>
              <div className="sgf-perk-line">
                <span>升階聲望獎勵</span>
                <strong>{prestigeGain > 0 ? `+${prestigeGain} 聲望` : "已滿級"}</strong>
              </div>
            </div>
          </div>

          {/* 上限與聲望雙印條 */}
          <div data-ui-id="upgrade_cap" className="sgf-cap-strip">
            <span className="sgf-cap-pill">
              上限 Lv.{cap}（受官府 Lv.{gov} 約束）
            </span>
            <span className="sgf-prestige-pill">
              {prestigeGain > 0 ? `+${prestigeGain} 聲望` : `滿限 Lv.${cap}`}
            </span>
          </div>

          {/* WP-62C：四田完工即時收成預覽 */}
          {harvestGain > 0 && productKey ? (
            <div data-ui-id="upgrade_instant_harvest" className="sgf-harvest-note">
              <span className="sgf-harvest-tag">即時收成</span>
              <span>
                完工即得：+{harvestGain.toLocaleString()} {LABEL[productKey]}（新等級 15 分鐘產量）
              </span>
            </div>
          ) : null}

          {/* 科技、天時與主公加持列 */}
          {techText || seasonEffectText || monarchBonus.text || tutorialSpec ? (
            <div className="sgf-buff-row">
              {techText ? (
                <span data-ui-id="upgrade_tech" className="sgf-buff-chip">
                  <span className="sgf-buff-tag">科技</span>
                  <span>{techText}</span>
                </span>
              ) : null}
              {season && seasonEffectText ? (
                <span data-ui-id="upgrade_season" className="sgf-buff-chip is-season">
                  <span className="sgf-buff-tag">{SEASON_META[season].shortName}</span>
                  <span>
                    天時（{SEASON_META[season].title}）：{seasonEffectText}
                  </span>
                </span>
              ) : null}
              {monarchBonus.buildSpeedMul > 1 && seconds < rawSeconds ? (
                <span className="sgf-buff-chip">
                  <span className="sgf-buff-tag">主公</span>
                  <span>
                    {monarchName} 建造 {fmt(rawSeconds)} ➔ {fmt(seconds)}
                  </span>
                </span>
              ) : monarchBonus.text ? (
                <span className="sgf-buff-chip">
                  <span className="sgf-buff-tag">主公</span>
                  <span>
                    {monarchName}：{monarchBonus.text}
                  </span>
                </span>
              ) : null}
              {tutorialSpec ? (
                <span className="sgf-buff-chip is-season">
                  <span className="sgf-buff-tag">引導</span>
                  <span>新手營造特惠：建造工時 {fmt(seconds)}</span>
                </span>
              ) : null}
            </div>
          ) : null}

          {/* 營造資材核算 */}
          <div className="sgf-sec-row">
            <span className="sgf-sec-title">營造資材核算</span>
            <span className="sgf-sec-note">
              建造工時 {fmt(seconds)} · 需量／庫存
            </span>
          </div>
          <div className={matGridClass}>
            {costEntries.map((entry) => {
              const icon = RES_ICON[entry.key]
              return (
                <div
                  key={entry.key}
                  data-ui-id={`facility_cost_${entry.key}`}
                  className={entry.short ? "sgf-mat-cell is-short" : "sgf-mat-cell"}
                >
                  <div className="sgf-mat-head">
                    <span className="sgf-mat-name">
                      {icon ? <img src={icon} alt={entry.label} /> : null}
                      <span>{entry.label}</span>
                    </span>
                    <span className="sgf-mat-stamp">{entry.short ? "不足" : "足"}</span>
                  </div>
                  <div className="sgf-mat-need">需 {entry.need.toLocaleString()}</div>
                  <div className="sgf-mat-have">庫 {entry.have.toLocaleString()}</div>
                </div>
              )
            })}
          </div>

          {/* 底部雕紋確認按鈕列 */}
          <footer className="sgf-bottom-action">
            <div className={reason ? "sgf-action-hint" : "sgf-action-hint is-ready"}>
              {reason ? (
                <>
                  <strong>{shortSummary && !blockReason ? `尚缺${shortSummary}` : reason}</strong>
                  {coinShort && !blockReason ? " · 可收城稅或於市集調配" : null}
                </>
              ) : (
                <>
                  <strong>資材齊備</strong> · 確認後扣資入營造隊列
                </>
              )}
              {costSummaryTokens ? (
                <span className="sgf-confirm-sum">
                  {reason ? "需" : "扣"} {costSummaryTokens}
                </span>
              ) : null}
            </div>

            <button
              type="button"
              data-ui-id="upgrade_confirm"
              className={reason ? "sgf-btn-sculpt is-disabled" : "sgf-btn-sculpt is-ready"}
              style={
                reason
                  ? (HUD.btnDisabled ? { backgroundImage: `url(${HUD.btnDisabled})` } : undefined)
                  : (HUD.btnPrimary ? { backgroundImage: `url(${HUD.btnPrimary})` } : undefined)
              }
              disabled={Boolean(reason)}
              onClick={reason ? undefined : onConfirm}
            >
              {reason || (atCap ? `已滿級（Lv.${cap}）` : founding ? `確認營造 · Lv.${nextCapped}` : `確認升級 · Lv.${nextCapped}`)}
            </button>
          </footer>
        </div>
      </div>
    </section>
  )
}
