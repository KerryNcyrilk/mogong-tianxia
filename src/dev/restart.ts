/**
 * WP-63A：開發版「重開新局」。
 *
 * 只清「本局進度」類存檔（存檔本體、引導、卷宗、已破關卡、城池事件冷卻等），
 * 保留操作偏好（音量、音效、特效、戰速、校準器、測試全開旗標），
 * 免得每次重開都要重新調一次音量與視野。
 */

/** 保留的操作偏好鍵（少數、明確列出，其餘 `mogong.*` 一律視為進度）。 */
export const PREFERENCE_KEYS: readonly string[] = [
  "mogong.audio.v1",
  "mogong.sfx.muted",
  "mogong.sfx.volume",
  "mogong.battle.speed",
  "mogong.vfx.v1",
  "mogong.calibrator.v1",
  "mogong.calibrator.draft.v1",
  "mogong.calibrator.probe",
  "mogong.testUnlockAll.v1",
]

const STORAGE_PREFIX = "mogong."
const KEEP = new Set(PREFERENCE_KEYS)

/** 可注入的最小 Storage 介面（localStorage 相容，測試用假物件亦可）。 */
export interface PurgeableStorage {
  readonly length: number
  key(index: number): string | null
  removeItem(key: string): void
}

/**
 * 清走本局進度，回傳實際刪除的鍵（排序後，方便測試與記錄）。
 * 不觸及非 `mogong.` 前綴的鍵（例如其他工具或外掛寫入的資料）。
 */
export function purgeRunProgress(storage: PurgeableStorage): string[] {
  const doomed: string[] = []
  for (let i = 0; i < storage.length; i += 1) {
    const key = storage.key(i)
    if (!key || !key.startsWith(STORAGE_PREFIX) || KEEP.has(key)) continue
    doomed.push(key)
  }
  for (const key of doomed) storage.removeItem(key)
  return doomed.sort()
}
