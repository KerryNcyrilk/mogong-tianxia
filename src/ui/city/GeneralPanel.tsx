import { useState, type CSSProperties } from "react"
import { STYLE } from "./tokens.ts"
import { codexAuraOf, codexSummary } from "../../config/codexAura.ts"
import { orderedTroops } from "../../config/troopOrder.ts"
import { PanelHeader, panelBtn } from "./PanelHeader.tsx"
import type { GeneralConfig, RosterState } from "../../general/types.ts"
import { expPct, formationSummary, statsOf, troopRows } from "../../general/engine.ts"
import { STAT_LABEL, commandCapByUnit, skillsFor, stats2009, totalCommandCap } from "../../config/generals2009.ts"
import { getSkillUnlockLevel, isUnitSkillUnlocked, sortSkillsByUnlockLevel } from "../../config/skillUnlock.ts"
import { aggregateTech } from "../../config/techTree.ts"
import { frameOf } from "../../art/items.ts"
import { GEAR_SLOTS, SLOT_LABEL, TIER_LABEL, gearOf, salvageOf, type GearSlot } from "../../config/equipment30.ts"
import { gearBonusOf, gearRowOf, lootOf, pityLabel } from "../../engine/lootTable.ts"

type Tab = "roster" | "tavern" | "formation" | "equip" | "loot"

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
  padding: "6px 8px",
  cursor: "pointer",
}

/** B6 武將面板：名冊／酒館招募／點兵校場編隊／裝備，全部讀寫同一份 RosterState。 */
export function GeneralPanel({
  roster,
  config,
  wallet,
  onClose,
  onActive,
  onRecruit,
  onEquip,
  onSlot,
  onWear,
  onTakeOff,
  onSalvage,
}: {
  roster: RosterState
  config: GeneralConfig
  wallet: { coin: number; jade: number }
  onClose: () => void
  onActive: (id: string) => void
  onRecruit: (id: string) => void
  onEquip: (itemId: string) => void
  onSlot: (index: number, id: string | null, unit: string | null, count: number) => void
  /** WP-21B：行囊穿戴／卸下／一鍵分解白綠。 */
  onWear?: (generalId: string, eid: string) => void
  onTakeOff?: (generalId: string, slot: GearSlot) => void
  onSalvage?: () => void
}) {
  const [tab, setTab] = useState<Tab>("roster")
  const active = roster.generals.find((item) => item.id === roster.activeId) ?? roster.generals[0]
  const rows = troopRows(roster, config)
  const stats = active ? statsOf(active, config) : null
  // WP-35A-2-D：墨家典籍收集光環（每 10 將 +2% 攻、每齊一階裝備 +2% 防）。
  const codex = codexAuraOf(roster)

  return (
    <div
      data-ui-id="general_panel"
      style={{
        width: 620,
        maxWidth: "100%",
        maxHeight: "100%",
        ...box,
        fontFamily: STYLE.fontTitle,
        color: STYLE.text,
        fontSize: 12,
        overflow: "auto",
      }}
    >
      <PanelHeader
        dataId="general_header"
        title="武將 · 點兵校場"
        actions={
          <>
            {([
              ["roster", "名冊"],
              ["tavern", "酒館"],
              ["formation", "編隊"],
              ["equip", "裝備"],
              ["loot", "行囊"],
            ] as const).map(([id, label]) => (
              <button key={id} type="button" onClick={() => setTab(id)} style={{ ...panelBtn, background: tab === id ? STYLE.gold : STYLE.panelRaise, color: tab === id ? STYLE.border : STYLE.text }}>
                {label}
              </button>
            ))}
            <button type="button" data-ui-id="general_close" aria-label="關閉" onClick={onClose} style={panelBtn}>
              關閉
            </button>
          </>
        }
      />

      <p
        data-ui-id="codex_aura"
        style={{ margin: "0 0 8px", color: STYLE.textMuted, fontFamily: STYLE.fontValue, fontSize: 11, lineHeight: 1.5 }}
      >
        {codexSummary(codex)}
      </p>

      {tab === "roster" ? (
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <div style={box}>
            <p style={{ margin: "0 0 6px", color: STYLE.textMuted }}>麾下 {roster.generals.length} 人</p>
            {roster.generals.length === 0 ? (
              <p style={{ margin: "4px 0", color: STYLE.textMuted }}>暫無武將——完成徵兵入伍後，守城親衛長將請纓入陣。</p>
            ) : null}
            {roster.generals.map((item) => {
              const stat = statsOf(item, config)
              const chosen = item.id === active?.id
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onActive(item.id)}
                  style={{ ...btn, display: "block", width: "100%", textAlign: "left", marginBottom: 4, background: chosen ? STYLE.gold : STYLE.panelRaise, color: chosen ? STYLE.border : STYLE.text }}
                >
                  {item.name}　Lv.{item.level}　攻{stat.atk} 防{stat.def} 統{stat.lead}　帶兵 {stat.troopCap}
                </button>
              )
            })}
          </div>
          <div style={box}>
            <p style={{ margin: "0 0 6px", color: STYLE.textMuted }}>當前武將</p>
            {active && stats ? (
              <>
                <p style={{ margin: 0 }}>{active.name}　Lv.{active.level}　經驗 {expPct(active, config)}%</p>
                <p style={{ margin: "4px 0" }}>
                  攻 {stats.atk}　防 {stats.def}　統率 {stats.lead}　帶兵上限 {stats.troopCap}
                </p>
                <p data-ui-id="general_six" style={{ margin: "4px 0", color: STYLE.border }}>
                  {(() => {
                    const six = stats2009(active, config, gearBonusOf(roster, active.id))
                    const commandMul = aggregateTech(roster.tech).command
                    const caps = commandCapByUnit(six.cmd, commandMul)
                    return `${six.tier.label}階 ${six.system === "brawler" ? "猛將" : "智將"}　${(Object.keys(STAT_LABEL) as (keyof typeof STAT_LABEL)[]).map((key) => `${STAT_LABEL[key]} ${six[key]}`).join("　")}　總帶兵 ${totalCommandCap(six.cmd, commandMul)}（步 ${caps.blade}／騎 ${caps.cavalry}／學 ${caps.scholar}／獸 ${caps.beast}）`
                  })()}
                </p>
                <p data-ui-id="general_skills2009" style={{ margin: "4px 0", color: STYLE.textMuted }}>
                  技能：
                  {sortSkillsByUnlockLevel(skillsFor(active)).map((skill) => {
                    const unlockLv = skill.unlockLevel ?? getSkillUnlockLevel(skill.id)
                    const unlocked = isUnitSkillUnlocked(active.level, skill.id)
                    return (
                      <span
                        key={skill.id}
                        data-skill-locked={unlocked ? "false" : "true"}
                        data-unlock-level={unlockLv}
                        style={{ marginRight: 8 }}
                      >
                        {unlocked ? `Lv.${unlockLv} ` : `🔒Lv.${unlockLv} `}
                        {skill.name}
                        {skill.mp > 0 ? `(${skill.mp})` : "·被動"}
                      </span>
                    )
                  })}
                </p>
                <p style={{ margin: "4px 0", color: STYLE.textMuted }}>技能</p>
                {active.skills.map((skillId) => {
                  const skill = config.skills.find((item) => item.id === skillId)
                  if (!skill) return null
                  return (
                    <p key={skillId} style={{ margin: "2px 0" }}>
                      {skill.name}（{skill.kind === "active" ? "主動" : "被動"}）{skill.desc}
                    </p>
                  )
                })}
              </>
            ) : (
              <p style={{ margin: "4px 0", color: STYLE.textMuted }}>暫無武將——完成徵兵入伍後，守城親衛長將請纓入陣。</p>
            )}
            <p style={{ margin: "8px 0 4px", color: STYLE.textMuted }}>兵力七行</p>
            {rows.map((row) => (
              <span key={row.name} style={{ display: "inline-block", marginRight: 10 }}>
                {row.name} {row.count}
              </span>
            ))}
          </div>
        </div>
      ) : null}

      {tab === "tavern" ? (
        <div style={box}>
          <p style={{ margin: "0 0 8px", color: STYLE.textMuted }}>
            每日三名候選　花費 刀幣 {config.tavern.cost.coin} + 玉石 {config.tavern.cost.jade}　庫房 刀幣 {Math.floor(wallet.coin)} 玉石 {Math.floor(wallet.jade)}
          </p>
          {config.pool
            .filter((entry) => roster.tavern.offers.includes(entry.id))
            .map((entry) => (
              <div key={entry.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6 }}>
                <span>
                  {entry.name}　{entry.archetype}　{entry.leitmotif}
                </span>
                <button type="button" onClick={() => onRecruit(entry.id)} style={btn}>
                  招募
                </button>
              </div>
            ))}
          {roster.tavern.offers.length === 0 ? <p style={{ margin: 0, color: STYLE.textMuted }}>今日已無新面孔，明日再來。</p> : null}
        </div>
      ) : null}

      {tab === "loot" ? (
        <div data-ui-id="loot_panel" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          <div style={box}>
            <p style={{ margin: "0 0 6px", color: STYLE.textMuted }}>
              行囊 {lootOf(roster).items.length} 件　·　金階保底 {pityLabel(lootOf(roster).pity)}
            </p>
            {active ? (
              <>
                <p style={{ margin: "0 0 4px", color: STYLE.gold }}>{active.name}　四格（同部位自動換裝）</p>
                {GEAR_SLOTS.map((slot) => {
                  const eid = gearRowOf(roster, active.id)[slot]
                  const gear = gearOf(eid)
                  return (
                    <div key={slot} style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 4 }}>
                      <span style={{ width: 52, color: STYLE.textMuted }}>{SLOT_LABEL[slot]}</span>
                      {gear ? (
                        <>
                          <span style={{ position: "relative", width: 28, height: 28, flex: "0 0 auto" }}>
                            <img src={gear.art.src} width={28} height={28} alt={gear.name} style={{ display: "block", position: "absolute", inset: 0 }} />
                            <img src={frameOf(gear.tier).src} width={28} height={28} alt="" style={{ display: "block", position: "absolute", inset: 0 }} />
                          </span>
                          <span style={{ flex: 1, minWidth: 0 }} data-ui-id={`gear_worn_${slot}`}>
                            {gear.name}
                            <span style={{ color: STYLE.textMuted }}>（{TIER_LABEL[gear.tier]}）</span>
                          </span>
                          <button type="button" data-ui-id={`gear_takeoff_${slot}`} onClick={() => onTakeOff?.(active.id, slot)} style={btn}>
                            卸下
                          </button>
                        </>
                      ) : (
                        <span style={{ color: STYLE.textMuted }}>—　空</span>
                      )}
                    </div>
                  )
                })}
                <p style={{ margin: "6px 0 0", color: STYLE.border, fontSize: 12 }}>
                  裝備六維　
                  {(() => {
                    const bonus = gearBonusOf(roster, active.id)
                    return (Object.keys(bonus) as (keyof typeof bonus)[]).map((key) => `${STAT_LABEL[key as keyof typeof STAT_LABEL]} ${bonus[key] >= 0 ? "+" : ""}${bonus[key]}`).join("　")
                  })()}
                </p>
              </>
            ) : (
              <p style={{ margin: "4px 0", color: STYLE.textMuted }}>暫無武將可穿戴裝備。</p>
            )}
          </div>
          <div style={box}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
              <p style={{ margin: 0, color: STYLE.textMuted }}>掉落裝備（金以上保底 20 場）</p>
              <button type="button" data-ui-id="loot_salvage" onClick={() => onSalvage?.()} style={{ ...btn, marginLeft: "auto" }}>
                一鍵分解白／綠
              </button>
            </div>
            {lootOf(roster).items.length === 0 ? (
              <p style={{ margin: 0, color: STYLE.textMuted }}>行囊空空。出征勝場即有機會掉落。</p>
            ) : (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {lootOf(roster).items.map((item) => {
                  const gear = gearOf(item.eid)
                  if (!gear) return null
                  const salvage = salvageOf(item.eid)
                  return (
                    <div
                      key={item.uid}
                      data-ui-id={`loot_item_${item.uid}`}
                      style={{ width: 108, display: "flex", flexDirection: "column", alignItems: "center", gap: 2 }}
                    >
                      <span style={{ position: "relative", width: 48, height: 48 }}>
                        <img src={gear.art.src} width={48} height={48} alt={gear.name} style={{ display: "block", position: "absolute", inset: 0 }} />
                        <img src={frameOf(gear.tier).src} width={48} height={48} alt="" style={{ display: "block", position: "absolute", inset: 0 }} />
                      </span>
                      <span style={{ fontSize: 11, textAlign: "center", lineHeight: 1.3 }}>
                        {gear.name}
                        <br />
                        <span style={{ color: STYLE.textMuted }}>
                          {TIER_LABEL[gear.tier]}·{SLOT_LABEL[gear.slot]}
                        </span>
                      </span>
                      <button
                        type="button"
                        data-ui-id={`loot_wear_${item.uid}`}
                        disabled={!active}
                        title={active ? `穿到 ${active.name}` : "先選一名武將"}
                        onClick={() => active && onWear?.(active.id, item.eid)}
                        style={{ ...btn, padding: "3px 6px", fontSize: 11 }}
                      >
                        穿戴
                      </button>
                      <span style={{ fontSize: 10, color: STYLE.textMuted }} data-ui-id={`loot_salvage_hint_${item.uid}`}>
                        分解 幣{salvage.coin}／鐵{salvage.iron}
                        {salvage.shard > 0 ? `／碎${salvage.shard}` : ""}
                      </span>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      ) : null}

      {tab === "formation" ? (
        <div style={box}>
          <p style={{ margin: "0 0 8px", color: STYLE.textMuted }}>點兵校場三格：每格一將一兵種，兵數受帶兵上限與兵池限制</p>
          {formationSummary(roster, config).map((line, index) => {
            const slot = roster.formation[index]
            const nextGeneral = () => {
              const ids = [null, ...roster.generals.map((item) => item.id)]
              const at = ids.indexOf(slot?.generalId ?? null)
              return ids[(at + 1) % ids.length] ?? null
            }
            const nextUnit = () => {
              const ids = orderedTroops(config.troops).map((row) => row.id)
              const at = ids.indexOf(slot?.unit ?? "")
              return ids[(at + 1) % ids.length] ?? ids[0] ?? null
            }
            return (
              <div key={index} style={{ display: "flex", gap: 6, alignItems: "center", marginBottom: 6, flexWrap: "wrap" }}>
                <span style={{ width: 220 }}>{line}</span>
                <button type="button" style={btn} onClick={() => onSlot(index, nextGeneral(), slot?.unit ?? null, slot?.count || 100)}>
                  換將
                </button>
                <button type="button" style={btn} onClick={() => onSlot(index, slot?.generalId ?? null, nextUnit(), slot?.count || 100)}>
                  換兵種
                </button>
                <button type="button" style={btn} onClick={() => onSlot(index, slot?.generalId ?? null, slot?.unit ?? null, (slot?.count || 100) + 100)}>
                  +100
                </button>
                <button type="button" style={btn} onClick={() => onSlot(index, null, null, 0)}>
                  撤
                </button>
              </div>
            )
          })}
          <p style={{ margin: "6px 0 0", color: STYLE.textMuted }}>
            兵池：{rows.map((row) => `${row.name} ${row.count}`).join("　")}
          </p>
        </div>
      ) : null}

      {tab === "equip" ? (
        <div style={box}>
          <p style={{ margin: "0 0 8px", color: STYLE.textMuted }}>
            {active?.name ?? "武將"}：武器 {config.equipment.items.find((item) => item.id === active?.equip.weapon)?.name ?? "空"}　
            護甲 {config.equipment.items.find((item) => item.id === active?.equip.armor)?.name ?? "空"}　馬 {config.equipment.items.find((item) => item.id === active?.equip.horse)?.name ?? "空"}
          </p>
          {config.equipment.items.map((item) => (
            <button key={item.id} type="button" onClick={() => onEquip(item.id)} style={{ ...btn, display: "block", width: "100%", textAlign: "left", marginBottom: 4 }}>
              {item.name}（{item.slot}）攻+{item.atk} 防+{item.def} 統+{item.lead}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  )
}
