import { useState, type CSSProperties } from "react"
import { STYLE } from "./tokens.ts"
import { PanelHeader, panelBtn, panelPrimary } from "./PanelHeader.tsx"
import type { RosterState } from "../../general/types.ts"
import { itemCount } from "../../general/treasury.ts"
import {
  CATEGORY_LABEL,
  CONSUMABLES,
  consumableOf,
  consumablesOf,
  type ConsumableCategory,
} from "../../config/itemsConsumable.ts"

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

const TABS: { id: ConsumableCategory | "all"; label: string }[] = [
  { id: "all", label: "全部" },
  { id: "speed", label: CATEGORY_LABEL.speed },
  { id: "resource", label: CATEGORY_LABEL.resource },
  { id: "growth", label: CATEGORY_LABEL.growth },
]

/**
 * WP-36A 墨城寶庫（道具庫）：分類頁籤、圖標＋數量＋書面語說明、「使用／使用全部」。
 * 只負責展示與派發意圖，結算一律交回主城（資源入庫／經驗發放／工期扣減）。
 */
export function TreasuryPanel({
  roster,
  onUse,
  onClose,
  onGo,
}: {
  roster: RosterState
  onUse: (id: string, count: number) => void
  onClose: () => void
  onGo: (where: "forge" | "build") => void
}) {
  const [tab, setTab] = useState<ConsumableCategory | "all">("all")
  const [picked, setPicked] = useState<string>(CONSUMABLES[0]?.id ?? "")
  const list = consumablesOf(tab)
  const active = consumableOf(picked) ?? CONSUMABLES[0] ?? null
  const activeCount = active ? itemCount(roster, active.id) : 0
  const owned = CONSUMABLES.reduce((sum, item) => sum + itemCount(roster, item.id), 0)

  return (
    <section data-ui-id="treasury_panel" style={{ ...frame, width: 780, maxWidth: "96vw" }}>
      <PanelHeader
        title="墨城寶庫"
        note={`共 ${owned} 件`}
        dataId="treasury_header"
        actions={
          <button type="button" data-ui-id="treasury_close" onClick={onClose} style={tabBase}>
            關閉
          </button>
        }
      />

      <div style={{ display: "flex", gap: 6, marginBottom: 10, flexWrap: "wrap" }}>
        {TABS.map((row) => (
          <button
            key={row.id}
            type="button"
            data-ui-id={`treasury_tab_${row.id}`}
            onClick={() => setTab(row.id)}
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

      <div style={{ display: "flex", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div data-ui-id="treasury_grid" style={{ display: "flex", gap: 8, flexWrap: "wrap", flex: "1 1 420px" }}>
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
          style={{
            flex: "0 0 268px",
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
    </section>
  )
}
