import type { CSSProperties } from "react"
import { STYLE } from "./tokens.ts"
import { PanelHeader, panelBtn } from "./PanelHeader.tsx"
import { gearOf, TIER_LABEL } from "../../config/equipment30.ts"
import { FORGE_MAX, forgeChance, forgeCost, TARGET_TIER_COST, TARGET_TIER_LABEL, type ForgeTier } from "../../config/forge.ts"
import { frameOf } from "../../art/items.ts"
import { LockBar } from "./LockBar.tsx"

const box: CSSProperties = {
  background: STYLE.panel,
  boxShadow: `inset 0 0 0 2px ${STYLE.border}, inset 0 0 0 3px ${STYLE.gold}`,
  padding: 12,
}

const btn: CSSProperties = {
  background: STYLE.panelRaise,
  color: STYLE.text,
  border: `1px solid ${STYLE.gold}`,
  fontFamily: STYLE.fontTitle,
  fontSize: 12,
  padding: "4px 8px",
}

export interface ForgeItem {
  uid: string
  eid: string
}

export interface ForgePanelProps {
  items: readonly ForgeItem[]
  forge: Readonly<Record<string, number>>
  bless: Readonly<Record<string, number>>
  shards: number
  iron: number
  coin: number
  onForge: (uid: string) => void
  onTarget: (tier: ForgeTier) => void
  onClose: () => void
  /** 四階段：工坊未解鎖時只可預覽，不可強化／定向鍛造。 */
  locked?: boolean
  lockReason?: string
}

const TIERS: ForgeTier[] = ["red", "gold", "darkgold"]

/** WP-28A 工坊：行囊裝備強化 +1~+10（不碎不降）＋紅／金／暗金定向鍛造。 */
export function ForgePanel({ items, forge, bless, shards, iron, coin, onForge, onTarget, onClose, locked = false, lockReason }: ForgePanelProps) {
  return (
    <div data-ui-id="forge_panel" style={{ ...box, width: "min(560px, 94vw)", maxHeight: "86vh", overflow: "auto" }}>
      <PanelHeader
        dataId="forge_header"
        title="工坊 · 鍛造"
        note={<span data-ui-id="forge_mats">碎片 {shards} · 鐵 {iron} · 刀 {coin}</span>}
        actions={<button type="button" data-ui-id="forge_close_head" style={panelBtn} onClick={onClose}>關閉</button>}
      />
      {locked ? <LockBar reason={lockReason} hint="工坊尚未開爐，裝備與鍛造清單仍可預覽，未解鎖前不可操作。" /> : null}
      {items.length === 0 ? (
        <div data-ui-id="forge_empty" style={{ fontFamily: STYLE.fontValue, color: STYLE.textMuted, fontSize: 12, padding: "10px 0" }}>
          行囊暫無裝備。出征掉落或自工坊定向鍛造後，於此強化。
        </div>
      ) : (
        items.map((item) => {
          const gear = gearOf(item.eid)
          const level = Math.min(FORGE_MAX, forge[item.uid] ?? 0)
          const b = bless[item.uid] ?? 0
          const chance = forgeChance(level, b)
          const cost = forgeCost(level)
          const capped = level >= FORGE_MAX
          const ok = !capped && !locked && shards >= cost.shard && iron >= cost.iron && coin >= cost.coin
          return (
            <div
              key={item.uid}
              data-ui-id={`forge_row_${item.uid}`}
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                padding: "5px 6px",
                background: STYLE.panelRaise,
                boxShadow: `inset 0 -1px 0 ${STYLE.border}`,
                marginBottom: 4,
              }}
            >
              <img
                src={frameOf(gear?.tier ?? "white").src}
                alt={gear?.name ?? item.eid}
                draggable={false}
                style={{ width: 30, height: 30, objectFit: "contain", flex: "0 0 auto" }}
              />
              <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
                <span style={{ fontFamily: STYLE.fontTitle, color: STYLE.text, fontSize: 12 }}>
                  {gear?.name ?? item.eid}
                  <span data-ui-id={`forge_lv_${item.uid}`} style={{ color: STYLE.gold, marginLeft: 6, fontFamily: STYLE.fontValue }}>
                    +{level}
                  </span>
                  <span style={{ color: STYLE.textMuted, marginLeft: 6, fontSize: 10 }}>
                    {gear ? TIER_LABEL[gear.tier] : ""}
                  </span>
                </span>
                <span style={{ fontFamily: STYLE.fontValue, color: STYLE.textMuted, fontSize: 10 }}>
                  {capped ? "已達 +10 頂" : `成功率 ${Math.round(chance * 100)}% · 祝福 ${b}/100 · 碎 ${cost.shard} 鐵 ${cost.iron} 刀 ${cost.coin}`}
                </span>
              </div>
              <button
                type="button"
                data-ui-id={`forge_go_${item.uid}`}
                style={{ ...btn, color: ok ? STYLE.gold : STYLE.textMuted, borderColor: ok ? STYLE.gold : STYLE.textMuted, cursor: ok ? "pointer" : "default", flex: "0 0 auto" }}
                onClick={() => { if (ok) onForge(item.uid) }}
              >
                {capped ? "滿" : locked ? "🔒" : "強化"}
              </button>
            </div>
          )
        })
      )}
      <div style={{ fontFamily: STYLE.fontTitle, color: STYLE.gold, fontSize: 12, margin: "10px 0 4px" }}>
        定向鍛造（暗金不重複）
      </div>
      <div style={{ display: "flex", gap: 6 }}>
        {TIERS.map((tier) => {
          const cost = TARGET_TIER_COST[tier]
          const ok = !locked && shards >= cost.shard && iron >= cost.iron && coin >= cost.coin
          return (
            <button
              key={tier}
              type="button"
              data-ui-id={`forge_target_${tier}`}
              style={{ ...btn, flex: 1, textAlign: "center", color: ok ? STYLE.gold : STYLE.textMuted, borderColor: ok ? STYLE.gold : STYLE.textMuted, cursor: ok ? "pointer" : "default" }}
              onClick={() => { if (ok) onTarget(tier) }}
            >
              {TARGET_TIER_LABEL[tier]}
              <br />
              <span style={{ fontSize: 10 }}>碎 {cost.shard} · 鐵 {cost.iron}</span>
            </button>
          )
        })}
      </div>
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 10 }}>
        <button type="button" data-ui-id="forge_close" style={btn} onClick={onClose}>
          收 起
        </button>
      </div>
    </div>
  )
}
