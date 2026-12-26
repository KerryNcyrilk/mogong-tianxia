import { useState, type CSSProperties } from "react"
import { STYLE } from "./tokens.ts"
import { PanelHeader, panelBtn } from "./PanelHeader.tsx"
import { Portrait } from "./Portrait.tsx"
import type { GeneralConfig, RosterState } from "../../general/types.ts"
import { expPct, statsOf } from "../../general/engine.ts"
import { stats2009, type GeneralTier } from "../../config/generals2009.ts"
import { FEAST_COIN, TAVERN_LEVEL_REQUIRED, hireRoom, oddsFor, spiritMax, spiritOf } from "../../general/camp.ts"
import { lineupLimit } from "../../general/lineup.ts"
import { GENERALS75, TIER75_META, TIERS75, general75Of, pool75ForTavern, stats75Of } from "../../config/generals75.ts"
import { recruited75, recruited75Count } from "../../general/tavern75.ts"
import { TAVERN_PITY, formatCooldown, freeRemainMs, pityRemain } from "../../general/tavernRefresh.ts"
import { LockBar } from "./LockBar.tsx"

const box: CSSProperties = {
  background: STYLE.panel,
  boxShadow: `inset 0 0 0 2px ${STYLE.border}, inset 0 0 0 3px ${STYLE.gold}`,
  padding: 10,
}

const btn: CSSProperties = {
  background: STYLE.panelRaise,
  color: STYLE.text,
  border: `1px solid ${STYLE.gold}`,
  fontFamily: STYLE.fontTitle,
  fontSize: 12,
  lineHeight: 1.2,
  padding: "5px 8px",
  cursor: "pointer",
}

const TIER_ORDER: GeneralTier[] = ["white", "red", "gold", "darkgold"]
const TIER_LABEL: Record<GeneralTier, string> = { white: "白", red: "紅", gold: "金", darkgold: "暗金" }

/** WP-27C：品階色框——只用 ui-check 11 色白名單（純 hex、不透明）。 */
const FRAME_COLOR: Record<GeneralTier, string> = {
  white: "#E8DCC0",
  red: "#A5342A",
  gold: "#C8A96B",
  darkgold: "#C9A227",
}

function frame75Of(tier: "darkgold" | "gold" | "red" | "red2" | "white"): { color: string; label: string } {
  const base: GeneralTier = tier === "darkgold" ? "darkgold" : tier === "gold" ? "gold" : tier === "white" ? "white" : "red"
  return { color: FRAME_COLOR[base], label: TIER75_META[tier].label }
}

/** WP-20b 酒館（Lv.15）：尋訪／刷新／招募（受爵位上限）／解僱／設宴回精神力，並顯示品階機率。 */
export function TavernPanel({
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
}: {
  roster: RosterState
  config: GeneralConfig
  wallet: { coin: number; jade: number }
  rank: number
  /** WP-39D：聲望只限制同時出戰位（1–4），不再限制招募人數。 */
  prestige: number
  lineupCap?: number
  tavernLevel: number
  /** WP-35A：當前時間戳（免費尋訪倒數用）。 */
  now: number
  onClose: () => void
  onUpgrade?: () => void
  onRefresh: () => void
  onRefreshPaid: () => void
  /** WP-39C ②：玉石重金尋訪（30 玉，必出紅將以上）。 */
  onRefreshJade?: () => void
  /** WP-39D：直開《麾下武將列表》換將出戰。 */
  onOpenRoster?: () => void
  onRecruit: (id: string) => void
  onDismiss: (id: string) => void
  onFeast: (id: string) => void
  /** 四階段：酒館未解鎖時只可預覽，不可尋訪／招募。 */
  locked?: boolean
  /** 鎖定原因（四階段條件文案）。 */
  lockReason?: string
}) {
  const [selected, setSelected] = useState<string | null>(null)
  const odds = oddsFor(tavernLevel)
  // WP-39D：room 只用來顯示聲望上限，不再攔截招募。
  const room = hireRoom(roster, rank, prestige)
  const maxLineup = lineupCap ?? lineupLimit(prestige)
  const freeRemain = freeRemainMs(roster, now)
  // 既有 Bug 修復：酒館已由四階段 progression 解鎖後即可尋訪／刷新，不再被舊版 Lv.15 門檻誤鎖。
  const locked = lockedProp
  const owned = roster.generals
  const picked = owned.find((item) => item.id === selected) ?? owned[0] ?? null

  return (
    <div
      data-ui-id="tavern_panel"
      style={{ width: 660, maxWidth: "100%", maxHeight: "100%", overflow: "auto", ...box, fontFamily: STYLE.fontTitle, color: STYLE.text, fontSize: 12 }}
    >
      <PanelHeader
        dataId="tavern_header"
        title="酒館"
        level={tavernLevel}
        note={locked ? `🔒 ${lockReason ?? `需 Lv.${TAVERN_LEVEL_REQUIRED} 才可尋訪`}` : undefined}
        actions={
          <span style={{ display: "flex", gap: 6 }}>
            {onUpgrade ? (
              <button type="button" data-ui-id="tavern_upgrade_btn" onClick={onUpgrade} style={panelBtn}>
                升級酒館
              </button>
            ) : null}
            {onOpenRoster ? (
              <button type="button" data-ui-id="tavern_to_roster" onClick={onOpenRoster} style={panelBtn}>
                麾下武將
              </button>
            ) : null}
            <button type="button" onClick={onClose} style={panelBtn}>
              關閉
            </button>
          </span>
        }
      />

      {lockedProp ? <LockBar reason={lockReason ?? `需酒館 Lv.${TAVERN_LEVEL_REQUIRED}`} hint="酒館未開，候選名單仍可預覽，未解鎖前不可尋訪或招募。" /> : null}

      <p style={{ margin: "0 0 6px", color: STYLE.textMuted }} title={`聲望上限 ${room.byPrestige}`}>
        麾下 {roster.generals.length} 人（名冊不設上限）· 當前可出戰 {maxLineup}/4 位 · 聲望 {Math.floor(prestige).toLocaleString()}　刀幣 {Math.floor(wallet.coin).toLocaleString()}　玉 {Math.floor(wallet.jade).toLocaleString()}
      </p>

      <p data-ui-id="tavern_odds" style={{ margin: "0 0 6px", color: STYLE.textMuted }}>
        品階機率：
        {TIER_ORDER.map((tier) => `${TIER_LABEL[tier]} ${odds[tier]}%`).join("　")}
      </p>

      <div style={{ display: "flex", gap: 6, marginBottom: 6, flexWrap: "wrap" }}>
        <button
          type="button"
          data-ui-id="tavern_free"
          onClick={onRefresh}
          disabled={locked || freeRemain > 0}
          style={{
            ...btn,
            background: locked || freeRemain > 0 ? STYLE.panel : STYLE.gold,
            color: locked || freeRemain > 0 ? STYLE.textMuted : STYLE.border,
            fontFamily: STYLE.fontValue,
          }}
        >
          {freeRemain > 0 ? `下次免費尋訪 ${formatCooldown(freeRemain)}` : "免費尋訪（4 小時一次）"}
        </button>
        <button type="button" data-ui-id="tavern_paid" onClick={onRefreshPaid} disabled={locked} style={btn}>
          花刀幣即刷（{config.tavern.cost.coin} 幣）
        </button>
        {onRefreshJade ? (
          <button
            type="button"
            data-ui-id="tavern_jade"
            onClick={onRefreshJade}
            disabled={locked || wallet.jade < 30}
            style={{
              ...btn,
              background: locked || wallet.jade < 30 ? STYLE.panel : STYLE.gold,
              color: locked || wallet.jade < 30 ? STYLE.textMuted : STYLE.border,
              fontFamily: STYLE.fontValue,
            }}
          >
            玉石重金尋訪（30 玉）
          </button>
        ) : null}
      </div>
      <p data-ui-id="tavern_pity" style={{ margin: "0 0 8px", color: STYLE.textMuted, fontFamily: STYLE.fontValue, fontSize: 11 }}>
        <span data-ui-id="tavern_jade_hint">玉石尋訪必出紅將以上，並大幅提高金／暗金名將機率。</span>
        <br />
        付費已刷 {roster.tavern.paid ?? 0} 次 · 保底：再刷 {pityRemain(roster)} 次必得紅將以上（每 {TAVERN_PITY} 刷）
      </p>

      <div style={{ ...box, background: STYLE.panelRaise, marginBottom: 8 }}>
        <p style={{ margin: "0 0 6px", color: STYLE.textMuted }}>今日候選 {roster.tavern.offers.length} 人</p>
        {roster.tavern.offers.length === 0 ? (
          <p style={{ margin: 0, color: STYLE.textMuted }}>已無候選——請尋訪刷新。</p>
        ) : (
          roster.tavern.offers.map((id) => {
            const entry = config.pool.find((item) => item.id === id)
            const named = entry ? null : general75Of(id)
            if (!entry && !named) return null
            // WP-27C：名冊武將用五檔六維（含成長倍率）與品階色框；紅線原型沿用 2009 換算。
            const six = entry
              ? stats2009({ id: entry.id, name: entry.name, archetype: entry.archetype, level: 1, exp: 0, equip: { weapon: null, armor: null, horse: null }, skills: entry.skills, recruitedAt: 0 }, config)
              : null
            const name = entry?.name ?? named!.name
            const system = entry?.archetype ?? named!.system
            const label = six ? six.tier.label : frame75Of(named!.tier).label
            const color = six ? FRAME_COLOR[six.tier.id] : frame75Of(named!.tier).color
            const stats = six ?? stats75Of(named!, 1)
            return (
              <div
                key={id}
                data-ui-id={`tavern_offer_${id}`}
                style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 4, paddingLeft: 6, borderLeft: `3px solid ${color}` }}
              >
                <Portrait id={id} system={system} tier={entry ? six!.tier.id : named!.tier} size={40} />
                <span>
                  {name}　<span style={{ color }}>{label}</span>　{system === "brawler" || system === "commander" ? "猛將" : "智將"}　攻{stats.atk} 防{stats.def} 智{stats.int} 精{stats.spi} 速{stats.spd} 統{stats.cmd}
                  {named ? <span style={{ color: STYLE.textMuted }}>　（{named.state}·{named.title}）</span> : null}
                </span>
                <button type="button" data-ui-id={`tavern_hire_${id}`} onClick={() => onRecruit(id)} disabled={lockedProp} style={{ ...btn, color: lockedProp ? STYLE.textMuted : STYLE.text, cursor: lockedProp ? "not-allowed" : "pointer" }}>
                  招募
                </button>
              </div>
            )
          })
        )}
      </div>

      {/* WP-27A：75 名戰國名將名冊（唯讀，依酒館等級解鎖；不接管既有 4 原型招募算法）。 */}
      <div data-ui-id="tavern_roster75" style={{ ...box, background: STYLE.panelRaise, marginBottom: 8 }}>
        <p style={{ margin: "0 0 4px", color: STYLE.gold }}>戰國名將名冊 {GENERALS75.length} 名</p>
        <p style={{ margin: "0 0 4px", color: STYLE.textMuted }}>
          當前 Lv.{tavernLevel} 解鎖 {pool75ForTavern(tavernLevel).length} 名
          {TIERS75.filter((meta) => tavernLevel >= meta.tavernLevel)
            .map((meta) => `${meta.label} ${meta.tavernLevel}+`)
            .join("　") || "（未達 Lv.1）"}
        </p>
        <p style={{ margin: "0 0 4px", color: STYLE.textMuted }}>
          下一檔：
          {TIERS75.filter((meta) => tavernLevel < meta.tavernLevel)
            .map((meta) => `${meta.label}（Lv.${meta.tavernLevel}）`)
            .join("　") || "全數已解鎖"}
        </p>
        <p data-ui-id="tavern_roster75_owned" style={{ margin: 0, color: STYLE.textMuted }}>
          已招募 {recruited75Count(roster).used}/{recruited75Count(roster).total}
          {recruited75(roster).length > 0 ? `：${recruited75(roster).map((item) => item.name).join("、")}` : "（候選按酒館等級逐檔解鎖）"}
        </p>
      </div>

      <div style={box}>
        <p style={{ margin: "0 0 6px", color: STYLE.textMuted }}>麾下 {owned.length} 人</p>
        {owned.length === 0 ? <p style={{ margin: "4px 0", color: STYLE.textMuted }}>麾下暫無武將，完成徵兵入伍或於酒館招賢後入冊。</p> : null}
        {owned.map((item) => {
          const six = stats2009(item, config)
          const spirit = spiritOf(roster, item, config)
          const max = spiritMax(item, config)
          const stat = statsOf(item, config)
          return (
            <div key={item.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 4 }}>
              <Portrait id={item.id} system={item.archetype ?? "brawler"} tier={six.tier.id} size={32} />
              <button
                type="button"
                onClick={() => setSelected(item.id)}
                style={{ ...btn, flex: 1, textAlign: "left", background: item.id === picked?.id ? STYLE.gold : STYLE.panelRaise, color: item.id === picked?.id ? STYLE.border : STYLE.text }}
              >
                {item.name}　Lv.{item.level}（{expPct(item, config)}%）　{six.tier.label}階　精神 {spirit}/{max}　帶兵 {stat.troopCap}
              </button>
              <button type="button" onClick={() => onFeast(item.id)} style={btn}>設宴（{FEAST_COIN}）</button>
              <button type="button" onClick={() => onDismiss(item.id)} style={btn}>解僱</button>
            </div>
          )
        })}
        <p style={{ margin: "6px 0 0", color: STYLE.textMuted }}>設宴回滿精神力；解僱會先收回其在陣兵馬。</p>
      </div>
    </div>
  )
}
