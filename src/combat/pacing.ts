/**
 * WP-37A：自動戰鬥節奏（毫秒）。
 *
 * 1× 刻意放慢，讓移動、攻擊姿態、受擊頓幀與火花完整播完再切下一手；
 * 2× 仍比舊版（我方 300／敵 240）慢，但保留可掃圖的爽快度。
 * 純常數＋純函數，方便測試鎖死，避免以後被「手感調快」偷偷改回去。
 */
export const AUTO_STEP_BY_SPEED = { 1: 1100, 2: 550 } as const
export const FOE_STEP_BY_SPEED = { 1: 950, 2: 480 } as const

/** 託管模式：我方軍師每手間隔。 */
export function autoStepMs(speed: 1 | 2): number {
  return AUTO_STEP_BY_SPEED[speed]
}

/** 敵軍回合：手動模式下由軍師代敵方出手的間隔。 */
export function foeStepMs(speed: 1 | 2): number {
  return FOE_STEP_BY_SPEED[speed]
}
