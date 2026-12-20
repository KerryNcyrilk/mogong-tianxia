import { useState } from "react"
import { STYLE } from "./tokens.ts"
import { PanelHeader, panelBtn, panelPrimary } from "./PanelHeader.tsx"
import { Portrait } from "./Portrait.tsx"
import { SheenSweep } from "../../vfx/SheenSweep.tsx"
import type { GeneralConfig, RosterState } from "../../general/types.ts"
import type { SixStats } from "../../config/generals2009.ts"
import { GEAR_SLOTS, SLOT_LABEL, gearBonusSum, gearOf, salvageOf, type GearSlot } from "../../config/equipment30.ts"
import { gearRowOf, lootOf } from "../../engine/lootTable.ts"
import { stats2009 } from "../../config/generals2009.ts"

const box = {
  background: STYLE.panel,
  boxShadow: `inset 0 0 0 2px ${STYLE.border}, inset 0 0 0 3px ${STYLE.gold}`,
} as const

const SIX_LABEL: [keyof SixStats, string][] = [
  ["atk", "攻"],
  ["def", "防"],
  ["int", "智"],
  ["spi", "精"],
  ["spd", "速"],
  ["cmd", "統"],
]

const TIER_TEXT: Record<string, string> = {
  white: "白",
  green: "綠",
  red: "紅",
  gold: "金",
  darkgold: "暗金",
}

/**
 * WP-39D《武將裝備》：點左下角「裝備」不再直接踢去工坊。
 * 左欄全身四槽＋屬性總加成；右欄「物品箱（行囊）」全部裝備，可穿戴／替換／卸下／對比／分解；
 * 另設「前往工坊強化」次按鈕。寶庫只管消耗品，兩者不混。
 */
export function EquipPanel({
  roster,
  config,
  generalId,
  onClose,
  onWear,
  onTakeOff,
  onSalvage,
  onGoForge,
}: {
  roster: RosterState
  config: GeneralConfig
  generalId: string | null
  onClose: () => void
  onWear: (generalId: string, eid: string) => void
  onTakeOff: (generalId: string, slot: GearSlot) => void
  onSalvage: (uid: string) => void
  onGoForge: () => void
}) {
  const fallback = roster.generals[0]?.id ?? null
  const [picked, setPicked] = useState<string | null>(generalId ?? fallback)
  const row = roster.generals.find((item) => item.id === picked) ?? roster.generals[0] ?? null
  const gearRow = row ? gearRowOf(roster, row.id) : null
  const wornEids = gearRow ? GEAR_SLOTS.map((slot) => gearRow[slot]) : []
  const bonus = gearBonusSum(wornEids)
  const bag = lootOf(roster).items.filter((item) => gearOf(item.eid) !== null)

  return (
    <div
      data-ui-id="equip_panel"
      style={{ width: 780, maxWidth: "100%", maxHeight: "100%", overflow: "auto", padding: 10, ...box, fontFamily: STYLE.fontTitle, color: STYLE.text, fontSize: 12 }}
    >
      <PanelHeader
        dataId="equip_header"
        title="武將裝備"
        note={row ? `${row.name} · 行囊裝備 ${bag.length} 件` : "名冊暫無武將"}
        actions={
          <span style={{ display: "flex", gap: 6 }}>
            <button type="button" data-ui-id="equip_go_forge" onClick={onGoForge} style={panelBtn}>
              前往工坊強化
            </button>
            <button type="button" data-ui-id="equip_close" onClick={onClose} style={panelBtn}>
              關閉
            </button>
          </span>
        }
      />

      {roster.generals.length > 1 ? (
        <div data-ui-id="equip_picker" style={{ display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 8 }}>
          {roster.generals.slice(0, 12).map((item) => (
            <button
              key={item.id}
              type="button"
              data-ui-id={`equip_pick_${item.id}`}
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

      {row && gearRow ? (
        <div style={{ display: "flex", gap: 10, alignItems: "flex-start", flexWrap: "wrap" }}>
          <div
            data-ui-id="equip_left"
            style={{ flex: "0 0 268px", padding: 10, background: STYLE.border, boxShadow: `inset 0 0 0 1px ${STYLE.gold}`, display: "flex", flexDirection: "column", gap: 8 }}
          >
            <div style={{ display: "flex", gap: 10 }}>
              <Portrait id={row.id} system={row.archetype} tier={row.tier75 ?? null} size={96} />
              <div style={{ display: "flex", flexDirection: "column", gap: 3 }}>
                <span style={{ fontSize: 17, color: STYLE.gold }}>{row.name}</span>
                <span style={{ fontSize: 11, color: STYLE.textMuted }}>Lv.{row.level} · {GEAR_SLOTS.filter((slot) => gearRow[slot]).length}/4 槽已穿</span>
                <span style={{ fontFamily: STYLE.fontValue, fontSize: 11, color: STYLE.text }}>
                  基礎攻 {Math.round(stats2009(row, config).atk)}　防 {Math.round(stats2009(row, config).def)}
                </span>
              </div>
            </div>

            <div data-ui-id="equip_slots" style={{ display: "flex", flexDirection: "column", gap: 5 }}>
              {GEAR_SLOTS.map((slot) => {
                const eid = gearRow[slot]
                const gear = gearOf(eid)
                return (
                  <div
                    key={slot}
                    data-ui-id={`equip_slot_${slot}`}
                    style={{ display: "flex", alignItems: "center", gap: 6, padding: "5px 7px", background: STYLE.panelRaise, boxShadow: `inset 0 0 0 1px ${STYLE.border}` }}
                  >
                    {/* WP-44 ③：獨立裝備圖示框——品階掃光掛在圖示，不再只掛文字列。 */}
                    <span
                      data-ui-id={`equip_slot_icon_${slot}`}
                      aria-hidden={!gear}
                      style={{
                        position: "relative",
                        flex: "0 0 30px",
                        width: 30,
                        height: 30,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        background: STYLE.panel,
                        boxShadow: `inset 0 0 0 1px ${gear ? STYLE.gold : STYLE.border}`,
                        borderRadius: 3,
                        fontSize: 12,
                        color: gear ? STYLE.gold : STYLE.textMuted,
                      }}
                    >
                      {gear ? SLOT_LABEL[slot].slice(0, 1) : "空"}
                      {gear ? <SheenSweep tier={gear.tier} radius={3} /> : null}
                    </span>
                    <span style={{ fontSize: 11, color: STYLE.textMuted, minWidth: 30 }}>{SLOT_LABEL[slot]}</span>
                    <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: gear ? STYLE.text : STYLE.textMuted }}>
                      {gear ? `${gear.name}（${TIER_TEXT[gear.tier] ?? gear.tier}）` : "空"}
                    </span>
                    {gear ? (
                      <button
                        type="button"
                        data-ui-id={`equip_takeoff_${slot}`}
                        onClick={() => onTakeOff(row.id, slot)}
                        style={{ ...panelBtn, padding: "3px 7px", fontSize: 10 }}
                      >
                        卸下
                      </button>
                    ) : null}
                  </div>
                )
              })}
            </div>

            <div data-ui-id="equip_bonus" style={{ fontFamily: STYLE.fontValue, fontSize: 11, color: STYLE.textMuted, lineHeight: 1.6 }}>
              裝備總加成：
              {SIX_LABEL.filter(([key]) => (bonus[key] ?? 0) !== 0).map(([key, label]) => ` ${label}+${bonus[key]}`).join("") || " 無"}
            </div>
          </div>

          <div data-ui-id="equip_right" style={{ flex: "1 1 380px", minWidth: 0, display: "flex", flexDirection: "column", gap: 5 }}>
            <p style={{ margin: "0 0 2px", fontSize: 11, color: STYLE.textMuted }}>
              物品箱（行囊）：只放戰利品與鍛造所得的武將裝備；消耗品在左上角「寶庫」。
            </p>
            {bag.length === 0 ? (
              <p style={{ margin: 0, color: STYLE.textMuted }}>行囊暫無裝備——出戰或古塔可得。</p>
            ) : null}
            {bag.map((item) => {
              const gear = gearOf(item.eid)!
              const current = gearRow[gear.slot]
              const currentDef = gearOf(current)
              const back = salvageOf(item.eid)
              return (
                <div
                  key={item.uid}
                  data-ui-id={`equip_item_${item.uid}`}
                  style={{ position: "relative", display: "flex", alignItems: "center", gap: 6, padding: "5px 7px", background: STYLE.panelRaise, boxShadow: `inset 0 0 0 1px ${STYLE.border}` }}
                >
                  <span
                    data-ui-id={`equip_item_icon_${item.uid}`}
                    style={{
                      position: "relative",
                      flex: "0 0 28px",
                      width: 28,
                      height: 28,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      background: STYLE.panel,
                      boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
                      borderRadius: 3,
                      fontSize: 12,
                      color: STYLE.gold,
                    }}
                  >
                    {SLOT_LABEL[gear.slot].slice(0, 1)}
                    <SheenSweep tier={gear.tier} radius={3} />
                  </span>
                  <span style={{ fontSize: 11, color: STYLE.textMuted, minWidth: 28 }}>{SLOT_LABEL[gear.slot]}</span>
                  <span style={{ minWidth: 108, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {gear.name}
                    <span style={{ fontSize: 10, color: STYLE.textMuted }}>（{TIER_TEXT[gear.tier] ?? gear.tier}）</span>
                  </span>
                  <span data-ui-id={`equip_cmp_${item.uid}`} style={{ flex: 1, minWidth: 0, fontFamily: STYLE.fontValue, fontSize: 10, color: STYLE.textMuted }}>
                    {compareText(gear.bonus, currentDef?.bonus ?? {})}
                  </span>
                  <button
                    type="button"
                    data-ui-id={`equip_wear_${item.uid}`}
                    onClick={() => onWear(row.id, item.eid)}
                    style={{ ...panelPrimary, width: "auto", padding: "4px 9px", fontSize: 11 }}
                  >
                    {current ? "替換" : "穿戴"}
                  </button>
                  <button
                    type="button"
                    data-ui-id={`equip_salvage_${item.uid}`}
                    onClick={() => onSalvage(item.uid)}
                    style={{ ...panelBtn, padding: "3px 7px", fontSize: 10 }}
                    title={`分解回收：刀幣 +${back.coin}　生鐵 +${back.iron}${back.shard > 0 ? `　碎片 +${back.shard}` : ""}`}
                  >
                    分解
                  </button>
                </div>
              )
            })}
          </div>
        </div>
      ) : (
        <p style={{ color: STYLE.textMuted }}>尚未任命武將——完成徵兵入伍後，守城親衛長將請纓入陣。</p>
      )}
    </div>
  )
}

/** 與現有同槽裝備的六維差（正綠負紅，零略去）。 */
function compareText(next: Partial<SixStats>, current: Partial<SixStats>): string {
  const parts: string[] = []
  for (const [key, label] of SIX_LABEL) {
    const delta = (next[key] ?? 0) - (current[key] ?? 0)
    if (delta === 0) continue
    parts.push(`${label}${delta > 0 ? "+" : ""}${delta}`)
  }
  return parts.length > 0 ? `對比 ${parts.join(" ")}` : "對比 持平"
}
