import { useState, type CSSProperties } from "react"
import { buildingArt } from "../../../../art/buildings.ts"
import { HUD } from "../../hudAssets.ts"
import { Portrait } from "../../Portrait.tsx"
import type { GeneralConfig, RosterState } from "../../../../general/types.ts"
import { expPct, statsOf } from "../../../../general/engine.ts"
import { stats2009, type GeneralTier } from "../../../../config/generals2009.ts"
import { FEAST_COIN, TAVERN_LEVEL_REQUIRED, hireRoom, oddsFor, spiritMax, spiritOf } from "../../../../general/camp.ts"
import { lineupLimit } from "../../../../general/lineup.ts"
import { GENERALS75, TIER75_META, TIERS75, general75Of, pool75ForTavern, stats75Of } from "../../../../config/generals75.ts"
import { recruited75, recruited75Count } from "../../../../general/tavern75.ts"
import { TAVERN_PITY, formatCooldown, freeRemainMs, pityRemain } from "../../../../general/tavernRefresh.ts"
import scrollLightUrl from "./assets/sanguo-ink-scroll-light.webp"

const TIER_ORDER: readonly GeneralTier[] = ["white", "red", "gold", "darkgold"]
const TIER_LABEL: Readonly<Record<GeneralTier, string>> = {
  white: "白將",
  red: "紅將",
  gold: "金將",
  darkgold: "暗金",
}

function tierClassOf(tier: GeneralTier | "red2"): string {
  if (tier === "darkgold") return "is-darkgold"
  if (tier === "gold") return "is-gold"
  if (tier === "red" || tier === "red2") return "is-red"
  return "is-white"
}

/**
 * 酒館「三國寫實水墨宣紙卷」（940px 寬級距＋卡內右上「關閉」專鈕）：
 * 完整沿用原版 TavernPanel 的尋訪機率、保底、75 名將錄、設宴回神與解僱契約。
 */
export function SanguoTavernPanel({
  roster,
  config,
  wallet,
  rank,
  prestige,
  lineupCap,
  tavernLevel,
  now,
  onClose,
  onUpgrade,
  onRefresh,
  onRefreshPaid,
  onRefreshJade,
  onOpenRoster,
  onRecruit,
  onDismiss,
  onFeast,
  locked: lockedProp = false,
  lockReason,
  scale = 1,
}: {
  roster: RosterState
  config: GeneralConfig
  wallet: { coin: number; jade: number }
  rank: number
  prestige: number
  lineupCap?: number
  tavernLevel: number
  now: number
  onClose: () => void
  onUpgrade?: () => void
  onRefresh: () => void
  onRefreshPaid: () => void
  onRefreshJade?: () => void
  onOpenRoster?: () => void
  onRecruit: (id: string) => void
  onDismiss: (id: string) => void
  onFeast: (id: string) => void
  locked?: boolean
  lockReason?: string
  scale?: number
}) {
  const s = Math.min(scale, 1)
  const [selected, setSelected] = useState<string | null>(null)
  const odds = oddsFor(tavernLevel)
  const room = hireRoom(roster, rank, prestige)
  const maxLineup = lineupCap ?? lineupLimit(prestige)
  const freeRemain = freeRemainMs(roster, now)
  const locked = lockedProp
  const owned = roster.generals
  const picked = owned.find((item) => item.id === selected) ?? owned[0] ?? null
  const tavernArt = buildingArt("tavern")
  const freeDisabled = locked || freeRemain > 0
  const jadeDisabled = locked || wallet.jade < 30
  const owned75 = recruited75(roster)
  const count75 = recruited75Count(roster)
  const unlocked75Count = pool75ForTavern(tavernLevel).length

  return (
    <section
      data-ui-id="tavern_panel"
      data-skin="sanguo-ink"
      className="sgm-panel"
      style={{
        width: scale >= 1 ? "min(1160px, 94vw)" : Math.round(940 * s),
        maxWidth: "100%",
        boxSizing: "border-box",
      }}
    >
      {/* 頂部：三國銅龍古戰場長卷橫額（74px 高，卡內右上「關閉」專鈕） */}
      <header data-ui-id="tavern_header" className="sgm-dragon-banner">
        <div
          className="sgm-banner-center-bg"
          style={HUD.stageBanner ? { backgroundImage: `url(${HUD.stageBanner})` } : undefined}
          aria-hidden="true"
        />
        <div
          className="sgm-banner-cap-left"
          style={HUD.stageBanner ? { backgroundImage: `url(${HUD.stageBanner})` } : undefined}
          aria-hidden="true"
        />
        <div
          className="sgm-banner-cap-right"
          style={HUD.stageBanner ? { backgroundImage: `url(${HUD.stageBanner})` } : undefined}
          aria-hidden="true"
        />
        <div className="sgm-banner-content">
          <div className="sgm-banner-title-wrap">
            <div className="sgm-banner-seal" aria-hidden="true">
              <span>墨</span>
              <span>賢</span>
            </div>
            <h3 className="sgm-banner-h1">墨城酒館</h3>
            <span className="sgm-banner-sub-tag">
              尋訪名將 · 設宴回神 · 戰國 {GENERALS75.length} 英豪錄
            </span>
          </div>
          <div className="sgm-banner-right-tools">
            <span className="sgm-banner-level-pill">
              <strong>Lv.{tavernLevel}</strong>
              <span>
                {" "}· 麾下 {roster.generals.length} 將 · 出戰位{" "}
                {Math.min(roster.generals.length, maxLineup)}/{maxLineup}
              </span>
            </span>
            {onUpgrade ? (
              <button
                type="button"
                data-ui-id="tavern_upgrade_btn"
                className="sgm-banner-action-chip"
                style={
                  {
                    "--sgm-chip-bg": `url(${HUD.btnPrimary})`,
                    "--sgm-chip-bg-off": `url(${HUD.btnDisabled})`,
                  } as CSSProperties
                }
                onClick={onUpgrade}
              >
                ⬆ 升級酒館
              </button>
            ) : null}
            {onOpenRoster ? (
              <button
                type="button"
                data-ui-id="tavern_to_roster"
                className="sgm-banner-action-chip"
                style={
                  {
                    "--sgm-chip-bg": `url(${HUD.btnPrimary})`,
                    "--sgm-chip-bg-off": `url(${HUD.btnDisabled})`,
                  } as CSSProperties
                }
                onClick={onOpenRoster}
              >
                麾下武將
              </button>
            ) : null}
            <button
              type="button"
              data-ui-id="tavern_modal_close"
              aria-label="關閉墨城酒館"
              className="sgm-banner-close-btn"
              onClick={onClose}
            >
              關閉
            </button>
          </div>
        </div>
      </header>

      {/* 水墨宣紙主體 */}
      <div className="sgm-scroll-surface sgm-body-pad" style={{ backgroundImage: `url(${scrollLightUrl})` }}>
        {lockedProp ? (
          <div className="sgm-lock-bar" title={`🔒 ${lockReason ?? `需酒館 Lv.${TAVERN_LEVEL_REQUIRED}`}`}>
            {HUD.status.lock ? <img src={HUD.status.lock} alt="未解鎖" width={24} height={24} /> : null}
            <div>
              <strong>
                {HUD.status.lock ? "" : "🔒 "}
                {lockReason ?? `需酒館 Lv.${TAVERN_LEVEL_REQUIRED} 才可尋訪`}
              </strong>
              <span>酒館未開，候選名單仍可預覽，未解鎖前不可尋訪或招募。</span>
            </div>
          </div>
        ) : null}

        {/* 頂部招賢摘要條 */}
        <div className="sgm-summary-bar">
          <div className="sgm-bldg-thumb">
            {tavernArt ? <img src={tavernArt} alt="酒館" /> : null}
          </div>
          <div className="sgm-summary-mid">
            <div className="sgm-summary-title" title={`聲望席次上限 ${room.byPrestige}`}>
              麾下 {roster.generals.length} 人（名冊不設上限）· 當前可出戰 {maxLineup}/4 位 · 聲望{" "}
              {Math.floor(prestige).toLocaleString()}
            </div>
            <div className="sgm-tavern-odds-row">
              <div data-ui-id="tavern_odds" className="sgm-odds-pills">
                {TIER_ORDER.map((tier) => (
                  <span key={tier} className={`sgm-odds-pill ${tierClassOf(tier)}`}>
                    {TIER_LABEL[tier]} {odds[tier]}%
                  </span>
                ))}
              </div>
              <span data-ui-id="tavern_pity" className="sgm-pity-note">
                付費已刷 {roster.tavern.paid ?? 0} 次 · 保底：再刷 {pityRemain(roster)} 次必得紅將以上（每{" "}
                {TAVERN_PITY} 刷）
              </span>
            </div>
            <div data-ui-id="tavern_jade_hint" className="sgm-jade-hint">
              玉石尋訪必出紅將以上，並大幅提高金／暗金名將機率。
            </div>
          </div>
          <div className="sgm-stock-pills">
            <span className="sgm-stock-pill">
              {HUD.res.res_coin ? <img src={HUD.res.res_coin} alt="刀幣" /> : null}
              <span>{Math.floor(wallet.coin).toLocaleString()}</span>
            </span>
            <span className="sgm-stock-pill">
              {HUD.res.res_jade ? <img src={HUD.res.res_jade} alt="玉石" /> : null}
              <span>{Math.floor(wallet.jade).toLocaleString()}</span>
            </span>
          </div>
        </div>

        {/* 三路尋訪按鈕列 */}
        <div className="sgm-refresh-cta-row">
          <button
            type="button"
            data-ui-id="tavern_free"
            onClick={onRefresh}
            disabled={freeDisabled}
            className={freeDisabled ? "sgm-btn-iron-sm is-wide" : "sgm-btn-dragon-sm is-wide"}
            style={
              freeDisabled
                ? (HUD.btnDisabled ? ({ "--sgm-btn-bg": `url(${HUD.btnDisabled})` } as CSSProperties) : undefined)
                : (HUD.btnPrimary ? ({ "--sgm-btn-bg": `url(${HUD.btnPrimary})` } as CSSProperties) : undefined)
            }
          >
            {freeRemain > 0 ? `下次免費尋訪 ${formatCooldown(freeRemain)}` : "免費尋訪（4 小時一次）"}
          </button>
          <button
            type="button"
            data-ui-id="tavern_paid"
            onClick={onRefreshPaid}
            disabled={locked}
            className="sgm-refresh-bronze-btn"
          >
            花刀幣即刷（{config.tavern.cost.coin} 幣）
          </button>
          {onRefreshJade ? (
            <button
              type="button"
              data-ui-id="tavern_jade"
              onClick={onRefreshJade}
              disabled={jadeDisabled}
              className={jadeDisabled ? "sgm-btn-iron-sm is-wide" : "sgm-btn-dragon-sm is-wide"}
              style={
                jadeDisabled
                  ? (HUD.btnDisabled ? ({ "--sgm-btn-bg": `url(${HUD.btnDisabled})` } as CSSProperties) : undefined)
                  : (HUD.btnPrimary ? ({ "--sgm-btn-bg": `url(${HUD.btnPrimary})` } as CSSProperties) : undefined)
              }
            >
              {HUD.res.res_jade ? <img className="sgm-btn-ico" src={HUD.res.res_jade} alt="" aria-hidden="true" /> : null}
              <span>玉石重金尋訪（30 玉 · 必紅+）</span>
            </button>
          ) : null}
        </div>

        {/* 雙欄主體：左欄候選名帖 ⇄ 右欄 75 名將錄＋麾下設宴廳 */}
        <div className="sgm-tavern-cols">
          <div className="sgm-tavern-offers-col">
            <div className="sgm-sec-subhead">今日訪賢名帖（候選 {roster.tavern.offers.length} 人）</div>
            {roster.tavern.offers.length === 0 ? (
              <div className="sgm-empty-note">已無候選——請尋訪刷新。</div>
            ) : (
              <div className="sgm-hero-offer-list">
                {roster.tavern.offers.map((id) => {
                  const entry = config.pool.find((item) => item.id === id)
                  const named = entry ? null : general75Of(id)
                  if (!entry && !named) return null
                  const six = entry
                    ? stats2009(
                        {
                          id: entry.id,
                          name: entry.name,
                          archetype: entry.archetype,
                          level: 1,
                          exp: 0,
                          equip: { weapon: null, armor: null, horse: null },
                          skills: entry.skills,
                          recruitedAt: 0,
                        },
                        config,
                      )
                    : null
                  const name = entry?.name ?? named!.name
                  const system = entry?.archetype ?? named!.system
                  const tierKey = six ? six.tier.id : named!.tier
                  const tierLabel = six ? six.tier.label : TIER75_META[named!.tier].label
                  const tierCls = tierClassOf(tierKey)
                  const stats = six ?? stats75Of(named!, 1)
                  const roleLabel = system === "brawler" || system === "commander" ? "猛將" : "智將"

                  return (
                    <div
                      key={id}
                      data-ui-id={`tavern_offer_${id}`}
                      className={`sgm-hero-offer-card ${tierCls}`}
                    >
                      <Portrait
                        id={id}
                        system={system}
                        tier={entry ? six!.tier.id : named!.tier}
                        size={52}
                      />
                      <div className="sgm-hero-offer-mid">
                        <div className="sgm-hero-name-line">
                          <span className="sgm-hero-name">{name}</span>
                          <span className={`sgm-odds-pill is-compact ${tierCls}`}>{tierLabel}</span>
                          <span className="sgm-hero-role">{roleLabel}</span>
                          {named ? (
                            <span className="sgm-hero-origin">
                              （{named.state} · {named.title}）
                            </span>
                          ) : null}
                        </div>
                        <div className="sgm-six-stats-grid">
                          <span className="sgm-stat-chip">攻 {stats.atk}</span>
                          <span className="sgm-stat-chip">防 {stats.def}</span>
                          <span className="sgm-stat-chip">智 {stats.int}</span>
                          <span className="sgm-stat-chip">精 {stats.spi}</span>
                          <span className="sgm-stat-chip">速 {stats.spd}</span>
                          <span className="sgm-stat-chip">統 {stats.cmd}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        data-ui-id={`tavern_hire_${id}`}
                        disabled={lockedProp}
                        onClick={() => onRecruit(id)}
                        className={lockedProp ? "sgm-btn-iron-sm" : "sgm-btn-dragon-sm"}
                        style={
                          lockedProp
                            ? (HUD.btnDisabled ? ({ "--sgm-btn-bg": `url(${HUD.btnDisabled})` } as CSSProperties) : undefined)
                            : (HUD.btnPrimary ? ({ "--sgm-btn-bg": `url(${HUD.btnPrimary})` } as CSSProperties) : undefined)
                        }
                      >
                        招募
                      </button>
                    </div>
                  )
                })}
              </div>
            )}
          </div>

          <div className="sgm-tavern-side-stack">
            {/* 戰國 75 名將錄 */}
            <div data-ui-id="tavern_roster75" className="sgm-side-scroll-card">
              <div className="sgm-sec-subhead">
                戰國名將名冊 {GENERALS75.length} 名 · 當前 Lv.{tavernLevel} 已解鎖 {unlocked75Count} 名
              </div>
              <div className="sgm-tier75-pills">
                {TIERS75.map((meta) => {
                  const unlocked = tavernLevel >= meta.tavernLevel
                  return (
                    <span
                      key={meta.id}
                      className={unlocked ? "sgm-t75-chip" : "sgm-t75-chip is-locked"}
                    >
                      {meta.label} Lv.{meta.tavernLevel} {unlocked ? "✓" : "鎖"}
                    </span>
                  )
                })}
              </div>
              <div data-ui-id="tavern_roster75_owned" className="sgm-t75-owned">
                已招募 {count75.used}/{count75.total}
                {owned75.length > 0
                  ? `：${owned75.map((item) => item.name).join("、")}`
                  : "（候選按酒館等級逐檔解鎖）"}
              </div>
            </div>

            {/* 麾下設宴廳 */}
            <div className="sgm-side-scroll-card">
              <div className="sgm-sec-subhead">
                麾下設宴廳（{owned.length} 人 · 設宴回滿精神／解僱先回兵）
              </div>
              <div className="sgm-feast-list">
                {owned.length === 0 ? (
                  <div className="sgm-empty-note">麾下暫無武將，完成徵兵入伍或於酒館招賢後入冊。</div>
                ) : null}
                {owned.map((item) => {
                  const six = stats2009(item, config)
                  const spirit = spiritOf(roster, item, config)
                  const max = spiritMax(item, config)
                  const stat = statsOf(item, config)
                  const isFull = spirit >= max
                  const isPicked = item.id === picked?.id
                  return (
                    <div
                      key={item.id}
                      className={isPicked ? "sgm-feast-row is-selected" : "sgm-feast-row"}
                    >
                      <button
                        type="button"
                        className="sgm-feast-pick"
                        onClick={() => setSelected(item.id)}
                      >
                        <Portrait
                          id={item.id}
                          system={item.archetype ?? "brawler"}
                          tier={six.tier.id}
                          size={34}
                        />
                        <span className="sgm-feast-meta">
                          <strong>
                            {item.id === roster.activeId ? "★ " : ""}
                            {item.name}
                          </strong>{" "}
                          Lv.{item.level}（{expPct(item, config)}%）
                          <small>
                            {six.tier.label}階 · 精神 {spirit}/{max} · 帶兵 {stat.troopCap}
                          </small>
                        </span>
                      </button>
                      <div className="sgm-feast-btns">
                        <button
                          type="button"
                          className={isFull ? "sgm-ink-mini-btn is-muted" : "sgm-ink-mini-btn is-active"}
                          onClick={() => onFeast(item.id)}
                        >
                          {isFull ? "已滿" : `設宴 ${FEAST_COIN}`}
                        </button>
                        <button
                          type="button"
                          className="sgm-ink-mini-btn is-crimson"
                          onClick={() => onDismiss(item.id)}
                        >
                          解僱
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
