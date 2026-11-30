/**
 * P0-TICKER-NULL：PixiJS 卸載保護。
 *
 * PixiJS v8 的 `app.destroy()` 會把 `app.ticker` 設成 `null`。React 卸載多個 effect 時，
 * 「destroy 所在 effect」的 cleanup 會先跑，「ticker.remove 所在 effect」的 cleanup 後跑，
 * 於是後者對 `null` 取 `.remove`，直接拋
 * `TypeError: can't access property "remove", e.ticker is null`。
 *
 * 這裡把 add／remove 收成兩個「絕不拋」的小函數：型別收成 `unknown`，
 * 內部逐層查存在性再用 try 兜底，回傳布林值方便測試與日後統計。
 * 純函數、不碰 Pixi、不碰 DOM，可在 node 環境直接單元測試。
 */

type TickerLike = {
  add?: (fn: () => void) => unknown
  remove?: (fn: () => void) => unknown
}

/** 安全掛上 ticker：ticker 為 null／缺 add／add 拋錯，一律回 false，不向外拋。 */
export function addTickerSafe(ticker: unknown, fn: () => void): boolean {
  const target = ticker as TickerLike | null | undefined
  if (!target || typeof target.add !== "function") return false
  try {
    target.add(fn)
    return true
  } catch {
    return false
  }
}

/** 安全卸下 ticker：ticker 已被 destroy 清空時靜默回 false，絕不拋 TypeError。 */
export function removeTickerSafe(ticker: unknown, fn: () => void): boolean {
  const target = ticker as TickerLike | null | undefined
  if (!target || typeof target.remove !== "function") return false
  try {
    target.remove(fn)
    return true
  } catch {
    return false
  }
}
