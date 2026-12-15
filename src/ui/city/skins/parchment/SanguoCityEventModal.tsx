import type { CSSProperties } from "react"
import {
  CATEGORY_LABELS,
  buildingDisplayLabel,
  canAffordCityEventChoice,
  type CityEventBuffKey,
  type CityEventCategory,
  type CityEventChoice,
  type CityEventDef,
  type CityEventTroopId,
  type CityEventVfxCue,
} from "../../../../config/cityEvents20.ts"
import { facilityLevel } from "../../../../config/facilities.ts"
import { consumableOf } from "../../../../config/itemsConsumable.ts"
import { SEASON_META, type Season } from "../../../../config/seasons.ts"
import type { RosterState } from "../../../../general/types.ts"
import type { InternalState, ResourceKey } from "../../../../internal/types.ts"
import { HUD } from "../../hudAssets.ts"
import bronzeCornerBlUrl from "./assets/bronze-corner-bl-v2.webp"
import bronzeCornerBrUrl from "./assets/bronze-corner-br-v2.webp"
import bronzeCornerTlUrl from "./assets/bronze-corner-tl-v2.webp"
import bronzeCornerTrUrl from "./assets/bronze-corner-tr-v2.webp"
import brushStrokeUrl from "./assets/sanguo-brush-stroke.webp"
import eventLivelihoodUrl from "./assets/sanguo-event-livelihood.webp"
import eventMerchantUrl from "./assets/sanguo-event-merchant.webp"
import eventMohistUrl from "./assets/sanguo-event-mohist.webp"
import eventRaidUrl from "./assets/sanguo-event-raid.webp"
import scrollLightUrl from "./assets/sanguo-ink-scroll-light.webp"

const VUE_CUE_LABELS: Readonly<Record<CityEventVfxCue, string>> = {
  siege_beacon: "烽火告警",
  merchant_gold: "商旅獻寶",
  weather_snow: "瑞雪寒潮",
  weather_drought: "天時旱情",
  mohist_beam: "墨門機緣",
}

export const EVENT_CATEGORY_BANNER: Readonly<Record<CityEventCategory, string>> = {
  raid: eventRaidUrl,
  merchant: eventMerchantUrl,
  livelihood: eventLivelihoodUrl,
  mohist: eventMohistUrl,
}

const CATEGORY_SEAL_CHARS: Readonly<Record<CityEventCategory, readonly [string, string]>> = {
  raid: ["突", "襲"],
  merchant: ["商", "賈"],
  livelihood: ["民", "生"],
  mohist: ["墨", "緣"],
}

const CATEGORY_VERTICAL_LABEL: Readonly<Record<CityEventCategory, string>> = {
  raid: "急報傳烽",
  merchant: "胡商入市",
  livelihood: "民生奏報",
  mohist: "墨門傳書",
}

const RESOURCE_LABELS: Readonly<Record<ResourceKey, string>> = {
  pop: "人口",
  jade: "玉石",
  coin: "刀幣",
  food: "糧食",
  wood: "木材",
  iron: "生鐵",
  stone: "石頭",
}

const RESOURCE_ICONS: Readonly<Record<ResourceKey, string>> = {
  pop: HUD.res.res_pop,
  jade: HUD.res.res_jade,
  coin: HUD.res.res_coin,
  food: HUD.res.res_food,
  wood: HUD.res.res_wood,
  iron: HUD.res.res_iron,
  stone: HUD.res.res_stone,
}

const TROOP_LABELS: Readonly<Record<CityEventTroopId, string>> = {
  blade: "刀兵",
  halberd: "戟兵",
  bow: "弓兵",
  shield: "盾兵",
  cavalry: "騎兵",
  scholar: "學者",
  beast: "神獸",
}

const BUFF_EFFECT_LABELS: Readonly<Record<CityEventBuffKey, string>> = {
  foodProdMult: "糧產",
  woodProdMult: "木產",
  ironStoneProdMult: "鐵石產量",
  coinTaxMult: "稅收",
  popGrowthMult: "人口增速",
  recruitSpeedMult: "徵兵加速",
  marketRateMult: "市集匯率",
  siegeDefenseBonus: "守城防禦",
}

interface IoToken {
  key: string
  icon?: string
  text: string
}

function asPositiveInt(raw: number | undefined): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return 0
  return Math.max(0, Math.floor(raw))
}

function buildCostTokens(choice: CityEventChoice): IoToken[] {
  const tokens: IoToken[] = []
  for (const [key, raw] of Object.entries(choice.cost.resources ?? {})) {
    const amt = asPositiveInt(raw)
    if (amt <= 0) continue
    const resKey = key as ResourceKey
    tokens.push({
      key: `cost_res_${resKey}`,
      icon: RESOURCE_ICONS[resKey],
      text: `${RESOURCE_LABELS[resKey] ?? key} ${amt}`,
    })
  }
  for (const [unit, raw] of Object.entries(choice.cost.troops ?? {})) {
    const amt = asPositiveInt(raw)
    if (amt <= 0) continue
    const troopKey = unit as CityEventTroopId
    tokens.push({
      key: `cost_troop_${troopKey}`,
      icon: HUD.unit[troopKey],
      text: `${TROOP_LABELS[troopKey] ?? unit} ${amt}`,
    })
  }
  for (const [itemId, raw] of Object.entries(choice.cost.items ?? {})) {
    const amt = asPositiveInt(raw)
    if (amt <= 0) continue
    tokens.push({
      key: `cost_item_${itemId}`,
      text: `${consumableOf(itemId)?.name ?? itemId} ×${amt}`,
    })
  }
  if (tokens.length === 0) {
    tokens.push({ key: "cost_none", text: "無額外消耗" })
  }
  return tokens
}

function formatBuffDetail(buff: NonNullable<CityEventChoice["reward"]["buff"]>): string {
  const details: string[] = []
  for (const [key, raw] of Object.entries(buff.effect)) {
    if (typeof raw !== "number" || !Number.isFinite(raw) || raw === 0) continue
    const pct = Math.round(raw * 100)
    const label = BUFF_EFFECT_LABELS[key as CityEventBuffKey] ?? key
    details.push(`${label} ${pct > 0 ? `+${pct}` : pct}%`)
  }
  const suffix = details.length > 0 ? `（${details.join("、")}）` : ""
  return `【${buff.label}】${buff.durationMinutes}分${suffix}`
}

function buildRewardTokens(choice: CityEventChoice): IoToken[] {
  const tokens: IoToken[] = []
  for (const [key, raw] of Object.entries(choice.reward.resources ?? {})) {
    const amt = asPositiveInt(raw)
    if (amt <= 0) continue
    const resKey = key as ResourceKey
    tokens.push({
      key: `rew_res_${resKey}`,
      icon: RESOURCE_ICONS[resKey],
      text: `${RESOURCE_LABELS[resKey] ?? key} +${amt}`,
    })
  }
  for (const [unit, raw] of Object.entries(choice.reward.troops ?? {})) {
    const amt = asPositiveInt(raw)
    if (amt <= 0) continue
    const troopKey = unit as CityEventTroopId
    tokens.push({
      key: `rew_troop_${troopKey}`,
      icon: HUD.unit[troopKey],
      text: `${TROOP_LABELS[troopKey] ?? unit} +${amt}`,
    })
  }
  for (const [itemId, raw] of Object.entries(choice.reward.items ?? {})) {
    const amt = asPositiveInt(raw)
    if (amt <= 0) continue
    tokens.push({
      key: `rew_item_${itemId}`,
      text: `${consumableOf(itemId)?.name ?? itemId} ×${amt}`,
    })
  }
  if (choice.reward.morale && choice.reward.morale > 0) {
    tokens.push({ key: "rew_morale", text: `民心 +${choice.reward.morale}` })
  }
  if (choice.reward.prestige && choice.reward.prestige > 0) {
    tokens.push({ key: "rew_prestige", text: `聲望 +${choice.reward.prestige}` })
  }
  if (choice.reward.buff) {
    tokens.push({ key: "rew_buff", text: formatBuffDetail(choice.reward.buff) })
  }
  return tokens
}

function renderTokenList(tokens: readonly IoToken[]) {
  return tokens.map((token, idx) => (
    <span key={token.key} className="sge-io-item">
      {idx > 0 ? <span className="sge-io-dot" aria-hidden="true">·</span> : null}
      {token.icon ? <img className="sge-ico" src={token.icon} alt="" aria-hidden="true" /> : null}
      <span>{token.text}</span>
    </span>
  ))
}

/**
 * 三國水墨頂部急報橫幅（對應原版 CityEventBanner）：
 * 保留 `city_event_banner` / `city_event_banner_open` 與原有點擊開卷邏輯。
 */
export function SanguoCityEventBanner({
  event,
  season,
  scale,
  onSkipWait,
}: {
  event: CityEventDef
  season: Season
  scale: number
  onSkipWait: () => void
}) {
  const seasonMeta = SEASON_META[season]
  const buildingText = event.reqBuilding ? buildingDisplayLabel(event.reqBuilding.zoneId) : "主城全域"
  const bannerStyle = {
    top: Math.round(52 * scale),
    "--sge-banner-bg": HUD.stageBanner ? `url(${HUD.stageBanner})` : "none",
  } as CSSProperties

  return (
    <div
      data-ui-id="city_event_banner"
      data-skin="sanguo-ink"
      data-category={event.category}
      className="sge-alert-banner"
      style={bannerStyle}
    >
      <span className={`sge-banner-chop is-${event.category}`}>{CATEGORY_LABELS[event.category]}</span>
      <div className="sge-banner-meta-mid">
        <div className="sge-banner-title">城中異聞 · {event.title}</div>
        <div className="sge-banner-sub">
          {seasonMeta.shortName} · {buildingText} · {VUE_CUE_LABELS[event.vfxCue]}
        </div>
      </div>
      <button
        type="button"
        data-ui-id="city_event_banner_open"
        className="sge-btn-dragon-sm is-banner"
        style={HUD.btnPrimary ? ({ "--sge-btn-bg": `url(${HUD.btnPrimary})` } as CSSProperties) : undefined}
        onClick={onSkipWait}
      >
        展開卷軸
      </button>
    </div>
  )
}

/**
 * 主城 20 奇遇彈窗「三國寫實水墨宣紙長卷」（桌面 880px 級距，配合 CityModal hideModalClose）：
 * 保留全部既有 data-ui-id、條件計算與結算回呼；關閉 uiSkin.parchmentUpgradeUi 時自動回退原版 CityEventModal。
 */
export function SanguoCityEventModal({
  event,
  season,
  internal,
  roster,
  scale,
  onChoose,
  onClose,
}: {
  event: CityEventDef
  season: Season
  internal: InternalState
  roster: RosterState
  scale: number
  onChoose: (choiceIndex: 0 | 1, origin?: HTMLElement | null) => void
  onClose: () => void
}) {
  const s = Math.min(scale, 1)
  const seasonMeta = SEASON_META[season]
  const buildingTag = event.reqBuilding
    ? `${buildingDisplayLabel(event.reqBuilding.zoneId)} Lv.${facilityLevel(internal.levels, event.reqBuilding.zoneId)}`
    : "墨城全域"
  const [sealTop, sealBottom] = CATEGORY_SEAL_CHARS[event.category]
  const heroBannerUrl = EVENT_CATEGORY_BANNER[event.category]

  return (
    <section
      data-ui-id="city_event_modal"
      data-skin="sanguo-ink"
      data-category={event.category}
      className="sge-modal"
      style={{
        width: Math.round(880 * s),
        maxWidth: "100%",
        boxSizing: "border-box",
      }}
    >
      {/* 頂部 70px 龍紋標題列 ＋ 卡內右上「暫擱」鈕 */}
      <header className="sge-dragon-banner">
        <div
          className="sge-banner-center-bg"
          style={HUD.stageBanner ? { backgroundImage: `url(${HUD.stageBanner})` } : undefined}
          aria-hidden="true"
        />
        <div
          className="sge-banner-cap-left"
          style={HUD.stageBanner ? { backgroundImage: `url(${HUD.stageBanner})` } : undefined}
          aria-hidden="true"
        />
        <div
          className="sge-banner-cap-right"
          style={HUD.stageBanner ? { backgroundImage: `url(${HUD.stageBanner})` } : undefined}
          aria-hidden="true"
        />
        <div className="sge-banner-content">
          <div className="sge-banner-title-wrap">
            <div
              data-ui-id="city_event_category"
              title={CATEGORY_LABELS[event.category]}
              aria-label={CATEGORY_LABELS[event.category]}
              className={`sge-banner-seal is-${event.category}`}
            >
              <span>{sealTop}</span>
              <span>{sealBottom}</span>
            </div>
            <h3 data-ui-id="city_event_title" className="sge-ev-title">
              {event.title}
            </h3>
            <span className="sge-banner-sub-tag">墨城急報 · 卷宗 {event.id}</span>
          </div>
          <div className="sge-banner-right-tools">
            <button
              type="button"
              data-ui-id="city_event_close"
              aria-label="暫擱奇遇"
              className="sge-banner-close-btn"
              onClick={onClose}
            >
              暫擱
            </button>
          </div>
        </div>
      </header>

      {/* 宣紙卷軸正文區 ＋ 四角青銅紋 */}
      <div className="sge-scroll-body" style={{ backgroundImage: `url(${scrollLightUrl})` }}>
        <span className="sge-corner-orn is-tl" style={{ backgroundImage: `url(${bronzeCornerTlUrl})` }} aria-hidden="true" />
        <span className="sge-corner-orn is-tr" style={{ backgroundImage: `url(${bronzeCornerTrUrl})` }} aria-hidden="true" />
        <span className="sge-corner-orn is-bl" style={{ backgroundImage: `url(${bronzeCornerBlUrl})` }} aria-hidden="true" />
        <span className="sge-corner-orn is-br" style={{ backgroundImage: `url(${bronzeCornerBrUrl})` }} aria-hidden="true" />

        {/* 分類水墨情景橫幅（720×160 全景裁切） */}
        <div
          data-ui-id="city_event_hero"
          data-category={event.category}
          className="sge-hero-strip"
          style={{ backgroundImage: `url(${heroBannerUrl})` }}
        >
          <div data-ui-id="city_event_tags" className="sge-hero-tags">
            <span className="sge-meta-pill">
              <strong>天時</strong>：{seasonMeta.title}
            </span>
            <span className="sge-meta-pill">
              <strong>緣由</strong>：{buildingTag}
            </span>
            <span className="sge-meta-pill">
              <strong>異象</strong>：{VUE_CUE_LABELS[event.vfxCue]}
            </span>
          </div>
          <span className={`sge-hero-stamp is-${event.category}`}>主公親裁</span>
        </div>

        {/* 宣紙情境正文卷框 */}
        <div data-ui-id="city_event_scroll" className="sge-narrative-box">
          <div className="sge-vertical-label" aria-hidden="true">
            {CATEGORY_VERTICAL_LABEL[event.category]}
          </div>
          <div className="sge-narrative-content">
            <p data-ui-id="city_event_flavor" className="sge-flavor-text">
              {event.flavor}
            </p>
            <div className="sge-flavor-sub">
              請主公權衡庫府資財與軍情緩急，欽定應對之策（結算將即時寫入城政與戰報）。
            </div>
          </div>
        </div>

        <div className="sge-brush-divider" style={{ backgroundImage: `url(${brushStrokeUrl})` }} aria-hidden="true" />

        {/* 左右雙欄結構化甲策／乙策決策卡 */}
        <div className="sge-choices-grid">
          {event.choices.map((choice, rawIdx) => {
            const idx = rawIdx as 0 | 1
            const afford = canAffordCityEventChoice({ internal, roster }, choice)
            const disabled = !afford.ok
            const costTokens = buildCostTokens(choice)
            const rewardTokens = buildRewardTokens(choice)

            return (
              <article
                key={`${event.id}_choice_${idx}`}
                data-ui-id={`city_event_choice_card_${idx}`}
                className={disabled ? "sge-choice-card is-disabled" : "sge-choice-card"}
              >
                <div className="sge-choice-top">
                  <div className="sge-choice-card-head">
                    <span className="sge-choice-title">
                      <span className="sge-choice-badge">{idx === 0 ? "甲策" : "乙策"}</span>
                      <span>{choice.label}</span>
                    </span>
                  </div>
                  <p className="sge-choice-desc">{choice.desc}</p>
                </div>

                <div className="sge-io-rows">
                  <div className="sge-io-line">
                    <span className="sge-io-lbl is-cost">代價</span>
                    <span className="sge-io-val is-cost">{renderTokenList(costTokens)}</span>
                  </div>
                  <div className="sge-io-line">
                    <span className="sge-io-lbl is-gain">收益</span>
                    <span className="sge-io-val is-gain">{renderTokenList(rewardTokens)}</span>
                  </div>
                </div>

                {disabled ? (
                  <div data-ui-id={`city_event_missing_${idx}`} className="sge-missing-alert">
                    不可點選原因：{afford.missing.join("、")}
                  </div>
                ) : null}

                <div className="sge-choice-cta-row">
                  <button
                    type="button"
                    data-ui-id={`city_event_choice_${idx}`}
                    disabled={disabled}
                    onClick={disabled ? undefined : (clickEvent) => onChoose(idx, clickEvent.currentTarget)}
                    className={disabled ? "sge-btn-iron-sm" : "sge-btn-dragon-sm"}
                    style={
                      disabled
                        ? (HUD.btnDisabled ? ({ "--sge-btn-bg": `url(${HUD.btnDisabled})` } as CSSProperties) : undefined)
                        : (HUD.btnPrimary ? ({ "--sge-btn-bg": `url(${HUD.btnPrimary})` } as CSSProperties) : undefined)
                    }
                  >
                    {disabled ? "資財未足" : "擇此施行"}
                  </button>
                </div>
              </article>
            )
          })}
        </div>
      </div>
    </section>
  )
}
