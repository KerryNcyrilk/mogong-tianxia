/**
 * WP-35B：主城浮動面板（墨門卷宗）拖曳位置。
 * 純函數：夾緊、序列化、解碼；UI 只負責 pointer 事件與套 style。
 */
export interface PanelPos {
  x: number
  y: number
  pinned: boolean
}

export const SECT_POS_KEY = "mogong.sect.pos.v1"
export const DEFAULT_SECT_POS: PanelPos = { x: 12, y: 96, pinned: false }

/** 夾在視窗內（留邊距），視窗比面板還窄時貼左上。 */
export function clampPanelPos(
  x: number,
  y: number,
  size: { width: number; height: number },
  viewport: { width: number; height: number },
  margin = 8,
): { x: number; y: number } {
  const maxX = Math.max(margin, viewport.width - size.width - margin)
  const maxY = Math.max(margin, viewport.height - size.height - margin)
  return {
    x: Math.min(maxX, Math.max(margin, Math.round(x))),
    y: Math.min(maxY, Math.max(margin, Math.round(y))),
  }
}

/** 由拖曳位移算出新位置（先夾緊）。 */
export function dragPanelPos(
  origin: PanelPos,
  delta: { dx: number; dy: number },
  size: { width: number; height: number },
  viewport: { width: number; height: number },
): PanelPos {
  const next = clampPanelPos(origin.x + delta.dx, origin.y + delta.dy, size, viewport)
  return { ...origin, x: next.x, y: next.y }
}

/** 壞資料一律回預設；只接受有限數字與布林。 */
export function decodePanelPos(raw: string | null): PanelPos {
  if (!raw) return { ...DEFAULT_SECT_POS }
  try {
    const parsed = JSON.parse(raw) as Partial<PanelPos>
    const x = typeof parsed.x === "number" && Number.isFinite(parsed.x) ? parsed.x : DEFAULT_SECT_POS.x
    const y = typeof parsed.y === "number" && Number.isFinite(parsed.y) ? parsed.y : DEFAULT_SECT_POS.y
    return { x, y, pinned: parsed.pinned === true }
  } catch {
    return { ...DEFAULT_SECT_POS }
  }
}

export function encodePanelPos(pos: PanelPos): string {
  return JSON.stringify({ x: Math.round(pos.x), y: Math.round(pos.y), pinned: pos.pinned })
}
