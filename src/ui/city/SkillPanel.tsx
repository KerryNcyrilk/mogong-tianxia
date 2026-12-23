import { useState } from "react"
import { STYLE } from "./tokens.ts"
import { PanelHeader, panelBtn } from "./PanelHeader.tsx"
import { Portrait } from "./Portrait.tsx"
import type { GeneralConfig, RosterState } from "../../general/types.ts"
import { general75Of, TIER75_META, type Tier75 } from "../../config/generals75.ts"
import { SKILL_EFFECT_TEXT, skillsFor, stats2009 } from "../../config/generals2009.ts"
import { getSkillUnlockLevel, isUnitSkillUnlocked, sortSkillsByUnlockLevel } from "../../config/skillUnlock.ts"

const box = {
  background: STYLE.panel,
  boxShadow: `inset 0 0 0 2px ${STYLE.border}, inset 0 0 0 3px ${STYLE.gold}`,
} as const

const TIER_COLOR: Record<Tier75, string> = {
  darkgold: STYLE.gold,
  gold: STYLE.complete,
  red: STYLE.cinnabar,
  red2: STYLE.cinnabar,
  white: STYLE.textMuted,
}

/**
 * WP-39D《武將技能》：左下角「技能」不再跳名冊／典籍，改開本將專屬技能頁。
 * 展示立繪、品階、系別、六維、主動／被動技名稱、觸發與效果數值。
 */
export function SkillPanel({
  roster,
  config,
  generalId,
  onClose,
  onOpenRoster,
}: {
  roster: RosterState
  config: GeneralConfig
  generalId: string | null
  onClose: () => void
  /** 由技能頁跳去《麾下武將列表》換將。 */
  onOpenRoster?: () => void
}) {
  const fallback = roster.generals[0]?.id ?? null
  const [picked, setPicked] = useState<string | null>(generalId ?? fallback)
  const row = roster.generals.find((item) => item.id === picked) ?? roster.generals[0] ?? null
  const skills = row ? sortSkillsByUnlockLevel(skillsFor(row)) : []
  const unlockedCount = row ? skills.filter((skill) => isUnitSkillUnlocked(row.level, skill.id)).length : 0

  return (
    <div
      data-ui-id="skill_panel"
      style={{ width: 660, maxWidth: "100%", maxHeight: "100%", overflow: "auto", padding: 10, ...box, fontFamily: STYLE.fontTitle, color: STYLE.text, fontSize: 12 }}
    >
      <PanelHeader
        dataId="skill_header"
        title="武將技能"
        note={row ? `${row.name} · Lv.${row.level}` : "名冊暫無武將"}
        actions={
          <span style={{ display: "flex", gap: 6 }}>
            {onOpenRoster ? (
              <button type="button" data-ui-id="skill_to_roster" onClick={onOpenRoster} style={panelBtn}>
                麾下武將
              </button>
            ) : null}
            <button type="button" data-ui-id="skill_close" onClick={onClose} style={panelBtn}>
              關閉
            </button>
          </span>
        }
      />

      {roster.generals.length > 1 ? (
        <div data-ui-id="skill_picker" style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 8 }}>
          {roster.generals.slice(0, 12).map((item) => (
            <button
              key={item.id}
              type="button"
              data-ui-id={`skill_pick_${item.id}`}
              onClick={() => setPicked(item.id)}
              style={{
                ...panelBtn,
                padding: "4px 8px",
                fontSize: 11,
                background: item.id === row?.id ? STYLE.gold : STYLE.panelRaise,
                color: item.id === row?.id ? STYLE.border : STYLE.text,
              }}
            >
              {item.name}
            </button>
          ))}
        </div>
      ) : null}

      {row ? (
        <>
          <div style={{ display: "flex", gap: 12, marginBottom: 10 }}>
            <div data-ui-id="skill_portrait" style={{ flex: "0 0 auto" }}>
              <Portrait id={row.id} system={row.archetype} tier={row.tier75 ?? null} size={128} />
            </div>
            <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                <span style={{ fontSize: 20, color: STYLE.gold, letterSpacing: 2 }}>{row.name}</span>
                <span data-ui-id="skill_tier" style={{ fontSize: 12, color: TIER_COLOR[(row.tier75 ?? "white") as Tier75] }}>
                  {TIER75_META[(row.tier75 ?? "white") as Tier75].label}
                </span>
                <span style={{ fontSize: 11, color: STYLE.textMuted }}>{systemLabel(row.archetype)} · {general75Of(row.id)?.state ?? "墨"}</span>
              </div>
              <SixRow row={row} config={config} />
              <p style={{ margin: "4px 0 0", fontSize: 11, color: STYLE.textMuted, lineHeight: 1.5 }}>
                主動技按精神力消耗施展，被動技常駐生效；暗金名將首位為專屬特技。
              </p>
            </div>
          </div>

          <div
            data-ui-id="skill_unlock_progress"
            style={{ margin: "0 0 8px", fontFamily: STYLE.fontValue, fontSize: 11, color: STYLE.textMuted }}
          >
            已解鎖 <span style={{ color: STYLE.complete }}>{unlockedCount}</span>／{skills.length} 招 · 主將升級自動解鎖後續技能
          </div>

          <div data-ui-id="skill_list" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            {skills.map((skill, index) => {
              const exclusive = row.tier75 === "darkgold" && skill.id.startsWith("dg_")
              const unlockLv = skill.unlockLevel ?? getSkillUnlockLevel(skill.id)
              const unlocked = isUnitSkillUnlocked(row.level, skill.id)
              return (
                <div
                  key={`${skill.id}_${index}`}
                  data-ui-id={`skill_row_${skill.id}`}
                  data-skill-unlocked={unlocked ? "true" : "false"}
                  data-unlock-level={unlockLv}
                  title={unlocked ? undefined : `需主將 Lv.${unlockLv} 解鎖（當前 Lv.${row.level}）`}
                  style={{
                    padding: "7px 9px",
                    background: unlocked ? STYLE.panelRaise : STYLE.panel,
                    boxShadow: `inset 0 0 0 1px ${exclusive && unlocked ? STYLE.gold : STYLE.border}`,
                  }}
                >
                  <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                    <span style={{ fontSize: 13, color: unlocked ? (exclusive ? STYLE.gold : STYLE.text) : STYLE.textMuted }}>
                      {skill.name}
                    </span>
                    <span style={{ fontSize: 10, color: unlocked && skill.kind === "active" ? STYLE.cinnabar : STYLE.textMuted }}>
                      {skill.kind === "active" ? "主動" : "被動"}
                    </span>
                    {exclusive ? <span style={{ fontSize: 10, color: unlocked ? STYLE.gold : STYLE.textMuted }}>專屬特技</span> : null}
                    {unlocked ? (
                      <span style={{ fontSize: 10, color: STYLE.complete }}>Lv.{unlockLv} 已解鎖</span>
                    ) : (
                      <span style={{ fontSize: 10, color: STYLE.textMuted }}>🔒 未解鎖 · 需主將 Lv.{unlockLv}</span>
                    )}
                    {skill.kind === "active" ? (
                      <span style={{ marginLeft: "auto", fontFamily: STYLE.fontValue, fontSize: 10, color: STYLE.textMuted }}>
                        耗神 {skill.mp}{skill.cooldown ? ` · 冷卻 ${skill.cooldown} 回合` : ""}{skill.range ? ` · 射程 ${skill.range}` : ""}
                      </span>
                    ) : null}
                  </div>
                  <div style={{ marginTop: 3, fontSize: 11, color: unlocked ? STYLE.text : STYLE.textMuted, lineHeight: 1.55 }}>
                    {skill.desc}
                  </div>
                  {skill.effect ? (
                    <div style={{ marginTop: 2, fontSize: 11, color: unlocked ? STYLE.complete : STYLE.textMuted, lineHeight: 1.5 }}>
                      實戰效果：{SKILL_EFFECT_TEXT[skill.effect] ?? skill.effect}
                      {skill.power ? `（倍率 ${skill.power}）` : ""}
                    </div>
                  ) : null}
                </div>
              )
            })}
          </div>
        </>
      ) : (
        <p style={{ color: STYLE.textMuted }}>尚未任命武將——完成徵兵入伍後，守城親衛長將請纓入陣。</p>
      )}
    </div>
  )
}

function systemLabel(system: string): string {
  if (system === "strategist") return "謀士系"
  if (system === "brawler") return "猛將系"
  return "統帥系"
}

function SixRow({ row, config }: { row: NonNullable<RosterState["generals"][number]>; config: GeneralConfig }) {
  const six = stats2009(row, config)
  const cells: [string, number][] = [
    ["攻", six.atk],
    ["防", six.def],
    ["智", six.int],
    ["精", six.spi],
    ["速", six.spd],
    ["統", six.cmd],
  ]
  return (
    <div data-ui-id="skill_six" style={{ display: "flex", gap: 8, fontFamily: STYLE.fontValue, fontSize: 11, color: STYLE.textMuted }}>
      {cells.map(([label, value]) => (
        <span key={label}>
          {label} <span style={{ color: STYLE.text }}>{Math.round(value)}</span>
        </span>
      ))}
    </div>
  )
}
