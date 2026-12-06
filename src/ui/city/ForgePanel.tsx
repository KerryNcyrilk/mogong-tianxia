import { useEffect, useState, type CSSProperties } from "react"
import { STYLE } from "./tokens.ts"
import { PanelHeader, panelBtn } from "./PanelHeader.tsx"
import { gearOf, TIER_LABEL } from "../../config/equipment30.ts"
import { FORGE_MAX, forgeChance, forgeCost, TARGET_TIER_COST, TARGET_TIER_LABEL, type ForgeTier } from "../../config/forge.ts"
import { MOSHOU_FORGE_RECIPES, type MoshouForgeRecipe } from "../../config/moshouForge.ts"
import { boxSprites, expBookSprites, frameOf, systemItemSprites } from "../../art/items.ts"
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
  defenseMedals?: number
  initialTab?: "forge" | "moshou"
  onForge: (uid: string) => void
  onTarget: (tier: ForgeTier) => void
  onCraftMoshou?: (recipeId: string) => void
  onClose: () => void
  /** 四階段：工坊未解鎖時只可預覽，不可強化／定向鍛造。 */
  locked?: boolean
  lockReason?: string
}

const TIERS: ForgeTier[] = ["red", "gold", "darkgold"]

function moshouIconSrc(recipe: MoshouForgeRecipe): string {
  if (recipe.gearEid) {
    const g = gearOf(recipe.gearEid)
    if (g) return g.art.src
  }
  if (recipe.reward?.itemId === "item_rush_order") return systemItemSprites.speedup30.src
  if (recipe.reward?.itemId === "item_exp_book") return expBookSprites.m.src
  if (recipe.reward?.shards) return boxSprites.iron.src
  return systemItemSprites.tigerToken.src
}

/** WP-28A / WP-49A 工坊：裝備強化 +1~+10、定向鍛造＋【墨守鍛造】城防軍功坊。 */
export function ForgePanel({
  items,
  forge,
  bless,
  shards,
  iron,
  coin,
  defenseMedals = 0,
  initialTab = "forge",
  onForge,
  onTarget,
  onCraftMoshou,
  onClose,
  locked = false,
  lockReason,
}: ForgePanelProps) {
  const [tab, setTab] = useState<"forge" | "moshou">(initialTab)

  useEffect(() => {
    setTab(initialTab)
  }, [initialTab])

  return (
    <div data-ui-id="forge_panel" style={{ ...box, width: "min(600px, 94vw)", maxHeight: "86vh", overflow: "auto" }}>
      <PanelHeader
        dataId="forge_header"
        title={tab === "moshou" ? "工坊 · 墨守鍛造" : "工坊 · 鍛造"}
        note={
          <span data-ui-id="forge_mats">
            碎片 {shards} · 鐵 {Math.floor(iron)} · 刀 {Math.floor(coin)} · 墨守勳章 {defenseMedals}
          </span>
        }
        actions={<button type="button" data-ui-id="forge_close_head" style={panelBtn} onClick={onClose}>關閉</button>}
      />

      <div data-ui-id="forge_tabs" style={{ display: "flex", gap: 6, marginBottom: 10 }}>
        {([
          { id: "forge" as const, label: "鍛造強化" },
          { id: "moshou" as const, label: `墨守鍛造（勳章 ${defenseMedals}）` },
        ]).map((entry) => (
          <button
            key={entry.id}
            type="button"
            data-ui-id={`forge_tab_${entry.id}`}
            onClick={() => setTab(entry.id)}
            style={{
              ...panelBtn,
              flex: 1,
              background: tab === entry.id ? STYLE.gold : STYLE.panelRaise,
              color: tab === entry.id ? STYLE.border : STYLE.text,
              fontWeight: tab === entry.id ? 700 : 400,
            }}
          >
            {entry.label}
          </button>
        ))}
      </div>

      {locked ? <LockBar reason={lockReason} hint="工坊尚未開爐，裝備與鍛造清單仍可預覽，未解鎖前不可操作。" /> : null}

      {tab === "moshou" ? (
        <div data-ui-id="forge_moshou_panel" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <div style={{ fontFamily: STYLE.fontValue, color: STYLE.textMuted, fontSize: 11, marginBottom: 2 }}>
            城防軍功坊：憑北門巡城與守城戰獲得之「墨守勳章」，打造專屬防禦神兵或兌換強化道具（直接寫入行囊／寶庫）。
          </div>
          {MOSHOU_FORGE_RECIPES.map((recipe) => {
            const enough =
              !locked &&
              Boolean(onCraftMoshou) &&
              defenseMedals >= recipe.cost.medal &&
              iron >= recipe.cost.iron &&
              coin >= recipe.cost.coin
            const gear = recipe.gearEid ? gearOf(recipe.gearEid) : null
            return (
              <div
                key={recipe.id}
                data-ui-id={`moshou_recipe_${recipe.id}`}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  padding: "6px 8px",
                  background: STYLE.panelRaise,
                  boxShadow: `inset 0 0 0 1px ${STYLE.border}`,
                }}
              >
                <img
                  src={moshouIconSrc(recipe)}
                  alt={recipe.name}
                  draggable={false}
                  style={{ width: 34, height: 34, objectFit: "contain", flex: "0 0 auto" }}
                />
                <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
                  <span style={{ fontFamily: STYLE.fontTitle, color: STYLE.gold, fontSize: 13 }}>
                    {recipe.name}
                    {gear ? (
                      <span style={{ color: STYLE.textMuted, marginLeft: 6, fontSize: 10 }}>
                        {TIER_LABEL[gear.tier]}
                      </span>
                    ) : null}
                  </span>
                  <span style={{ fontFamily: STYLE.fontValue, color: STYLE.text, fontSize: 11 }}>
                    {recipe.summary}
                  </span>
                  <span style={{ fontFamily: STYLE.fontValue, color: enough ? STYLE.complete : STYLE.textMuted, fontSize: 10 }}>
                    消耗：墨守勳章 {recipe.cost.medal}
                    {recipe.cost.iron > 0 ? ` · 生鐵 ${recipe.cost.iron}` : ""}
                    {recipe.cost.coin > 0 ? ` · 刀幣 ${recipe.cost.coin}` : ""}
                  </span>
                </div>
                <button
                  type="button"
                  data-ui-id={`moshou_craft_${recipe.id}`}
                  disabled={!enough}
                  onClick={() => { if (enough) onCraftMoshou?.(recipe.id) }}
                  style={{
                    ...btn,
                    minWidth: 74,
                    padding: "6px 10px",
                    background: enough ? STYLE.gold : STYLE.queued,
                    color: enough ? STYLE.border : STYLE.textMuted,
                    borderColor: enough ? STYLE.gold : STYLE.border,
                    cursor: enough ? "pointer" : "not-allowed",
                    flex: "0 0 auto",
                    fontWeight: 700,
                  }}
                >
                  {locked ? "未解鎖" : recipe.kind === "gear" ? "打造" : "兌換"}
                </button>
              </div>
            )
          })}
        </div>
      ) : (
        <>
          {items.length === 0 ? (
            <div data-ui-id="forge_empty" style={{ fontFamily: STYLE.fontValue, color: STYLE.textMuted, fontSize: 12, padding: "10px 0" }}>
              行囊暫無裝備。出征掉落、墨守鍛造或自工坊定向鍛造後，於此強化。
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
                    {capped ? "滿" : locked ? "鎖定" : "強化"}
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
        </>
      )}

      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 10 }}>
        <button type="button" data-ui-id="forge_close" style={btn} onClick={onClose}>
          收 起
        </button>
      </div>
    </div>
  )
}
