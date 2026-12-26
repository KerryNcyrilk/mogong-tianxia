import { useState, type CSSProperties } from "react"
import { STYLE } from "./tokens.ts"
import { PanelHeader, panelBtn, panelPrimary } from "./PanelHeader.tsx"
import type { RosterState } from "../../general/types.ts"
import { itemCount } from "../../general/treasury.ts"
import { TREASURE_GOODS } from "../../config/jadeSink.ts"
import {
  CATEGORY_LABEL,
  CONSUMABLES,
  consumableOf,
  consumablesOf,
  type ConsumableCategory,
} from "../../config/itemsConsumable.ts"
import { LockBar } from "./LockBar.tsx"

const frame: CSSProperties = {
  background: STYLE.panel,
  boxShadow: `inset 0 0 0 2px ${STYLE.border}, inset 0 0 0 3px ${STYLE.gold}`,
  padding: 12,
}

const tabBase: CSSProperties = {
  ...panelBtn,
  padding: "8px 14px",
  fontFamily: STYLE.fontTitle,
  fontSize: 12,
}

const cell: CSSProperties = {
  display: "flex",
  flexDirection: "column",
  alignItems: "center",
  gap: 4,
  width: 104,
  padding: "8px 6px",
  background: STYLE.panelRaise,
  border: `1px solid ${STYLE.border}`,
  boxShadow: `inset 0 0 0 1px ${STYLE.gold}`,
  cursor: "pointer",
  fontFamily: STYLE.fontTitle,
}

type TreasuryTab = ConsumableCategory | "all" | "treasure"

const TABS: { id: TreasuryTab; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "speed", label: CATEGORY_LABEL.speed },
  { id: "resource", label: CATEGORY_LABEL.resource },
  { id: "growth", label: CATEGORY_LABEL.growth },
  // WP-39C ④：玉石珍寶兌換——只入不出嘅玉石在此有正式出口。
  { id: "treasure", label: "珍寶兌換" },
]

/**
 * WP-36A 墨城寶庫（道具庫）：分類頁籤、圖標＋數量＋書面語說明、「使用／使用全部」。
 * 只負責展示與派發意圖，結算一律交回主城（資源入庫／經驗發放／建造工時扣減）。
 */
export function TreasuryPanel({
  roster,
  onUse,
  onClose,
  onGo,
  jade = 0,
  onBuyTreasure,
  locked = false,
  lockReason,
  onLockedNotice,
}: {
  roster: RosterState
  onUse: (id: string, count: number) => void
  onClose: () => void
  onGo: (where: "forge" | "build") => void
  /** WP-39C ④：現有玉石，用於兌換是否可按。 */
  jade?: number
  /** WP-39C ④：兌換某款珍寶（結算交回主城）。 */
  onBuyTreasure?: (id: string) => void
  /** 四階段：高階寶庫·珍寶兌換未解鎖（只鎖兌換頁，消耗品照用）。 */
  locked?: boolean
  /** 鎖定原因（四階段條件文案）。 */
  lockReason?: string
  /** 未解鎖時點「珍寶兌換」頁籤 → 只提示，禁止切入兌換介面。 */
  onLockedNotice?: (text: string) => void
}) {
  const [tab, setTab] = useState<TreasuryTab>("all")
  const [picked, setPicked] = useState<string>(CONSUMABLES[0]?.id ?? "")
  const list = tab === "treasure" ? [] : consumablesOf(tab)
  const active = consumableOf(picked) ?? CONSUMABLES[0] ?? null
  const activeCount = active ? itemCount(roster, active.id) : 0
  const owned = CONSUMABLES.reduce((sum, item) => sum + itemCount(roster, item.id), 0)

  return (
    <section data-ui-id="treasury_panel" style={{ ...frame, width: 780, maxWidth: "calc(100vw - 24px)", boxSizing: "border-box" }}>
      <PanelHeader
        title="寶庫（消耗品）"
        note={`共 ${owned} 件 · 武將裝備在「武將裝備」頁物品箱`}
        dataId="treasury_header"
        actions={
          <button type="button" data-ui-id="treasury_close" onClick={onClose} style={tabBase}>
            關閉
          </button>
        }
      />

      <div style={{ position: "relative", zIndex: 2, display: "flex", gap: 6, marginBottom: 10, flexWrap: "wrap" }}>
        {TABS.map((row) => (
          <button
            key={row.id}
            type="button"
            data-ui-id={`treasury_tab_${row.id}`}
            onClick={() => {
              // 硬性守衛：高階寶庫未解鎖時，「珍寶兌換」頁籤只提示、禁止切入。
              if (row.id === "treasure" && locked) {
                onLockedNotice?.(`🔒 高階寶庫未解鎖：${lockReason ?? "完成新手引導並達階段四・墨攻後開放"}`)
                return
              }
              setTab(row.id)
            }}
            style={{
              ...tabBase,
              background: tab === row.id ? STYLE.gold : STYLE.panelRaise,
              color: tab === row.id ? STYLE.border : STYLE.text,
            }}
          >
            {row.label}
          </button>
        ))}
      </div>

      {tab === "treasure" ? (
        <div data-ui-id="treasury_treasure" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {locked ? <LockBar reason={lockReason} hint="高階寶庫尚未開啟，珍寶兌換頁暫不可進入；條件達成後方可兌換。" /> : null}
          <p style={{ width: "100%", margin: "0 0 4px", fontSize: 12, color: STYLE.textMuted }}>
            以玉石兌換：急築令、回神丹、工坊祝福符（現有 {Math.floor(jade)} 玉）。
          </p>
          {TREASURE_GOODS.map((good) => {
            const can = !locked && jade >= good.jade
            return (
              <div
                key={good.id}
                data-ui-id={`treasure_good_${good.id}`}
                data-locked={locked ? "true" : undefined}
                style={{ ...cell, width: 196, cursor: "default", gap: 6, background: locked ? STYLE.border : STYLE.panelRaise }}
              >
                <span style={{ fontSize: 13, color: locked ? STYLE.textMuted : STYLE.gold }}>{good.name}</span>
                <span style={{ fontFamily: STYLE.fontValue, fontSize: 12, color: can ? STYLE.text : STYLE.textMuted }}>
                  {good.jade} 玉
                </span>
                <span style={{ fontSize: 11, color: STYLE.textMuted, lineHeight: 1.4, textAlign: "center" }}>{good.desc}</span>
                <button
                  type="button"
                  data-ui-id={`treasure_buy_${good.id}`}
                  disabled={!can || !onBuyTreasure}
                  onClick={() => onBuyTreasure?.(good.id)}
                  style={{ ...tabBase, minWidth: 76, color: can ? STYLE.text : STYLE.textMuted, cursor: can ? "pointer" : "default" }}
                >
                  {locked ? "🔒 未解鎖" : "兌換"}
                </button>
              </div>
            )
          })}
        </div>
      ) : (
      <div style={{ display: "flex", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div data-ui-id="treasury_grid" style={{ display: "flex", gap: 8, flexWrap: "wrap", flex: "1 1 280px", minWidth: 0 }}>
          {list.map((item) => {
            const count = itemCount(roster, item.id)
            const isPicked = item.id === active?.id
            return (
              <button
                key={item.id}
                type="button"
                data-ui-id={`treasury_item_${item.id}`}
                onClick={() => setPicked(item.id)}
                style={{
                  ...cell,
                  background: isPicked ? STYLE.complete : STYLE.panelRaise,
                  color: isPicked ? STYLE.border : STYLE.text,
                }}
              >
                <img src={item.sprite.src} alt={item.name} style={{ width: 56, height: 56, objectFit: "contain" }} />
                <span style={{ fontSize: 11, lineHeight: 1.2, textAlign: "center" }}>{item.name}</span>
                <span style={{ fontFamily: STYLE.fontValue, fontSize: 12 }}>×{count}</span>
              </button>
            )
          })}
          {list.length === 0 ? (
            <div style={{ color: STYLE.textMuted, fontSize: 12, padding: 12 }}>此類暫無道具。</div>
          ) : null}
        </div>

        <aside
          data-ui-id="treasury_detail"
          className="sg-treasury-detail"
          style={{
            flex: "1 1 268px",
            maxWidth: "100%",
            boxSizing: "border-box",
            background: STYLE.border,
            border: `1px solid ${STYLE.gold}`,
            padding: 12,
            display: "flex",
            flexDirection: "column",
            gap: 8,
          }}
        >
          {active ? (
            <>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <img src={active.sprite.src} alt="" style={{ width: 72, height: 72, objectFit: "contain" }} />
                <div>
                  <div style={{ fontSize: 16, color: STYLE.gold, letterSpacing: 1 }}>{active.name}</div>
                  <div style={{ fontSize: 11, color: STYLE.textMuted }}>{CATEGORY_LABEL[active.category]}</div>
                </div>
              </div>
              <div style={{ fontSize: 12, lineHeight: 1.6, color: STYLE.text }}>{active.desc}</div>
              <div style={{ fontFamily: STYLE.fontValue, fontSize: 13, color: STYLE.text }}>
                持有 ×{activeCount}
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button
                  type="button"
                  data-ui-id="treasury_use"
                  disabled={activeCount <= 0}
                  onClick={() => onUse(active.id, 1)}
                  style={{
                    ...tabBase,
                    flex: "1 1 0",
                    color: activeCount > 0 ? STYLE.text : STYLE.textMuted,
                    cursor: activeCount > 0 ? "pointer" : "default",
                  }}
                >
                  使用
                </button>
                <button
                  type="button"
                  data-ui-id="treasury_use_all"
                  disabled={activeCount <= 0}
                  onClick={() => onUse(active.id, activeCount)}
                  style={{
                    ...tabBase,
                    flex: "1 1 0",
                    color: activeCount > 0 ? STYLE.text : STYLE.textMuted,
                    cursor: activeCount > 0 ? "pointer" : "default",
                  }}
                >
                  使用全部
                </button>
              </div>
              {active.goTo ? (
                <button
                  type="button"
                  data-ui-id="treasury_goto"
                  onClick={() => onGo(active.goTo ?? "build")}
                  style={panelPrimary}
                >
                  {active.goTo === "forge" ? "前往工坊鍛造" : "前往營造隊列"}
                </button>
              ) : null}
              <div style={{ fontSize: 11, color: STYLE.textMuted, lineHeight: 1.5 }}>
                資源箱與經驗書可即時使用；急築令須於營造或徵兵隊列施用。
              </div>
            </>
          ) : (
            <div style={{ color: STYLE.textMuted, fontSize: 12 }}>寶庫空空如也。</div>
          )}
        </aside>
      </div>
      )}
    </section>
  )
}
