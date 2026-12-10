import { useState, type CSSProperties } from "react"
import { STYLE } from "./tokens.ts"
import {
  HOME,
  MAX_GARRISON_H,
  MAP_SIZE,
  RING_LABEL,
  TILE_LABEL,
  canClaim,
  claimCap,
  claimable,
  garrisonYield,
  marchSeconds,
  type MapTile,
  type TileKind,
} from "../../config/worldMap.ts"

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
  padding: "4px 8px",
  cursor: "pointer",
}

const KIND_COLOR: Record<TileKind, string> = {
  home: STYLE.gold,
  farm: STYLE.grass,
  forest: STYLE.building,
  mine: STYLE.queued,
  quarry: STYLE.textMuted,
  bandit: STYLE.cinnabar,
  fort: STYLE.complete,
  ruins: STYLE.border,
  empty: STYLE.panelRaise,
}

export interface WorldMapPanelProps {
  world: MapTile[][]
  /** "x,y" → 佔領時間戳（ms）。 */
  claims: Readonly<Record<string, number>>
  govLevel: number
  /** 1 - 急行輜重減幅（0.68–1）。 */
  supplyFactor: number
  now: number
  onClaim: (x: number, y: number) => void
  onCollect: (x: number, y: number) => void
  onAbandon: (x: number, y: number) => void
  onClose: () => void
}

function hoursOf(now: number, at: number): number {
  return Math.max(0, (now - at) / 3_600_000)
}

/** WP-28B 天下圖：40×40 縮圖＋點格詳情／佔領／駐守收取。 */
export function WorldMapPanel({ world, claims, govLevel, supplyFactor, now, onClaim, onCollect, onAbandon, onClose }: WorldMapPanelProps) {
  const [pick, setPick] = useState<{ x: number; y: number }>({ x: HOME.x, y: HOME.y })
  const tile = world[pick.y]?.[pick.x] ?? null
  const claimedCount = Object.keys(claims).length
  const cap = claimCap(govLevel)
  const key = `${pick.x},${pick.y}`
  const claimedAt = claims[key]
  const yieldNow = tile && claimedAt ? garrisonYield(tile, hoursOf(now, claimedAt)) : null

  return (
    <div data-ui-id="world_map_panel" style={{ ...box, width: "100%", maxWidth: 760, color: STYLE.text, fontFamily: STYLE.fontTitle }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6 }}>
        <span style={{ color: STYLE.gold, fontSize: 14, letterSpacing: 2 }}>天下圖 · {MAP_SIZE}×{MAP_SIZE}</span>
        <span data-ui-id="world_claim_count" style={{ fontFamily: STYLE.fontValue, color: STYLE.textMuted, fontSize: 11 }}>
          已佔 {claimedCount} / {cap}（官府 Lv.{govLevel}）
        </span>
      </div>
      <div
        data-ui-id="world_grid"
        style={{ display: "grid", gridTemplateColumns: `repeat(${MAP_SIZE}, 1fr)`, gap: 1, background: STYLE.border, padding: 1, width: "100%", aspectRatio: "1 / 1", maxHeight: 470, margin: "0 auto" }}
      >
        {world.map((row) =>
          row.map((cell) => {
            const own = claims[`${cell.x},${cell.y}`] !== undefined
            const active = cell.x === pick.x && cell.y === pick.y
            return (
              <button
                key={`${cell.x},${cell.y}`}
                type="button"
                title={`${cell.x},${cell.y} ${TILE_LABEL[cell.kind]}（${RING_LABEL[cell.ring]}）`}
                onClick={() => setPick({ x: cell.x, y: cell.y })}
                style={{
                  padding: 0,
                  border: active ? `2px solid ${STYLE.gold}` : own ? `1px solid ${STYLE.gold}` : 0,
                  background: KIND_COLOR[cell.kind],
                  cursor: "pointer",
                  minWidth: 0,
                  minHeight: 0,
                }}
              />
            )
          }),
        )}
      </div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", fontFamily: STYLE.fontValue, fontSize: 10, color: STYLE.textMuted, margin: "6px 0" }}>
        {(["home", "farm", "forest", "mine", "quarry", "bandit", "fort", "ruins"] as TileKind[]).map((kind) => (
          <span key={kind} style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
            <span style={{ width: 9, height: 9, background: KIND_COLOR[kind], display: "inline-block" }} />
            {TILE_LABEL[kind]}
          </span>
        ))}
      </div>
      {tile ? (
        <div data-ui-id="world_tile_detail" style={{ background: STYLE.panelRaise, padding: 8, boxShadow: `inset 0 0 0 1px ${STYLE.border}` }}>
          <div style={{ display: "flex", gap: 14, flexWrap: "wrap", fontSize: 12 }}>
            <b style={{ color: STYLE.gold }}>({tile.x}, {tile.y}) {TILE_LABEL[tile.kind]}</b>
            <span>{RING_LABEL[tile.ring]}</span>
            <span>產出等級 {tile.tier}</span>
            <span>行軍 {marchSeconds(tile.x, tile.y, supplyFactor)} 秒</span>
            <span>{claimedAt ? `駐守 ${hoursOf(now, claimedAt).toFixed(1)} 時（上限 ${MAX_GARRISON_H} 時）` : "未佔領"}</span>
          </div>
          {claimedAt && yieldNow ? (
            <div style={{ fontSize: 11, color: STYLE.textMuted, marginTop: 4, fontFamily: STYLE.fontValue }}>
              可收：糧 {yieldNow.food} · 木 {yieldNow.wood} · 鐵 {yieldNow.iron} · 石 {yieldNow.stone} · 刀 {yieldNow.coin}
            </div>
          ) : null}
          <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
            {claimedAt ? (
              <>
                <button type="button" data-ui-id="world_collect" style={btn} onClick={() => onCollect(tile.x, tile.y)}>
                  收取駐守產出
                </button>
                <button type="button" data-ui-id="world_abandon" style={btn} onClick={() => onAbandon(tile.x, tile.y)}>
                  撤守
                </button>
              </>
            ) : (
              <button
                type="button"
                data-ui-id="world_claim"
                style={{ ...btn, color: claimable(tile) && canClaim(claimedCount, govLevel) ? STYLE.gold : STYLE.textMuted }}
                onClick={() => {
                  if (claimable(tile) && canClaim(claimedCount, govLevel)) onClaim(tile.x, tile.y)
                }}
              >
                {claimable(tile) ? (canClaim(claimedCount, govLevel) ? "派兵佔領" : "已達同時佔領上限") : "此格不可佔（要塞需攻打）"}
              </button>
            )}
            <button type="button" data-ui-id="world_close" style={{ ...btn, marginLeft: "auto" }} onClick={onClose}>
              關閉
            </button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
