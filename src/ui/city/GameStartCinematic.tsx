import { useEffect, useRef } from "react"
import { GAME_START_ART } from "../../art/gameStartArt.ts"
import "../../gameStartCinematic.css"

/**
 * 選主公前的 2.6 秒電影前奏：遠景推近 → 軍旗自右掃左 → 三位主公逆光剪影 →
 * 帶火羽箭由右下射至左上並燒開畫面。點擊可略過。
 *
 * 三人剪影不另繪：直接沿用 GAME_START_ART，壓暗成影，故身形與主頁選擇畫面
 * 三個熱區完全一致（左公輸般、中墨翟、右禽滑釐），不會出現「動畫版比較粗獷」。
 * 所有視覺細節在 gameStartCinematic.css；本檔只用 className 與 data-ui-id。
 */
export function GameStartCinematic({ onDone, hold = false }: { onDone: () => void; hold?: boolean }) {
  // 主城每秒重繪會令父層 re-render，若 timer 依賴 onDone 的引用就會被不斷重置、
  // 動畫永遠收不了。改用 ref 固定回呼，effect 只掛一次。
  const doneRef = useRef(onDone)
  doneRef.current = onDone
  useEffect(() => {
    // hold 只給開發預覽定格抽幀用（?dev=1&cinehold=1），正式流程一律 2.6 秒自動收。
    if (hold) return
    const timer = window.setTimeout(() => doneRef.current(), 2600)
    return () => window.clearTimeout(timer)
  }, [hold])

  return (
    <div className="mg-cine" data-ui-id="game_start_cinematic" onClick={onDone} aria-label="開場動畫，點擊可略過">
      <div className="mg-cine__veil">
        <div className="mg-cine__scene" style={{ backgroundImage: `url(${GAME_START_ART})` }}>
          <span className="mg-cine__lord mg-cine__lord--l" />
          <span className="mg-cine__lord mg-cine__lord--c" />
          <span className="mg-cine__lord mg-cine__lord--r" />
        </div>
        <div className="mg-cine__dark" />
        <div className="mg-cine__fires" />
        <div className="mg-cine__flag">
          <span className="mg-cine__flag-mark">墨</span>
        </div>
        <div className="mg-cine__daybreak" />
      </div>
      <div className="mg-cine__arrow" />
      <div className="mg-cine__burn" />
      <div className="mg-cine__grain" />
    </div>
  )
}
