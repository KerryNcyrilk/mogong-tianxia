import type { CSSProperties } from "react"
import { MOSHOU_FORGE_HINT } from "../../../../config/moshouForge.ts"
import {
  garrisonTroopsTotal,
  northGateDefenseOf,
  realtimeWallMaxHp,
} from "../../../../config/northGateDefense.ts"
import { SEASON_META } from "../../../../config/seasons.ts"
import { HUD } from "../../hudAssets.ts"
import type {
  NorthGateEmergencyModalProps,
  NorthGatePatrolModalProps,
} from "../../NorthGateAlertModal.tsx"
import bronzeCornerBlUrl from "./assets/bronze-corner-bl-v2.webp"
import bronzeCornerBrUrl from "./assets/bronze-corner-br-v2.webp"
import bronzeCornerTlUrl from "./assets/bronze-corner-tl-v2.webp"
import bronzeCornerTrUrl from "./assets/bronze-corner-tr-v2.webp"
import eventRaidUrl from "./assets/sanguo-event-raid.webp"
import scrollLightUrl from "./assets/sanguo-ink-scroll-light.webp"

function resourceDisplayLabel(key: string): string {
  if (key === "coin") return "刀幣"
  if (key === "food") return "糧草"
  if (key === "wood") return "木材"
  if (key === "iron") return "生鐵"
  return "石料"
}

/**
 * 北門巡城攔截「三國寫實水墨宣紙長卷」（對應原版 NorthGatePatrolModal）：
 * 配合 CityModal hideModalClose，完整保留既有 props、handlers 與所有 data-ui-id。
 */
export function SanguoNorthGatePatrolModal({
  event,
  garrisonPower,
  resolution,
  onEngage,
  onGoMoshouForge,
  onClose,
  scale = 1,
}: NorthGatePatrolModalProps & { scale?: number }) {
  const s = Math.min(scale, 1)

  return (
    <section
      data-ui-id="northgate_patrol_modal"
      data-skin="sanguo-ink"
      className="sge-ng-modal"
      style={{
        width: Math.round(680 * s),
        maxWidth: "100%",
        boxSizing: "border-box",
      }}
    >
      <header data-ui-id="patrol_header" className="sge-dragon-banner">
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
            <div className="sge-banner-seal is-livelihood" aria-hidden="true">
              <span>巡</span>
              <span>城</span>
            </div>
            <h3 className="sge-ng-title">北門巡城 · {event.title}</h3>
            <span className="sge-banner-sub-tag">{event.category}</span>
          </div>
          <div className="sge-banner-right-tools">
            <button
              type="button"
              data-ui-id="patrol_close_head"
              aria-label="關閉北門巡城"
              className="sge-banner-close-btn"
              onClick={onClose}
            >
              關閉
            </button>
          </div>
        </div>
      </header>

      <div className="sge-scroll-body sge-ng-body" style={{ backgroundImage: `url(${scrollLightUrl})` }}>
        <span className="sge-corner-orn is-tl" style={{ backgroundImage: `url(${bronzeCornerTlUrl})` }} aria-hidden="true" />
        <span className="sge-corner-orn is-tr" style={{ backgroundImage: `url(${bronzeCornerTrUrl})` }} aria-hidden="true" />
        <span className="sge-corner-orn is-bl" style={{ backgroundImage: `url(${bronzeCornerBlUrl})` }} aria-hidden="true" />
        <span className="sge-corner-orn is-br" style={{ backgroundImage: `url(${bronzeCornerBrUrl})` }} aria-hidden="true" />

        <div className="sge-ng-info-card">
          <p className="sge-ng-flavor">{event.flavor}</p>
          <div className="sge-ng-stats-row">
            <span className="sge-ng-stat-pill">
              我方駐防戰力：<strong>{garrisonPower}</strong> · 推薦戰力：<strong>{event.recommendPower}</strong>
            </span>
            <span className="sge-ng-stat-pill is-gold">
              預計軍功：墨守勳章 +{event.baseMedals}~{event.baseMedals + event.bonusMedals} 枚及物資繳獲
            </span>
          </div>
        </div>

        {resolution ? (
          <div
            data-ui-id="patrol_resolution"
            className={resolution.success ? "sge-ng-result-box is-win" : "sge-ng-result-box is-draw"}
          >
            <div className="sge-ng-result-head">
              {resolution.success ? "巡城捷報 · 圓滿攔截" : "巡城交鋒 · 穩守退敵"}
            </div>
            <div className="sge-ng-result-summary">{resolution.summaryText}</div>
            <div className="sge-ng-result-loot">
              實獲：<strong>墨守勳章 +{resolution.medalsEarned}</strong>
              {Object.entries(resolution.resourcesEarned)
                .map(([k, v]) => ` · ${resourceDisplayLabel(k)} +${v}`)
                .join("")}
            </div>
          </div>
        ) : null}

        <div data-ui-id="patrol_moshou_hint" className="sge-ng-hint-box">
          {MOSHOU_FORGE_HINT}
        </div>

        <div className="sge-ng-btn-row">
          {!resolution ? (
            <button
              type="button"
              data-ui-id="patrol_engage"
              onClick={onEngage}
              className="sge-btn-dragon-sm is-flex"
              style={HUD.btnPrimary ? ({ "--sge-btn-bg": `url(${HUD.btnPrimary})` } as CSSProperties) : undefined}
            >
              率軍迎敵攔截
            </button>
          ) : (
            <button
              type="button"
              data-ui-id="patrol_done"
              onClick={onClose}
              className="sge-btn-dragon-sm is-flex"
              style={HUD.btnPrimary ? ({ "--sge-btn-bg": `url(${HUD.btnPrimary})` } as CSSProperties) : undefined}
            >
              收下捷報並返回
            </button>
          )}
          <button
            type="button"
            data-ui-id="patrol_goto_moshou_forge"
            onClick={onGoMoshouForge}
            className="sge-btn-bronze-sec"
          >
            前往【工坊 · 墨守鍛造】
          </button>
        </div>
      </div>
    </section>
  )
}

/**
 * 北門告急即時馳援「三國寫實水墨宣紙長卷」（對應原版 NorthGateEmergencyModal）：
 * 配合 CityModal hideModalClose，完整保留既有 props、handlers 與所有 data-ui-id。
 */
export function SanguoNorthGateEmergencyModal({
  waveNumber,
  gateLevel,
  season,
  eventDefenseBonus,
  roster,
  onFightRealtime,
  onAvoid,
  onGoGarrison,
  onGoMoshouForge,
  onPostpone,
  scale = 1,
}: NorthGateEmergencyModalProps & { scale?: number }) {
  const s = Math.min(scale, 1)
  const defense = northGateDefenseOf(roster)
  const garrisonTotal = garrisonTroopsTotal(defense.garrisonTroops)
  const garrisonGeneral = defense.garrisonGeneralId
    ? roster.generals.find((g) => g.id === defense.garrisonGeneralId)?.name ?? null
    : null
  const wallMaxHp = realtimeWallMaxHp(gateLevel, season, eventDefenseBonus)

  return (
    <section
      data-ui-id="northgate_emergency_modal"
      data-skin="sanguo-ink"
      className="sge-ng-modal"
      style={{
        width: Math.round(700 * s),
        maxWidth: "100%",
        boxSizing: "border-box",
      }}
    >
      <header data-ui-id="emergency_header" className="sge-dragon-banner">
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
            <div className="sge-banner-seal is-raid" aria-hidden="true">
              <span>告</span>
              <span>急</span>
            </div>
            <h3 className="sge-ng-title">北門告急 · 第 {waveNumber} 輪禦敵</h3>
            <span className="sge-banner-sub-tag">60–90 秒即時守城戰</span>
          </div>
          <div className="sge-banner-right-tools">
            <button
              type="button"
              data-ui-id="emergency_postpone"
              aria-label="稍後再議"
              className="sge-banner-close-btn"
              onClick={onPostpone}
            >
              稍後再議
            </button>
          </div>
        </div>
      </header>

      <div className="sge-scroll-body sge-ng-body" style={{ backgroundImage: `url(${scrollLightUrl})` }}>
        <span className="sge-corner-orn is-tl" style={{ backgroundImage: `url(${bronzeCornerTlUrl})` }} aria-hidden="true" />
        <span className="sge-corner-orn is-tr" style={{ backgroundImage: `url(${bronzeCornerTrUrl})` }} aria-hidden="true" />
        <span className="sge-corner-orn is-bl" style={{ backgroundImage: `url(${bronzeCornerBlUrl})` }} aria-hidden="true" />
        <span className="sge-corner-orn is-br" style={{ backgroundImage: `url(${bronzeCornerBrUrl})` }} aria-hidden="true" />

        {/* 頂部戰事烽火小橫幅：城門耐久與波次 */}
        <div
          data-ui-id="emergency_hero_strip"
          className="sge-hero-strip is-compact"
          style={{ backgroundImage: `url(${eventRaidUrl})` }}
        >
          <div className="sge-hero-tags">
            <span className="sge-meta-pill">
              <strong>北門城牆</strong> Lv.{gateLevel}
            </span>
            <span className="sge-meta-pill">
              <strong>城門耐久</strong> {wallMaxHp.toLocaleString()}
            </span>
            <span className="sge-meta-pill">
              <strong>來襲波次</strong> 第 {waveNumber} 輪
            </span>
          </div>
          <span className="sge-hero-stamp is-raid">烽火馳援</span>
        </div>

        {/* 朱紅駐防告警卡 */}
        <div className="sge-ng-warn-box">
          <p className="sge-ng-flavor">
            秦軍四波攻城部隊逼近北門！請即親赴城樓指揮：駐防將兵將直接迎戰，戰鬥中亦可點擊底部「開閘抽兵」由徵兵營急調援軍殺出城門，戰勝後殘存援軍全數退返徵兵營。
          </p>
          <div className="sge-ng-warn-meta">
            <div>
              當前駐守：<strong>{garrisonGeneral ?? "無駐將"}</strong> · 駐軍 <strong>{garrisonTotal}</strong> 兵
            </div>
            {season === "winter" ? (
              <div className="sge-ng-bonus-line is-winter">
                {SEASON_META.winter.shortName}加成：城牆耐久與守城全軍減傷 +20%
              </div>
            ) : null}
            {eventDefenseBonus > 0 ? (
              <div className="sge-ng-bonus-line is-buff">
                奇遇城防增益：耐久與減傷 +{Math.round(eventDefenseBonus * 100)}%
              </div>
            ) : null}
          </div>
        </div>

        <div data-ui-id="emergency_moshou_hint" className="sge-ng-hint-box">
          {MOSHOU_FORGE_HINT}
        </div>

        <div className="sge-ng-btn-row">
          <button
            type="button"
            data-ui-id="emergency_fight_realtime"
            onClick={onFightRealtime}
            className="sge-btn-dragon-sm is-flex"
            style={HUD.btnPrimary ? ({ "--sge-btn-bg": `url(${HUD.btnPrimary})` } as CSSProperties) : undefined}
          >
            立即開閘馳援（即時守城）
          </button>
          <button
            type="button"
            data-ui-id="emergency_avoid"
            onClick={onAvoid}
            className="sge-btn-bronze-sec is-muted"
          >
            避戰堅守（損少許糧幣）
          </button>
          <button
            type="button"
            data-ui-id="emergency_goto_garrison"
            onClick={onGoGarrison}
            className="sge-btn-bronze-sec"
          >
            調整駐防兵將
          </button>
          <button
            type="button"
            data-ui-id="emergency_goto_moshou_forge"
            onClick={onGoMoshouForge}
            className="sge-btn-bronze-sec"
          >
            前往【工坊 · 墨守鍛造】
          </button>
        </div>
      </div>
    </section>
  )
}
